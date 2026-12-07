// A streak sprite that crosses the sky now and then.
import * as THREE from 'three';
import { rr } from '../lib/math.js';
import { canvasTexture } from './props.js';

export function createShootingStar(scene) {
  const map = canvasTexture(256, 32, (x) => {
    const g = x.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.8, 'rgba(255,255,255,.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 32);
    const v = x.createLinearGradient(0, 0, 0, 32);
    v.addColorStop(0, 'rgba(0,0,0,1)');
    v.addColorStop(0.5, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out';
    x.fillStyle = v;
    x.fillRect(0, 0, 256, 32);
  });
  const streak = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  streak.scale.set(46, 2.2, 1);
  scene.add(streak);

  let flight = -1,
    next = 5;
  const from = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    head = new THREE.Vector3(),
    tail = new THREE.Vector3();

  function update({ camera, time, dt, submerged }) {
    streak.visible = submerged < 0.3;
    if (flight < 0) {
      if (time > next) {
        flight = 0;
        const az = rr(0, 6.3),
          el = rr(0.3, 0.75);
        from
          .set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
          .multiplyScalar(720)
          .add(camera.position);
        dir.set(rr(-1, 1), rr(-0.6, -0.2), rr(-1, 1)).normalize().multiplyScalar(170);
      }
      return;
    }
    flight += dt / 1.1;
    if (flight >= 1) {
      flight = -1;
      next = time + rr(6, 14);
      streak.material.opacity = 0;
      return;
    }
    streak.position.copy(from).addScaledVector(dir, flight);
    streak.material.opacity = Math.sin(flight * Math.PI) * 0.9;
    // turn the streak along its screen-space direction
    head.copy(streak.position).project(camera);
    tail.copy(streak.position).addScaledVector(dir, 0.05).project(camera);
    streak.material.rotation = Math.atan2(tail.y - head.y, (tail.x - head.x) * camera.aspect) + Math.PI;
  }

  return { update };
}
