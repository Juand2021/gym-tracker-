import type * as THREE from "three";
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

export type BenchPressKind = "free" | "smith" | "machine";

const BENCH_TOP = 0.44;
const GRIP_X = 0.34;

const LYING_ORBIT: CameraOrbit = {
  angle: 1.1,
  sweep: 0.24,
  radius: 4.1,
  height: 2.25,
  target: [0, 0.72, -0.02],
};

const SEATED_ORBIT: CameraOrbit = {
  angle: 0.78,
  sweep: 0.24,
  radius: 3.1,
  height: 1.65,
  target: [0, 0.95, 0.15],
};

/** Barra olímpica con discos, a lo largo del eje X. */
function buildBarbell(three: T, steel: THREE.Material, dark: THREE.Material) {
  const bar = new three.Group();
  const shaft = new three.Mesh(new three.CylinderGeometry(0.0145, 0.0145, 1.32, 20), steel);
  shaft.rotation.z = Math.PI / 2;
  bar.add(shaft);
  const plateMat = new three.MeshStandardMaterial({ color: 0x15161a, roughness: 0.55, metalness: 0.2 });
  for (const s of [-1, 1]) {
    const sleeve = new three.Mesh(new three.CylinderGeometry(0.025, 0.025, 0.42, 20), steel);
    sleeve.rotation.z = Math.PI / 2;
    sleeve.position.x = s * 0.87;
    bar.add(sleeve);
    const collar = new three.Mesh(new three.CylinderGeometry(0.04, 0.04, 0.03, 20), dark);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = s * 0.675;
    bar.add(collar);
    for (const [x, r, w] of [
      [0.72, 0.225, 0.05],
      [0.775, 0.225, 0.05],
      [0.82, 0.16, 0.03],
    ] as const) {
      const plate = new three.Mesh(new three.CylinderGeometry(r, r, w, 48), plateMat);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = s * x;
      bar.add(plate);
      const rim = new three.Mesh(new three.TorusGeometry(r - 0.012, 0.008, 8, 48), dark);
      rim.rotation.y = Math.PI / 2;
      rim.position.x = s * (x + (w / 2) * 1.01);
      bar.add(rim);
    }
  }
  return bar;
}

function box(three: T, mat: THREE.Material, size: [number, number, number], pos: [number, number, number]) {
  const m = new three.Mesh(new three.BoxGeometry(size[0], size[1], size[2]), mat);
  m.position.set(pos[0], pos[1], pos[2]);
  return m;
}

export function buildBenchPressScene(three: T, kind: BenchPressKind): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const pad = new three.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.7 });
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });

  const man = buildMannequin(three);
  scene.add(man.root);
  const arms: ArmRig[] = [man.arms.left, man.arms.right];

  // Puños: todos con el pulgar hacia el centro del cuerpo
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, kind === "machine" ? 1 : (-rig.side as 1 | -1));
    rig.grip.add(f);
    return f;
  });

  const lying = kind !== "machine";
  let bar: THREE.Group | null = null;
  const sliders: THREE.Mesh[] = [];
  const handles: { grip: THREE.Mesh; lever: THREE.Mesh; pivot: THREE.Vector3 }[] = [];

  if (lying) {
    // ── Banco plano ──────────────────────────────────────
    scene.add(box(three, pad, [0.3, 0.07, 1.18], [0, BENCH_TOP - 0.035, 0.0]));
    scene.add(box(three, accent, [0.302, 0.012, 1.182], [0, BENCH_TOP - 0.075, 0.0]));
    for (const z of [-0.45, 0.45]) {
      scene.add(box(three, frame, [0.06, BENCH_TOP - 0.08, 0.06], [0, (BENCH_TOP - 0.08) / 2, z]));
      scene.add(box(three, frame, [0.42, 0.04, 0.07], [0, 0.02, z]));
    }

    // ── Maniquí acostado boca arriba: cabeza hacia -Z ──────
    man.root.rotation.x = -Math.PI / 2;
    man.root.position.set(0, BENCH_TOP + 0.125, 1.35);
    // Piernas: muslos sobre el banco y pies en el piso
    for (const leg of [man.legs.left, man.legs.right]) {
      leg.hip.rotation.set(0.15, 0, leg.side * 0.16);
      leg.knee.rotation.set(Math.PI / 2 - 0.15, 0, 0);
    }

    bar = buildBarbell(three, steel, dark);
    scene.add(bar);

    if (kind === "free") {
      // Rack con ganchos detrás de la cabeza
      for (const s of [-1, 1]) {
        scene.add(box(three, frame, [0.07, 1.25, 0.07], [s * 0.6, 0.625, -0.34]));
        scene.add(box(three, frame, [0.07, 0.07, 0.5], [s * 0.6, 0.035, -0.34]));
        scene.add(box(three, accent, [0.08, 0.06, 0.1], [s * 0.6, 1.16, -0.29]));
        for (const y of [0.55, 0.75, 0.95]) {
          const peg = new three.Mesh(new three.CylinderGeometry(0.02, 0.02, 0.16, 12), dark);
          peg.rotation.z = Math.PI / 2;
          peg.position.set(s * 0.68, y, -0.34);
          scene.add(peg);
        }
      }
    } else {
      // Máquina Smith: dos guías verticales y viga superior; la barra va en carros
      for (const s of [-1, 1]) {
        scene.add(box(three, frame, [0.08, 2.15, 0.08], [s * 0.66, 1.075, -0.02]));
        scene.add(box(three, frame, [0.08, 0.06, 0.7], [s * 0.66, 0.03, -0.02]));
        const rail = new three.Mesh(new three.CylinderGeometry(0.012, 0.012, 2.1, 10), steel);
        rail.position.set(s * 0.6, 1.05, -0.02);
        scene.add(rail);
        const slider = box(three, accent, [0.06, 0.09, 0.06], [s * 0.6, 1, -0.02]);
        scene.add(slider);
        sliders.push(slider);
        // Ganchos de seguridad
        scene.add(box(three, dark, [0.05, 0.03, 0.18], [s * 0.66, 0.62, 0.05]));
      }
      scene.add(box(three, frame, [1.4, 0.08, 0.08], [0, 2.15, -0.02]));
    }
  } else {
    // ── Máquina de press de pecho sentado ─────────────────
    scene.add(box(three, pad, [0.4, 0.07, 0.4], [0, 0.485, 0.12]));
    scene.add(box(three, pad, [0.36, 0.62, 0.07], [0, 0.9, -0.2]));
    scene.add(box(three, frame, [0.06, 0.45, 0.06], [0, 0.225, 0.12]));
    scene.add(box(three, frame, [0.08, 1.9, 0.08], [0, 0.95, -0.3]));
    scene.add(box(three, frame, [0.9, 0.08, 0.08], [0, 1.85, -0.3]));
    scene.add(box(three, frame, [0.08, 0.06, 1.1], [0, 0.03, 0.05]));
    // Torre de placas a un lado
    scene.add(box(three, frame, [0.06, 1.7, 0.06], [-0.5, 0.85, -0.5]));
    scene.add(box(three, frame, [0.06, 1.7, 0.06], [-0.2, 0.85, -0.5]));
    for (let i = 0; i < 9; i++) {
      scene.add(box(three, i === 4 ? accent : dark, [0.24, 0.045, 0.14], [-0.35, 0.1 + i * 0.05, -0.5]));
    }

    // Maniquí sentado contra el respaldo
    man.root.position.set(0, -0.41, 0.02);
    man.spine.rotation.x = -0.05;
    for (const leg of [man.legs.left, man.legs.right]) {
      leg.hip.rotation.set(-Math.PI / 2, 0, leg.side * 0.12);
      leg.knee.rotation.set(Math.PI / 2 - 0.1, 0, 0);
    }

    for (const s of [-1, 1]) {
      const g = new three.Mesh(new three.CylinderGeometry(0.017, 0.017, 0.17, 16), dark);
      scene.add(g);
      const lever = new three.Mesh(new three.CylinderGeometry(0.022, 0.022, 1, 14), frame);
      scene.add(lever);
      const hub = new three.Mesh(new three.CylinderGeometry(0.05, 0.05, 0.08, 20), accent);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(s * 0.56, 1.08, -0.32);
      scene.add(hub);
      scene.add(box(three, frame, [0.06, 0.06, 0.12], [s * 0.5, 1.08, -0.32]));
      scene.add(box(three, frame, [1.06, 0.06, 0.06], [0, 1.08, -0.32]));
      handles.push({ grip: g, lever, pivot: new three.Vector3(s * 0.56, 1.08, -0.32) });
    }
  }

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const barAxis = new three.Vector3(1, 0, 0);
  const up = new three.Vector3(0, 1, 0);
  const tmp = new three.Vector3();
  const tmp2 = new three.Vector3();

  function update(t: number) {
    scene.updateMatrixWorld(true);
    if (lying) {
      // 0 = brazos extendidos arriba, 1 = barra en el pecho
      const down = repCycle(t, 3.2, [0.42, 0.08, 0.3, 0.2]);
      const zTop = kind === "smith" ? -0.02 : -0.08;
      const zBottom = kind === "smith" ? -0.02 : 0.03;
      const y = 1.15 + (0.76 - 1.15) * down;
      const z = zTop + (zBottom - zTop) * down;
      for (const rig of arms) {
        target.set(rig.side * GRIP_X, y, z);
        pole.set(rig.side, -0.55, 0.25);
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
    } else {
      // 0 = manos junto al pecho, 1 = brazos extendidos al frente
      const out = repCycle(t, 3, [0.35, 0.1, 0.4, 0.15]);
      arms.forEach((rig, i) => {
        target.set(rig.side * (0.3 - 0.09 * out), 1.0, 0.16 + 0.44 * out);
        pole.set(rig.side, -0.6, -0.5);
        solveArmIK(three, rig, target, pole);
        rig.shoulder.updateMatrixWorld(true);
        orientFist(three, fists[i], rig, up);
        const h = handles[i];
        rig.grip.getWorldPosition(tmp);
        h.grip.position.copy(tmp);
        // Brazo de palanca: del pivote (detrás, a la altura del hombro) a la manija
        tmp2.copy(tmp).add(new three.Vector3(rig.side * 0.09, 0.08, 0));
        placeBetween(three, h.lever, h.pivot, tmp2);
      });
    }
    orbitCamera(three, camera, t, lying ? LYING_ORBIT : SEATED_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
