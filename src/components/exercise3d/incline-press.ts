import type * as THREE from "three";
import { box, buildBarbell } from "./bench-press";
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

export type InclinePressKind = "dumbbell" | "smith" | "free";

/** Inclinación del respaldo respecto al piso. */
const INCLINE_DEG = 35;
const BODY_TILT = -(Math.PI / 2 - (INCLINE_DEG * Math.PI) / 180);
// Posición del maniquí: la cadera queda sobre el asiento
const ROOT_POS: [number, number, number] = [0, 0.066, 1.01];
const BACK_Z = -0.135; // espalda del maniquí (en su propio espacio)

const ORBIT: CameraOrbit = {
  angle: 0.72,
  sweep: 0.24,
  radius: 4.0,
  height: 2.15,
  target: [0, 1.0, 0.0],
};

/** Mancuerna hexagonal: el mango va a lo largo del eje X. */
export function buildDumbbell(three: T, steel: THREE.Material, rubber: THREE.Material, accent: THREE.Material) {
  const g = new three.Group();
  const handle = new three.Mesh(new three.CylinderGeometry(0.016, 0.016, 0.2, 16), steel);
  handle.rotation.z = Math.PI / 2;
  g.add(handle);
  for (const s of [-1, 1]) {
    const head = new three.Mesh(new three.CylinderGeometry(0.075, 0.075, 0.075, 6), rubber);
    head.rotation.z = Math.PI / 2;
    head.position.x = s * 0.1;
    g.add(head);
    const cap = new three.Mesh(new three.CylinderGeometry(0.03, 0.03, 0.006, 20), accent);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = s * 0.139;
    g.add(cap);
    const collar = new three.Mesh(new three.CylinderGeometry(0.024, 0.024, 0.012, 16), steel);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = s * 0.057;
    g.add(collar);
  }
  return g;
}

export function buildInclinePressScene(three: T, kind: InclinePressKind): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const pad = new three.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.7 });
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });
  const rubber = new three.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6 });

  // ── Banco inclinado: respaldo a 35° y asiento ───────────
  // El respaldo vive en el mismo espacio inclinado que el cuerpo, pegado a la espalda.
  const back = new three.Group();
  back.rotation.x = BODY_TILT;
  back.position.set(...ROOT_POS);
  scene.add(back);
  back.add(box(three, pad, [0.3, 0.95, 0.07], [0, 1.32, BACK_Z - 0.035]));
  back.add(box(three, accent, [0.302, 0.952, 0.012], [0, 1.32, BACK_Z - 0.075]));
  back.add(box(three, frame, [0.06, 0.8, 0.05], [0, 1.3, BACK_Z - 0.11]));
  scene.add(box(three, pad, [0.32, 0.07, 0.36], [0, 0.455, 0.36]));
  scene.add(box(three, frame, [0.06, 0.42, 0.06], [0, 0.21, 0.36]));
  scene.add(box(three, frame, [0.06, 0.62, 0.06], [0, 0.31, -0.2]));
  scene.add(box(three, frame, [0.08, 0.05, 1.0], [0, 0.025, 0.08]));
  scene.add(box(three, frame, [0.42, 0.05, 0.07], [0, 0.025, -0.38]));
  scene.add(box(three, frame, [0.42, 0.05, 0.07], [0, 0.025, 0.55]));

  // ── Maniquí recostado en el banco ───────────────────────
  const man = buildMannequin(three);
  scene.add(man.root);
  man.root.rotation.x = BODY_TILT;
  man.root.position.set(...ROOT_POS);
  for (const leg of [man.legs.left, man.legs.right]) {
    // Muslos casi horizontales hacia delante y pies apoyados en el piso
    leg.hip.rotation.set(-0.52, 0, leg.side * 0.16);
    leg.knee.rotation.set(1.42, 0, 0);
  }
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, -rig.side as 1 | -1);
    rig.grip.add(f);
    return f;
  });

  // Hombros en el mundo (para trazar el recorrido de las manos)
  scene.updateMatrixWorld(true);
  const shoulderY = man.arms.right.shoulder.getWorldPosition(new three.Vector3()).y;

  let bar: THREE.Group | null = null;
  const sliders: THREE.Mesh[] = [];
  const dumbbells: THREE.Group[] = [];
  const PATH_Z = kind === "smith" ? -0.07 : 0;

  if (kind === "dumbbell") {
    for (let i = 0; i < 2; i++) {
      const d = buildDumbbell(three, steel, rubber, accent);
      scene.add(d);
      dumbbells.push(d);
    }
  } else {
    bar = buildBarbell(three, steel, dark);
    scene.add(bar);
    if (kind === "free") {
      // Soportes con ganchos detrás de la cabeza, a la altura de los brazos extendidos
      for (const s of [-1, 1]) {
        scene.add(box(three, frame, [0.07, 1.6, 0.07], [s * 0.6, 0.8, -0.5]));
        scene.add(box(three, frame, [0.07, 0.05, 0.55], [s * 0.6, 0.025, -0.45]));
        scene.add(box(three, accent, [0.08, 0.06, 0.12], [s * 0.6, 1.5, -0.44]));
        scene.add(box(three, frame, [0.05, 0.05, 0.5], [s * 0.6, 0.9, -0.28]));
      }
    } else {
      // Máquina Smith: guías verticales; la barra sube y baja en línea recta
      for (const s of [-1, 1]) {
        scene.add(box(three, frame, [0.08, 2.3, 0.08], [s * 0.66, 1.15, PATH_Z]));
        scene.add(box(three, frame, [0.08, 0.06, 0.8], [s * 0.66, 0.03, PATH_Z]));
        const rail = new three.Mesh(new three.CylinderGeometry(0.012, 0.012, 2.25, 10), steel);
        rail.position.set(s * 0.6, 1.125, PATH_Z);
        scene.add(rail);
        const slider = box(three, accent, [0.06, 0.09, 0.06], [s * 0.6, 1, PATH_Z]);
        scene.add(slider);
        sliders.push(slider);
        scene.add(box(three, dark, [0.05, 0.03, 0.18], [s * 0.66, 0.85, PATH_Z + 0.07]));
      }
      scene.add(box(three, frame, [1.4, 0.08, 0.08], [0, 2.3, PATH_Z]));
    }
  }

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const barAxis = new three.Vector3(1, 0, 0);
  const tmp = new three.Vector3();
  const tmp2 = new three.Vector3();

  // Recorrido vertical: abajo en la parte alta del pecho, arriba con brazos extendidos
  const yBottom = shoulderY + 0.12;
  const yTop = shoulderY + 0.58;

  function update(t: number) {
    scene.updateMatrixWorld(true);
    const down = repCycle(t, 3.2, [0.42, 0.08, 0.3, 0.2]);
    const y = yTop + (yBottom - yTop) * down;
    // Con mancuernas las manos se juntan arriba; con barra el agarre es fijo
    const x = kind === "dumbbell" ? 0.2 + 0.17 * down : 0.34;
    const zTop = kind === "smith" ? PATH_Z : -0.13;
    const zBottom = kind === "smith" ? PATH_Z : -0.03;
    const z = zTop + (zBottom - zTop) * down;
    for (const rig of arms) {
      target.set(rig.side * x, y, z);
      pole.set(rig.side, -0.5, 0.35);
      solveArmIK(three, rig, target, pole);
    }
    scene.updateMatrixWorld(true);
    arms.forEach((rig, i) => orientFist(three, fists[i], rig, barAxis));
    if (bar) {
      arms[0].grip.getWorldPosition(tmp);
      arms[1].grip.getWorldPosition(tmp2);
      bar.position.addVectors(tmp, tmp2).multiplyScalar(0.5);
      for (const sl of sliders) sl.position.y = bar.position.y;
    }
    dumbbells.forEach((d, i) => arms[i].grip.getWorldPosition(d.position));
    orbitCamera(three, camera, t, ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
