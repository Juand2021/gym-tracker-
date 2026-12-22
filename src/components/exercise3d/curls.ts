import type * as THREE from "three";
import { box, buildBarbell } from "./bench-press";
import { buildEzBar } from "./chest-extras";
import { addSeatBench } from "./face-pull";
import { buildDumbbell } from "./incline-press";
import {
  buildFist,
  buildMannequin,
  makeMaterials,
  MANNEQUIN,
  orientFist,
  solveArmIK,
  type ArmRig,
  type Mannequin,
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

const rad = (deg: number) => (deg * Math.PI) / 180;

const STANDING_ORBIT: CameraOrbit = {
  angle: 0.75,
  sweep: 0.28,
  radius: 4.3,
  height: 1.65,
  target: [0, 0.98, 0.05],
};
const SEATED_ORBIT: CameraOrbit = {
  angle: 0.72,
  sweep: 0.28,
  radius: 3.8,
  height: 1.55,
  target: [0, 0.8, 0.12],
};

// Desde el lado de los discos, para que se vea que solo hay de ese lado
const MACHINE_ORBIT: CameraOrbit = { ...SEATED_ORBIT, angle: -0.42, sweep: 0.3 };

/** Altura de la raíz del maniquí cuando está sentado en un banco de 52 cm. */
const SEATED_Y = -0.41;

function sit(man: Mannequin, spread: number) {
  man.root.position.set(0, SEATED_Y, 0.02);
  for (const leg of [man.legs.left, man.legs.right]) {
    leg.hip.rotation.set(-Math.PI / 2, 0, leg.side * spread);
    leg.knee.rotation.set(Math.PI / 2 - 0.1, 0, 0);
  }
}

/** Dirección del antebrazo: 0 = hacia abajo, 90° = al frente, 180° = hacia arriba. */
function forearmDir(out: THREE.Vector3, theta: number) {
  return out.set(0, -Math.cos(theta), Math.sin(theta));
}

function swellBiceps(rig: ArmRig, up: number) {
  rig.biceps.scale.x = 0.04 * (1 + 0.2 * up);
}

function sceneMaterials(three: T) {
  return {
    pad: new three.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.7 }),
    frame: new three.MeshStandardMaterial({ color: 0xdfe2e7, metalness: 0.35, roughness: 0.4 }),
    rubber: new three.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6 }),
  };
}

// ── Curl con barra Z (de pie o predicador) y máquina ──────────
export type BarCurlKind = "preacher" | "standing" | "machine";

/** Brazo apoyado en el predicador: 35° por debajo de la horizontal. */
const PREACHER_ARM = { y: -Math.sin(rad(35)), z: Math.cos(rad(35)) };
const HAND_X = 0.16;
// La máquina se carga con discos solo por este lado
const LOADED_SIDE = -1;

export function buildBarCurlScene(three: T, kind: BarCurlKind): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);
  const { pad, frame, rubber } = sceneMaterials(three);
  const standing = kind === "standing";

  const man = buildMannequin(three);
  scene.add(man.root);
  if (standing) {
    for (const leg of [man.legs.left, man.legs.right]) {
      leg.hip.rotation.set(-0.05, 0, leg.side * 0.08);
      leg.knee.rotation.set(0.1, 0, 0);
    }
  } else {
    sit(man, 0.24);
    man.spine.rotation.x = 0.14;
  }

  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  // Agarre supino: pulgares hacia fuera
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, rig.side);
    rig.grip.add(f);
    return f;
  });

  scene.updateMatrixWorld(true);
  const shoulder = man.arms.right.shoulder.getWorldPosition(new three.Vector3());
  // Codo fijo: pegado al costado de pie, sobre el cojín en el predicador
  const upperDir = standing
    ? new three.Vector3(0, -0.985, 0.17)
    : new three.Vector3(0, PREACHER_ARM.y, PREACHER_ARM.z);
  const elbow = new three.Vector3(0, shoulder.y, shoulder.z).addScaledVector(
    upperDir,
    MANNEQUIN.upperArm,
  );

  // ── Equipo ────────────────────────────────────────────────
  let bar: THREE.Group | null = null;
  let lever: THREE.Group | null = null;
  if (!standing) {
    // Asiento
    scene.add(box(three, pad, [0.36, 0.07, 0.36], [0, 0.485, -0.02]));
    scene.add(box(three, accent, [0.362, 0.012, 0.362], [0, 0.445, -0.02]));
    scene.add(box(three, frame, [0.07, 0.42, 0.07], [0, 0.22, -0.02]));
    // Cojín inclinado para los brazos, sobre una columna entre las rodillas
    const cushion = new three.Group();
    cushion.position.set(0, shoulder.y, shoulder.z);
    cushion.rotation.x = rad(35); // su +Z sigue la línea del brazo
    cushion.add(box(three, pad, [0.56, 0.075, 0.34], [0, -0.095, 0.35]));
    cushion.add(box(three, accent, [0.562, 0.012, 0.342], [0, -0.138, 0.35]));
    scene.add(cushion);
    const postZ = shoulder.z + 0.3;
    const postTop = shoulder.y - 0.37;
    scene.add(box(three, frame, [0.07, postTop, 0.07], [0, postTop / 2, postZ]));
    scene.add(box(three, frame, [0.08, 0.05, 0.8], [0, 0.025, 0.16]));
    for (const z of [-0.22, 0.54]) {
      scene.add(box(three, frame, [0.5, 0.05, 0.07], [0, 0.025, z]));
    }
  }
  if (kind === "machine") {
    // Palanca rígida que gira a la altura de los codos
    const x = LOADED_SIDE * 0.36;
    scene.add(box(three, frame, [0.07, elbow.y, 0.09], [x, elbow.y / 2, elbow.z]));
    scene.add(box(three, frame, [0.4, 0.05, 0.08], [x / 2, 0.025, elbow.z]));
    scene.add(box(three, frame, [0.4, 0.05, 0.06], [x / 2, 0.3, elbow.z]));
    const hub = new three.Mesh(new three.CylinderGeometry(0.055, 0.055, 0.1, 28), dark);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(x, elbow.y, elbow.z);
    scene.add(hub);

    lever = new three.Group();
    lever.position.copy(elbow);
    scene.add(lever);
    // En reposo la palanca apunta hacia abajo (-Y); el giro la lleva con el antebrazo
    const L = MANNEQUIN.forearmToGrip;
    lever.add(box(three, frame, [0.045, L + 0.03, 0.06], [x + LOADED_SIDE * 0.07, -L / 2, 0]));
    const reach = Math.abs(x) + 0.07;
    const grip = new three.Mesh(new three.CylinderGeometry(0.0155, 0.0155, reach + 0.26, 20), steel);
    grip.rotation.z = Math.PI / 2;
    grip.position.set((LOADED_SIDE * (reach - 0.26)) / 2, -L, 0);
    lever.add(grip);
    const horn = new three.Mesh(new three.CylinderGeometry(0.022, 0.022, 0.26, 20), steel);
    horn.rotation.z = Math.PI / 2;
    horn.position.set(x + LOADED_SIDE * 0.21, -0.2, 0);
    lever.add(horn);
    for (const [d, r, w] of [
      [0.125, 0.15, 0.04],
      [0.17, 0.115, 0.03],
    ]) {
      const plate = new three.Mesh(new three.CylinderGeometry(r, r, w, 40), rubber);
      plate.rotation.z = Math.PI / 2;
      plate.position.set(x + LOADED_SIDE * d, -0.2, 0);
      lever.add(plate);
      const rim = new three.Mesh(new three.TorusGeometry(r - 0.012, 0.007, 8, 40), dark);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(x + LOADED_SIDE * (d + w / 2), -0.2, 0);
      lever.add(rim);
    }
  } else {
    bar = buildEzBar(three, steel, dark);
    scene.add(bar);
  }

  const orbit =
    kind === "machine" ? MACHINE_ORBIT : standing ? STANDING_ORBIT : SEATED_ORBIT;
  const [from, to] = standing ? [rad(24), rad(138)] : [rad(64), rad(160)];
  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const dir = new three.Vector3();
  const barAxis = new three.Vector3(1, 0, 0);

  function update(t: number) {
    // 0 = brazos casi estirados, 1 = contracción arriba
    const up = repCycle(t, 3, [0.36, 0.12, 0.38, 0.14]);
    const theta = from + (to - from) * up;
    scene.updateMatrixWorld(true);
    forearmDir(dir, theta);
    arms.forEach((rig, i) => {
      target.copy(elbow).addScaledVector(dir, MANNEQUIN.forearmToGrip);
      target.x = rig.side * HAND_X;
      pole.set(rig.side * 0.05, upperDir.y, upperDir.z);
      solveArmIK(three, rig, target, pole);
      orientFist(three, fists[i], rig, barAxis);
      swellBiceps(rig, up);
    });
    if (lever) lever.rotation.x = -theta;
    if (bar) {
      man.arms.left.grip.getWorldPosition(bar.position);
      bar.position.x = 0;
    }
    orbitCamera(three, camera, t, orbit);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}

// ── Curl con mancuernas y martillo, sentado ───────────────────
export type DumbbellCurlKind = "both" | "single" | "hammer";

export function buildDumbbellCurlScene(three: T, kind: DumbbellCurlKind): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, accent } = createStage(three, scene);
  const { rubber } = sceneMaterials(three);
  addSeatBench(three, scene, accent);

  const man = buildMannequin(three);
  scene.add(man.root);
  sit(man, 0.12);

  const sides = [man.arms.left, man.arms.right].map((rig) => {
    const fist = buildFist(three, mats.skin, mats.deep, 1);
    rig.grip.add(fist);
    const works = kind !== "single" || rig.side === 1;
    const dumbbell = works ? buildDumbbell(three, steel, rubber, accent) : null;
    if (dumbbell) scene.add(dumbbell);
    return { rig, fist, dumbbell };
  });

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const elbow = new three.Vector3();
  const upper = new three.Vector3();
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const dir = new three.Vector3();
  const axis = new three.Vector3();
  const handleAxis = new three.Vector3(1, 0, 0);
  const from = rad(6);
  const to = rad(140);

  function update(t: number) {
    // 0 = brazos colgando a los lados del banco, 1 = mancuernas junto a los hombros
    const up = repCycle(t, 3, [0.36, 0.12, 0.38, 0.14]);
    const theta = from + (to - from) * up;
    scene.updateMatrixWorld(true);
    forearmDir(dir, theta);
    // Agarre neutro (pulgar arriba) que en el curl clásico gira a supino al subir
    const turn = kind === "hammer" ? 0 : (Math.PI / 2) * Math.min(1, up / 0.6);

    for (const { rig, fist, dumbbell } of sides) {
      if (!dumbbell) {
        // Mano libre apoyada en el muslo
        target.set(rig.side * 0.17, 0.655, 0.3);
        pole.set(rig.side, 0, -0.6);
        solveArmIK(three, rig, target, pole);
        orientFist(three, fist, rig, handleAxis);
        continue;
      }
      upper.set(rig.side * 0.3, -0.95, 0.02).normalize();
      rig.shoulder.getWorldPosition(elbow).addScaledVector(upper, MANNEQUIN.upperArm);
      target.copy(elbow).addScaledVector(dir, MANNEQUIN.forearmToGrip);
      target.x += rig.side * 0.04 * (1 - up);
      pole.copy(upper);
      solveArmIK(three, rig, target, pole);
      axis.set(0, Math.sin(theta), Math.cos(theta)).multiplyScalar(Math.cos(turn));
      axis.x = rig.side * Math.sin(turn);
      orientFist(three, fist, rig, axis);
      rig.grip.getWorldPosition(dumbbell.position);
      dumbbell.quaternion.setFromUnitVectors(handleAxis, axis.normalize());
      swellBiceps(rig, up);
    }
    orbitCamera(three, camera, t, SEATED_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}

// ── Encogimiento de hombros con barra olímpica ────────────────
const SHRUG_LIFT = 0.065;

export function buildShrugScene(three: T): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark } = createStage(three, scene);

  const man = buildMannequin(three);
  scene.add(man.root);
  for (const leg of [man.legs.left, man.legs.right]) {
    leg.hip.rotation.set(-0.05, 0, leg.side * 0.08);
    leg.knee.rotation.set(0.1, 0, 0);
  }
  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, -rig.side as 1 | -1);
    rig.grip.add(f);
    return f;
  });
  const restY = man.arms.right.shoulder.position.y;

  // Trapecios que se levantan con los hombros (del cuello a cada hombro)
  const traps = arms.map((rig) => {
    // Elipsoide de largo 1 (con algo de solape) para que se funda con cuello y hombro
    const shape = new three.SphereGeometry(0.5, 24, 18).scale(0.085, 1.35, 0.11);
    const trap = new three.Mesh(shape, mats.muscle);
    man.spine.add(trap);
    return { rig, trap };
  });
  const neck = new three.Vector3();
  const outer = new three.Vector3();

  const bar = buildBarbell(three, steel, dark);
  scene.add(bar);

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const shoulder = new three.Vector3();
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const barAxis = new three.Vector3(1, 0, 0);

  function update(t: number) {
    // Solo suben los hombros: los brazos van estirados todo el tiempo
    const up = repCycle(t, 2.6, [0.32, 0.18, 0.34, 0.16]);
    for (const rig of arms) rig.shoulder.position.y = restY + SHRUG_LIFT * up;
    for (const { rig, trap } of traps) {
      neck.set(rig.side * 0.045, restY + 0.1, -0.03);
      outer.set(rig.side * 0.17, restY + 0.035 + SHRUG_LIFT * up, -0.015);
      placeBetween(three, trap, outer, neck);
    }
    scene.updateMatrixWorld(true);
    arms.forEach((rig, i) => {
      rig.shoulder.getWorldPosition(shoulder);
      target.set(rig.side * 0.27, shoulder.y - 0.59, 0.18);
      pole.set(rig.side * 0.5, 0, -1);
      solveArmIK(three, rig, target, pole);
      orientFist(three, fists[i], rig, barAxis);
    });
    man.arms.left.grip.getWorldPosition(bar.position);
    bar.position.x = 0;
    orbitCamera(three, camera, t, STANDING_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}

// ── Curl concentrado a un brazo ───────────────────────────────
export type ConcentrationCurlKind = "thigh" | "bench";

const THIGH_ORBIT: CameraOrbit = {
  angle: -0.4,
  sweep: 0.3,
  radius: 3.5,
  height: 1.35,
  target: [0, 0.62, 0.2],
};
const BACKREST_ORBIT: CameraOrbit = {
  angle: 0.38,
  sweep: 0.36,
  radius: 4,
  height: 1.7,
  target: [0.14, 0.8, 0.28],
};
/** Inclinación del respaldo respecto al piso. */
const BACKREST_DEG = 72;

/**
 * Curl concentrado con el brazo derecho. "thigh": sentado, con el codo apoyado
 * por dentro del muslo. "bench": de pie detrás de un banco inclinado, recostado
 * sobre el respaldo: la axila en el borde, todo el tríceps contra el cojín y la
 * mano libre agarrada del costado.
 */
export function buildConcentrationCurlScene(
  three: T,
  kind: ConcentrationCurlKind,
): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, accent } = createStage(three, scene);
  const { pad, frame, rubber } = sceneMaterials(three);
  const onThigh = kind === "thigh";

  const man = buildMannequin(three);
  scene.add(man.root);
  if (onThigh) {
    addSeatBench(three, scene, accent);
    sit(man, 0.45);
    man.spine.rotation.x = 0.8;
  } else {
    // Tronco volcado sobre el respaldo y hacia el brazo que trabaja
    man.root.position.set(0, -0.07, 0);
    man.spine.rotation.set(0.6, 0, -0.14);
    man.legs.left.hip.rotation.set(-0.42, 0, -0.12);
    man.legs.left.knee.rotation.set(0.62, 0, 0);
    man.legs.right.hip.rotation.set(0.2, 0, 0.04);
    man.legs.right.knee.rotation.set(0.34, 0, 0);
  }

  const { right: working, left: free } = man.arms;
  const fist = buildFist(three, mats.skin, mats.deep, 1);
  working.grip.add(fist);
  const freeFist = buildFist(three, mats.skin, mats.deep, 1);
  free.grip.add(freeFist);
  const dumbbell = buildDumbbell(three, steel, rubber, accent);
  scene.add(dumbbell);

  scene.updateMatrixWorld(true);
  const shoulder = working.shoulder.getWorldPosition(new three.Vector3());
  // Bajando por el respaldo (hacia el asiento) y saliendo de su cara
  const tilt = rad(90 - BACKREST_DEG);
  const down = new three.Vector3(0, -Math.cos(tilt), Math.sin(tilt));
  const out = new three.Vector3(0, Math.sin(tilt), Math.cos(tilt));
  // Codo fijo: es el apoyo que da la estabilidad del ejercicio
  const elbow = onThigh
    ? new three.Vector3(0.125, 0.61, 0.36)
    : shoulder.clone().addScaledVector(down, 0.292).setX(shoulder.x + 0.05);
  const freeGrip = new three.Vector3(-0.25, 0.655, 0.34);

  if (!onThigh) {
    const width = 0.28;
    const x = shoulder.x + 0.09;
    // Borde superior del cojín, justo debajo de la axila
    const edge = shoulder.clone().addScaledVector(down, 0.085).addScaledVector(out, -0.052).setX(x);
    const length = (edge.y - 0.5) / Math.cos(tilt);
    const back = new three.Group();
    back.position.copy(edge);
    back.rotation.x = -tilt;
    scene.add(back);
    back.add(box(three, pad, [width, length, 0.06], [0, -length / 2, -0.03]));
    back.add(box(three, accent, [width + 0.002, length, 0.012], [0, -length / 2, -0.066]));
    back.add(box(three, frame, [0.06, length - 0.1, 0.04], [0, -length / 2, -0.092]));

    const seatZ = edge.z + length * Math.sin(tilt);
    scene.add(box(three, pad, [width, 0.07, 0.4], [x, 0.455, seatZ + 0.2]));
    scene.add(box(three, accent, [width + 0.002, 0.012, 0.402], [x, 0.414, seatZ + 0.2]));
    scene.add(box(three, frame, [0.06, 0.42, 0.06], [x, 0.21, seatZ + 0.18]));
    scene.add(box(three, frame, [0.06, 0.05, 0.75], [x, 0.025, seatZ + 0.05]));
    for (const dz of [-0.32, 0.42]) {
      scene.add(box(three, frame, [0.4, 0.05, 0.07], [x, 0.025, seatZ + dz]));
    }
    // Puntal que sostiene el respaldo inclinado
    const strut = new three.Mesh(new three.CylinderGeometry(0.022, 0.022, 1, 16), steel);
    const joint = edge.clone().addScaledVector(down, length * 0.5).addScaledVector(out, -0.1);
    placeBetween(three, strut, joint, new three.Vector3(x, 0.05, seatZ - 0.28));
    scene.add(strut);

    // La mano libre se agarra del costado del respaldo
    freeGrip.copy(edge).addScaledVector(down, 0.2).addScaledVector(out, -0.02);
    freeGrip.x = x - width / 2 - 0.012;
  }

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const dir = new three.Vector3();
  const axis = new three.Vector3();
  const across = new three.Vector3(1, 0, 0);
  const freeAxis = onThigh ? across : down.clone().negate();
  const from = rad(onThigh ? 8 : 27);
  const to = rad(onThigh ? 128 : 148);

  function update(t: number) {
    // 0 = brazo colgando, 1 = mancuerna arriba, con el codo siempre apoyado
    const up = repCycle(t, 3, [0.36, 0.14, 0.36, 0.14]);
    const theta = from + (to - from) * up;
    scene.updateMatrixWorld(true);

    forearmDir(dir, theta);
    // Apoyado en la pierna, el antebrazo cruza un poco hacia el centro
    if (onThigh) dir.setX(-0.16 - 0.16 * Math.sin(theta)).normalize();
    target.copy(elbow).addScaledVector(dir, MANNEQUIN.forearmToGrip);
    pole.subVectors(elbow, shoulder);
    solveArmIK(three, working, target, pole);
    // Agarre supino: mango a lo ancho, perpendicular al antebrazo
    axis.copy(across).addScaledVector(dir, -across.dot(dir)).normalize();
    orientFist(three, fist, working, axis);
    working.grip.getWorldPosition(dumbbell.position);
    dumbbell.quaternion.setFromUnitVectors(across, axis);
    swellBiceps(working, up);

    // Mano libre: sobre el otro muslo, o agarrada del respaldo
    pole.set(-1, onThigh ? 0.1 : -0.7, onThigh ? -0.5 : 0.3);
    solveArmIK(three, free, freeGrip, pole);
    orientFist(three, freeFist, free, freeAxis);

    orbitCamera(three, camera, t, onThigh ? THIGH_ORBIT : BACKREST_ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
