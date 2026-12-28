import type * as THREE from "three";
import { box, buildBarbell } from "./bench-press";
import {
  MANNEQUIN,
  buildFist,
  buildMannequin,
  makeMaterials,
  orientFist,
  orientFoot,
  solveArmIK,
  solveLegIK,
  type ArmRig,
  type LegRig,
} from "./mannequin";
import type { ExerciseScene } from "./pushdown";
import { createStage, disposeScene, orbitCamera, repCycle, type CameraOrbit } from "./stage";

type T = typeof THREE;

/** Altura del tobillo con la suela apoyada en el piso. */
const ANKLE_Y = 0.067;
const DEG = Math.PI / 180;

/** Maniquí de pie con barra: puños, piernas plantadas y vectores de trabajo. */
function setup(three: T) {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const gym = createStage(three, scene);
  const man = buildMannequin(three);
  scene.add(man.root);
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const legs: LegRig[] = [man.legs.left, man.legs.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, -rig.side as 1 | -1);
    rig.grip.add(f);
    return f;
  });
  const bar = buildBarbell(three, gym.steel, gym.dark);
  scene.add(bar);

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const up = new three.Vector3(0, 1, 0);
  const across = new three.Vector3(1, 0, 0);

  /** Pies fijos en el piso, con las puntas y las rodillas abiertas `turn` radianes. */
  function plantLegs(x: number, z: number, turn: number) {
    for (const leg of legs) {
      pole.set(leg.side * Math.sin(turn), 0, Math.cos(turn));
      solveLegIK(three, leg, target.set(leg.side * x, ANKLE_Y, z), pole);
      orientFoot(three, leg, pole, up);
    }
  }

  /** Las dos manos en la barra, a `x` del centro y con los codos hacia (px, py, pz). */
  function holdBar(x: number, px: number, py: number, pz: number) {
    arms.forEach((rig, i) => {
      target.set(rig.side * x, bar.position.y, bar.position.z);
      solveArmIK(three, rig, target, pole.set(rig.side * px, py, pz));
      orientFist(three, fists[i], rig, across);
    });
  }

  return { scene, gym, man, bar, camera, plantLegs, holdBar };
}

// ── Sentadilla ────────────────────────────────────────────────
export type SquatKind = "free" | "smith";

const SQUAT_ORBIT: CameraOrbit = {
  angle: 0.78,
  sweep: 0.3,
  radius: 5,
  height: 1.6,
  target: [0, 0.92, 0],
};

// La barra descansa sobre los trapecios (medida desde el pivote de la cadera)
const BAR_UP = 1.505 - MANNEQUIN.spineY;
const BAR_BACK = 0.088;

export function buildSquatScene(three: T, kind: SquatKind): ExerciseScene {
  const { scene, gym, man, bar, camera, plantLegs, holdBar } = setup(three);
  const smith = kind === "smith";

  const sliders: THREE.Mesh[] = [];
  if (smith) {
    const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });
    for (const s of [-1, 1]) {
      scene.add(box(three, frame, [0.08, 2.1, 0.08], [s * 0.66, 1.05, -0.1]));
      scene.add(box(three, frame, [0.08, 0.06, 1], [s * 0.66, 0.03, 0]));
      const rail = new three.Mesh(new three.CylinderGeometry(0.012, 0.012, 2.05, 10), gym.steel);
      rail.position.set(s * 0.6, 1.025, 0);
      scene.add(rail);
      const slider = box(three, gym.accent, [0.06, 0.09, 0.06], [s * 0.6, 1, 0]);
      scene.add(slider);
      sliders.push(slider);
    }
    scene.add(box(three, frame, [1.4, 0.08, 0.08], [0, 2.1, -0.1]));
  }

  // Libre: la barra viaja sobre el medio pie. Smith: pies un poco adelante y tronco más recto
  const footZ = smith ? 0.07 : -0.04;
  const hipBack = smith ? -0.13 : -0.25;
  const reach = Math.hypot(BAR_UP, BAR_BACK);

  function update(t: number) {
    // 0 = de pie, 1 = muslos paralelos al piso
    const down = repCycle(t, 3.6, [0.42, 0.08, 0.34, 0.16]);
    const hipZ = 0.02 + (hipBack - 0.02) * down;
    man.root.position.set(0, -0.012 - 0.475 * down, hipZ);
    // El tronco se inclina justo lo necesario para que la barra suba en línea recta (z = 0)
    const lean = Math.asin(-hipZ / reach) + Math.atan2(BAR_BACK, BAR_UP);
    man.spine.rotation.x = lean;
    scene.updateMatrixWorld(true);
    plantLegs(0.19, footZ, 24 * DEG);
    bar.position.set(
      0,
      MANNEQUIN.spineY + man.root.position.y + BAR_UP * Math.cos(lean) + BAR_BACK * Math.sin(lean),
      0,
    );
    for (const s of sliders) s.position.y = bar.position.y;
    holdBar(0.4, 0.25, -1, -0.45);
    orbitCamera(three, camera, t, SQUAT_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}

// ── Peso muerto rumano ────────────────────────────────────────
const DEADLIFT_ORBIT: CameraOrbit = {
  angle: 0.88,
  sweep: 0.3,
  radius: 4.9,
  height: 1.55,
  target: [0, 0.85, 0],
};

const FOOT_Z = -0.05;
/**
 * Largo fijo de cadera a tobillo: deja las rodillas apenas flexionadas y sin
 * moverse en toda la repetición. Solo trabaja la bisagra de la cadera.
 */
const LEG = 0.858;

/** De pie → la cadera va atrás y el tronco baja; los discos nunca tocan el piso. */
export function buildRomanianDeadliftScene(three: T): ExerciseScene {
  const { scene, man, bar, camera, plantLegs, holdBar } = setup(three);
  const GRIP_X = 0.27;
  const ARM = MANNEQUIN.upperArm + MANNEQUIN.forearmToGrip - 0.004;
  const shoulder = new three.Vector3();

  function update(t: number) {
    // 0 = de pie, 1 = tronco casi paralelo al piso
    const down = repCycle(t, 3.6, [0.4, 0.08, 0.36, 0.16]);
    const hipBack = 0.31 * down;
    const hipY = ANKLE_Y + Math.sqrt(LEG * LEG - hipBack * hipBack);
    man.root.position.set(0, hipY - MANNEQUIN.hip.y, FOOT_Z - hipBack);
    man.spine.rotation.x = (-2 + 76 * down) * DEG;
    scene.updateMatrixWorld(true);
    plantLegs(0.12, FOOT_Z, 8 * DEG);
    // Los brazos cuelgan estirados: la barra queda a su largo, pegada a las piernas
    man.arms.right.shoulder.getWorldPosition(shoulder);
    const barZ = 0.075 - 0.035 * down;
    const drop = Math.sqrt(ARM * ARM - (barZ - shoulder.z) ** 2 - (GRIP_X - shoulder.x) ** 2);
    bar.position.set(0, shoulder.y - drop, barZ);
    holdBar(GRIP_X, 1, 0, -0.6);
    orbitCamera(three, camera, t, DEADLIFT_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
