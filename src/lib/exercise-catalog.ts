import { calculateEpley1RM } from "./analytics.ts";
import { getVariantGroup } from "./exercise-variants.ts";
import { CATALOG_EXERCISES_BY_GROUP } from "./routines.ts";
import type { Workout } from "./types.ts";

export type CatalogEntry = {
  name: string;
  group: string;
  hasAnimation: boolean;
};

export type ExerciseSession = {
  date: string;
  sets: Array<{ weightKg: number; reps: number }>;
};

export type ExerciseStats = {
  sessions: number;
  totalSets: number;
  bestWeightKg: number;
  best1rm: number;
  lastDate: string | null;
  /** Sesiones de la más reciente a la más antigua. */
  history: ExerciseSession[];
};

const OTHER_GROUP = "Otros";

/**
 * Une el catálogo por grupo con los ejercicios que solo existen como variante,
 * como animación o en el historial, para que ninguno quede fuera de la validación.
 */
export function buildCatalogEntries(
  animated: string[],
  workouts: Workout[],
): CatalogEntry[] {
  const animatedSet = new Set(animated);
  const groupByName = new Map<string, string>();
  for (const cat of CATALOG_EXERCISES_BY_GROUP) {
    for (const ex of cat.exercises) {
      if (!groupByName.has(ex)) groupByName.set(ex, cat.group);
    }
  }

  const extras = new Set<string>();
  for (const name of animated) extras.add(name);
  for (const w of workouts) for (const s of w.sets) extras.add(s.exercise);

  function groupFor(name: string): string {
    const known = groupByName.get(name);
    if (known) return known;
    const variants = getVariantGroup(name)?.variants ?? [];
    for (const v of variants) {
      const g = groupByName.get(v.exercise);
      if (g) return g;
    }
    return OTHER_GROUP;
  }

  const entries: CatalogEntry[] = [];
  const seen = new Set<string>();
  for (const cat of CATALOG_EXERCISES_BY_GROUP) {
    for (const name of cat.exercises) {
      if (seen.has(name)) continue;
      seen.add(name);
      entries.push({ name, group: cat.group, hasAnimation: animatedSet.has(name) });
    }
  }
  for (const name of [...extras].sort((a, b) => a.localeCompare(b, "es"))) {
    if (seen.has(name)) continue;
    seen.add(name);
    entries.push({ name, group: groupFor(name), hasAnimation: animatedSet.has(name) });
  }
  return entries;
}

export function getExerciseStats(
  workouts: Workout[],
  exercise: string,
): ExerciseStats {
  const history: ExerciseSession[] = [];
  let totalSets = 0;
  let bestWeightKg = 0;
  let best1rm = 0;

  const sorted = [...workouts].sort((a, b) => b.date.localeCompare(a.date));
  for (const w of sorted) {
    const sets = w.sets
      .filter((s) => s.exercise === exercise)
      .sort((a, b) => a.setNumber - b.setNumber)
      .map((s) => ({ weightKg: s.weightKg, reps: s.reps }));
    if (sets.length === 0) continue;
    history.push({ date: w.date, sets });
    for (const s of sets) {
      totalSets += 1;
      bestWeightKg = Math.max(bestWeightKg, s.weightKg);
      best1rm = Math.max(best1rm, calculateEpley1RM(s.weightKg, s.reps));
    }
  }

  return {
    sessions: history.length,
    totalSets,
    bestWeightKg,
    best1rm: Math.round(best1rm * 10) / 10,
    lastDate: history[0]?.date ?? null,
    history,
  };
}
