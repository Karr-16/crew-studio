// Sample island (house baseline). Files starting with _ are examples, not in the final world.
export default {
  name: 'Sample Rock',
  author: 'house',
  color: '#c9b38a',
  blurb: 'A plain sandy rock with one palm, to show the interface.',
  build({ THREE, rng, R, H }) {
    const group = new THREE.Group();
    const sand = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.7, 8, 24), new THREE.MeshStandardMaterial({ color: 0xe8d29c, flatShading: true }));
    sand.position.y = 0; group.add(sand);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.2, 18, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a45 }));
    trunk.position.y = 13; group.add(trunk);
    const leaves = new THREE.Mesh(new THREE.ConeGeometry(9, 5, 7), new THREE.MeshStandardMaterial({ color: 0x3f9a4a, flatShading: true }));
    leaves.position.y = 23; group.add(leaves);
    const lamp = new THREE.PointLight(0xffb060, 0, 60); lamp.position.set(0, 8, 0); group.add(lamp);
    return {
      group,
      update(t, dt, env) {
        leaves.rotation.y = Math.sin(t * 0.8) * 0.1;
        lamp.intensity = env.night * 400;
      },
    };
  },
};
