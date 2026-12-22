import type * as THREE from "three";
import { box } from "./bench-press";
import {
  buildFist,
  buildMannequin,
  makeMaterials,
  orientFist,
  solveArmIK,
  type ArmRig,
} from "./mannequin";
import type { ExerciseScene } from "./pushdown";
import {
  createStage,
  disposeScene,
  orbitCamera,
  placeBetween,
  repCycle,
  type CameraOrbit,
} from "./stage";

type T = typeof THREE;

// ── Fondos en barras paralelas ────────────────────────────────
const BAR_Y = 1.35;
const BAR_X = 0.29;

const DIPS_ORBIT: CameraOrbit = {
  angle: 0.85,
  sweep: 0.26,
  radius: 4.4,
  height: 1.85,
  target: [0, 1.3, 0],
};

export function buildDipsScene(three: T): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, accent } = createStage(three, scene);
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });

  // Paralelas: dos barras a lo largo de Z sostenidas por postes
  for (const s of [-1, 1]) {
    const bar = new three.Mesh(new three.CylinderGeometry(0.022, 0.022, 1.1, 20), steel);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(s * BAR_X, BAR_Y, 0);
    scene.add(bar);
    for (const z of [-0.5, 0.5]) {
      scene.add(box(three, frame, [0.06, BAR_Y, 0.06], [s * BAR_X, BAR_Y / 2, z]));
    }
    scene.add(box(three, frame, [0.08, 0.05, 1.2], [s * BAR_X, 0.025, 0]));
    scene.add(box(three, accent, [0.065, 0.04, 0.065], [s * BAR_X, BAR_Y - 0.04, 0.5]));
  }

  const man = buildMannequin(three);
  scene.add(man.root);
  man.spine.rotation.x = 0.18; // tronco inclinado al frente: más trabajo de pecho
  // Rodillas dobladas y pies cruzados detrás
  man.legs.left.hip.rotation.set(-0.15, 0, 0.03);
  man.legs.left.knee.rotation.set(1.25, 0, 0);
  man.legs.right.hip.rotation.set(-0.1, 0, -0.03);
  man.legs.right.knee.rotation.set(1.35, 0, 0);

  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, 1);
    rig.grip.add(f);
    return f;
  });

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const barAxis = new three.Vector3(0, 0, 1);

  function update(t: number) {
    // 0 = arriba con brazos extendidos, 1 = abajo con codos a 90°
    const down = repCycle(t, 3, [0.42, 0.08, 0.32, 0.18]);
    man.root.position.set(0, 0.5 - 0.46 * down, -0.04 - 0.06 * down);
    scene.updateMatrixWorld(true);
    arms.forEach((rig, i) => {
      target.set(rig.side * BAR_X, BAR_Y + 0.03, 0.02);
      pole.set(rig.side * 0.25, 0, -1);
      solveArmIK(three, rig, target, pole);
      rig.shoulder.updateMatrixWorld(true);
      orientFist(three, fists[i], rig, barAxis);
    });
    orbitCamera(three, camera, t, DIPS_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}

// ── Press francés con barra Z, acostado en banco plano ───────
const BENCH_TOP = 0.44;

const SKULL_ORBIT: CameraOrbit = {
  angle: 1.05,
  sweep: 0.24,
  radius: 4.2,
  height: 2.0,
  target: [0, 0.72, 0.15],
};

/** Barra Z: el mango tiene dos quiebres simétricos donde se apoyan las manos. */
export function buildEzBar(three: T, steel: THREE.Material, dark: THREE.Material) {
  const g = new three.Group();
  const pts: [number, number][] = [
    [-0.62, 0],
    [-0.24, 0],
    [-0.19, 0.05],
    [-0.13, 0],
    [-0.08, 0.05],
    [0.08, 0.05],
    [0.13, 0],
    [0.19, 0.05],
    [0.24, 0],
    [0.62, 0],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new three.Vector3(pts[i][0], 0, pts[i][1]);
    const b = new three.Vector3(pts[i + 1][0], 0, pts[i + 1][1]);
    const thick = Math.abs(pts[i][0]) > 0.3 || Math.abs(pts[i + 1][0]) > 0.3 ? 0.022 : 0.0135;
    const seg = new three.Mesh(new three.CylinderGeometry(thick, thick, 1, 16), steel);
    placeBetween(three, seg, a, b);
    g.add(seg);
    const joint = new three.Mesh(new three.SphereGeometry(thick, 12, 10), steel);
    joint.position.copy(b);
    g.add(joint);
  }
  const plateMat = new three.MeshStandardMaterial({ color: 0x15161a, roughness: 0.55 });
  for (const s of [-1, 1]) {
    for (const [x, r] of [
      [0.42, 0.115],
      [0.46, 0.085],
    ] as const) {
      const plate = new three.Mesh(new three.CylinderGeometry(r, r, 0.035, 40), plateMat);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = s * x;
      g.add(plate);
    }
    const collar = new three.Mesh(new three.CylinderGeometry(0.032, 0.032, 0.03, 16), dark);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = s * 0.49;
    g.add(collar);
  }
  return g;
}

export function buildSkullCrusherScene(three: T): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const pad = new three.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.7 });
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });

  scene.add(box(three, pad, [0.3, 0.07, 1.18], [0, BENCH_TOP - 0.035, 0]));
  scene.add(box(three, accent, [0.302, 0.012, 1.182], [0, BENCH_TOP - 0.075, 0]));
  for (const z of [-0.45, 0.45]) {
    scene.add(box(three, frame, [0.06, BENCH_TOP - 0.08, 0.06], [0, (BENCH_TOP - 0.08) / 2, z]));
    scene.add(box(three, frame, [0.42, 0.04, 0.07], [0, 0.02, z]));
  }

  const man = buildMannequin(three);
  scene.add(man.root);
  man.root.rotation.x = -Math.PI / 2;
  man.root.position.set(0, BENCH_TOP + 0.125, 1.35);
  for (const leg of [man.legs.left, man.legs.right]) {
    leg.hip.rotation.set(0.15, 0, leg.side * 0.16);
    leg.knee.rotation.set(Math.PI / 2 - 0.15, 0, 0);
  }
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, -rig.side as 1 | -1);
    rig.grip.add(f);
    return f;
  });

  const bar = buildEzBar(three, steel, dark);
  scene.add(bar);

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const barAxis = new three.Vector3(1, 0, 0);
  const tmp = new three.Vector3();
  const tmp2 = new three.Vector3();
  const GRIP = 0.16;

  function update(t: number) {
    scene.updateMatrixWorld(true);
    // 0 = brazos extendidos sobre los hombros, 1 = barra junto a la frente.
    // Los codos se quedan apuntando al techo: solo se mueve el antebrazo.
    const down = repCycle(t, 3, [0.4, 0.1, 0.32, 0.18]);
    const a = down * 1.75; // ángulo del codo
    const elbowY = 0.565 + 0.3;
    const elbowZ = -0.16;
    const L2 = 0.335;
    const y = elbowY + L2 * Math.cos(a);
    const z = elbowZ - L2 * Math.sin(a);
    for (const rig of arms) {
      target.set(rig.side * GRIP, y, z);
      pole.set(rig.side * 0.15, 1, 0.5);
      solveArmIK(three, rig, target, pole);
    }
    scene.updateMatrixWorld(true);
    arms.forEach((rig, i) => orientFist(three, fists[i], rig, barAxis));
    arms[0].grip.getWorldPosition(tmp);
    arms[1].grip.getWorldPosition(tmp2);
    bar.position.addVectors(tmp, tmp2).multiplyScalar(0.5);
    bar.position.z -= 0.015;
    orbitCamera(three, camera, t, SKULL_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
