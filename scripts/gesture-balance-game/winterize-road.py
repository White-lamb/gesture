"""Bake winter colors onto the original KayKit Halloween Bits paving meshes."""

import argparse
import json
import math
import shutil
import struct
from pathlib import Path


MODELS = ('path_A', 'path_B', 'path_C', 'path_D')


def clamp(value):
    return max(0, min(1, value))


def mix(first, second, weight):
    return tuple(a + (b - a) * weight for a, b in zip(first, second))


def linear(color):
    return tuple(((c / 255 + .055) / 1.055) ** 2.4 for c in color)


def winterize(source, output, name, variant):
    model = json.loads((source / f'{name}.gltf').read_text())
    source_buffer, = model['buffers']
    original = (source / source_buffer['uri']).read_bytes()
    assert len(original) == source_buffer['byteLength']
    assert all((source / image['uri']).is_file() for image in model['images'])
    mesh, = model['meshes']
    primitive, = mesh['primitives']
    attrs = primitive['attributes']

    def read(key, vector):
        accessor = model['accessors'][attrs[key]]
        view = model['bufferViews'][accessor['bufferView']]
        assert accessor['componentType'] == 5126 and accessor['type'] == f'VEC{vector}'
        fmt = '<' + 'f' * vector
        start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        stride = view.get('byteStride', struct.calcsize(fmt))
        return [struct.unpack_from(fmt, original, start + i * stride) for i in range(accessor['count'])]

    colors = []
    for (x, y, z), (_, ny, _), (u, v) in zip(
        read('POSITION', 3), read('NORMAL', 3), read('TEXCOORD_0', 2), strict=True,
    ):
        # All four paving assets use the fourth swatch in the upper atlas row.
        assert .375 <= u < .5 and 0 <= v < .25
        shade = clamp(1 - (v - .12) / .075)
        wave = math.sin(5.8 * x + 3.8 * z + variant * 1.4) * math.cos(4.3 * z - 3.2 * x)
        stone = mix((66, 85, 104), (120, 144, 163), clamp(shade * .87 + wave * .13))
        edge = clamp((max(abs(x), abs(z)) - .36) / .53)
        frost = clamp(.65 * edge + .54 * wave - .18) * clamp((ny - .42) / .58) * clamp(y * 14)
        colors.append(linear(mix(stone, (216, 234, 245), frost)))

    offset = len(original) + (-len(original) % 4)
    color_data = b''.join(struct.pack('<3f', *color) for color in colors)
    new_view = len(model['bufferViews'])
    model['bufferViews'].append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(color_data), 'target': 34962})
    attrs.pop('TEXCOORD_0')
    attrs['COLOR_0'] = len(model['accessors'])
    model['accessors'].append({'bufferView': new_view, 'componentType': 5126, 'type': 'VEC3', 'count': len(colors)})
    model['materials'] = [{'name': 'Frosted slate', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .94}}]
    for key in ('images', 'textures', 'samplers'):
        model.pop(key, None)
    model['asset']['generator'] = 'KayKit Halloween Bits 1.0 / winterize-road.py'
    model['asset']['copyright'] = 'Kay Lousberg (CC0 1.0)'
    buf = original.ljust(offset, b'\0') + color_data
    model['buffers'] = [{'uri': f'{name}.bin', 'byteLength': len(buf)}]
    (output / f'{name}.bin').write_bytes(buf)
    (output / f'{name}.gltf').write_text(json.dumps(model, indent=2) + '\n')
    print(f'{name}: {len(colors)} winter-colored vertices, {len(buf)} bytes')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Original KayKit Halloween Bits Assets/gltf directory')
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[2] / 'public/gesture-balance-game/road')
    args = parser.parse_args()
    source, output = args.source.resolve(), args.output.resolve()
    pack = source.parent.parent
    if pack in (output, *output.parents):
        parser.error('Output must be outside the source pack')
    output.mkdir(parents=True, exist_ok=True)
    for variant, name in enumerate(MODELS):
        winterize(source, output, name, variant)
    shutil.copyfile(pack / 'License.txt', output / 'KayKit-License.txt')


if __name__ == '__main__':
    main()
