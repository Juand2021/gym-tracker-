import type * as THREE from "three";
import { box, buildBarbell } from "./bench-press";
import { buildDumbbell } from "./incline-press";
import {
  buildFist,
  buildMannequin,
  makeMaterials,
  orientFist,
  solveArmIK,
  type ArmRig,
} from "./mannequin";
import type { ExerciseScene } from "./pushdown";
import { createStage, disposeScene, orbitCamera, repCycle, type CameraOrbit } from "./stage";

type T = typeof THREE;

export type ShoulderPressKind = "dumbbell" | "smith";

/** Respaldo casi vertical (80° respecto al piso). */
const BODY_TILT = (-10 * Math.PI) / 180;
// Posición del maniquí: la cadera queda sobre el asiento, en z = 0
const ROOT_POS: [number, number, number] = [0, -0.316, 0.16];
const BACK_Z = -0.135; // espalda del maniquí (en su propio espacio)
// La barra guiada baja por delante de la cara
const SMITH_Z = 0.1;

const ORBIT: CameraOrbit = {
  angle: 0.62,
  sweep: 0.26,
  radius: 4.5,
  height: 1.9,
  target: [0, 1.02, 0.05],
};

/** Press militar sentado: de la altura de los hombros a brazos estirados sobre la cabeza. */
export function buildShoulderPressScene(three: T, kind: ShoulderPressKind): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const pad = new three.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.7 });
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });
  const rubber = new three.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6 });

  // ── Banco: el respaldo comparte la inclinación del cuerpo ─
  const back = new three.Group();
  back.rotation.x = BODY_TILT;
  back.position.set(...ROOT_POS);
  scene.add(back);
  back.add(box(three, pad, [0.3, 0.64, 0.07], [0, 1.2, BACK_Z - 0.035]));
  back.add(box(three, accent, [0.302, 0.642, 0.012], [0, 1.2, BACK_Z - 0.075]));
  back.add(box(three, frame, [0.06, 0.6, 0.05], [0, 1.12, BACK_Z - 0.105]));
  scene.add(box(three, pad, [0.32, 0.07, 0.4], [0, 0.455, 0.09]));
  scene.add(box(three, frame, [0.06, 0.42, 0.06], [0, 0.21, 0.09]));
  scene.add(box(three, frame, [0.06, 0.5, 0.06], [0, 0.25, -0.24]));
  scene.add(box(three, frame, [0.08, 0.05, 0.8], [0, 0.025, -0.06]));
  scene.add(box(three, frame, [0.42, 0.05, 0.07], [0, 0.025, -0.44]));
  scene.add(box(three, frame, [0.42, 0.05, 0.07], [0, 0.025, 0.3]));

  // ── Maniquí sentado, con los pies apoyados en el piso ─────
  const man = buildMannequin(three);
  scene.add(man.root);
  man.root.rotation.x = BODY_TILT;
  man.root.position.set(...ROOT_POS);
  for (const leg of [man.legs.left, man.legs.right]) {
    leg.hip.rotation.set(-1.31, 0, leg.side * 0.16);
    leg.knee.rotation.set(1.42, 0, 0);
  }
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, -rig.side as 1 | -1);
    rig.grip.add(f);
    return f;
  });

  scene.updateMatrixWorld(true);
  const shoulderY = man.arms.right.shoulder.getWorldPosition(new three.Vector3()).y;

  // ── Mancuernas o máquina Smith ────────────────────────────
  let bar: THREE.Group | null = null;
  const sliders: THREE.Mesh[] = [];
  const dumbbells: THREE.Group[] = [];
  if (kind === "dumbbell") {
    for (let i = 0; i < arms.length; i++) {
      const d = buildDumbbell(three, steel, rubber, accent);
      scene.add(d);
      dumbbells.push(d);
    }
  } else {
    bar = buildBarbell(three, steel, dark);
    scene.add(bar);
    for (const s of [-1, 1]) {
      scene.add(box(three, frame, [0.08, 2.1, 0.08], [s * 0.66, 1.05, SMITH_Z - 0.1]));
      scene.add(box(three, frame, [0.08, 0.06, 0.9], [s * 0.66, 0.03, SMITH_Z - 0.1]));
      const rail = new three.Mesh(new three.CylinderGeometry(0.012, 0.012, 2.05, 10), steel);
      rail.position.set(s * 0.6, 1.025, SMITH_Z);
      scene.add(rail);
      const slider = box(three, accent, [0.06, 0.09, 0.06], [s * 0.6, 1, SMITH_Z]);
      scene.add(slider);
      sliders.push(slider);
    }
    scene.add(box(three, frame, [1.4, 0.08, 0.08], [0, 2.1, SMITH_Z - 0.1]));
  }

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const barAxis = new three.Vector3(1, 0, 0);
  const left = new three.Vector3();
  const right = new three.Vector3();
  const yBottom = shoulderY + 0.1;
  const yTop = shoulderY + 0.57;

  function update(t: number) {
    // 0 = brazos estirados arriba, 1 = manos a la altura de los hombros
    const down = repCycle(t, 3.2, [0.42, 0.08, 0.3, 0.2]);
    const y = yTop + (yBottom - yTop) * down;
    // Las mancuernas se acercan arriba; en la barra el agarre es fijo
    const x = kind === "dumbbell" ? 0.2 + 0.22 * down : 0.36;
    const z = kind === "dumbbell" ? -0.07 + 0.06 * down : SMITH_Z;
    scene.updateMatrixWorld(true);
    for (const rig of arms) {
      target.set(rig.side * x, y, z);
      pole.set(rig.side, -0.8, 0.35);
      solveArmIK(three, rig, target, pole);
    }
    scene.updateMatrixWorld(true);
    arms.forEach((rig, i) => orientFist(three, fists[i], rig, barAxis));
    if (bar) {
      arms[0].grip.getWorldPosition(left);
      arms[1].grip.getWorldPosition(right);
      bar.position.addVectors(left, right).multiplyScalar(0.5);
      for (const sl of sliders) sl.position.y = bar.position.y;
    }
    dumbbells.forEach((d, i) => arms[i].grip.getWorldPosition(d.position));
    orbitCamera(three, camera, t, ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
