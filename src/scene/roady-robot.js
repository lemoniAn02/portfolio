// Roady, the patrol robot from the ROADY project: white two-tier body, dark band with LED ring eyes and a smile,
// lidar puck, jointed arm with the webcam, blue rims. It rolls back and forth along the tactile paving.
import * as THREE from 'three';
import { canvasTexture } from './props.js';

const PATROL = { from: -0.006, length: 0.03, side: 1, distance: 1.9 }; // along the paving, around the stop
const HOT_HEIGHT = 3.6; // the hotspot rides above the robot

export function createRoadyRobot(scene, { t0, stationPos, logoMat, anchor }) {
  const robot = new THREE.Group();
  robot.scale.setScalar(1.6);
  scene.add(robot);
  const part = (g, m, x, y, z) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    robot.add(o);
    return o;
  };
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f1ec, emissive: 0x50525c, roughness: 0.7 }),
    black = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.6 }),
    blueRim = new THREE.MeshStandardMaterial({
      color: 0x2a6cff,
      roughness: 0.4,
      emissive: 0x1030a0,
      emissiveIntensity: 0.6,
    });
  part(new THREE.BoxGeometry(1.0, 0.27, 1.2), white, 0, 0.385, 0);
  part(new THREE.BoxGeometry(1.0, 0.28, 1.2), black, 0, 0.66, 0);
  part(new THREE.BoxGeometry(1.08, 0.12, 1.28), white, 0, 0.86, 0);
  // the face from the 2D Roady drawing: two blue dotted LED rings on the dark band and a small white smile between them
  const faceTex = (draw) =>
    canvasTexture(128, 128, (x) => {
      x.fillStyle = x.strokeStyle = '#ffffff';
      draw(x);
    });
  const faceMat = (map, r, g, b) =>
    new THREE.MeshBasicMaterial({ map, color: new THREE.Color(r, g, b), transparent: true, depthWrite: false });
  const ringMat = faceMat(
    faceTex((x) => {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        x.beginPath();
        x.arc(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44, 9, 0, Math.PI * 2);
        x.fill();
      }
    }),
    0.3,
    0.85,
    2.3,
  );
  const eyeG = new THREE.PlaneGeometry(0.19, 0.19);
  const eyes = [-0.2, 0.2].map((x) => part(eyeG, ringMat, x, 0.665, 0.604));
  part(
    new THREE.PlaneGeometry(0.16, 0.16),
    faceMat(
      faceTex((x) => {
        x.lineWidth = 13;
        x.lineCap = 'round';
        x.beginPath();
        x.arc(64, 30, 46, Math.PI * 0.2, Math.PI * 0.8);
        x.stroke();
      }),
      1.25,
      1.27,
      1.32,
    ),
    0,
    0.64,
    0.604,
  );
  // the camera lens at one end of the band
  part(
    new THREE.CircleGeometry(0.038, 20),
    new THREE.MeshStandardMaterial({ color: 0x3a3d48, roughness: 0.35 }),
    0.41,
    0.66,
    0.603,
  );
  part(new THREE.CircleGeometry(0.02, 16), new THREE.MeshBasicMaterial({ color: 0x05060a }), 0.41, 0.66, 0.605);
  // lidar puck
  part(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 16), black, 0.15, 0.97, -0.1);
  part(
    new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16),
    new THREE.MeshStandardMaterial({ color: 0x333640 }),
    0.15,
    1.03,
    -0.1,
  );
  // jointed arm with the webcam on top
  for (let i = 0; i < 6; i++)
    part(new THREE.CylinderGeometry(0.045, 0.045, 0.17, 8), white, -0.2, 1.0 + i * 0.17, 0.05);
  part(new THREE.BoxGeometry(0.18, 0.1, 0.06), black, -0.2, 2.08, 0.08);
  part(
    new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8),
    new THREE.MeshStandardMaterial({ color: 0x111111 }),
    -0.2,
    2.08,
    0.12,
  ).rotation.x = Math.PI / 2;
  // the wordmark on both sides and across the front, as in the drawing
  part(new THREE.PlaneGeometry(0.5, 0.2), logoMat, -0.505, 0.42, 0).rotation.y = -Math.PI / 2;
  part(new THREE.PlaneGeometry(0.5, 0.2), logoMat, 0.505, 0.42, 0).rotation.y = Math.PI / 2;
  part(new THREE.PlaneGeometry(0.5, 0.2), logoMat, 0, 0.385, 0.602);
  const tyre = new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14);
  tyre.rotateZ(Math.PI / 2);
  const rimG = new THREE.CylinderGeometry(0.13, 0.13, 0.13, 10);
  rimG.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const [x, z] of [
    [-0.5, 0.42],
    [0.5, 0.42],
    [-0.5, -0.42],
    [0.5, -0.42],
  ]) {
    const w = part(tyre, black, x, 0.2, z);
    w.add(new THREE.Mesh(rimG, blueRim));
    wheels.push(w);
  }

  function update(time, dt) {
    const k = Math.sin(time * 0.2) * 0.5 + 0.5,
      c = Math.cos(time * 0.2),
      fwd = c > 0;
    const p = stationPos(t0 + PATROL.from + PATROL.length * k, PATROL.side, PATROL.distance);
    robot.position.set(p.x, p.y + 0.02, p.z);
    robot.rotation.y = p.yaw + (fwd ? 0 : Math.PI);
    for (const w of wheels) w.rotation.x += Math.abs(c) * dt * 6;
    const blink = time % 4.6 < 0.14 || (time + 0.3) % 11 < 0.14 ? 0.12 : 1; // a quick blink now and then
    for (const eye of eyes) eye.scale.y = blink;
    anchor.pos.set(p.x, p.y + HOT_HEIGHT, p.z);
  }

  return { update };
}
