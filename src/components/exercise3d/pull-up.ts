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
import { createStage, disposeScene, orbitCamera, repCycle, type CameraOrbit } from "./stage";

type T = typeof THREE;

export type PullUpGrip = "prone" | "neutral";

/**
 * Dominadas en barra fija. Prono: manos sobre la barra, más abiertas que los
 * hombros y codos hacia los lados. Neutro: manijas paralelas con las palmas
 * enfrentadas y los codos hacia delante. Sube hasta pasar la barbilla.
 */
const BAR_Y = 2.3;
const POST_X = 0.78;
// Altura del maniquí (raíz): colgado con brazos casi estirados → barbilla sobre la barra.
const ROOT_BOTTOM = 0.28;
const ROOT_TOP = 0.77;

const ORBIT: CameraOrbit = {
  angle: 0.82,
  sweep: 0.26,
  radius: 5.3,
  height: 1.9,
  target: [0, 1.45, 0],
};

export function buildPullUpScene(three: T, grip: PullUpGrip): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);

  // ── Estructura ────────────────────────────────────────────
  // En neutro la barra principal queda atrás y las manijas salen hacia delante.
  const barZ = grip === "neutral" ? -0.3 : 0;
  // Postes detrás del atleta (no tapan la vista) y brazos hasta la barra.
  const POST_Z = -0.62;
  for (const s of [-1, 1]) {
    scene.add(box(three, dark, [0.09, BAR_Y + 0.12, 0.09], [s * POST_X, (BAR_Y + 0.12) / 2, POST_Z]));
    scene.add(box(three, accent, [0.095, 0.05, 0.095], [s * POST_X, BAR_Y + 0.15, POST_Z]));
    scene.add(box(three, dark, [0.12, 0.05, 0.6], [s * POST_X, 0.025, POST_Z + 0.1]));
    const reach = barZ - POST_Z + 0.05;
    scene.add(box(three, dark, [0.07, 0.07, reach], [s * POST_X, BAR_Y + 0.08, POST_Z + reach / 2]));
    scene.add(box(three, dark, [0.05, 0.1, 0.05], [s * POST_X, BAR_Y + 0.03, barZ]));
  }
  const bar = new three.Mesh(new three.CylinderGeometry(0.016, 0.016, POST_X * 2, 24), steel);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, BAR_Y, barZ);
  scene.add(bar);

  const HAND_X = grip === "neutral" ? 0.24 : 0.47;
  if (grip === "neutral") {
    for (const s of [-1, 1]) {
      const handle = new three.Mesh(new three.CylinderGeometry(0.016, 0.016, 0.44, 20), steel);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(s * HAND_X, BAR_Y, barZ + 0.22);
      scene.add(handle);
      const tip = new three.Mesh(new three.CylinderGeometry(0.02, 0.02, 0.025, 16), accent);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(s * HAND_X, BAR_Y, barZ + 0.45);
      scene.add(tip);
    }
  }

  // ── Cuerpo: rodillas dobladas, pies cruzados detrás ───────
  const man = buildMannequin(three);
  scene.add(man.root);
  man.legs.left.hip.rotation.set(-0.2, 0, 0.03);
  man.legs.left.knee.rotation.set(0.95, 0, 0);
  man.legs.right.hip.rotation.set(-0.14, 0, -0.06);
  man.legs.right.knee.rotation.set(1.05, 0, 0);

  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, grip === "prone" ? (-rig.side as 1 | -1) : 1);
    rig.grip.add(f);
    return f;
  });

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const axis = grip === "neutral" ? new three.Vector3(0, 0, 1) : new three.Vector3(1, 0, 0);

  function update(t: number) {
    // 0 = colgado, 1 = barbilla sobre la barra
    const up = repCycle(t, 3.2, [0.36, 0.1, 0.4, 0.14]);
    // El cuerpo se va un poco atrás al subir para que la cara pase la barra.
    man.root.position.set(0, ROOT_BOTTOM + (ROOT_TOP - ROOT_BOTTOM) * up, -0.04 - 0.16 * up);
    man.spine.rotation.x = -0.06 - 0.16 * up;
    scene.updateMatrixWorld(true);
    arms.forEach((rig, i) => {
      target.set(rig.side * HAND_X, BAR_Y + 0.01, 0);
      if (grip === "neutral") pole.set(rig.side * 0.35, -0.3, 1);
      else pole.set(rig.side, -0.35, 0.25);
      solveArmIK(three, rig, target, pole);
      rig.shoulder.updateMatrixWorld(true);
      orientFist(three, fists[i], rig, axis);
      rig.biceps.scale.x = 0.04 * (1 + 0.15 * up);
    });
    orbitCamera(three, camera, t, ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
