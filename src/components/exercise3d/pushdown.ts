import type * as THREE from "three";
import { buildFist, buildMannequin, makeMaterials, type ArmRig } from "./mannequin";

type T = typeof THREE;

export type PushdownGrip = "rope" | "bar";

export type ExerciseScene = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Avanza la animación: t en segundos. */
  update: (t: number) => void;
  dispose: () => void;
};

// Recorrido del codo (radianes). 0 = brazo recto hacia abajo, negativo = antebrazo hacia delante.
const ELBOW_TOP = -2.0;
const ELBOW_BOTTOM = -0.2;
const CYCLE = 2.8;
// Frente del cuerpo (z del mundo) que el agarre no debe cruzar, con margen para la cuerda.
const BODY_FRONT = { hipTop: 1.08, hips: 0.2, torso: 0.19 };

function smooth(x: number) {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

/** 0 = arriba (codos flexionados), 1 = abajo (brazos extendidos). */
function repPhase(t: number) {
  const p = (t % CYCLE) / CYCLE;
  if (p < 0.34) return smooth(p / 0.34); // empuje hacia abajo
  if (p < 0.46) return 1; // contracción al final
  if (p < 0.9) return 1 - smooth((p - 0.46) / 0.44); // regreso controlado
  return 0;
}

function between(
  three: T,
  mesh: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  baseLen: number,
) {
  const dir = new three.Vector3().subVectors(b, a);
  const len = dir.length();
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new three.Vector3(0, 1, 0), dir.normalize());
  mesh.scale.set(1, len / baseLen, 1);
}

export function buildPushdownScene(three: T, grip: PushdownGrip): ExerciseScene {
  const scene = new three.Scene();
  const mats = makeMaterials(three);

  // ── Luces ────────────────────────────────────────────────
  scene.add(new three.HemisphereLight(0xdfe6ff, 0x2a1a14, 0.45));
  const key = new three.DirectionalLight(0xfff1e0, 2.8);
  key.position.set(2.2, 3.2, 2.6);
  scene.add(key);
  const rim = new three.DirectionalLight(0xff7a45, 2.2);
  rim.position.set(-2.5, 2.2, -2.2);
  scene.add(rim);
  const fill = new three.DirectionalLight(0x9db4ff, 0.6);
  fill.position.set(-2, 1, 2);
  scene.add(fill);

  // ── Máquina de poleas ─────────────────────────────────────
  const steel = new three.MeshStandardMaterial({ color: 0xaeb4bd, metalness: 0.75, roughness: 0.32 });
  const dark = new three.MeshStandardMaterial({ color: 0x24262c, metalness: 0.4, roughness: 0.5 });
  const accent = new three.MeshStandardMaterial({ color: 0xff7a45, metalness: 0.1, roughness: 0.45 });

  const tower = new three.Group();
  tower.position.set(0, 0, 0.95);
  scene.add(tower);
  const column = new three.Mesh(new three.BoxGeometry(0.14, 2.7, 0.12), dark);
  column.position.y = 1.35;
  tower.add(column);
  const stripe = new three.Mesh(new three.BoxGeometry(0.145, 2.7, 0.02), accent);
  stripe.position.set(0, 1.35, -0.06);
  tower.add(stripe);
  const arm = new three.Mesh(new three.BoxGeometry(0.1, 0.1, 0.34), dark);
  arm.position.set(0, 2.5, -0.2);
  tower.add(arm);
  const PULLEY = new three.Vector3(0, 2.46, 0.95 - 0.36);
  const wheel = new three.Mesh(new three.CylinderGeometry(0.075, 0.075, 0.05, 32), steel);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.copy(PULLEY);
  scene.add(wheel);

  // Plataforma
  const floor = new three.Mesh(new three.CylinderGeometry(1.1, 1.1, 0.04, 64), dark);
  floor.position.set(0, -0.02, 0.35);
  scene.add(floor);
  const ring = new three.Mesh(new three.TorusGeometry(1.1, 0.012, 8, 96), accent);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.002, 0.35);
  scene.add(ring);

  // ── Cuerpo ────────────────────────────────────────────────
  const man = buildMannequin(three);
  scene.add(man.root);
  man.spine.rotation.x = 0.1; // ligera inclinación hacia delante

  // Cable (de la polea al agarre)
  const CABLE_LEN = 1;
  const cable = new three.Mesh(new three.CylinderGeometry(0.0075, 0.0075, CABLE_LEN, 8), mats.shorts);
  cable.material = new three.MeshStandardMaterial({ color: 0xdadde2, metalness: 0.6, roughness: 0.35 });
  scene.add(cable);

  // ── Agarre ────────────────────────────────────────────────
  const fists: Record<"left" | "right", THREE.Group> = {
    left: buildFist(three, mats.skin, mats.deep, 1),
    right: buildFist(three, mats.skin, mats.deep, grip === "bar" ? -1 : 1),
  };
  man.arms.left.grip.add(fists.left);
  man.arms.right.grip.add(fists.right);

  const hand = {
    left: new three.Vector3(),
    right: new three.Vector3(),
  };

  // Barra recta
  let bar: THREE.Group | null = null;
  // Cuerda
  const strands: THREE.Mesh[] = [];
  const stoppers: THREE.Mesh[] = [];
  const swivel = new three.Group();
  const clip = new three.Mesh(new three.TorusGeometry(0.025, 0.006, 8, 20), steel);
  swivel.add(clip);
  const clip2 = new three.Mesh(new three.CylinderGeometry(0.012, 0.016, 0.05, 12), steel);
  clip2.position.y = -0.04;
  swivel.add(clip2);
  const hook = swivel;
  scene.add(hook);

  if (grip === "bar") {
    bar = new three.Group();
    const BAR_LEN = 0.62;
    const shaft = new three.Mesh(new three.CylinderGeometry(0.0145, 0.0145, BAR_LEN, 20), steel);
    shaft.rotation.z = Math.PI / 2;
    bar.add(shaft);
    // Moleteado y topes
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const k = new three.Mesh(new three.CylinderGeometry(0.0165, 0.0165, 0.006, 16), dark);
        k.rotation.z = Math.PI / 2;
        k.position.x = s * (0.19 + i * 0.012);
        bar.add(k);
      }
      const cap = new three.Mesh(new three.CylinderGeometry(0.02, 0.02, 0.03, 16), accent);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = s * (BAR_LEN / 2 + 0.005);
      bar.add(cap);
    }
    scene.add(bar);
    // Puños con los dedos a lo largo de la barra
    for (const f of [fists.left, fists.right]) {
      // El eje del puño queda a lo largo de la barra; el dorso, hacia la muñeca
      f.rotation.z = -Math.PI / 2;
    }
  } else {
    for (let i = 0; i < 2; i++) {
      const pts: THREE.Vector3[] = [];
      const N = 48;
      for (let k = 0; k <= N; k++) {
        const y = (k / N - 0.5) * 1;
        const a = (k / N) * Math.PI * 2 * 9;
        pts.push(new three.Vector3(Math.cos(a) * 0.006, y, Math.sin(a) * 0.006));
      }
      const geo = new three.TubeGeometry(new three.CatmullRomCurve3(pts), 160, 0.0105, 8, false);
      const strand = new three.Mesh(
        geo,
        new three.MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.9, metalness: 0 }),
      );
      scene.add(strand);
      strands.push(strand);
      const stopper = new three.Mesh(new three.SphereGeometry(0.026, 20, 14), accent);
      stopper.scale.set(1, 1.25, 1);
      scene.add(stopper);
      stoppers.push(stopper);
    }
    for (const f of [fists.left, fists.right]) f.position.y = 0.0;
  }

  // ── Cámara ────────────────────────────────────────────────
  const camera = new three.PerspectiveCamera(30, 1, 0.1, 20);
  const target = new three.Vector3(0.02, 1.2, 0.22);

  const tmpA = new three.Vector3();
  const tmpB = new three.Vector3();
  const tmpC = new three.Vector3();

  function poseArm(rig: ArmRig, ext: number) {
    // Codo pegado al cuerpo: el brazo apenas se mueve, el antebrazo hace el trabajo.
    rig.shoulder.rotation.x = -0.14 + 0.06 * ext;
    rig.shoulder.rotation.z = rig.side * (grip === "rope" ? 0.05 : 0.03);
    rig.elbow.rotation.x = ELBOW_TOP + (ELBOW_BOTTOM - ELBOW_TOP) * ext;
    // En la cuerda las muñecas se abren al final del recorrido
    rig.elbow.rotation.z = grip === "rope" ? rig.side * 0.32 * smooth((ext - 0.35) / 0.65) : 0;
    // El tríceps se contrae al extender
    const sc = 1 + 0.16 * ext;
    for (const m of rig.triceps) m.scale.x = (m === rig.triceps[0] ? 0.042 : 0.03) * sc;
    rig.biceps.scale.x = 0.04 * (1 - 0.1 * ext);
  }

  function update(t: number) {
    const ext = repPhase(t);
    poseArm(man.arms.left, ext);
    poseArm(man.arms.right, ext);
    man.spine.rotation.x = 0.1 + 0.03 * ext;
    scene.updateMatrixWorld(true);

    // Colisión simple con el cuerpo: si las manos (y con ellas la cuerda o la
    // barra) se meten en la cadera, los brazos se adelantan hasta quedar fuera.
    for (let k = 0; k < 8; k++) {
      man.arms.left.grip.getWorldPosition(hand.left);
      man.arms.right.grip.getWorldPosition(hand.right);
      const minZ = Math.min(hand.left.z, hand.right.z);
      const limit = hand.left.y < BODY_FRONT.hipTop ? BODY_FRONT.hips : BODY_FRONT.torso;
      if (minZ >= limit) break;
      for (const rig of [man.arms.left, man.arms.right]) rig.shoulder.rotation.x -= 0.035;
      scene.updateMatrixWorld(true);
    }
    tmpA.addVectors(hand.left, hand.right).multiplyScalar(0.5);

    if (grip === "bar" && bar) {
      // La barra es rígida: sigue el punto medio de las manos
      bar.position.copy(tmpA);
      hook.position.copy(tmpA).add(tmpB.set(0, 0.075, 0));
      between(three, cable, PULLEY, hook.position, CABLE_LEN);
    } else {
      // Cuerda: argolla arriba y dos cabos que salen a cada mano
      hook.position.copy(tmpA).add(tmpB.set(0, 0.2, 0));
      hook.position.z = Math.max(hook.position.z, BODY_FRONT.torso + 0.03);
      between(three, cable, PULLEY, hook.position, CABLE_LEN);
      const hands = [hand.left, hand.right];
      for (let i = 0; i < 2; i++) {
        const h = hands[i];
        const end = tmpC.copy(h).addScaledVector(tmpB.subVectors(h, hook.position).normalize(), 0.12);
        between(three, strands[i], hook.position, end, 1);
        stoppers[i].position.copy(end).addScaledVector(tmpB, 0.015);
        // El puño sigue el cabo (eje Y) con el dorso hacia la muñeca (-X)
        const fist = i === 0 ? fists.left : fists.right;
        const rig = i === 0 ? man.arms.left : man.arms.right;
        const yAxis = tmpB.clone().normalize().negate();
        const toWrist = rig.elbow.getWorldPosition(new three.Vector3()).sub(h).normalize();
        const xAxis = toWrist.addScaledVector(yAxis, -toWrist.dot(yAxis)).normalize().negate();
        const zAxis = new three.Vector3().crossVectors(xAxis, yAxis);
        const worldQ = new three.Quaternion().setFromRotationMatrix(
          new three.Matrix4().makeBasis(xAxis, yAxis, zAxis),
        );
        const parent = fist.parent as THREE.Object3D;
        const parentQ = parent.getWorldQuaternion(new three.Quaternion());
        fist.quaternion.copy(parentQ.invert().multiply(worldQ));
      }
    }

    // Cámara: órbita lenta alrededor del ejercicio para que se lea el volumen
    const a = 0.62 + Math.sin(t * 0.35) * 0.22;
    const r = 2.95;
    camera.position.set(Math.sin(a) * r, 1.55, 0.2 + Math.cos(a) * r);
    camera.lookAt(target);
  }

  function dispose() {
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }

  update(0);
  return { scene, camera, update, dispose };
}
