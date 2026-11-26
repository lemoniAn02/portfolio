import * as THREE from 'three';

const SECTIONS = [
  // z, half-width, half-height, vertical center
  [-8.1, 0.25, 0.19, -0.11],
  [-6.5, 0.55, 0.42, -0.08],
  [-4.5, 1.14, 0.89, 0],
  [-2.2, 1.82, 1.53, 0.24],
  [0.2, 2.28, 1.82, 0.23],
  [2.7, 2.23, 1.59, 0.08],
  [4.9, 1.87, 1.17, 0.09],
  [6.4, 1.16, 0.61, 0.04],
  [7.05, 0.38, 0.23, 0.01],
  [7.22, 0.025, 0.035, 0],
];

export function createWhale() {
  const body = new THREE.Group();
  const slate = new THREE.Color(0x193443);
  const flank = new THREE.Color(0x3c6475);
  const belly = new THREE.Color(0x678692);
  const color = new THREE.Color();
  const vertices = [],
    colors = [],
    indices = [];
  const sides = 12;
  for (const [index, [z, width, height, center]] of SECTIONS.entries()) {
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * 2 * Math.PI;
      const vertical = Math.sin(angle);
      vertices.push(Math.cos(angle) * width, center + vertical * height, z);
      color.copy(vertical < -0.28 ? belly : flank);
      if (vertical >= -0.28) color.lerp(slate, Math.max(0, vertical) * 0.89);
      color.multiplyScalar((i + index) % 3 === 0 ? 0.92 : 1);
      colors.push(color.r, color.g, color.b);
      if (index === SECTIONS.length - 1) continue;
      const a = index * sides + i;
      const b = index * sides + ((i + 1) % sides);
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  body.add(
    new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.88,
        emissive: 0x163241,
        emissiveIntensity: 0.3,
      }),
    ),
  );

  const finMaterial = new THREE.MeshStandardMaterial({
    color: 0x2c4f62,
    flatShading: true,
    roughness: 0.9,
    emissive: 0x163241,
    emissiveIntensity: 0.22,
  });
  function fin(points) {
    const outline = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
    const geometry = new THREE.ExtrudeGeometry(outline, { depth: 0.16, bevelEnabled: false });
    geometry.rotateX(Math.PI / 2);
    geometry.translate(0, 0.08, 0);
    return new THREE.Mesh(geometry, finMaterial);
  }

  const tail = fin([
    [0, 0.6],
    [2.45, -0.2],
    [4.45, -1.55],
    [3.22, -2.27],
    [1.41, -2.3],
    [0, -1.64],
    [-1.41, -2.3],
    [-3.22, -2.27],
    [-4.45, -1.55],
    [-2.45, -0.2],
  ]);
  tail.position.set(0, -0.1, -7.65);
  body.add(tail);

  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.24, 5), finMaterial);
  dorsal.position.set(0, 1.69, -2.25);
  dorsal.scale.x = 0.42;
  dorsal.rotation.x = -0.51;
  body.add(dorsal);

  const flippers = [-1, 1].map((side) => {
    const flap = fin([
      [0, 0.65],
      [1.36, 0.06],
      [3.07, -1.34],
      [4.07, -2.44],
      [2.88, -2.18],
      [0, -0.82],
    ]);
    flap.position.set(side * 1.56, -0.58, 1.65);
    flap.scale.x = side;
    body.add(flap);
    return flap;
  });
  const eyeGeometry = new THREE.SphereGeometry(0.095, 8, 5);
  const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x0c2027 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    eye.position.set(side * 1.91, 0.19, 4.64);
    body.add(eye);
  }

  return {
    body,
    animate(time) {
      tail.rotation.x = Math.sin(time * 1.25) * 0.2;
      flippers[0].rotation.z = 0.13 - Math.sin(time * 0.78) * 0.07;
      flippers[1].rotation.z = -flippers[0].rotation.z;
      body.rotation.x = Math.cos(time * 0.78) * 0.025;
      body.rotation.z = Math.sin(time * 0.8) * 0.035;
    },
  };
}
