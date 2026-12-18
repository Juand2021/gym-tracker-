import type * as THREE from "three";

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

export type Mannequin = {
  root: THREE.Group;
  spine: THREE.Group;
  arms: { left: ArmRig; right: ArmRig };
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
  shoulder.position.set(side * 0.215, 1.46, 0);

  // Deltoides: frontal, lateral y posterior
  shoulder.add(ell(three, mats.muscle, [0.066, 0.075, 0.068], [side * 0.012, -0.01, 0]));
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
  elbow.position.y = -0.3;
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
  grip.position.y = -0.3;
  elbow.add(grip);

  return { shoulder, elbow, grip, triceps: [tLong, tLat], biceps, side };
}

function buildLeg(three: T, mats: Mats, side: 1 | -1) {
  const hip = new three.Group();
  hip.position.set(side * 0.095, 0.93, 0);
  hip.rotation.x = 0.03;
  // Muslo: piel; el short (blanco) lo cubre hasta media pierna
  hip.add(limb(three, mats.skin, 0.075, 0.058, 0.44));
  hip.add(ell(three, mats.muscle, [0.058, 0.1, 0.058], [side * 0.008, -0.345, 0.02]));
  hip.add(ell(three, mats.muscle, [0.038, 0.095, 0.042], [side * 0.046, -0.335, 0.0]));
  hip.add(ell(three, mats.muscle, [0.05, 0.095, 0.046], [side * -0.004, -0.335, -0.032]));
  hip.add(limb(three, mats.shorts, 0.1, 0.092, 0.27));
  const hem = new three.Mesh(new three.CylinderGeometry(0.096, 0.095, 0.022, 28, 1), mats.jersey);
  hem.position.y = -0.27 + 0.011;
  hip.add(hem);
  const knee = new three.Group();
  knee.position.y = -0.44;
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
  foot.position.y = -0.43;
  knee.add(foot);
  const shoe = new three.Mesh(new three.BoxGeometry(0.095, 0.06, 0.25), mats.shoe);
  shoe.position.set(0, -0.02, 0.05);
  foot.add(shoe);
  const sole = new three.Mesh(new three.BoxGeometry(0.1, 0.018, 0.26), mats.sole);
  sole.position.set(0, -0.058, 0.05);
  foot.add(sole);
  return hip;
}

export function buildMannequin(three: T): Mannequin {
  const mats = makeMaterials(three);
  const root = new three.Group();

  root.add(buildLeg(three, mats, 1), buildLeg(three, mats, -1));

  // Tronco (se inclina como una pieza desde la cadera)
  const spine = new three.Group();
  spine.position.y = 0.97;
  root.add(spine);
  const at = (y: number) => y - 0.97;

  // Pelvis con short
  spine.add(ell(three, mats.shorts, [0.172, 0.118, 0.118], [0, at(0.97), 0]));
  const waist = new three.Mesh(new three.CylinderGeometry(0.158, 0.168, 0.03, 32), mats.jersey);
  waist.scale.z = 0.72;
  waist.position.y = at(1.05);
  spine.add(waist);
  // Camiseta sin mangas (esqueleto): abdomen y caja torácica
  spine.add(ell(three, mats.jersey, [0.15, 0.17, 0.104], [0, at(1.13), 0]));
  spine.add(ell(three, mats.jersey, [0.205, 0.215, 0.138], [0, at(1.35), -0.005]));
  // Oblicuos y pectorales marcan la tela
  for (const s of [-1, 1]) {
    spine.add(ell(three, mats.jersey, [0.04, 0.1, 0.078], [s * 0.118, at(1.15), 0.0], [0, 0, s * -0.15]));
    spine.add(ell(three, mats.jersey, [0.09, 0.075, 0.05], [s * 0.088, at(1.385), 0.095], [0.1, s * -0.12, s * 0.05]));
  }
  // Dorsales: ensanchan la espalda en V
  for (const s of [-1, 1]) {
    spine.add(ell(three, mats.jersey, [0.058, 0.16, 0.05], [s * 0.165, at(1.3), -0.07], [0, 0, s * 0.18]));
  }
  // Cuello de la camiseta y vivos blancos
  const collar = new three.Mesh(new three.TorusGeometry(0.075, 0.012, 10, 32), mats.white);
  collar.rotation.x = Math.PI / 2 - 0.25;
  collar.scale.set(1, 1.1, 1);
  collar.position.set(0, at(1.52), 0.025);
  spine.add(collar);
  for (const s of [-1, 1]) {
    const trim = new three.Mesh(new three.TorusGeometry(0.072, 0.009, 8, 28), mats.white);
    trim.rotation.y = Math.PI / 2;
    trim.scale.set(1, 1.1, 0.8);
    trim.position.set(s * 0.178, at(1.43), 0);
    spine.add(trim);
  }
  // Escudo en el pecho (lado izquierdo del jugador)
  spine.add(buildCrest(three, at(1.405)));
  spine.add(ell(three, mats.skin, [0.13, 0.06, 0.075], [0, at(1.5), -0.04]));
  for (const s of [-1, 1]) {
    spine.add(ell(three, mats.muscle, [0.07, 0.04, 0.06], [s * 0.1, at(1.52), -0.015], [0, 0, s * 0.5]));
  }

  // Cuello y cabeza
  const neck = new three.Mesh(new three.CylinderGeometry(0.052, 0.058, 0.1, 20), mats.skin);
  neck.position.set(0, at(1.565), 0.005);
  spine.add(neck);
  const head = new three.Group();
  head.position.set(0, at(1.71), 0.015);
  spine.add(head);
  head.add(ell(three, mats.skin, [0.088, 0.112, 0.1], [0, 0, 0]));
  head.add(ell(three, mats.skin, [0.07, 0.06, 0.07], [0, -0.07, 0.025])); // mandíbula
  head.add(ell(three, mats.skin, [0.014, 0.024, 0.02], [0, -0.012, 0.1])); // nariz
  for (const s of [-1, 1]) {
    head.add(ell(three, mats.deep, [0.012, 0.03, 0.02], [s * 0.088, -0.005, 0]));
    head.add(ell(three, mats.deep, [0.03, 0.01, 0.01], [s * 0.035, 0.025, 0.093])); // ceja
  }
  for (const s of [-1, 1]) {
    head.add(ell(three, mats.hair, [0.009, 0.009, 0.006], [s * 0.035, 0.0, 0.097]));
  }
  head.add(ell(three, mats.hair, [0.092, 0.075, 0.1], [0, 0.04, -0.012]));

  // Brazos
  const left = buildArm(three, mats, -1);
  const right = buildArm(three, mats, 1);
  spine.add(left.shoulder, right.shoulder);
  // Los hombros están en coordenadas del mundo: pásalos al espacio del tronco.
  left.shoulder.position.y -= 0.97;
  right.shoulder.position.y -= 0.97;

  return { root, spine, arms: { left, right } };
}

/** Puño cerrado: elipsoide con nudillos y pulgar. Su eje largo es Y. */
export function buildFist(three: T, mat: THREE.Material, deep: THREE.Material) {
  const g = new three.Group();
  g.add(ell(three, mat, [0.04, 0.048, 0.045], [0, 0, 0]));
  for (let i = 0; i < 4; i++) {
    g.add(ell(three, mat, [0.045, 0.011, 0.011], [0, 0.036 - i * 0.024, 0.044]));
  }
  g.add(ell(three, deep, [0.014, 0.032, 0.016], [0, 0.0, -0.046], [0.2, 0, 0]));
  const thumb = ell(three, mat, [0.016, 0.03, 0.016], [0.03, 0.03, 0.02], [0, 0, -0.5]);
  g.add(thumb);
  return g;
}

/** Escudo aproximado (rojo y blanco) dibujado en un canvas; no es el escudo oficial. */
function buildCrest(three: T, y: number) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 300;
  const g = c.getContext("2d")!;
  const shield = new Path2D(
    "M128 8 C170 28 214 30 244 28 L244 150 C244 220 190 266 128 292 C66 266 12 220 12 150 L12 28 C42 30 86 28 128 8 Z",
  );
  g.fillStyle = "#f6f6f8";
  g.fill(shield);
  g.save();
  g.clip(shield);
  g.fillStyle = "#c8141b";
  g.fillRect(0, 0, 256, 150);
  g.fillRect(128, 150, 128, 160);
  g.restore();
  g.lineWidth = 12;
  g.strokeStyle = "#f6f6f8";
  g.stroke(shield);
  g.lineWidth = 5;
  g.strokeStyle = "#7c0b10";
  g.stroke(shield);
  g.fillStyle = "#f6f6f8";
  g.font = "bold 92px Arial, sans-serif";
  g.textAlign = "center";
  g.fillText("SF", 128, 120);
  const tex = new three.CanvasTexture(c);
  tex.colorSpace = three.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new three.Mesh(
    new three.PlaneGeometry(0.07, 0.082),
    new three.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7 }),
  );
  m.position.set(0.09, y, 0.152);
  m.rotation.y = 0.16;
  return m;
}
