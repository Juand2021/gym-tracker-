import {
  getExerciseMuscleGroup,
  WorkoutAnalyticsService,
  type AnalyticsOptions,
} from "./analytics.ts";
import { getExerciseStats } from "./exercise-catalog.ts";
import { EXERCISE_VARIANT_GROUPS, getVariantGroup } from "./exercise-variants.ts";
import { ALL_ROUTINE_EXERCISES } from "./routines.ts";
import type { BodyWeightEntry, Workout } from "./types.ts";

/**
 * Una "familia" es un ejercicio con todas sus variantes (agarre, polea, discos, Smith…).
 * Los ejercicios sin variantes forman una familia de uno solo. La familia agrupa para
 * mostrar: cada variante conserva su propio nombre e historial, que nunca se mezclan.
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
      variants: group.variants,
    };
  }
  return {
    id: exercise,
    title: exercise,
    muscle: getExerciseMuscleGroup(exercise),
    variants: [{ exercise, label: exercise }],
  };
}

/** Etiqueta de la variante dentro de su familia, o null si el ejercicio no tiene variantes. */
export function variantLabelOf(exercise: string): string | null {
  return getVariantGroup(exercise)?.variants.find((v) => v.exercise === exercise)?.label ?? null;
}

/**
 * Todas las familias de la app: catálogo, variantes y los ejercicios extra que se pasen
 * (registrados o de rutinas propias). Ordenadas por músculo y nombre.
 */
export function buildFamilies(extraExercises: string[] = []): ExerciseFamily[] {
  const byId = new Map<string, ExerciseFamily>();
  const names = [
    ...ALL_ROUTINE_EXERCISES,
    ...EXERCISE_VARIANT_GROUPS.map((g) => g.variants[0].exercise),
    ...extraExercises,
  ];
  for (const name of names) {
    if (!name) continue;
    const family = familyOf(name);
    if (!byId.has(family.id)) byId.set(family.id, family);
  }
  return [...byId.values()].sort(
    (a, b) =>
      a.muscle.localeCompare(b.muscle, "es") || a.title.localeCompare(b.title, "es"),
  );
}

/** Variante que se abre al elegir la familia: la última que entrenaste, o la primera si no hay registros. */
export function defaultVariant(workouts: Workout[], family: ExerciseFamily): string {
  let best = family.variants[0].exercise;
  let bestDate = "";
  for (const v of family.variants) {
    const last = getExerciseStats(workouts, v.exercise).lastDate ?? "";
    if (last > bestDate) {
      best = v.exercise;
      bestDate = last;
    }
  }
  return best;
}

export type VariantComparisonRow = {
  exercise: string;
  label: string;
  sessions: number;
  bestWeightKg: number;
  best1rm: number | null;
  lastDate: string | null;
};

/**
 * Histórico de cada variante, lado a lado. El 1RM sale del mismo cálculo que las tarjetas
 * de indicadores (suma el peso corporal en dominadas), para que ambas cifras coincidan.
 */
export function compareVariants(
  workouts: Workout[],
  weights: BodyWeightEntry[],
  family: ExerciseFamily,
  options: AnalyticsOptions = {},
): VariantComparisonRow[] {
  return family.variants.map((v) => {
    const s = getExerciseStats(workouts, v.exercise);
    const kpi = WorkoutAnalyticsService.getKpiSummary(workouts, weights, v.exercise, options);
    return {
      exercise: v.exercise,
      label: v.label,
      sessions: s.sessions,
      bestWeightKg: s.bestWeightKg,
      best1rm: kpi.allTimeMax1rm,
      lastDate: s.lastDate,
    };
  });
}
