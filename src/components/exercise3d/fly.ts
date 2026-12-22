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

/**
 * machine = pec deck (máquina), cable = aperturas de pie con poleas a la altura
 * del hombro, cable-high = cruce de poleas alto (de arriba hacia la cintura).
 */
export type FlyKind = "machine" | "cable" | "cable-high";

const CABLE_ORBIT: CameraOrbit = {
  angle: 0.22,
  sweep: 0.28,
  radius: 5.1,
  height: 1.75,
  target: [0, 1.2, 0],
};

const ORBIT: CameraOrbit = {
  angle: 0.42,
  sweep: 0.3,
  radius: 3.6,
  height: 1.75,
  target: [0, 1.1, 0.1],
};

// Pec deck: cada brazo gira alrededor de un eje vertical sobre el hombro
const PIVOT_X = 0.25;
const PIVOT_Z = -0.05;
const ARM_R = 0.57;
const TOP_Y = 1.92;
const HAND_Y = 1.0;

/** Manija en D: mango a lo largo de Y y estribo con argolla hacia +Z. */
export function buildDHandle(three: T, steel: THREE.Material, dark: THREE.Material) {
  const handle = new three.Group();
  handle.add(new three.Mesh(new three.CylinderGeometry(0.016, 0.016, 0.12, 14), dark));
  const apex = new three.Vector3(0, 0, 0.075);
  for (const y of [-0.06, 0.06]) {
    const rod = new three.Mesh(new three.CylinderGeometry(0.007, 0.007, 1, 8), steel);
    placeBetween(three, rod, new three.Vector3(0, y, 0), apex);
    handle.add(rod);
  }
  const eye = new three.Mesh(new three.TorusGeometry(0.014, 0.005, 8, 16), steel);
  eye.position.copy(apex);
  handle.add(eye);
  return handle;
}

export function buildFlyScene(three: T, kind: FlyKind): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const pad = new three.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.7 });
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });

  const man = buildMannequin(three);
  scene.add(man.root);
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, 1);
    rig.grip.add(f);
    return f;
  });

  const levers: THREE.Group[] = [];
  const stackPlates: THREE.Mesh[] = [];
  const cables: { cable: THREE.Mesh; handle: THREE.Group; pulley: THREE.Vector3 }[] = [];
  const up = new three.Vector3(0, 1, 0);

  if (kind === "machine") {
    // ── Pec deck ───────────────────────────────────────────
    scene.add(box(three, pad, [0.4, 0.07, 0.4], [0, 0.485, 0.12]));
    scene.add(box(three, pad, [0.36, 0.72, 0.07], [0, 0.95, -0.2]));
    scene.add(box(three, frame, [0.08, 0.45, 0.08], [0, 0.225, 0.12]));
    scene.add(box(three, frame, [0.5, 0.05, 0.08], [0, 0.025, 0.2]));
    // Marco: postes, viga superior y torre de placas a un lado
    for (const x of [-0.7, 0.55]) {
      scene.add(box(three, frame, [0.08, TOP_Y + 0.1, 0.08], [x, (TOP_Y + 0.1) / 2, -0.45]));
    }
    scene.add(box(three, frame, [1.35, 0.08, 0.08], [-0.075, TOP_Y + 0.1, -0.45]));
    scene.add(box(three, frame, [0.08, 0.08, 0.5], [-0.25, TOP_Y + 0.1, -0.22]));
    scene.add(box(three, frame, [0.08, 0.08, 0.5], [0.25, TOP_Y + 0.1, -0.22]));
    scene.add(box(three, frame, [1.4, 0.05, 0.08], [-0.075, 0.025, -0.45]));
    scene.add(box(three, frame, [0.08, 0.05, 0.7], [0, 0.025, -0.1]));
    for (const x of [-0.6, -0.4]) {
      const guide = new three.Mesh(new three.CylinderGeometry(0.012, 0.012, 1.5, 10), steel);
      guide.position.set(x, 0.75, -0.45);
      scene.add(guide);
    }
    for (let i = 0; i < 10; i++) {
      const plate = box(three, i === 9 ? accent : dark, [0.24, 0.045, 0.13], [-0.5, 0.08 + i * 0.05, -0.45]);
      scene.add(plate);
      if (i >= 6) stackPlates.push(plate);
    }

    // Brazos de la máquina: eje vertical arriba, brazo horizontal y bajante con manija
    for (const s of [-1, 1]) {
      const hub = new three.Mesh(new three.CylinderGeometry(0.07, 0.07, 0.05, 28), frame);
      hub.position.set(s * PIVOT_X, TOP_Y + 0.03, PIVOT_Z);
      scene.add(hub);
      const lever = new three.Group();
      lever.position.set(s * PIVOT_X, 0, PIVOT_Z);
      const axle = new three.Mesh(new three.CylinderGeometry(0.03, 0.03, 0.14, 14), steel);
      axle.position.y = TOP_Y - 0.06;
      lever.add(axle);
      lever.add(box(three, frame, [ARM_R, 0.06, 0.06], [ARM_R / 2, TOP_Y - 0.12, 0]));
      const dropLen = TOP_Y - 0.12 - (HAND_Y + 0.1);
      lever.add(box(three, frame, [0.06, dropLen, 0.06], [ARM_R + 0.04, HAND_Y + 0.1 + dropLen / 2, 0]));
      lever.add(box(three, frame, [0.06, 0.06, 0.06], [ARM_R + 0.02, HAND_Y + 0.1, 0]));
      const grip = new three.Mesh(new three.CylinderGeometry(0.018, 0.018, 0.17, 16), dark);
      grip.position.set(ARM_R, HAND_Y, 0);
      lever.add(grip);
      scene.add(lever);
      levers.push(lever);
    }

    // Sentado contra el respaldo
    man.root.position.set(0, -0.41, 0.02);
    man.spine.rotation.x = -0.04;
    for (const leg of [man.legs.left, man.legs.right]) {
      leg.hip.rotation.set(-Math.PI / 2, 0, leg.side * 0.22);
      leg.knee.rotation.set(Math.PI / 2 - 0.1, 0, 0);
    }
  } else {
    // ── Aperturas / cruce de pie con dos poleas ─────────────────────
    for (const s of [-1, 1]) {
      const x = s * 1.25;
      scene.add(box(three, dark, [0.14, 2.3, 0.12], [x, 1.15, -0.1]));
      scene.add(box(three, accent, [0.02, 2.3, 0.125], [x - s * 0.07, 1.15, -0.1]));
      scene.add(box(three, frame, [0.4, 0.05, 0.4], [x, 0.025, -0.1]));
      const pulley = new three.Vector3(x - s * 0.09, kind === "cable-high" ? 2.2 : 1.32, -0.06);
      const wheel = new three.Mesh(new three.CylinderGeometry(0.05, 0.05, 0.035, 24), steel);
      wheel.position.copy(pulley);
      scene.add(wheel);
      const cable = new three.Mesh(new three.CylinderGeometry(0.006, 0.006, 1, 8), steel);
      scene.add(cable);
      const handle = buildDHandle(three, steel, dark);
      scene.add(handle);
      cables.push({ cable, handle, pulley });
    }
    // De pie, un pie adelante, el tronco un poco inclinado
    man.spine.rotation.x = kind === "cable-high" ? 0.24 : 0.14;
    man.legs.left.hip.rotation.set(-0.28, 0, -0.06);
    man.legs.left.knee.rotation.set(0.32, 0, 0);
    man.legs.right.hip.rotation.set(0.24, 0, 0.06);
    man.legs.right.knee.rotation.set(0.08, 0, 0);
    man.root.position.y = -0.03;
  }

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const tmp = new three.Vector3();

  function update(t: number) {
    scene.updateMatrixWorld(true);
    // 0 = brazos abiertos, 1 = manos juntas al frente
    const close = repCycle(t, 3, [0.38, 0.12, 0.36, 0.14]);
    if (kind === "machine") {
      const phi = 0.16 + (1.86 - 0.16) * close;
      arms.forEach((rig, i) => {
        const s = rig.side;
        target.set(s * PIVOT_X + s * ARM_R * Math.cos(phi), HAND_Y, PIVOT_Z + ARM_R * Math.sin(phi));
        // El brazo de la máquina apunta a la mano
        const lever = levers.find((l) => Math.sign(l.position.x) === s) as THREE.Group;
        lever.rotation.y = -Math.atan2(target.z - PIVOT_Z, target.x - s * PIVOT_X);
        pole.set(s * 0.3, -0.6, -0.7);
        solveArmIK(three, rig, target, pole);
        rig.shoulder.updateMatrixWorld(true);
        orientFist(three, fists[i], rig, up);
      });
      stackPlates.forEach((p, k) => (p.position.y = 0.08 + (6 + k) * 0.05 + 0.28 * close));
    } else {
      arms.forEach((rig, i) => {
        const s = rig.side;
        const a = close * (Math.PI / 2 - 0.12);
        if (kind === "cable-high") {
          // Desde arriba y afuera, baja en arco hasta juntar las manos frente a la cintura
          target.set(s * (0.1 + 0.62 * Math.cos(a)), 1.78 - 0.72 * Math.sin(a), 0.05 + 0.36 * Math.sin(a));
        } else {
          // Arco en abrazo: de los lados (a la altura del hombro) al frente del pecho
          target.set(s * (0.2 + 0.58 * Math.cos(a)), 1.33 - 0.15 * close, 0.08 + 0.5 * Math.sin(a));
        }
        pole.set(s * 0.4, -0.5, -0.8);
        solveArmIK(three, rig, target, pole);
        rig.shoulder.updateMatrixWorld(true);
        orientFist(three, fists[i], rig, up);
        const c = cables[s > 0 ? 1 : 0];
        rig.grip.getWorldPosition(tmp);
        c.handle.position.copy(tmp);
        c.handle.lookAt(c.pulley);
        placeBetween(three, c.cable, c.pulley, tmp.clone().addScaledVector(tmp.clone().sub(c.pulley).normalize(), -0.075));
      });
    }
    orbitCamera(three, camera, t, kind === "machine" ? ORBIT : CABLE_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
