import type * as THREE from "three";
import { box } from "./bench-press";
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
import {
  createStage,
  disposeScene,
  orbitCamera,
  placeBetween,
  repCycle,
  type CameraOrbit,
} from "./stage";

type T = typeof THREE;
type P3 = [number, number, number];

const HIP_Y = MANNEQUIN.hip.y;

function setup(three: T) {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const gym = createStage(three, scene);
  const pad = new three.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.7 });
  const frame = new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 });
  const rubber = new three.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6 });

  const man = buildMannequin(three);
  scene.add(man.root);
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const legs: LegRig[] = [man.legs.left, man.legs.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, 1);
    rig.grip.add(f);
    return f;
  });

  const target = new three.Vector3();
  const pole = new three.Vector3();

  /** Viga cuadrada entre dos puntos. */
  function beam(parent: THREE.Object3D, a: P3, b: P3, w = 0.06, mat: THREE.Material = frame) {
    const m = new three.Mesh(new three.BoxGeometry(w, 1, w), mat);
    placeBetween(three, m, new three.Vector3(...a), new three.Vector3(...b));
    parent.add(m);
    return m;
  }

  /** Cilindro acostado sobre el eje X (rodillos, manijas y tubos). */
  function rod(parent: THREE.Object3D, mat: THREE.Material, r: number, len: number, pos: P3) {
    const m = new three.Mesh(new three.CylinderGeometry(r, r, len, 28), mat);
    m.rotation.z = Math.PI / 2;
    m.position.set(...pos);
    parent.add(m);
    return m;
  }

  /** Discos ensartados en un tubo horizontal que sale hacia el lado `s`. */
  function plates(parent: THREE.Object3D, s: number, [x, y, z]: P3, radii: number[]) {
    const w = 0.045;
    rod(parent, gym.steel, 0.022, 0.08 + radii.length * 0.05, [s * (x + 0.02 + radii.length * 0.025), y, z]);
    radii.forEach((r, i) => {
      const px = x + 0.025 + i * 0.05;
      rod(parent, rubber, r, w, [s * px, y, z]);
      const rim = new three.Mesh(new three.TorusGeometry(r - 0.012, 0.007, 8, 40), gym.dark);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(s * (px + w / 2), y, z);
      parent.add(rim);
    });
  }

  /** Torre de placas; devuelve cómo levantar las elegidas (metros). */
  function stackTower(x: number, z: number) {
    for (const s of [-1, 1]) {
      scene.add(box(three, frame, [0.06, 1.55, 0.08], [x + s * 0.19, 0.775, z]));
      const guide = new three.Mesh(new three.CylinderGeometry(0.01, 0.01, 1.5, 10), gym.steel);
      guide.position.set(x + s * 0.09, 0.77, z);
      scene.add(guide);
    }
    scene.add(box(three, frame, [0.44, 0.08, 0.1], [x, 1.55, z]));
    scene.add(box(three, frame, [0.5, 0.05, 0.3], [x, 0.025, z]));
    const lifted: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) {
      const p = box(three, i === 5 ? gym.accent : gym.dark, [0.28, 0.05, 0.13], [x, 0.09 + i * 0.056, z]);
      scene.add(p);
      if (i >= 5) lifted.push(p);
    }
    return (lift: number) => lifted.forEach((p, k) => (p.position.y = 0.09 + (5 + k) * 0.056 + lift));
  }

  /** Inclina el cuerpo `tilt` radianes dejando la cadera en (y, z). Devuelve un grupo alineado con él. */
  function placeHip(tilt: number, y: number, z: number) {
    man.root.rotation.x = tilt;
    man.root.position.set(0, y - HIP_Y * Math.cos(tilt), z - HIP_Y * Math.sin(tilt));
    const g = new three.Group();
    g.rotation.copy(man.root.rotation);
    g.position.copy(man.root.position);
    scene.add(g);
    return g;
  }

  /** Lleva cada mano a (±x, y, z) con el agarre a lo largo de `axis`. */
  function hold(x: number, y: number, z: number, elbow: P3, axis: THREE.Vector3) {
    arms.forEach((rig, i) => {
      target.set(rig.side * x, y, z);
      solveArmIK(three, rig, target, pole.set(rig.side * elbow[0], elbow[1], elbow[2]));
      orientFist(three, fists[i], rig, axis);
    });
  }

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  function finish(orbit: CameraOrbit, pose: (t: number) => void): ExerciseScene {
    const update = (t: number) => {
      pose(t);
      orbitCamera(three, camera, t, orbit);
    };
    update(0);
    return { scene, camera, update, dispose: () => disposeScene(scene) };
  }

  return {
    scene, man, arms, legs, fists, gym, pad, frame, rubber, target, pole,
    beam, rod, plates, stackTower, placeHip, hold, finish,
  };
}

type Kit = ReturnType<typeof setup>;

/** Silla de máquina con respaldo y manijas a los lados; el maniquí queda sentado. */
function buildSeat(three: T, kit: Kit, hipY: number, tilt: number) {
  const { scene, pad, frame, gym, rod } = kit;
  const body = kit.placeHip(tilt, hipY, -0.1);
  body.add(box(three, pad, [0.34, 0.66, 0.07], [0, 1.24, -0.17]));
  body.add(box(three, gym.accent, [0.342, 0.662, 0.012], [0, 1.24, -0.211]));
  body.add(box(three, frame, [0.06, 0.75, 0.05], [0, 1.14, -0.24]));
  const top = hipY - 0.1;
  scene.add(box(three, pad, [0.38, 0.07, 0.42], [0, top - 0.035, 0.0]));
  scene.add(box(three, gym.accent, [0.382, 0.012, 0.422], [0, top - 0.076, 0.0]));
  scene.add(box(three, frame, [0.08, top - 0.08, 0.08], [0, (top - 0.08) / 2, 0.02]));
  scene.add(box(three, frame, [0.08, 0.05, 0.9], [0, 0.025, -0.05]));
  for (const z of [-0.46, 0.36]) scene.add(box(three, frame, [0.5, 0.05, 0.07], [0, 0.025, z]));
  scene.add(box(three, frame, [0.06, top, 0.06], [0, top / 2, -0.34]));
  // Manijas a los lados del asiento
  rod(scene, frame, 0.016, 0.58, [0, top - 0.06, 0]);
  for (const s of [-1, 1]) {
    scene.add(box(three, frame, [0.025, 0.1, 0.025], [s * 0.28, top - 0.02, 0]));
    const grip = new three.Mesh(new three.CylinderGeometry(0.016, 0.016, 0.15, 16), gym.dark);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(s * 0.28, top + 0.035, 0);
    scene.add(grip);
  }
  const along = new three.Vector3(0, 0, 1);
  return { hold: () => kit.hold(0.28, top + 0.035, 0, [0.5, 0, -1], along) };
}

// ── Extensión de cuádriceps ───────────────────────────────────
export function buildLegExtensionScene(three: T): ExerciseScene {
  const kit = setup(three);
  const { scene, legs, pad, frame, gym, rod } = kit;
  const TILT = -0.22;
  const HIP = 0.72;
  const seat = buildSeat(three, kit, HIP, TILT);
  const setLift = kit.stackTower(-0.62, -0.25);

  // Palanca que gira con la rodilla y empuja con el rodillo sobre el empeine
  const lever = new three.Group();
  lever.position.set(0, HIP, -0.1 + MANNEQUIN.thigh);
  scene.add(lever);
  rod(lever, pad, 0.055, 0.44, [0, -0.35, 0.105]);
  for (const s of [-1, 1]) {
    lever.add(box(three, frame, [0.03, 0.4, 0.05], [s * 0.245, -0.17, 0.03]));
    lever.add(box(three, frame, [0.03, 0.04, 0.12], [s * 0.245, -0.35, 0.07]));
    rod(scene, gym.dark, 0.05, 0.05, [s * 0.245, HIP, lever.position.z]);
    scene.add(box(three, frame, [0.04, 0.05, 0.36], [s * 0.21, HIP - 0.14, 0.2]));
    kit.beam(scene, [s * 0.21, HIP - 0.14, 0.36], [s * 0.245, HIP, lever.position.z], 0.04);
  }

  return kit.finish(
    { angle: 0.86, sweep: 0.3, radius: 4.5, height: 1.6, target: [-0.06, 0.8, 0.12] },
    (t) => {
      // 0 = rodillas dobladas, 1 = piernas estiradas
      const up = repCycle(t, 3, [0.36, 0.14, 0.36, 0.14]);
      const knee = 1.72 - 1.62 * up;
      for (const leg of legs) {
        leg.hip.rotation.set(-Math.PI / 2 - TILT, 0, leg.side * 0.04);
        leg.knee.rotation.set(knee, 0, 0);
        leg.foot.rotation.x = -0.12 - 0.1 * up;
      }
      lever.rotation.x = knee - Math.PI / 2;
      setLift(0.42 * up);
      scene.updateMatrixWorld(true);
      seat.hold();
    },
  );
}

// ── Aducción de cadera ────────────────────────────────────────
export function buildHipAdductionScene(three: T): ExerciseScene {
  const kit = setup(three);
  const { scene, legs, pad, frame, gym } = kit;
  const TILT = -0.2;
  const HIP = 0.62;
  const seat = buildSeat(three, kit, HIP, TILT);
  const setLift = kit.stackTower(-0.8, -0.3);

  // Cada brazo gira bajo la cadera: almohadilla por dentro de la rodilla y apoyo del pie
  const swing = legs.map((leg) => {
    const s = leg.side;
    const g = new three.Group();
    g.position.set(s * MANNEQUIN.hip.x, 0, -0.1);
    scene.add(g);
    const inner = -s * 0.092;
    g.add(box(three, pad, [0.05, 0.2, 0.2], [inner, HIP + 0.02, 0.4]));
    g.add(box(three, gym.accent, [0.012, 0.202, 0.202], [inner - s * 0.026, HIP + 0.02, 0.4]));
    g.add(box(three, frame, [0.035, HIP - 0.12, 0.045], [inner - s * 0.004, HIP / 2 + 0.02, 0.36]));
    g.add(box(three, frame, [0.045, 0.045, 0.4], [inner - s * 0.004, 0.11, 0.19]));
    g.add(box(three, gym.dark, [0.13, 0.025, 0.28], [0, 0.11, 0.47]));
    return g;
  });

  return kit.finish(
    { angle: 0.52, sweep: 0.32, radius: 4.7, height: 1.7, target: [-0.1, 0.76, 0.08] },
    (t) => {
      // 0 = piernas abiertas, 1 = rodillas juntas
      const close = repCycle(t, 3, [0.36, 0.14, 0.36, 0.14]);
      const spread = 0.68 - 0.62 * close;
      legs.forEach((leg, i) => {
        leg.hip.rotation.set(-Math.PI / 2 - TILT, 0, leg.side * spread);
        leg.knee.rotation.set(Math.PI / 2, 0, 0);
        swing[i].rotation.y = leg.side * spread;
      });
      setLift(0.34 * close);
      scene.updateMatrixWorld(true);
      seat.hold();
    },
  );
}

// ── Prensa de pierna a 45° ────────────────────────────────────
export function buildLegPressScene(three: T): ExerciseScene {
  const kit = setup(three);
  const { scene, legs, pad, frame, gym, beam, target, pole } = kit;
  const TILT = -0.8;
  const HIP: [number, number] = [0.4, -0.38];
  const body = kit.placeHip(TILT, ...HIP);
  body.add(box(three, pad, [0.38, 0.92, 0.08], [0, 1.34, -0.175]));
  body.add(box(three, gym.accent, [0.382, 0.922, 0.012], [0, 1.34, -0.222]));
  body.add(box(three, pad, [0.38, 0.07, 0.3], [0, 0.795, 0]));
  body.add(box(three, frame, [0.08, 1.0, 0.05], [0, 1.26, -0.25]));

  // `push`: dirección en la que sube la plataforma; `toes`: hacia dónde apuntan las puntas
  const push = new three.Vector3(0, Math.SQRT1_2, Math.SQRT1_2);
  const toes = new three.Vector3(0, Math.SQRT1_2, -Math.SQRT1_2);
  const sole = push.clone().negate();
  const at = (along: number, side: number): [number, number] => [
    HIP[0] + (along + side) * Math.SQRT1_2,
    HIP[1] + (along - side) * Math.SQRT1_2,
  ];

  // Rieles a 45°, patas y base
  const RAIL_X = 0.36;
  const lowEnd = at(0.05, -0.36);
  const topEnd = at(1.35, -0.36);
  for (const s of [-1, 1]) {
    const x = s * RAIL_X;
    beam(scene, [x, ...lowEnd], [x, ...topEnd], 0.06);
    beam(scene, [x, ...topEnd], [x, 0.03, topEnd[1]], 0.07);
    scene.add(box(three, frame, [0.07, 0.05, 1.75], [x, 0.025, 0.02]));
  }
  scene.add(box(three, frame, [0.79, 0.07, 0.07], [0, topEnd[0], topEnd[1]]));
  scene.add(box(three, frame, [0.79, 0.05, 0.07], [0, 0.025, -0.82]));
  scene.add(box(three, frame, [0.79, 0.05, 0.07], [0, 0.025, topEnd[1]]));
  beam(scene, [0, 0.03, -0.82], [0, 0.72, -0.92], 0.07);
  beam(scene, [0, 0.03, -0.3], [0, 0.26, -0.3], 0.07);

  // Carro: su origen es el punto medio entre los tobillos; Z local = empuje
  const sled = new three.Group();
  sled.rotation.x = -Math.PI / 4;
  scene.add(sled);
  sled.add(box(three, gym.dark, [0.6, 0.46, 0.035], [0, 0.04, 0.087]));
  sled.add(box(three, frame, [0.64, 0.05, 0.05], [0, -0.17, 0.13]));
  sled.add(box(three, frame, [0.64, 0.05, 0.05], [0, 0.22, 0.13]));
  for (const s of [-1, 1]) {
    sled.add(box(three, frame, [0.05, 0.62, 0.05], [s * 0.3, -0.04, 0.13]));
    sled.add(box(three, frame, [0.09, 0.1, 0.26], [s * RAIL_X, -0.36, 0.13]));
    kit.plates(sled, s, [0.42, -0.3, 0.2], [0.2, 0.2, 0.15]);
  }

  // Manijas junto a la cadera
  const handle: P3 = [0.29, HIP[0] + 0.05, HIP[1] + 0.12];
  const grips = new three.Vector3(0, 0, 1);
  for (const s of [-1, 1]) {
    const g = new three.Mesh(new three.CylinderGeometry(0.016, 0.016, 0.15, 16), gym.dark);
    g.rotation.x = Math.PI / 2;
    g.position.set(s * handle[0], handle[1], handle[2]);
    scene.add(g);
    beam(scene, [s * handle[0], handle[1], handle[2] - 0.07], [s * 0.16, 0.28, handle[2] - 0.12], 0.028);
  }

  return kit.finish(
    { angle: 1.42, sweep: 0.3, radius: 5, height: 1.75, target: [0, 0.68, -0.05] },
    (t) => {
      // 0 = piernas casi estiradas, 1 = rodillas cerca del pecho
      const down = repCycle(t, 3.4, [0.4, 0.08, 0.36, 0.16]);
      const reach = 0.845 - 0.355 * down;
      const [y, z] = at(reach, 0.02);
      sled.position.set(0, y, z);
      scene.updateMatrixWorld(true);
      for (const leg of legs) {
        target.set(leg.side * 0.14, y, z);
        solveLegIK(three, leg, target, pole.set(leg.side * 0.28, 1, -1));
        orientFoot(three, leg, pole.copy(toes).setX(leg.side * 0.12), sole);
      }
      kit.hold(...handle, [0.6, -0.2, -1], grips);
    },
  );
}

// ── Extensión de gemelos de pie, con discos ───────────────────
export function buildCalfRaiseScene(three: T): ExerciseScene {
  const kit = setup(three);
  const { scene, man, legs, pad, frame, gym } = kit;
  const STEP = 0.16; // alto del escalón
  const POST_Z = 0.66;

  // Escalón para las puntas, postes y base
  scene.add(box(three, gym.dark, [0.52, STEP, 0.3], [0, STEP / 2, 0.25]));
  scene.add(box(three, gym.accent, [0.522, 0.012, 0.302], [0, STEP - 0.02, 0.25]));
  for (const s of [-1, 1]) {
    scene.add(box(three, frame, [0.06, 1.95, 0.06], [s * 0.2, 0.975, POST_Z + 0.07]));
    const rail = new three.Mesh(new three.CylinderGeometry(0.014, 0.014, 1.85, 12), gym.steel);
    rail.position.set(s * 0.13, 0.95, POST_Z);
    scene.add(rail);
    scene.add(box(three, frame, [0.07, 0.05, 1.15], [s * 0.3, 0.025, 0.3]));
  }
  scene.add(box(three, frame, [0.46, 0.07, 0.12], [0, 1.95, POST_Z + 0.04]));
  scene.add(box(three, frame, [0.67, 0.05, 0.08], [0, 0.025, POST_Z + 0.1]));
  scene.add(box(three, frame, [0.67, 0.05, 0.08], [0, 0.025, -0.24]));

  // Carro con hombreras, manijas y discos (alturas medidas como las del maniquí de pie)
  const carriage = new three.Group();
  scene.add(carriage);
  carriage.add(box(three, frame, [0.34, 0.3, 0.05], [0, 1.45, POST_Z]));
  for (const s of [-1, 1]) {
    carriage.add(box(three, pad, [0.12, 0.075, 0.24], [s * 0.18, 1.532, 0]));
    carriage.add(box(three, gym.accent, [0.122, 0.012, 0.242], [s * 0.18, 1.575, 0]));
    kit.beam(carriage, [s * 0.18, 1.59, -0.08], [s * 0.18, 1.59, 0.4], 0.04);
    kit.beam(carriage, [s * 0.18, 1.59, 0.4], [s * 0.15, 1.5, POST_Z], 0.04);
    const grip = new three.Mesh(new three.CylinderGeometry(0.016, 0.016, 0.16, 16), gym.dark);
    grip.position.set(s * 0.21, 1.4, 0.36);
    carriage.add(grip);
    kit.beam(carriage, [s * 0.21, 1.48, 0.36], [s * 0.18, 1.585, 0.36], 0.024);
    kit.plates(carriage, s, [0.24, 1.36, POST_Z], [0.19, 0.19, 0.14]);
    kit.beam(carriage, [0, 1.36, POST_Z], [s * 0.25, 1.36, POST_Z], 0.05);
  }

  const upright = new three.Vector3(0, 1, 0);
  const toes = new three.Vector3();
  const sole = new three.Vector3();
  const ANKLE = 0.067;

  return kit.finish(
    { angle: 2.15, sweep: 0.34, radius: 5, height: 1.65, target: [0, 1.0, 0.22] },
    (t) => {
      // 0 = talones abajo (estirado), 1 = en puntas
      const up = repCycle(t, 2.6, [0.34, 0.18, 0.34, 0.14]);
      const pitch = -0.34 + 0.92 * up;
      // Abajo el pie bascula en el borde del escalón; arriba, sobre la punta
      const pivot = pitch < 0 ? 0.11 : 0.165;
      const c = Math.cos(pitch);
      const s = Math.sin(pitch);
      const ankleY = STEP + ANKLE * c + pivot * s;
      const ankleZ = pivot + ANKLE * s - pivot * c;
      man.root.position.set(0, ankleY - 0.06, ankleZ);
      carriage.position.y = man.root.position.y;
      scene.updateMatrixWorld(true);
      toes.set(0, -s, c);
      sole.set(0, c, s);
      for (const leg of legs) {
        leg.hip.rotation.set(0, 0, 0);
        leg.knee.rotation.set(0, 0, 0);
        leg.hip.updateMatrixWorld(true);
        orientFoot(three, leg, toes, sole);
      }
      kit.hold(0.21, 1.4 + carriage.position.y, 0.36, [0.5, -1, -0.2], upright);
    },
  );
}

// ── Extensión de espalda en banco a 45°, con disco ────────────
export function buildBackExtensionScene(three: T): ExerciseScene {
  const kit = setup(three);
  const { scene, man, arms, fists, pad, frame, rubber, gym, target, pole } = kit;
  const TILT = 0.87;
  const body = kit.placeHip(TILT, 0.88, 0.05);

  // Cojín en la parte alta del muslo (la cadera queda libre para doblar) y rodillos en los tobillos
  body.add(box(three, pad, [0.36, 0.24, 0.08], [0, 0.755, 0.145]));
  body.add(box(three, gym.accent, [0.362, 0.242, 0.012], [0, 0.755, 0.19]));
  kit.rod(body, pad, 0.05, 0.42, [0, 0.15, -0.1]);
  kit.rod(body, gym.steel, 0.014, 0.5, [0, 0.15, -0.1]);
  body.add(box(three, gym.dark, [0.42, 0.025, 0.32], [0, -0.022, 0.05]));
  for (const s of [-1, 1]) body.add(box(three, frame, [0.03, 0.2, 0.05], [s * 0.235, 0.07, -0.08]));
  body.add(box(three, frame, [0.08, 0.86, 0.06], [0, 0.4, 0.23]));
  // Patas: del bastidor inclinado al piso
  body.updateMatrixWorld(true);
  const foot = new three.Vector3(0, 0.05, 0.23).applyMatrix4(body.matrixWorld);
  const mid = new three.Vector3(0, 0.7, 0.23).applyMatrix4(body.matrixWorld);
  kit.beam(scene, [0, mid.y, mid.z], [0, 0.03, mid.z + 0.12], 0.07);
  scene.add(box(three, frame, [0.08, 0.05, mid.z + 0.12 - foot.z + 0.1], [0, 0.025, (mid.z + 0.12 + foot.z - 0.1) / 2]));
  scene.add(box(three, frame, [0.56, 0.05, 0.08], [0, 0.025, mid.z + 0.14]));
  scene.add(box(three, frame, [0.56, 0.05, 0.08], [0, 0.025, foot.z - 0.12]));

  // Disco abrazado contra el pecho: se mueve con el tronco
  const DISC = { y: 1.27 - MANNEQUIN.spineY, z: 0.162, r: 0.165 };
  const disc = new three.Group();
  disc.position.set(0, DISC.y, DISC.z);
  disc.rotation.y = Math.PI / 2;
  kit.rod(disc, rubber, DISC.r, 0.04, [0, 0, 0]);
  for (const x of [-0.021, 0.021]) {
    const rim = new three.Mesh(new three.TorusGeometry(DISC.r - 0.014, 0.007, 8, 44), gym.dark);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = x;
    disc.add(rim);
  }
  kit.rod(disc, gym.steel, 0.028, 0.046, [0, 0, 0]);
  man.spine.add(disc);
  const trunk = new three.Vector3();

  return kit.finish(
    { angle: 1.12, sweep: 0.3, radius: 4.7, height: 1.6, target: [0, 0.78, 0.12] },
    (t) => {
      // 0 = cuerpo en línea recta, 1 = tronco abajo
      const down = repCycle(t, 3.4, [0.4, 0.08, 0.36, 0.16]);
      man.spine.rotation.x = -0.02 + 1.2 * down;
      for (const leg of kit.legs) {
        leg.hip.rotation.set(0, 0, 0);
        leg.knee.rotation.set(0, 0, 0);
      }
      scene.updateMatrixWorld(true);
      trunk.set(0, 1, 0).transformDirection(man.spine.matrixWorld);
      arms.forEach((rig, i) => {
        target.set(rig.side * DISC.r, DISC.y, DISC.z).applyMatrix4(man.spine.matrixWorld);
        pole.set(rig.side * 0.9, -1, 0.1).transformDirection(man.spine.matrixWorld);
        solveArmIK(three, rig, target, pole);
        orientFist(three, fists[i], rig, trunk);
      });
    },
  );
}
