import { getExerciseMuscleGroup } from "./analytics.ts";
import { getExerciseStats } from "./exercise-catalog.ts";
import { getVariantGroup } from "./exercise-variants.ts";

/**
 * Una "familia" es un ejercicio con sus variantes (agarre, polea, discos, Smith…).
 * Los ejercicios que no tienen variantes forman una familia de uno solo. Solo
 * agrupa para mostrar: cada variante sigue guardándose y calculándose con su
 * propio nombre, así que el historial nunca se mezcla.
 */
export type ExerciseFamily = {
  /** Id del grupo de variantes, o el nombre del ejercicio si está solo. */
  id: string;
  title: string;
  muscle: string;
  variants: Array<{ exercise: string; label: string }>;
};

export function familyOf(exercise: string): ExerciseFamily {
  const group = getVariantGroup(exercise);
  if (group) {
    return {
      id: group.id,
      title: group.title,
      muscle: getExerciseMuscleGroup(group.variants[0].exercise),
      variants: group.variants.map((v) => ({ exercise: v.exercise, label: v.label })),
    };
  }
  return {
    id: exercise,
    title: exercise,
    muscle: getExerciseMuscleGroup(exercise),
    variants: [{ exercise, label: exercise }],
  };
}

/**
 * Familias de los ejercicios dados (registrados o de la rutina), ordenadas por
 * músculo y nombre. De una familia con variantes se listan solo las que
 * tienen registros o están en la rutina, para no mostrar chips vacíos.
 */
export function buildFamilies(exercises: string[]): ExerciseFamily[] {
  const present = new Set(exercises);
  const byId = new Map<string, ExerciseFamily>();
  for (const name of exercises) {
    if (!name) continue;
    const fam = familyOf(name);
    if (byId.has(fam.id)) continue;
    byId.set(fam.id, {
      ...fam,
      variants: fam.variants.filter((v) => present.has(v.exercise)),
    });
  }
  return [...byId.values()].sort(
    (a, b) =>
      a.muscle.localeCompare(b.muscle, "es") || a.title.localeCompare(b.title, "es"),
  );
}

export type VariantComparisonRow = {
  exercise: string;
  label: string;
  sessions: number;
  bestWeightKg: number;
  best1rm: number;
  lastDate: string | null;
};

/** Mejor peso, 1RM y última vez de cada variante, lado a lado. */
export function compareVariants(
  workouts: Parameters<typeof getExerciseStats>[0],
  family: ExerciseFamily,
): VariantComparisonRow[] {
  return family.variants.map((v) => {
    const s = getExerciseStats(workouts, v.exercise);
    return {
      exercise: v.exercise,
      label: v.label,
      sessions: s.sessions,
      bestWeightKg: s.bestWeightKg,
      best1rm: s.best1rm,
      lastDate: s.lastDate,
    };
  });
}
