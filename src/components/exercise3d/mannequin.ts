/**
 * MODELO BASE de todas las animaciones de ejercicios (aprobado por Juan Diego).
 * Cualquier ejercicio nuevo usa buildMannequin(): si se cambia aquí (medidas,
 * músculos, uniforme), cambia en todos los ejercicios a la vez. Cada ejercicio
 * solo aporta su equipo (máquina, barra, cuerda…) y su pose animada.
 */
import type * as THREE from "three";

/**
 * Medidas del maniquí en metros (≈1,80 m de alto, mirando hacia +Z, Y arriba).
 * Las escenas de ejercicios las usan para colocar bancos, barras y poleas.
 */
export const MANNEQUIN = {
  height: 1.82,
  /** Altura del pivote del tronco (cadera). */
  spineY: 0.97,
  shoulder: { x: 0.215, y: 1.46 },
  /** Hombro → codo. */
  upperArm: 0.3,
  /** Codo → centro del puño. */
  forearmToGrip: 0.335,
  hip: { x: 0.095, y: 0.93 },
  /** Cadera → rodilla y rodilla → tobillo. */
  thigh: 0.44,
  shin: 0.43,
} as const;

type T = typeof THREE;

export type ArmRig = {
  /** Pivote del hombro: rota el brazo completo. */
  shoulder: THREE.Group;
  /** Pivote del codo: rota el antebrazo (flexión/extensión). */
  elbow: THREE.Group;
  /** Punto donde va el puño (extremo del antebrazo). */
  grip: THREE.Group;
  /** Tríceps (se hinchan al extender el codo). */
  triceps: THREE.Mesh[];
  biceps: THREE.Mesh;
  side: 1 | -1;
};

export type LegRig = {
  hip: THREE.Group;
  knee: THREE.Group;
  /** Tobillo: rota el pie. */
  foot: THREE.Group;
  side: 1 | -1;
};

export type Mannequin = {
  root: THREE.Group;
  spine: THREE.Group;
  arms: { left: ArmRig; right: ArmRig };
  legs: { left: LegRig; right: LegRig };
};

const SKIN = 0xb9805e;
const MUSCLE = 0xc58a67;
const DEEP = 0x9a6648;

export function makeMaterials(three: T) {
  return {
    skin: new three.MeshStandardMaterial({ color: SKIN, roughness: 0.6, metalness: 0 }),
    muscle: new three.MeshStandardMaterial({ color: MUSCLE, roughness: 0.52, metalness: 0 }),
    deep: new three.MeshStandardMaterial({ color: DEEP, roughness: 0.65, metalness: 0 }),
    shorts: new three.MeshStandardMaterial({ color: 0xf2f2f4, roughness: 0.8 }),
    jersey: new three.MeshStandardMaterial({ color: 0xc8141b, roughness: 0.72 }),
    white: new three.MeshStandardMaterial({ color: 0xf6f6f8, roughness: 0.7 }),
    shoe: new three.MeshStandardMaterial({ color: 0xe9e9ee, roughness: 0.6 }),
    sole: new three.MeshStandardMaterial({ color: 0xff7a45, roughness: 0.6 }),
    hair: new three.MeshStandardMaterial({ color: 0x1d140f, roughness: 0.9 }),
  };
}

type Mats = ReturnType<typeof makeMaterials>;

const gauss = (v: number, sigma: number) => Math.exp(-(v * v) / (2 * sigma * sigma));

/**
 * Esfera esculpida: cada vértice (en coordenadas de la esfera unidad) se escala
 * por los radios y luego se desplaza con `shape`. Así cara y pecho son una sola
 * superficie suave en vez de bolas pegadas.
 */
function sculpt(
  three: T,
  mat: THREE.Material,
  r: [number, number, number],
  p: [number, number, number],
  shape: (x: number, y: number, z: number) => [number, number, number],
  segments: [number, number] = [64, 48],
) {
  const geo = new three.SphereGeometry(1, segments[0], segments[1]);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const [dx, dy, dz] = shape(x, y, z);
    pos.setXYZ(i, x * r[0] + dx, y * r[1] + dy, z * r[2] + dz);
  }
  geo.computeVertexNormals();
  const m = new three.Mesh(geo, mat);
  m.position.set(p[0], p[1], p[2]);
  return m;
}

/**
 * Tronco bajo la camiseta: pectorales que bajan en una placa con borde inferior
 * definido, surco del esternón, hombros redondeados y espalda en V (dorsales).
 */
function chestShape(x: number, y: number, z: number): [number, number, number] {
  const front = Math.max(0, z);
  const back = Math.max(0, -z);
  const ax = Math.abs(x);
  // Pectoral: abultado arriba y con un borde inferior más marcado
  const dyPec = y - 0.2;
  const vert = dyPec < 0 ? gauss(dyPec, 0.17) : gauss(dyPec, 0.32);
  let dz = 0.04 * front * gauss(ax - 0.42, 0.3) * vert;
  // Surco del esternón
  dz -= 0.007 * front * gauss(x, 0.07) * gauss(y - 0.15, 0.35);
  // Dorsales: la espalda se abre bajo las axilas
  const dx = Math.sign(x) * 0.022 * gauss(y - 0.05, 0.3) * gauss(z + 0.25, 0.45) * Math.min(1, ax * 1.4);
  // Espalda alta un poco más llena
  dz -= 0.008 * back * gauss(y - 0.35, 0.3);
  return [dx, 0, dz];
}

/** Cabeza en una sola pieza: cráneo, mandíbula marcada, mentón, pómulos, cejas, nariz y labios. */
function headShape(x: number, y: number, z: number): [number, number, number] {
  const front = Math.max(0, z);
  const low = Math.max(0, -y);
  // Mandíbula: la parte baja se estrecha hacia el mentón, con ángulo marcado atrás
  const jawTaper = 1 - 0.16 * Math.min(1, low * 1.1) ** 1.8;
  let dx = x * 0.082 * (jawTaper - 1);
  let dz = 0;
  const dy = 0;
  // Nuca y cuello: la parte de atrás-abajo se recoge
  if (z < 0) dz += z * 0.098 * -0.18 * Math.min(1, low * 1.4);
  // Ángulo de la mandíbula (debajo de las orejas)
  dx += Math.sign(x) * 0.01 * gauss(y + 0.55, 0.16) * gauss(z - 0.05, 0.4);
  // Mentón firme y un poco adelantado
  dz += 0.02 * front * gauss(x, 0.34) * gauss(y + 0.74, 0.2);
  // Arco de las cejas
  dz += 0.009 * front * gauss(y - 0.2, 0.09) * (gauss(x - 0.33, 0.2) + gauss(x + 0.33, 0.2));
  // Cuencas de los ojos
  dz -= 0.004 * front * gauss(y - 0.05, 0.08) * (gauss(x - 0.34, 0.11) + gauss(x + 0.34, 0.11));
  // Pómulos
  dx += Math.sign(x) * 0.005 * gauss(y + 0.12, 0.14) * gauss(Math.abs(x) - 0.75, 0.15) * front;
  // Nariz: puente y punta
  dz += 0.02 * front * gauss(x, 0.09) * gauss(y + 0.18, 0.16);
  dz += 0.01 * front * gauss(x, 0.12) * gauss(y + 0.32, 0.07);
  // Labios y surco de la boca
  dz += 0.005 * front * gauss(x, 0.22) * gauss(y + 0.5, 0.06);
  dz -= 0.004 * front * gauss(x, 0.2) * gauss(y + 0.56, 0.025);
  // Frente un poco más plana
  // Mejillas y boca llenas: el rostro no queda hundido
  dz += 0.008 * front * gauss(y + 0.3, 0.25) * gauss(x, 0.55);
  return [dx, dy, dz];
}

/** Elipsoide: la base de todos los músculos. */
function ell(
  three: T,
  mat: THREE.Material,
  r: [number, number, number],
  p: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
) {
  const m = new three.Mesh(new three.SphereGeometry(1, 28, 20), mat);
  m.scale.set(r[0], r[1], r[2]);
  m.position.set(p[0], p[1], p[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  return m;
}

/** Tramo cónico que cuelga hacia -Y desde su origen. */
function limb(three: T, mat: THREE.Material, rTop: number, rBot: number, len: number) {
  const m = new three.Mesh(new three.CylinderGeometry(rTop, rBot, len, 24, 1), mat);
  m.position.y = -len / 2;
  return m;
}

function buildArm(three: T, mats: Mats, side: 1 | -1): ArmRig {
  const shoulder = new three.Group();
  shoulder.position.set(side * MANNEQUIN.shoulder.x, MANNEQUIN.shoulder.y, 0);

  // Deltoides: frontal, lateral y posterior
  shoulder.add(ell(three, mats.muscle, [0.064, 0.066, 0.066], [side * 0.014, -0.028, 0]));
  shoulder.add(ell(three, mats.muscle, [0.05, 0.075, 0.05], [side * 0.005, -0.03, 0.04], [0.2, 0, 0]));
  shoulder.add(ell(three, mats.muscle, [0.05, 0.07, 0.048], [side * 0.005, -0.03, -0.04], [-0.2, 0, 0]));

  // Brazo superior
  shoulder.add(limb(three, mats.skin, 0.047, 0.04, 0.3));
  const biceps = ell(three, mats.muscle, [0.04, 0.09, 0.042], [0, -0.12, 0.028]);
  shoulder.add(biceps);
  // Tríceps: cabeza larga (atrás) y lateral (fuera), con la forma de herradura
  const tLong = ell(three, mats.muscle, [0.042, 0.105, 0.042], [side * -0.004, -0.115, -0.03]);
  const tLat = ell(three, mats.muscle, [0.03, 0.085, 0.036], [side * 0.034, -0.13, -0.012]);
  shoulder.add(tLong, tLat);

  const elbow = new three.Group();
  elbow.position.y = -MANNEQUIN.upperArm;
  shoulder.add(elbow);
  elbow.add(new three.Mesh(new three.SphereGeometry(0.04, 20, 16), mats.deep));
  // Olécranon (punta del codo)
  elbow.add(ell(three, mats.deep, [0.028, 0.03, 0.03], [0, 0.0, -0.03]));

  // Antebrazo
  elbow.add(limb(three, mats.skin, 0.042, 0.027, 0.27));
  // Braquiorradial y extensores: abultan arriba del antebrazo
  elbow.add(ell(three, mats.muscle, [0.04, 0.095, 0.04], [side * 0.008, -0.075, 0.006]));
  elbow.add(ell(three, mats.muscle, [0.03, 0.08, 0.034], [side * -0.012, -0.085, -0.014]));
  // Muñeca
  elbow.add(ell(three, mats.deep, [0.03, 0.022, 0.026], [0, -0.265, 0]));

  const grip = new three.Group();
  grip.position.y = -MANNEQUIN.forearmToGrip;
  elbow.add(grip);

  return { shoulder, elbow, grip, triceps: [tLong, tLat], biceps, side };
}

function buildLeg(three: T, mats: Mats, side: 1 | -1) {
  const hip = new three.Group();
  hip.position.set(side * MANNEQUIN.hip.x, MANNEQUIN.hip.y, 0);
  hip.rotation.x = 0.03;
  // Muslo: piel; el short (blanco) lo cubre hasta media pierna
  hip.add(limb(three, mats.skin, 0.075, 0.058, 0.44));
  hip.add(ell(three, mats.muscle, [0.058, 0.1, 0.058], [side * 0.008, -0.345, 0.02]));
  hip.add(ell(three, mats.muscle, [0.038, 0.095, 0.042], [side * 0.046, -0.335, 0.0]));
  hip.add(ell(three, mats.muscle, [0.05, 0.095, 0.046], [side * -0.004, -0.335, -0.032]));
  hip.add(limb(three, mats.shorts, 0.1, 0.092, 0.27));
  // Ribete como un aro (sin tapas): no comparte caras con el short, así no parpadea
  const hem = new three.Mesh(new three.TorusGeometry(0.091, 0.009, 10, 36), mats.jersey);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = -0.262;
  hip.add(hem);
  const knee = new three.Group();
  knee.position.y = -MANNEQUIN.thigh;
  knee.rotation.x = -0.03;
  hip.add(knee);
  knee.add(new three.Mesh(new three.SphereGeometry(0.058, 20, 16), mats.deep));
  knee.add(limb(three, mats.skin, 0.055, 0.036, 0.42));
  // Gemelos
  knee.add(ell(three, mats.muscle, [0.05, 0.11, 0.052], [side * 0.018, -0.13, -0.034]));
  knee.add(ell(three, mats.muscle, [0.04, 0.1, 0.045], [side * -0.012, -0.14, -0.03]));
  // Medias rojas con franja blanca
  const sock = limb(three, mats.jersey, 0.05, 0.04, 0.2);
  sock.position.y = -0.22 - 0.1;
  knee.add(sock);
  const sockBand = new three.Mesh(new three.CylinderGeometry(0.0505, 0.0505, 0.02, 24), mats.white);
  sockBand.position.y = -0.235;
  knee.add(sockBand);
  // Tenis
  const foot = new three.Group();
  foot.position.y = -MANNEQUIN.shin;
  knee.add(foot);
  const shoe = new three.Mesh(new three.BoxGeometry(0.095, 0.06, 0.25), mats.shoe);
  shoe.position.set(0, -0.02, 0.05);
  foot.add(shoe);
  const sole = new three.Mesh(new three.BoxGeometry(0.1, 0.018, 0.26), mats.sole);
  sole.position.set(0, -0.058, 0.05);
  foot.add(sole);
  return { hip, knee, foot, side } as LegRig;
}

export function buildMannequin(three: T): Mannequin {
  const mats = makeMaterials(three);
  const root = new three.Group();

  const legL = buildLeg(three, mats, -1);
  const legR = buildLeg(three, mats, 1);
  root.add(legL.hip, legR.hip);

  // Tronco (se inclina como una pieza desde la cadera)
  const spine = new three.Group();
  spine.position.y = MANNEQUIN.spineY;
  root.add(spine);
  const at = (y: number) => y - MANNEQUIN.spineY;

  // Pelvis con short
  spine.add(ell(three, mats.shorts, [0.172, 0.118, 0.118], [0, at(0.97), 0]));
  const waist = new three.Mesh(new three.CylinderGeometry(0.158, 0.168, 0.03, 32), mats.jersey);
  waist.scale.z = 0.72;
  waist.position.y = at(1.05);
  spine.add(waist);
  // Camiseta sin mangas (esqueleto): abdomen y caja torácica
  spine.add(ell(three, mats.jersey, [0.15, 0.17, 0.104], [0, at(1.13), 0]));
  spine.add(sculpt(three, mats.jersey, [0.2, 0.215, 0.132], [0, at(1.35), -0.005], chestShape));
  // Oblicuos marcan la tela a los lados
  for (const s of [-1, 1]) {
    spine.add(ell(three, mats.jersey, [0.04, 0.1, 0.078], [s * 0.118, at(1.15), 0.0], [0, 0, s * -0.15]));
  }
  // Cuello de la camiseta y vivos blancos
  const collar = new three.Mesh(new three.TorusGeometry(0.075, 0.012, 10, 32), mats.white);
  collar.rotation.x = Math.PI / 2 - 0.25;
  collar.scale.set(1, 1.1, 1);
  collar.position.set(0, at(1.52), 0.025);
  spine.add(collar);
  for (const s of [-1, 1]) {
    const trim = new three.Mesh(new three.TorusGeometry(0.06, 0.007, 8, 28), mats.white);
    trim.rotation.y = Math.PI / 2;
    trim.scale.set(1, 1.15, 0.75);
    trim.position.set(s * 0.17, at(1.41), 0);
    spine.add(trim);
  }
  // Escudo en el pecho (lado izquierdo del jugador)
  spine.add(buildCrest(three, at(1.405)));
  spine.add(ell(three, mats.skin, [0.1, 0.042, 0.06], [0, at(1.5), -0.035]));
  for (const s of [-1, 1]) {
    spine.add(ell(three, mats.muscle, [0.07, 0.026, 0.048], [s * 0.1, at(1.495), -0.02], [0, 0, s * 0.3]));
  }

  // Cuello y cabeza
  const neck = new three.Mesh(new three.CylinderGeometry(0.058, 0.07, 0.15, 24), mats.skin);
  neck.position.set(0, at(1.585), 0.012);
  neck.rotation.x = 0.12;
  spine.add(neck);
  const head = new three.Group();
  head.position.set(0, at(1.705), 0.018);
  head.scale.setScalar(1.1);
  spine.add(head);
  head.add(sculpt(three, mats.skin, [0.082, 0.108, 0.098], [0, 0, 0], headShape));
  for (const s of [-1, 1]) {
    // Orejas pegadas al cráneo
    head.add(ell(three, mats.skin, [0.008, 0.026, 0.017], [s * 0.081, -0.008, -0.006], [0, s * 0.25, 0]));
    // Ojos dentro de las cuencas y cejas finas
    head.add(ell(three, mats.hair, [0.0085, 0.006, 0.004], [s * 0.028, -0.002, 0.089]));
    head.add(ell(three, mats.hair, [0.017, 0.0035, 0.005], [s * 0.029, 0.02, 0.095], [0, 0, s * -0.12]));
  }
  // Boca: labios apenas más oscuros
  head.add(ell(three, mats.deep, [0.019, 0.0042, 0.006], [0, -0.056, 0.093]));
  // Cabello corto: casquete sobre la parte alta del cráneo
  const hair = new three.Mesh(
    new three.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.42),
    mats.hair,
  );
  hair.scale.set(0.086, 0.112, 0.103);
  hair.position.set(0, 0.006, -0.006);
  hair.rotation.x = -0.22;
  head.add(hair);

  // Brazos
  const left = buildArm(three, mats, -1);
  const right = buildArm(three, mats, 1);
  spine.add(left.shoulder, right.shoulder);
  // Los hombros están en coordenadas del mundo: pásalos al espacio del tronco.
  left.shoulder.position.y -= MANNEQUIN.spineY;
  right.shoulder.position.y -= MANNEQUIN.spineY;

  return { root, spine, arms: { left, right }, legs: { left: legL, right: legR } };
}

/**
 * Puño cerrado alrededor de un agarre que pasa por el eje Y del puño.
 * El dorso de la mano queda hacia -X (hacia la muñeca); los cuatro dedos
 * son arcos que envuelven el agarre y el pulgar cierra por el otro lado.
 * `thumbSide` (+1/-1) dice hacia qué extremo del eje Y queda el pulgar.
 */
export function buildFist(three: T, mat: THREE.Material, deep: THREE.Material, thumbSide: 1 | -1 = 1) {
  const g = new three.Group();
  // Dorso y palma: una pieza redondeada entre la muñeca y el agarre
  const back = ell(three, mat, [0.03, 0.046, 0.024], [-0.03, 0, 0.002]);
  g.add(back);
  // Dedos: índice (junto al pulgar) más grueso, meñique más fino y corto
  const fingers = [
    { y: 0.027, tube: 0.0092, arc: 1.42 },
    { y: 0.009, tube: 0.0095, arc: 1.45 },
    { y: -0.009, tube: 0.009, arc: 1.42 },
    { y: -0.026, tube: 0.008, arc: 1.36 },
  ];
  for (const f of fingers) {
    const y = f.y * thumbSide;
    const finger = new three.Mesh(
      new three.TorusGeometry(0.0225, f.tube, 10, 24, Math.PI * f.arc),
      mat,
    );
    // Arranca en el dorso (-X), pasa por delante (+Z) y cierra atrás
    finger.rotation.set(-Math.PI / 2, Math.PI, 0, "YXZ");
    finger.position.y = y;
    g.add(finger);
    // Nudillo
    g.add(ell(three, deep, [0.011, 0.0095, 0.0105], [-0.022, y, 0.015]));
    // Uña/punta del dedo, apenas visible donde termina el arco
    g.add(ell(three, deep, [0.006, f.tube * 0.8, 0.005], [-0.018, y, -0.018]));
  }
  // Pulgar: arco corto que cierra por detrás sobre el índice
  const thumb = new three.Mesh(new three.TorusGeometry(0.022, 0.0095, 10, 20, Math.PI * 0.75), mat);
  thumb.rotation.set(-Math.PI / 2, Math.PI, 0, "YXZ");
  thumb.scale.z = -1;
  thumb.position.y = 0.043 * thumbSide;
  g.add(thumb);
  g.add(ell(three, mat, [0.016, 0.014, 0.014], [-0.03, 0.04 * thumbSide, -0.014]));
  return g;
}

/** Escudo de Independiente Santa Fe (imagen en public/exercises) sobre el pecho izquierdo. */
function buildCrest(three: T, y: number) {
  const tex = new three.TextureLoader().load("/exercises/escudo-santa-fe.png");
  tex.colorSpace = three.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new three.Mesh(
    new three.PlaneGeometry(0.068, 0.087),
    new three.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, roughness: 0.7 }),
  );
  m.position.set(0.09, y, 0.152);
  m.rotation.y = 0.16;
  return m;
}

/**
 * IK de dos huesos: coloca el puño del brazo en `target` (mundo), con el codo
 * apuntando hacia `pole` (dirección en el mundo). Sirve para cualquier
 * ejercicio: basta con decir dónde van las manos.
 */
export function solveArmIK(
  three: T,
  rig: ArmRig,
  target: THREE.Vector3,
  pole: THREE.Vector3,
) {
  const L1 = MANNEQUIN.upperArm;
  const L2 = MANNEQUIN.forearmToGrip;
  const parent = rig.shoulder.parent as THREE.Object3D;
  parent.updateMatrixWorld(true);
  const S = rig.shoulder.getWorldPosition(new three.Vector3());
  const toT = new three.Vector3().subVectors(target, S);
  const d = Math.min(Math.max(toT.length(), 0.05), L1 + L2 - 0.001);
  const dir = toT.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const perp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const E = S.clone().addScaledVector(dir, a).addScaledVector(perp, h);
  const H = S.clone().addScaledVector(dir, d);

  const down = new three.Vector3(0, -1, 0);
  // Hombro: su -Y apunta al codo (en el espacio del tronco)
  const parentInv = parent.matrixWorld.clone().invert();
  const eLocal = E.clone().applyMatrix4(parentInv).sub(rig.shoulder.position).normalize();
  rig.shoulder.quaternion.setFromUnitVectors(down, eLocal);
  rig.shoulder.updateMatrixWorld(true);
  // Codo: su -Y apunta a la mano (en el espacio del hombro)
  const shInv = rig.shoulder.matrixWorld.clone().invert();
  const hLocal = H.applyMatrix4(shInv).sub(rig.elbow.position).normalize();
  rig.elbow.quaternion.setFromUnitVectors(down, hLocal);
  rig.elbow.updateMatrixWorld(true);
}

/** Gira `node` hasta la orientación de ejes `x`, `y`, `z` (en el mundo). */
function setWorldBasis(
  three: T,
  node: THREE.Object3D,
  x: THREE.Vector3,
  y: THREE.Vector3,
  z: THREE.Vector3,
) {
  const world = new three.Quaternion().setFromRotationMatrix(new three.Matrix4().makeBasis(x, y, z));
  const parent = (node.parent as THREE.Object3D).getWorldQuaternion(new three.Quaternion());
  node.quaternion.copy(parent.invert().multiply(world));
  node.updateMatrixWorld(true);
}

/**
 * IK de la pierna: deja el tobillo en `ankle` (mundo) con la rodilla apuntando
 * hacia `pole`. La rodilla solo dobla en su bisagra, como una de verdad.
 */
export function solveLegIK(three: T, rig: LegRig, ankle: THREE.Vector3, pole: THREE.Vector3) {
  const L1 = MANNEQUIN.thigh;
  const L2 = MANNEQUIN.shin;
  (rig.hip.parent as THREE.Object3D).updateMatrixWorld(true);
  const H = rig.hip.getWorldPosition(new three.Vector3());
  const dir = new three.Vector3().subVectors(ankle, H);
  const d = Math.min(Math.max(dir.length(), 0.1), L1 + L2 - 0.001);
  dir.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const front = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const K = H.clone().addScaledVector(dir, a).addScaledVector(front, h);
  const A = H.clone().addScaledVector(dir, d);
  // Bisagra: eje común al muslo y a la canilla
  const hinge = new three.Vector3().crossVectors(front, dir).normalize();
  for (const [node, from, to] of [
    [rig.hip, H, K],
    [rig.knee, K, A],
  ] as const) {
    const up = new three.Vector3().subVectors(from, to).normalize();
    setWorldBasis(three, node, hinge, up, new three.Vector3().crossVectors(hinge, up));
  }
}

/** Orienta el pie en el mundo: `toes` hacia dónde apunta y `up` el lado contrario a la suela. */
export function orientFoot(three: T, rig: LegRig, toes: THREE.Vector3, up: THREE.Vector3) {
  const y = up.clone().normalize();
  const x = new three.Vector3().crossVectors(y, toes).normalize();
  setWorldBasis(three, rig.foot, x, y, new three.Vector3().crossVectors(x, y));
}

/**
 * Orienta un puño en el mundo: su eje (Y) a lo largo del agarre y el dorso
 * (-X) hacia la muñeca. `axis` es la dirección del agarre (barra, manija…).
 */
export function orientFist(three: T, fist: THREE.Object3D, rig: ArmRig, axis: THREE.Vector3) {
  const hand = rig.grip.getWorldPosition(new three.Vector3());
  const yAxis = axis.clone().normalize();
  const toWrist = rig.elbow.getWorldPosition(new three.Vector3()).sub(hand).normalize();
  const xAxis = toWrist.addScaledVector(yAxis, -toWrist.dot(yAxis)).normalize().negate();
  const zAxis = new three.Vector3().crossVectors(xAxis, yAxis);
  const worldQ = new three.Quaternion().setFromRotationMatrix(
    new three.Matrix4().makeBasis(xAxis, yAxis, zAxis),
  );
  const parentQ = (fist.parent as THREE.Object3D).getWorldQuaternion(new three.Quaternion());
  fist.quaternion.copy(parentQ.invert().multiply(worldQ));
}
