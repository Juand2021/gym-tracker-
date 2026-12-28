/**
 * Revisa los ejercicios guardados en Firestore: qué nombres hay, a qué familia y variante pertenecen,
 * cuáles no reconoce la app y qué series aún no tienen sus etiquetas (familyId y variant).
 *
 * Uso (desde la raíz del proyecto):
 *   node --env-file=.env.local --experimental-strip-types scripts/audit-exercises.ts            # solo lee e informa
 *   node --env-file=.env.local --experimental-strip-types scripts/audit-exercises.ts --write    # etiqueta los entrenos antiguos
 *
 * Con --write: guarda antes una copia en .data/, solo cambia exercise/familyId/variant del campo `sets`
 * (nunca peso, repeticiones, orden ni ids), no borra nada y no toca la subcolección `sets`.
 * No es obligatorio: la app calcula familia y variante al leer. Costo: 1 lectura por entreno.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { exerciseTags } from "../src/lib/exercise-tags.ts";
import { buildFamilies } from "../src/lib/exercise-families.ts";

const require = createRequire(import.meta.url);
const { initializeApp, cert } = require("firebase-admin/app") as typeof import("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore") as typeof import("firebase-admin/firestore");
type CollectionReference = import("firebase-admin/firestore").CollectionReference;
type RawSet = Record<string, unknown>;

const WRITE = process.argv.includes("--write");
const KNOWN = new Set(buildFamilies().flatMap((f) => f.variants.map((v) => v.exercise)));

function connect() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("Falta FIREBASE_SERVICE_ACCOUNT en .env.local");
  const sa = JSON.parse(raw) as { project_id: string; client_email: string; private_key: string };
  initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key.replace(/\\n/g, "\n") }) });
  return getFirestore();
}

const needsTags = (s: RawSet) => {
  const t = exerciseTags(String(s.exercise ?? ""));
  return s.exercise !== t.exercise || s.familyId !== t.familyId || s.variant !== t.variant;
};

async function audit(label: string, col: CollectionReference) {
  const snap = await col.get();
  const names = new Map<string, number>();
  const pending: typeof snap.docs = [];
  let oldFormat = 0;
  let badSets = 0;
  for (const doc of snap.docs) {
    const sets = doc.data().sets as RawSet[] | undefined;
    if (!Array.isArray(sets)) {
      oldFormat++;
      continue;
    }
    for (const s of sets) {
      const name = String(s.exercise ?? "");
      names.set(name, (names.get(name) ?? 0) + 1);
      if (!name || !(Number(s.weightKg) >= 0) || !(Number(s.reps) > 0)) badSets++;
    }
    if (sets.some(needsTags)) pending.push(doc);
  }

  console.log(`\n${label}: ${snap.size} entrenos · por etiquetar ${pending.length} · formato antiguo ${oldFormat} · series con datos inválidos ${badSets}`);
  for (const [name, count] of [...names].sort((a, b) => a[0].localeCompare(b[0], "es"))) {
    const t = exerciseTags(name);
    const flag = KNOWN.has(t.exercise) ? " " : "?";
    const renamed = t.exercise !== name ? ` → ${t.exercise}` : "";
    console.log(`  ${flag} ${String(count).padStart(4)}  ${name}${renamed}  [${t.familyId}${t.variant ? ` · ${t.variant}` : ""}]`);
  }

  if (!WRITE || pending.length === 0) return;
  mkdirSync(".data", { recursive: true });
  const file = `.data/respaldo-${label.replace(/\W+/g, "-")}-${Date.now()}.json`;
  writeFileSync(file, JSON.stringify(pending.map((d) => ({ path: d.ref.path, sets: d.data().sets })), null, 2));
  console.log(`  Respaldo: ${file}`);
  for (const doc of pending) {
    const sets = (doc.data().sets as RawSet[]).map((s) => ({ ...s, ...exerciseTags(String(s.exercise ?? "")) }));
    // Si el entreno cambió desde que se leyó, Firestore rechaza la escritura en vez de pisarlo.
    await doc.ref.update({ sets }, { lastUpdateTime: doc.updateTime });
  }
  console.log(`  Etiquetados: ${pending.length} entrenos`);
}

async function main() {
  const db = connect();
  console.log(WRITE ? "Modo ESCRITURA: etiqueta los entrenos antiguos" : "Solo lectura: no cambia nada");
  await audit("workouts", db.collection("workouts"));
  for (const user of await db.collection("users").listDocuments()) {
    await audit(`users/${user.id}/workouts`, user.collection("workouts"));
  }
  console.log('\n"?" = nombre que no está en el catálogo: se conserva como ejercicio aparte.');
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
