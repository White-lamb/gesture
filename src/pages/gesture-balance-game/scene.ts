import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { publicAsset } from '../../app/publicAssets';
import { createWinterForest, snowGroundY } from './winterForest';
import { createWinterRoad } from './winterRoad';
import { AIR_WALL_BOTTOM, AIR_WALL_HEIGHT, getPlayerPose, LANE_WIDTH, WALL_HEIGHT, type Game, type Item } from './rules';


export const characters = ['snowman_A', 'snowman_B', 'gingerbread_man'] as const;
export type Character = typeof characters[number];

const material = (color: number) => new THREE.MeshStandardMaterial({ color });
function mesh(geometry: THREE.BufferGeometry, color: number, x=0,y=0,z=0) {
  const obj = new THREE.Mesh(geometry, material(color)); obj.position.set(x,y,z); return obj;
}
function procedural(kind: string) {
  const group = new THREE.Group();
  if (kind === 'wall' || kind === 'air-wall') {
    const air = kind === 'air-wall';
    const height = air ? AIR_WALL_HEIGHT : WALL_HEIGHT;
    const cap = .12;
    group.add(mesh(new THREE.BoxGeometry(LANE_WIDTH, height - cap, .45), air ? 0x4076ac : 0xb66b37, 0, (height - cap) / 2));
    group.add(mesh(new THREE.BoxGeometry(LANE_WIDTH, cap, .48), air ? 0xabedff : 0xfff3e5, 0, height - cap / 2));
    for (let i = -1; i <= 1; i++) {
      group.add(mesh(new THREE.SphereGeometry(.06, 8, 8), air ? 0xabedff : 0xe45b58, i * .22, height * .5, .23));
    }
  } else if (kind === 'peppermint') {
    const disc = mesh(new THREE.CylinderGeometry(.31,.31,.11,32),0xfff5e7,0,.34); disc.rotation.x=Math.PI/2; group.add(disc);
    for(let i=0;i<6;i++) { const wedge=mesh(new THREE.CircleGeometry(.29,8,i*Math.PI/3,.35),0xd82e48,0,.34,.06); group.add(wedge); }
  } else group.add(mesh(new THREE.SphereGeometry(.36,16,12),kind.startsWith('snow')?0xf8f9ff:0xd79551,0,.36));
  return group;
}
export function createScene(host: HTMLElement) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9bc4de); scene.fog = new THREE.FogExp2(0xb8d7e7,.018);
  const camera = new THREE.PerspectiveCamera(54,1,.1,160);
  const renderer = new THREE.WebGLRenderer({antialias:true}); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); host.appendChild(renderer.domElement);
  renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping;
  scene.add(new THREE.HemisphereLight(0xeaf8ff,0x738ca0,2.4)); const sun=new THREE.DirectionalLight(0xffe7c6,2.2); sun.position.set(-8,16,5); scene.add(sun);
  const ground=mesh(new THREE.BoxGeometry(110,.4,210),0xe2f1fc,0,snowGroundY-.2,-65); scene.add(ground);
  const wire=mesh(new THREE.CylinderGeometry(.065,.065,130,10),0x574d55,0,-.07,-48); wire.rotation.x=Math.PI/2; scene.add(wire);
  const wirePost=mesh(new THREE.CylinderGeometry(.18,.24,3.8),0x9d6445,0,-1.95,0);
  const player=new THREE.Group(); scene.add(player);
  const cache = new Map<Character, THREE.Group>();
  const loader = new GLTFLoader();
  let disposed = false;
  let selected: Character = characters[0];
  const forest=createWinterForest(loader,wirePost,()=>disposed); scene.add(forest.root);
  const road = createWinterRoad(loader, () => disposed); scene.add(road.root);
  const objects = new Map<number, { group: THREE.Group; item: Item }>();
  const itemModels = { wall: procedural('wall'), 'air-wall': procedural('air-wall'), peppermint: procedural('peppermint') };
  function model(kind:Character) { return cache.get(kind)?.clone(true) ?? procedural(kind); }
  function select(kind:Character) { selected=kind; player.clear(); player.add(model(kind)); }
  select(selected);
  for(const kind of characters) {

    loader.load(publicAsset(`gesture-balance-game/models/${kind}.gltf`), gltf=>{
      if(disposed) return;
      const oriented = new THREE.Group();
      // The gingerbread asset is authored flat. Stand it up before turning it toward the course.
      oriented.rotation.set(kind === 'gingerbread_man' ? Math.PI / 2 : 0, Math.PI, 0, 'YXZ');
      oriented.add(gltf.scene);

      const box = new THREE.Box3().setFromObject(oriented);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const scale = 1.75 / Math.max(size.x, size.y, size.z);
      oriented.scale.setScalar(scale);
      oriented.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      const group = new THREE.Group();
      group.add(oriented);
      cache.set(kind, group);
      if(kind===selected) select(selected);
    },undefined,()=>{});
  }
  const snowGeometry=new THREE.BufferGeometry(); const snow=new Float32Array(450*3); for(let i=0;i<snow.length;i+=3){snow[i]=(Math.random()-.5)*32;snow[i+1]=Math.random()*14-3;snow[i+2]=-Math.random()*65+5;} snowGeometry.setAttribute('position',new THREE.BufferAttribute(snow,3)); const flakes=new THREE.Points(snowGeometry,new THREE.PointsMaterial({color:0xffffff,size:.09,transparent:true,opacity:.8})); scene.add(flakes);
  function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  function render(g:Game){
    const pose = getPlayerPose(g);
    player.position.set(pose.x, pose.y, 0);
    player.rotation.z = pose.roll;
    camera.position.set(g.lean*.25,3.5,6.6);camera.lookAt(0,.7,-8);
    forest.follow(g.distance);
    road.follow(g.distance);
    const liveItems = new Set(g.items);
    for (const [id, { group, item }] of objects) {
      if (liveItems.has(item)) continue;
      scene.remove(group);
      objects.delete(id);
    }
    for (const item of g.items) {
      let value = objects.get(item.id);
      if (!value) {
        const group = new THREE.Group();
        for (const lane of item.reward ? [item.lane] : item.lanes) {
          const segment = itemModels[item.kind].clone(true);
          segment.position.x = lane * LANE_WIDTH;
          group.add(segment);
        }
        scene.add(group);
        value = { group, item };
        objects.set(item.id, value);
      }
      const { group } = value;
      group.position.set(0, item.reward ? item.height : item.kind === 'air-wall' ? AIR_WALL_BOTTOM : 0, g.distance - item.distance);
      if (item.reward) {
        // Spin the candy around its own center, not around the wire.
        group.children[0].rotation.y = g.distance * .35;
      }
    }
    flakes.position.y=-(g.distance*.16%2);renderer.render(scene,camera);
  }
  function dispose() {
    disposed = true;
    observer.disconnect();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const collectResources = (root: THREE.Object3D) => root.traverse(object => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
      geometries.add(object.geometry);
      for (const mat of Array.isArray(object.material) ? object.material : [object.material]) materials.add(mat);
    });
    collectResources(scene);
    cache.forEach(collectResources);
    Object.values(itemModels).forEach(collectResources);
    for (const template of road.templates) if (template) collectResources(template);
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());

    renderer.dispose();
    renderer.domElement.remove();
  }
  return {select,render,dispose};
}
