import * as THREE from './three.js';

const geometry = {
  box: () => new THREE.BoxGeometry(1.5,1.5,1.5),
  cylinder: () => new THREE.CylinderGeometry(.8,.8,1.8,64),
  sphere: () => new THREE.SphereGeometry(1,64,32),
  torus: () => new THREE.TorusGeometry(.83,.28,32,96)
};

async function imported(text, material, id) {
  const { OBJLoader } = await import('./OBJLoader.js');
  const group = new OBJLoader().parse(text);
  const faces = new THREE.Group();
  for (const item of [...group.children]) {
    for (const old of [item.material].flat()) old.dispose();
    if (!item.isMesh) {
      item.geometry.dispose();
      continue;
    }
    item.material = material;
    faces.add(item);
  }
  const bounds = new THREE.Box3().setFromObject(faces);
  const span = Math.max(...bounds.getSize(new THREE.Vector3()).toArray());
  if (!Number.isFinite(span) || span <= 0) throw new Error(id + '.file needs valid OBJ faces');
  faces.scale.setScalar(2/span);
  bounds.getCenter(faces.position).multiplyScalar(-2/span);
  return faces;
}

export async function meshLayer(op, ops, settings) {
  const light = ops.get(op.light)?.props ?? { color: '#fff4eb', intensity: 3, fill: 1.25, x: 3, y: 5, z: 4 };
  const camera = ops.get(op.camera)?.props ?? { fov: 42, x: 0, y: 1.45, z: 5 };
  const surface = ops.get(op.material);
  const material = new THREE.MeshStandardMaterial({
    ...(surface?.props ?? { color: '#ff6517', roughness: .6 }), side: THREE.DoubleSide
  });
  const scene = new THREE.Scene();
  const view = new THREE.PerspectiveCamera(camera.fov,settings.width/settings.height,.01,1000);
  view.position.set(camera.x,camera.y,camera.z);
  view.lookAt(0,0,0);
  const key = new THREE.DirectionalLight(light.color,light.intensity);
  key.position.set(light.x,light.y,light.z);
  const pivot = new THREE.Group();
  if (op.implementation === 'obj') {
    let text = op.modelText;
    if (text === undefined) {
      const response = await fetch(op.asset);
      if (!response.ok) throw new Error(op.id + '.file could not load ' + op.props.file);
      text = await response.text();
    }
    pivot.add(await imported(text,material,op.id));
  } else {
    pivot.add(new THREE.Mesh(geometry[op.props.geometry](),material));
  }
  scene.add(pivot,key,new THREE.HemisphereLight(0xf1f6ff,0x82718a,light.fill));
  return {
    scene, view,
    update(p, texture) {
      scene.background = texture(op.background);
      material.map = texture(surface?.texture);
      pivot.position.set(p.x,p.y,p.z);
      pivot.scale.setScalar(p.scale);
      pivot.rotation.set(THREE.MathUtils.degToRad(p.pitch),THREE.MathUtils.degToRad(p.rotation),0,'YXZ');
    },
    dispose() {
      pivot.traverse(item => item.geometry?.dispose());
      material.dispose();
    }
  };
}
