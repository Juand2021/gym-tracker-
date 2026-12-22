import type * as THREE from "three";
import {
  buildFist,
  buildMannequin,
  makeMaterials,
  MANNEQUIN,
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

export type OverheadGrip = "rope" | "bar";

/**
 * Extensión de tríceps trasnuca en polea alta: de espaldas a la polea, tronco
 * inclinado al frente y pies escalonados. Los codos quedan junto a la cabeza
 * apuntando adelante y solo el antebrazo se mueve: de detrás de la nuca a
 * brazos estirados hacia arriba y adelante.
 */
const TOWER_Z = -0.78;
const PULLEY = { y: 2.12, z: TOWER_Z + 0.3 };
const LEAN = 0.38;
// Dirección del brazo (hombro → codo): hacia arriba y adelante, codos cerrados.
const UPPER_ARM_DIR = { x: -0.1, y: 0.7, z: 0.72 };
// Ángulo del codo respecto al brazo: flexionado detrás de la nuca → casi recto.
const BEND_FLEXED = (150 * Math.PI) / 180;
const BEND_EXTENDED = (8 * Math.PI) / 180;

const ORBIT: CameraOrbit = {
  angle: 1.35,
  sweep: 0.26,
  radius: 4.9,
  height: 1.7,
  target: [0, 1.18, 0],
};

/** Barra recta corta para polea, a lo largo del eje X. */
export function buildStraightBar(three: T, steel: THREE.Material, accent: THREE.Material) {
  const bar = new three.Group();
  const BAR_LEN = 0.62;
  const shaft = new three.Mesh(new three.CylinderGeometry(0.0145, 0.0145, BAR_LEN, 20), steel);
  shaft.rotation.z = Math.PI / 2;
  bar.add(shaft);
  for (const s of [-1, 1]) {
    const cap = new three.Mesh(new three.CylinderGeometry(0.02, 0.02, 0.03, 16), accent);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = s * (BAR_LEN / 2 + 0.005);
    bar.add(cap);
  }
  return bar;
}

/** Cabo trenzado de cuerda, a lo largo de Y con largo 1 (se estira con placeBetween). */
export function buildRopeStrand(three: T, material: THREE.Material) {
  const pts: THREE.Vector3[] = [];
  const N = 48;
  for (let k = 0; k <= N; k++) {
    const a = (k / N) * Math.PI * 2 * 9;
    pts.push(new three.Vector3(Math.cos(a) * 0.006, k / N - 0.5, Math.sin(a) * 0.006));
  }
  return new three.Mesh(
    new three.TubeGeometry(new three.CatmullRomCurve3(pts), 160, 0.0105, 8, false),
    material,
  );
}

export function buildOverheadExtensionScene(three: T, grip: OverheadGrip): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);
  const { steel, dark, accent } = createStage(three, scene);

  // ── Polea detrás del atleta ────────────────────────────────
  const column = new three.Mesh(new three.BoxGeometry(0.14, 2.6, 0.12), dark);
  column.position.set(0, 1.3, TOWER_Z);
  scene.add(column);
  const stripe = new three.Mesh(new three.BoxGeometry(0.145, 2.6, 0.02), accent);
  stripe.position.set(0, 1.3, TOWER_Z + 0.06);
  scene.add(stripe);
  const base = new three.Mesh(new three.BoxGeometry(0.5, 0.05, 0.5), dark);
  base.position.set(0, 0.025, TOWER_Z);
  scene.add(base);
  const arm = new three.Mesh(new three.BoxGeometry(0.1, 0.1, 0.3), dark);
  arm.position.set(0, PULLEY.y + 0.04, TOWER_Z + 0.15);
  scene.add(arm);
  const pulley = new three.Vector3(0, PULLEY.y, PULLEY.z);
  const wheel = new three.Mesh(new three.CylinderGeometry(0.075, 0.075, 0.05, 32), steel);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.copy(pulley);
  scene.add(wheel);

  const cable = new three.Mesh(
    new three.CylinderGeometry(0.0075, 0.0075, 1, 8),
    new three.MeshStandardMaterial({ color: 0xdadde2, metalness: 0.6, roughness: 0.35 }),
  );
  scene.add(cable);

  // ── Cuerpo: inclinado al frente, pie izquierdo adelante ───
  const man = buildMannequin(three);
  scene.add(man.root);
  man.root.position.set(0, -0.03, 0.05);
  man.spine.rotation.x = LEAN;
  man.legs.left.hip.rotation.set(-0.42, 0, 0.04);
  man.legs.left.knee.rotation.set(0.45, 0, 0);
  man.legs.right.hip.rotation.set(0.32, 0, -0.04);
  man.legs.right.knee.rotation.set(0.12, 0, 0);

  const arms: ArmRig[] = [man.arms.left, man.arms.right];
  const fists = arms.map((rig) => {
    const f = buildFist(three, mats.skin, mats.deep, grip === "bar" && rig.side === 1 ? -1 : 1);
    rig.grip.add(f);
    return f;
  });

  // ── Agarre ────────────────────────────────────────────────
  const hook = new three.Group();
  hook.add(new three.Mesh(new three.TorusGeometry(0.025, 0.006, 8, 20), steel));
  scene.add(hook);
  const strands: THREE.Mesh[] = [];
  const stoppers: THREE.Mesh[] = [];
  let bar: THREE.Group | null = null;

  if (grip === "bar") {
    bar = buildStraightBar(three, steel, accent);
    scene.add(bar);
  } else {
    const ropeMat = new three.MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.9, metalness: 0 });
    for (let i = 0; i < 2; i++) {
      const strand = buildRopeStrand(three, ropeMat);
      scene.add(strand);
      strands.push(strand);
      const stopper = new three.Mesh(new three.SphereGeometry(0.026, 20, 14), accent);
      stopper.scale.set(1, 1.25, 1);
      scene.add(stopper);
      stoppers.push(stopper);
    }
  }

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const S = new three.Vector3();
  const upper = new three.Vector3();
  const fore = new three.Vector3();
  const target = new three.Vector3();
  const pole = new three.Vector3();
  const hands = [new three.Vector3(), new three.Vector3()];
  const mid = new three.Vector3();
  const tmp = new three.Vector3();
  const barAxis = new three.Vector3(1, 0, 0);
  const X = new three.Vector3(1, 0, 0);

  function update(t: number) {
    // 0 = antebrazos detrás de la nuca, 1 = brazos estirados
    const ext = repCycle(t, 3, [0.38, 0.1, 0.38, 0.14]);
    man.spine.rotation.x = LEAN + 0.03 * ext;
    scene.updateMatrixWorld(true);

    const bend = BEND_FLEXED + (BEND_EXTENDED - BEND_FLEXED) * ext;
    arms.forEach((rig, i) => {
      rig.shoulder.getWorldPosition(S);
      upper.set(rig.side * UPPER_ARM_DIR.x, UPPER_ARM_DIR.y, UPPER_ARM_DIR.z).normalize();
      // El antebrazo gira hacia atrás (sobre el eje X) desde la línea del brazo
      fore.set(0, upper.y, upper.z).applyAxisAngle(X, -bend);
      fore.x = 0;
      fore.normalize();
      target
        .copy(S)
        .addScaledVector(upper, MANNEQUIN.upperArm)
        .addScaledVector(fore, MANNEQUIN.forearmToGrip);
      // Manos juntas en la cuerda (se abren al final); a lo ancho en la barra
      target.x = rig.side * (grip === "rope" ? 0.06 + 0.07 * ext : 0.15);
      // El codo apunta hacia arriba/adelante, por delante de la línea hombro-mano
      pole.set(rig.side * 0.15, 0.55, 1);
      solveArmIK(three, rig, target, pole);
      rig.shoulder.updateMatrixWorld(true);
      rig.grip.getWorldPosition(hands[i]);
      const sc = 1 + 0.16 * ext;
      rig.triceps.forEach((m, k) => (m.scale.x = (k === 0 ? 0.042 : 0.03) * sc));
    });

    mid.addVectors(hands[0], hands[1]).multiplyScalar(0.5);
    if (bar) {
      bar.position.copy(mid);
      hook.position.copy(mid).add(tmp.subVectors(pulley, mid).normalize().multiplyScalar(0.05));
      placeBetween(three, cable, pulley, hook.position);
      arms.forEach((rig, i) => orientFist(three, fists[i], rig, barAxis));
    } else {
      // Argolla un poco hacia la polea; un cabo de la argolla a cada mano
      hook.position.copy(mid).addScaledVector(tmp.subVectors(pulley, mid).normalize(), 0.2);
      placeBetween(three, cable, pulley, hook.position);
      arms.forEach((rig, i) => {
        const dir = tmp.subVectors(hands[i], hook.position).normalize();
        const end = hands[i].clone().addScaledVector(dir, 0.12);
        placeBetween(three, strands[i], hook.position, end);
        stoppers[i].position.copy(end).addScaledVector(dir, 0.015);
        stoppers[i].quaternion.setFromUnitVectors(new three.Vector3(0, 1, 0), dir);
        orientFist(three, fists[i], rig, dir.clone().negate());
      });
    }

    orbitCamera(three, camera, t, ORBIT);
  }

  update(0);
  return { scene, camera, update, dispose: () => disposeScene(scene) };
}
