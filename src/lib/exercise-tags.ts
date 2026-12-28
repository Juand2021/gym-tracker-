import { canonicalExerciseName } from "./exercise-aliases.ts";
import { getVariantGroup } from "./exercise-variants.ts";

export type ExerciseTags = {
  /** Nombre oficial: identifica la variante y su historial. */
  exercise: string;
  /** Familia, p. ej. "press-banca"; en ejercicios sin variantes, su nombre como id. */
  familyId: string;
  /** Etiqueta de la variante, p. ej. "Smith"; null si el ejercicio no tiene variantes. */
  variant: string | null;
};

function slug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Datos del ejercicio que se guardan en cada serie. No incluye el músculo: se calcula al leer. */
export function exerciseTags(raw: string): ExerciseTags {
  const exercise = canonicalExerciseName(raw);
  const group = getVariantGroup(exercise);
  return {
    exercise,
    familyId: group?.id ?? slug(exercise),
    variant: group?.variants.find((v) => v.exercise === exercise)?.label ?? null,
  };
}
