import {
  getDemoWorkoutById,
  mergeWithDemoBodyWeight,
  mergeWithDemoWorkouts,
} from "@/lib/demo-seed";
import { isFirebaseConfigured, getDb } from "@/lib/firebase";
import { countReads } from "@/lib/firestore-usage";
import { cachedRead, forgetCached } from "@/lib/server-cache";
import {
  localAppendChatMessage,
  localCreateBodyWeight,
  localCreateChatThread,
  localCreateWorkout,
  localDeleteBodyWeight,
  localDeleteChatThread,
  localDeleteWorkout,
  localGetChatThread,
  localGetWorkout,
  localListBodyWeight,
  localListChatThreads,
  localListWorkouts,
  localUpdateWorkout,
} from "@/lib/local-store";
import type { Profile } from "@/lib/profiles";
import {
  DAY_OPTIONS,
  getExercisesForDay,
  type ArmFocus,
  type DayType,
} from "@/lib/routines";
import type {
  BodyWeightEntry,
  ChatMessage,
  ChatMessageRole,
  ChatThread,
  ChatThreadSummary,
  CreateBodyWeightInput,
  CreateWorkoutInput,
  UpdateWorkoutInput,
  Workout,
  WorkoutSet,
} from "@/lib/types";
import { WorkoutAnalyticsService } from "@/lib/analytics";
import { canonicalExerciseName } from "@/lib/exercise-aliases";
import { embeddedSets, mapSet, setsForDoc, subcollectionSet } from "@/lib/workout-sets";
import type {
  CollectionReference,
  DocumentReference,
  DocumentData,
  Firestore,
} from "firebase-admin/firestore";

function asDayType(value: unknown): DayType | null {
  if (value === "pecho" || value === "espalda" || value === "hombro" || value === "pierna") {
    return value;
  }
  return null;
}

function asArmFocus(value: unknown): ArmFocus | null {
  if (value === "biceps" || value === "triceps") return value;
  return null;
}

export function normalizeExerciseName(raw: string): string {
  return canonicalExerciseName(raw);
}

function includeDemos(profile: Profile): boolean {
  return profile.dataRoot === "legacy";
}

function workoutsCollection(
  db: Firestore,
  profile: Profile,
): CollectionReference<DocumentData> {
  if (profile.dataRoot === "legacy") return db.collection("workouts");
  return db.collection("users").doc(profile.id).collection("workouts");
}

function bodyWeightCollection(
  db: Firestore,
  profile: Profile,
): CollectionReference<DocumentData> {
  if (profile.dataRoot === "legacy") return db.collection("bodyWeight");
  return db.collection("users").doc(profile.id).collection("bodyWeight");
}

function chatThreadsCollection(
  db: Firestore,
  profile: Profile,
): CollectionReference<DocumentData> {
  if (profile.dataRoot === "legacy") return db.collection("chatThreads");
  return db.collection("users").doc(profile.id).collection("chatThreads");
}

/** Orden de ejecución: orderIndex → plantilla del día → setNumber. */
export function sortSetsBySessionOrder(
  sets: WorkoutSet[],
  dayType?: DayType | null,
  armFocus?: ArmFocus | null,
): WorkoutSet[] {
  const template = dayType ? getExercisesForDay(dayType, armFocus) : [];
  const templateIndex = new Map(template.map((name, i) => [name, i]));
  const firstSeen = new Map<string, number>();
  sets.forEach((set, i) => {
    if (!firstSeen.has(set.exercise)) firstSeen.set(set.exercise, i);
  });

  const hasOrderIndex = sets.some((s) => typeof s.orderIndex === "number");

  return [...sets].sort((a, b) => {
    if (hasOrderIndex) {
      const ao = a.orderIndex ?? Number.POSITIVE_INFINITY;
      const bo = b.orderIndex ?? Number.POSITIVE_INFINITY;
      if (ao !== bo) return ao - bo;
    }

    const ae = templateIndex.has(a.exercise)
      ? templateIndex.get(a.exercise)!
      : 1000 + (firstSeen.get(a.exercise) ?? 0);
    const be = templateIndex.has(b.exercise)
      ? templateIndex.get(b.exercise)!
      : 1000 + (firstSeen.get(b.exercise) ?? 0);
    if (ae !== be) return ae - be;

    return a.setNumber - b.setNumber;
  });
}

async function loadSets(
  profile: Profile,
  workoutId: string,
  dayType?: DayType | null,
  armFocus?: ArmFocus | null,
): Promise<WorkoutSet[]> {
  const snap = await workoutsCollection(getDb(), profile)
    .doc(workoutId)
    .collection("sets")
    .get();
  countReads("series de un entreno (formato antiguo)", snap.size);

  const sets = snap.docs.map((doc) =>
    mapSet(doc.id, doc.data() as Record<string, unknown>),
  );
  return sortSetsBySessionOrder(sets, dayType, armFocus);
}

export async function listWorkouts(
  profile: Profile,
  limit = 80,
): Promise<Workout[]> {
  const real = !isFirebaseConfigured()
    ? localListWorkouts(profile.id, limit)
    : await cachedRead(`${profile.id}:workouts:${limit}`, async () => {
        const snap = await workoutsCollection(getDb(), profile)
          .orderBy("date", "desc")
          .limit(limit)
          .get();
        countReads(`listWorkouts(${limit})`, snap.size);
        return Promise.all(
          snap.docs.map(async (doc) => {
            const data = doc.data();
            const dayType = asDayType(data.dayType);
            const armFocus = asArmFocus(data.armFocus);
            return {
              id: doc.id,
              date: String(data.date ?? ""),
              notes: String(data.notes ?? ""),
              createdAt: String(data.createdAt ?? ""),
              dayType,
              armFocus,
              // 1 lectura si las series están dentro del entreno; si no, 1 por serie (formato antiguo).
              sets: embeddedSets(data) ?? (await loadSets(profile, doc.id, dayType, armFocus)),
            } satisfies Workout;
          }),
        );
      });

  const merged = includeDemos(profile)
    ? mergeWithDemoWorkouts(real, limit)
    : real;

  return merged.map((workout) => ({
    ...workout,
    sets: sortSetsBySessionOrder(
      workout.sets.map((s) => ({
        ...s,
        exercise: normalizeExerciseName(s.exercise),
      })),
      workout.dayType,
      workout.armFocus,
    ),
  }));
}

export async function getWorkout(
  profile: Profile,
  id: string,
): Promise<Workout | null> {
  if (includeDemos(profile)) {
    const demo = getDemoWorkoutById(id);
    if (demo) {
      return {
        ...demo,
        sets: sortSetsBySessionOrder(
          demo.sets.map((s) => ({
            ...s,
            exercise: normalizeExerciseName(s.exercise),
          })),
          demo.dayType,
          demo.armFocus,
        ),
      };
    }
  }

  if (!isFirebaseConfigured()) {
    const local = localGetWorkout(profile.id, id);
    return local
      ? {
          ...local,
          sets: sortSetsBySessionOrder(
            local.sets.map((s) => ({
              ...s,
              exercise: normalizeExerciseName(s.exercise),
            })),
            local.dayType,
            local.armFocus,
          ),
        }
      : null;
  }

  const doc = await workoutsCollection(getDb(), profile).doc(id).get();
  countReads("getWorkout", 1);
  if (!doc.exists) return null;
  const data = doc.data()!;
  const dayType = asDayType(data.dayType);
  const armFocus = asArmFocus(data.armFocus);
  const embedded = embeddedSets(data);
  return {
    id: doc.id,
    date: String(data.date ?? ""),
    notes: String(data.notes ?? ""),
    createdAt: String(data.createdAt ?? ""),
    dayType,
    armFocus,
    sets: embedded ? sortSetsBySessionOrder(embedded, dayType, armFocus) : await loadSets(profile, doc.id, dayType, armFocus),
  };
}

export async function createWorkout(
  profile: Profile,
  input: CreateWorkoutInput,
): Promise<Workout> {
  if (!isFirebaseConfigured()) return localCreateWorkout(profile.id, input);

  const ref = workoutsCollection(getDb(), profile).doc();
  const createdAt = new Date().toISOString();
  const payload = {
    date: input.date,
    notes: input.notes ?? "",
    createdAt,
    dayType: input.dayType ?? null,
    armFocus: input.armFocus ?? null,
  };

  // Las series van dentro del entreno (se leen con 1 lectura) y, durante la transición, también
  // en la subcolección como antes, con los mismos ids (permite volver atrás sin perder nada).
  const setRefs = input.sets.map(() => ref.collection("sets").doc());
  const docSets = setsForDoc(input.sets, setRefs.map((r) => r.id));

  const batch = getDb().batch();
  batch.set(ref, { ...payload, sets: docSets });
  docSets.forEach((set, index) => batch.set(setRefs[index], subcollectionSet(set)));

  await batch.commit();
  forgetCached(profile.id);

  return {
    id: ref.id,
    date: payload.date,
    notes: payload.notes,
    createdAt: payload.createdAt,
    dayType: payload.dayType,
    armFocus: payload.armFocus,
    sets: input.sets.map((set, index) => ({
      id: `temp-${index}`,
      ...set,
      exercise: normalizeExerciseName(set.exercise),
      orderIndex: set.orderIndex ?? index,
    })),
  };
}

export async function deleteWorkout(
  profile: Profile,
  id: string,
): Promise<void> {
  if (id.startsWith("demo-")) {
    throw new Error("No se pueden borrar sesiones de demostración");
  }

  if (!isFirebaseConfigured()) {
    localDeleteWorkout(profile.id, id);
    return;
  }

  const ref = workoutsCollection(getDb(), profile).doc(id);
  const batch = getDb().batch();
  for (const setRef of await subcollectionSetRefs(ref)) batch.delete(setRef);
  batch.delete(ref);
  await batch.commit();
  forgetCached(profile.id);
}

/**
 * Referencias de las series en la subcolección. Si el entreno ya trae las series dentro, salen de sus
 * ids (1 lectura); si es del formato antiguo, se lee la subcolección.
 */
async function subcollectionSetRefs(ref: DocumentReference): Promise<DocumentReference[]> {
  const doc = await ref.get();
  countReads("entreno a editar/borrar", 1);
  const embedded = doc.exists ? embeddedSets(doc.data()!) : null;
  if (embedded && embedded.every((s) => !/^s\d+$/.test(s.id))) return embedded.map((s) => ref.collection("sets").doc(s.id));
  const snap = await ref.collection("sets").get();
  countReads("series a editar/borrar (formato antiguo)", snap.size);
  return snap.docs.map((d) => d.ref);
}

export async function updateWorkout(
  profile: Profile,
  id: string,
  input: UpdateWorkoutInput,
): Promise<Workout> {
  if (id.startsWith("demo-")) {
    throw new Error("No se pueden editar sesiones de demostración");
  }

  if (!isFirebaseConfigured()) {
    const updated = localUpdateWorkout(profile.id, id, input);
    if (!updated) throw new Error("No encontrado");
    return updated;
  }

  const ref = workoutsCollection(getDb(), profile).doc(id);
  const existing = await ref.get();
  if (!existing.exists) throw new Error("No encontrado");

  const previous = existing.data()!;
  countReads("entreno a editar", 1);
  const oldSetRefs = await subcollectionSetRefs(ref);

  const setRefs = input.sets.map(() => ref.collection("sets").doc());
  const docSets = setsForDoc(input.sets, setRefs.map((r) => r.id));

  const batch = getDb().batch();
  batch.update(ref, {
    date: input.date,
    notes: input.notes ?? "",
    dayType: input.dayType ?? null,
    armFocus: input.armFocus ?? null,
    sets: docSets,
  });
  oldSetRefs.forEach((r) => batch.delete(r));
  docSets.forEach((set, index) => batch.set(setRefs[index], subcollectionSet(set)));

  await batch.commit();
  forgetCached(profile.id);

  return {
    id,
    date: input.date,
    notes: input.notes ?? "",
    createdAt: String(previous.createdAt ?? ""),
    dayType: input.dayType ?? null,
    armFocus: input.armFocus ?? null,
    sets: input.sets.map((set, index) => ({
      id: `temp-${index}`,
      ...set,
      exercise: normalizeExerciseName(set.exercise),
      orderIndex: set.orderIndex ?? index,
    })),
  };
}

/**
 * Solo las fechas de los entrenos reales desde `fromDate` (YYYY-MM-DD), sin series.
 * En Firestore cuesta 1 lectura por entreno; listWorkouts lee además cada serie (1 lectura por serie),
 * así que para contar días de entreno siempre debe usarse esta.
 */
export async function listWorkoutDates(profile: Profile, fromDate: string): Promise<string[]> {
  if (!isFirebaseConfigured()) {
    return localListWorkouts(profile.id, 400)
      .map((w) => w.date.slice(0, 10))
      .filter((d) => d >= fromDate);
  }
  const snap = await workoutsCollection(getDb(), profile).where("date", ">=", fromDate).select("date").get();
  countReads("fechas de entreno", snap.size);
  return snap.docs.map((doc) => String(doc.data().date ?? "").slice(0, 10)).filter(Boolean);
}

export async function listBodyWeight(
  profile: Profile,
  limit = 90,
): Promise<BodyWeightEntry[]> {
  const real = !isFirebaseConfigured()
    ? localListBodyWeight(profile.id, limit)
    : await cachedRead(`${profile.id}:bodyWeight:${limit}`, async () => {
        const snap = await bodyWeightCollection(getDb(), profile)
          .orderBy("date", "desc")
          .limit(limit)
          .get();
        countReads(`listBodyWeight(${limit})`, snap.size);
        return snap.docs.map((doc) => {
          const data = doc.data();
          return {
            id: doc.id,
            date: String(data.date ?? ""),
            weightKg: Number(data.weightKg ?? 0),
          };
        });
      });

  return includeDemos(profile) ? mergeWithDemoBodyWeight(real, limit) : real;
}

export async function createBodyWeight(
  profile: Profile,
  input: CreateBodyWeightInput,
): Promise<BodyWeightEntry> {
  if (!isFirebaseConfigured()) {
    return localCreateBodyWeight(profile.id, input);
  }

  const ref = bodyWeightCollection(getDb(), profile).doc();
  const payload = {
    date: input.date,
    weightKg: input.weightKg,
  };
  await ref.set(payload);
  forgetCached(profile.id);
  return { id: ref.id, ...payload };
}

export async function deleteBodyWeight(
  profile: Profile,
  id: string,
): Promise<void> {
  if (id.startsWith("demo-")) return;

  if (!isFirebaseConfigured()) {
    localDeleteBodyWeight(profile.id, id);
    return;
  }
  await bodyWeightCollection(getDb(), profile).doc(id).delete();
  forgetCached(profile.id);
}

function formatSessionForAi(workout: Workout): string {
  const ordered = sortSetsBySessionOrder(
    workout.sets,
    workout.dayType,
    workout.armFocus,
  );

  const exerciseOrder: string[] = [];
  const setsByExercise = new Map<string, WorkoutSet[]>();
  for (const set of ordered) {
    if (!setsByExercise.has(set.exercise)) {
      setsByExercise.set(set.exercise, []);
      exerciseOrder.push(set.exercise);
    }
    setsByExercise.get(set.exercise)!.push(set);
  }

  const day = workout.dayType
    ? ` [${workout.dayType}${workout.armFocus ? `/${workout.armFocus}` : ""}]`
    : "";
  const header = `Sesión ${workout.date}${day}${
    workout.notes ? ` — ${workout.notes}` : ""
  }`;

  if (exerciseOrder.length === 0) {
    return `${header}\n  (sin series)`;
  }

  const orderLine = `Orden de ejecución (1 = primero del día; el usuario registra en este mismo orden): ${exerciseOrder
    .map((name, i) => `${i + 1}) ${name}`)
    .join(" → ")}`;

  const body = exerciseOrder
    .map((exercise, index) => {
      const sets = setsByExercise.get(exercise)!;
      const setLines = sets
        .map((s) => `     serie ${s.setNumber}: ${s.weightKg}kg x ${s.reps}`)
        .join("\n");
      return `  ${index + 1}. ${exercise}\n${setLines}`;
    })
    .join("\n");

  return `${header}\n${orderLine}\n${body}`;
}

function formatRoutineTemplates(): string {
  const blocks = DAY_OPTIONS.map((day) => {
    if (day.id === "hombro") {
      const base = getExercisesForDay("hombro");
      const withBiceps = getExercisesForDay("hombro", "biceps");
      const withTriceps = getExercisesForDay("hombro", "triceps");
      return [
        `Plantilla ${day.label}:`,
        `  Base: ${base.map((e, i) => `${i + 1}. ${e}`).join(" | ")}`,
        `  + Bíceps: ${withBiceps.map((e, i) => `${i + 1}. ${e}`).join(" | ")}`,
        `  + Tríceps: ${withTriceps.map((e, i) => `${i + 1}. ${e}`).join(" | ")}`,
      ].join("\n");
    }

    const exercises = getExercisesForDay(day.id);
    return `Plantilla ${day.label}: ${exercises
      .map((e, i) => `${i + 1}. ${e}`)
      .join(" | ")}`;
  });

  return blocks.join("\n");
}

// -------------------------------------------------------------
// AI Chat Threads (Firestore & Local)
// -------------------------------------------------------------

export async function listChatThreads(
  profile: Profile,
): Promise<ChatThreadSummary[]> {
  if (!isFirebaseConfigured()) {
    return localListChatThreads(profile.id);
  }

  try {
    const db = getDb();
    const snapshot = await chatThreadsCollection(db, profile)
      .orderBy("updatedAt", "desc")
      .limit(50)
      .get();
    countReads("listChatThreads", snapshot.size);

    return snapshot.docs.map((doc) => {
      const data = doc.data();
      const messages = (data.messages ?? []) as ChatMessage[];
      const lastMsg = messages[messages.length - 1];
      return {
        id: doc.id,
        title: String(data.title ?? "Conversación"),
        createdAt: String(data.createdAt ?? new Date().toISOString()),
        updatedAt: String(data.updatedAt ?? new Date().toISOString()),
        messageCount: messages.length,
        lastMessageSnippet: lastMsg ? lastMsg.content.slice(0, 90) : undefined,
      };
    });
  } catch (error) {
    console.error("Error reading chat threads from Firestore, fallback to local:", error);
    return localListChatThreads(profile.id);
  }
}

export async function getChatThread(
  profile: Profile,
  threadId: string,
): Promise<ChatThread | null> {
  if (!isFirebaseConfigured()) {
    return localGetChatThread(profile.id, threadId);
  }

  try {
    const db = getDb();
    const doc = await chatThreadsCollection(db, profile).doc(threadId).get();
    countReads("getChatThread", 1);
    if (!doc.exists) return null;
    const data = doc.data()!;
    return {
      id: doc.id,
      title: String(data.title ?? "Conversación"),
      createdAt: String(data.createdAt ?? new Date().toISOString()),
      updatedAt: String(data.updatedAt ?? new Date().toISOString()),
      messages: (data.messages ?? []) as ChatMessage[],
    };
  } catch (error) {
    console.error("Error getting chat thread from Firestore, fallback to local:", error);
    return localGetChatThread(profile.id, threadId);
  }
}

export async function createChatThread(
  profile: Profile,
  title?: string,
  initialMessage?: { role: ChatMessageRole; content: string },
): Promise<ChatThread> {
  if (!isFirebaseConfigured()) {
    return localCreateChatThread(profile.id, title, initialMessage);
  }

  try {
    const db = getDb();
    const now = new Date().toISOString();
    const docRef = chatThreadsCollection(db, profile).doc();
    const messages: ChatMessage[] = [];

    if (initialMessage) {
      messages.push({
        id: db.collection("_").doc().id,
        role: initialMessage.role,
        content: initialMessage.content,
        createdAt: now,
      });
    }

    const thread: ChatThread = {
      id: docRef.id,
      title: title?.trim() || "Nueva conversación",
      createdAt: now,
      updatedAt: now,
      messages,
    };

    await docRef.set({
      title: thread.title,
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
      messages: thread.messages,
    });

    return thread;
  } catch (error) {
    console.error("Error creating chat thread in Firestore, fallback to local:", error);
    return localCreateChatThread(profile.id, title, initialMessage);
  }
}

export async function appendChatMessage(
  profile: Profile,
  threadId: string,
  message: { role: ChatMessageRole; content: string },
  newTitle?: string,
): Promise<{ thread: ChatThread; message: ChatMessage } | null> {
  if (!isFirebaseConfigured()) {
    return localAppendChatMessage(profile.id, threadId, message, newTitle);
  }

  try {
    const db = getDb();
    const docRef = chatThreadsCollection(db, profile).doc(threadId);
    const doc = await docRef.get();
    countReads("appendChatMessage", 1);
    if (!doc.exists) return null;

    const data = doc.data()!;
    const messages = (data.messages ?? []) as ChatMessage[];
    const now = new Date().toISOString();
    const newMsg: ChatMessage = {
      id: db.collection("_").doc().id,
      role: message.role,
      content: message.content,
      createdAt: now,
    };

    messages.push(newMsg);
    const updatedTitle =
      newTitle && (!data.title || data.title === "Nueva conversación")
        ? newTitle
        : data.title;

    await docRef.update({
      messages,
      updatedAt: now,
      title: updatedTitle,
    });

    return {
      thread: {
        id: docRef.id,
        title: updatedTitle,
        createdAt: data.createdAt,
        updatedAt: now,
        messages,
      },
      message: newMsg,
    };
  } catch (error) {
    console.error("Error appending chat message to Firestore, fallback to local:", error);
    return localAppendChatMessage(profile.id, threadId, message, newTitle);
  }
}

export async function deleteChatThread(
  profile: Profile,
  threadId: string,
): Promise<void> {
  if (!isFirebaseConfigured()) {
    return localDeleteChatThread(profile.id, threadId);
  }

  try {
    const db = getDb();
    await chatThreadsCollection(db, profile).doc(threadId).delete();
  } catch (error) {
    console.error("Error deleting chat thread from Firestore, fallback to local:", error);
    return localDeleteChatThread(profile.id, threadId);
  }
}

export async function buildAiContext(profile: Profile): Promise<string> {
  const [workouts, bodyWeight] = await Promise.all([
    listWorkouts(profile, 80),
    listBodyWeight(profile, 40),
  ]);

  const workoutLines = workouts.map(formatSessionForAi);
  const weightLines = bodyWeight.map((b) => `${b.date}: ${b.weightKg} kg`);

  // Extraer KPIs analíticos del WorkoutAnalyticsService
  const distinctExercises = Array.from(
    new Set(workouts.flatMap((w) => w.sets.map((s) => s.exercise))),
  );
  const topExerciseKpis = distinctExercises.slice(0, 8).map((ex: string) => {
    const kpi = WorkoutAnalyticsService.getKpiSummary(workouts, bodyWeight, ex);
    const prSet = kpi.allTimeMaxSet
      ? `${kpi.allTimeMaxSet.weightKg}kg x ${kpi.allTimeMaxSet.reps}`
      : "—";
    return `- ${ex}: 1RM Actual = ${kpi.current1rm ?? "—"}kg | 1RM Récord = ${kpi.allTimeMax1rm ?? "—"}kg (${prSet}) | Progresión = ${kpi.progressionPct != null ? `${kpi.progressionPct > 0 ? "+" : ""}${kpi.progressionPct}%` : "—"}`;
  });

  return [
    `Perfil activo: ${profile.displayName}.`,
    "Convención de pesos del usuario:",
    "- Barra: peso total (barra + discos).",
    "- Mancuernas: peso de UNA sola mancuerna (no la suma de ambas).",
    "- Unilateral/cable: peso de un solo lado.",
    "- Máquina: lo que marca el pin/stack.",
    "- Dominadas/fondos: lastre añadido (0 = solo peso corporal).",
    "",
    "Orden de la rutina:",
    "- El usuario entrena en el mismo orden en que aparecen los ejercicios al registrar la sesión.",
    "- El primer ejercicio listado es el primero que hizo; el último listado es el cierre (p. ej. bíceps/antebrazo al final del día de espalda).",
    "- NO inviertas el orden ni asumas que empezó por brazos si aparecen al final.",
    "",
    "Plantillas de rutina (orden previsto por día):",
    formatRoutineTemplates(),
    "",
    "Resumen de Métricas Clave y Récords (1RM por ejercicio):",
    topExerciseKpis.join("\n") || "(sin métricas calculadas)",
    "",
    "Historial de entrenamientos (sesiones más recientes primero; dentro de cada sesión, orden de ejecución real):",
    workoutLines.join("\n\n") || "(sin entrenamientos)",
    "",
    "Historial de peso corporal:",
    weightLines.join("\n") || "(sin registros)",
  ].join("\n");
}

