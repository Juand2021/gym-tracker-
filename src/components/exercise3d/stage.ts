/**
 * Escenario común de todas las animaciones: luces, plataforma, materiales del
 * gimnasio y el paneo lento de la cámara. Así todos los ejercicios se ven igual.
 */
import type * as THREE from "three";

type T = typeof THREE;

export function createStage(three: T, scene: THREE.Scene) {
  scene.add(new three.HemisphereLight(0xdfe6ff, 0x2a1a14, 0.45));
  const key = new three.DirectionalLight(0xfff1e0, 2.8);
  key.position.set(2.2, 3.2, 2.6);
  scene.add(key);
  const rim = new three.DirectionalLight(0xff7a45, 2.2);
  rim.position.set(-2.5, 2.2, -2.2);
  scene.add(rim);
  const fill = new three.DirectionalLight(0x9db4ff, 0.6);
  fill.position.set(-2, 1, 2);
  scene.add(fill);

  const gym = {
    steel: new three.MeshStandardMaterial({ color: 0xaeb4bd, metalness: 0.75, roughness: 0.32 }),
    dark: new three.MeshStandardMaterial({ color: 0x24262c, metalness: 0.4, roughness: 0.5 }),
    accent: new three.MeshStandardMaterial({ color: 0xff7a45, metalness: 0.1, roughness: 0.45 }),
  };

  // Plataforma redonda con borde naranja
  const floor = new three.Mesh(new three.CylinderGeometry(1.1, 1.1, 0.04, 64), gym.dark);
  floor.position.set(0, -0.02, 0.35);
  scene.add(floor);
  const ring = new three.Mesh(new three.TorusGeometry(1.1, 0.012, 8, 96), gym.accent);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.002, 0.35);
  scene.add(ring);

  return gym;
}

export type CameraOrbit = {
  /** Ángulo central (radianes, 0 = de frente) y amplitud del vaivén. */
  angle: number;
  sweep: number;
  radius: number;
  height: number;
  target: [number, number, number];
};

export const DEFAULT_ORBIT: CameraOrbit = {
  angle: 0.62,
  sweep: 0.22,
  radius: 2.95,
  height: 1.55,
  target: [0.02, 1.2, 0.22],
};

/** Paneo lento de la cámara alrededor del ejercicio. */
export function orbitCamera(
  three: T,
  camera: THREE.PerspectiveCamera,
  t: number,
  orbit: CameraOrbit = DEFAULT_ORBIT,
) {
  const a = orbit.angle + Math.sin(t * 0.35) * orbit.sweep;
  const [tx, ty, tz] = orbit.target;
  camera.position.set(tx + Math.sin(a) * orbit.radius, orbit.height, tz + Math.cos(a) * orbit.radius);
  camera.lookAt(new three.Vector3(tx, ty, tz));
}

function smooth(x: number) {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

/**
 * Ciclo de una repetición: 0 = posición inicial, 1 = final del recorrido.
 * `phases` son las fracciones del ciclo para ir, sostener, volver y pausar.
 */
export function repCycle(t: number, seconds: number, phases = [0.4, 0.1, 0.35, 0.15]) {
  const p = (t % seconds) / seconds;
  const [go, hold, back] = phases;
  if (p < go) return smooth(p / go);
  if (p < go + hold) return 1;
  if (p < go + hold + back) return 1 - smooth((p - go - hold) / back);
  return 0;
}

/** Coloca un cilindro de eje Y (altura `baseLen`) entre dos puntos. */
export function placeBetween(
  three: T,
  mesh: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  baseLen = 1,
) {
  const dir = new three.Vector3().subVectors(b, a);
  const len = dir.length();
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new three.Vector3(0, 1, 0), dir.normalize());
  mesh.scale.set(1, len / baseLen, 1);
}

export function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
}
