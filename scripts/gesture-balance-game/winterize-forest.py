"""Generate winter glTF variants from the KayKit Forest Nature Pack 1.0 (Free)."""

import argparse
import json
import math
import shutil
import struct
from pathlib import Path


MODELS = (
    'Tree_1_A', 'Tree_3_A', 'Tree_4_A', 'Tree_4_B', 'Tree_4_C',
    'Tree_Bare_1_A', 'Tree_Bare_2_B', 'Rock_1_D', 'Rock_3_H',
    'Bush_2_A', 'Bush_3_A', 'Bush_4_A',
)
# The pack's Color1 atlas reserves its first three horizontal strips for
# foliage, bark and stone, each with an intrinsic light-to-dark ramp.
PALETTE = (
    ((34, 67, 70), (105, 148, 147)),
    ((47, 42, 52), (128, 107, 97)),
    ((57, 75, 98), (130, 151, 174)),
)


def clamp(value):
    return max(0.0, min(1.0, value))


def mix(a, b, ratio):
    return tuple(x + (y - x) * ratio for x, y in zip(a, b))


def linear(rgb):
    return tuple(c / 3294.6 if c <= 10.31475 else ((c / 255 + .055) / 1.055) ** 2.4 for c in rgb)


def winterize(source, destination, name):
    filename = f'{name}_Color1.gltf'
    model = json.loads((source / filename).read_text())
    source_buffer, = model['buffers']
    original = (source / source_buffer['uri']).read_bytes()
    assert len(original) == source_buffer['byteLength']
    image, = model['images']
    assert image['uri'] == 'forest_texture.png' and (source / image['uri']).is_file()
    mesh, = model['meshes']
    primitive, = mesh['primitives']
    attrs = primitive['attributes']
    buffer = bytearray(original)

    def read(index):
        accessor = model['accessors'][index]
        view = model['bufferViews'][accessor['bufferView']]
        components = {'VEC2': 2, 'VEC3': 3, 'SCALAR': 1}[accessor['type']]
        fmt = {5126: 'f', 5123: 'H', 5125: 'I'}[accessor['componentType']]
        fmt = '<' + fmt * components
        start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        stride = view.get('byteStride', struct.calcsize(fmt))
        return [struct.unpack_from(fmt, buffer, start + i * stride) for i in range(accessor['count'])]

    def add_vectors(values, bounded=False):
        buffer.extend(bytes(-len(buffer) % 4))
        offset = len(buffer)
        for value in values:
            buffer.extend(struct.pack('<3f', *value))
        view = len(model['bufferViews'])
        model['bufferViews'].append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(buffer) - offset, 'target': 34962})
        accessor = {'bufferView': view, 'componentType': 5126, 'count': len(values), 'type': 'VEC3'}
        if bounded:
            accessor.update(min=list(map(min, zip(*values))), max=list(map(max, zip(*values))))
        model['accessors'].append(accessor)
        return len(model['accessors']) - 1

    positions = read(attrs['POSITION'])
    normals = read(attrs['NORMAL'])
    uv = read(attrs.pop('TEXCOORD_0'))
    indices = [value for value, in read(primitive['indices'])]
    bottom = min(p[1] for p in positions)
    height = max(p[1] for p in positions) - bottom
    colors, coverage = [], []
    for (x, y, z), (_, ny, _), (u, v) in zip(positions, normals, uv, strict=True):
        row = int(v * 4)
        assert 0 <= u < .125 and 0 <= row < len(PALETTE)
        t = clamp((y - bottom) / height)
        variation = math.sin(7 * x + 3 * y) * math.cos(6 * z - 3 * y) * .045
        slope = ny + variation
        if row == 1:
            # A light dusting on the upper branches leaves most bark visible.
            slope += .14 * t - .64 if name.startswith('Tree_Bare') else -2
        elif row == 2 or name.startswith('Bush'):
            slope += .65 * t - .47
        else:
            slope += .18 * t - .28
        snow = slope - .38
        coverage.append(snow)
        rgb = mix(*PALETTE[row], clamp((1 - (v * 4 - row) - .12) / .8))
        colors.append(linear(mix(rgb, (187, 210, 222), .24 * clamp((snow + .25) / .35))))
    attrs['COLOR_0'] = add_vectors(colors)

    # Clip each original triangle against the snow line. The new cap follows
    # the original silhouette and thickens slightly toward the upward faces.
    cap_positions, cap_normals = [], []
    thickness = min(.044, height * .038)
    for offset in range(0, len(indices), 3):
        face = indices[offset:offset + 3]
        polygon = []
        for a, b in zip(face, face[1:] + face[:1]):
            sa, sb = coverage[a], coverage[b]
            if sa > 0:
                polygon.append((positions[a], normals[a], sa))
            if (sa > 0) != (sb > 0):
                ratio = sa / (sa - sb)
                polygon.append((mix(positions[a], positions[b], ratio), mix(normals[a], normals[b], ratio), 0))
        for i in range(1, len(polygon) - 1):
            for (x, y, z), normal, snow in (polygon[0], polygon[i], polygon[i + 1]):
                cap_positions.append(struct.unpack('<3f', struct.pack('<3f', x, y + thickness * (.08 + .92 * clamp(snow * 2)), z)))
                length = math.hypot(*normal)
                cap_normals.append(tuple(value / length for value in normal) if length else (0, 1, 0))
    assert cap_positions, f'{name} has no snow cap'
    mesh['primitives'].append({'attributes': {'POSITION': add_vectors(cap_positions, bounded=True), 'NORMAL': add_vectors(cap_normals)}, 'material': 1})
    model['materials'] = [
        {'name': 'Winter palette', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .86}},
        {'name': 'Snow cap', 'pbrMetallicRoughness': {'baseColorFactor': [*linear((226, 241, 250)), 1], 'metallicFactor': 0, 'roughnessFactor': 1}},
    ]
    for key in ('images', 'textures', 'samplers'):
        del model[key]
    model['asset']['generator'] = 'KayKit Forest Nature Pack 1.0 / winterize-forest.py'
    model['asset']['copyright'] = 'Kay Lousberg (CC0 1.0)'
    buffer_name = f'{name}.bin'
    model['buffers'] = [{'uri': buffer_name, 'byteLength': len(buffer)}]
    (destination / buffer_name).write_bytes(buffer)
    (destination / f'{name}.gltf').write_text(json.dumps(model, indent=2) + '\n')
    return len(cap_positions) // 3


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Original KayKit pack Assets/gltf directory')
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[2] / 'public/gesture-balance-game/forest')
    args = parser.parse_args()
    output = args.output.resolve()
    if args.source.resolve().parent.parent in (output, *output.parents):
        parser.error('Output must be outside the source pack')
    output.mkdir(parents=True, exist_ok=True)
    for name in MODELS:
        triangles = winterize(args.source, output, name)
        print(f'{name}: {triangles} snow cap triangles')
    shutil.copyfile(args.source.parent.parent / 'License.txt', output / 'KayKit-License.txt')


if __name__ == '__main__':
    main()
