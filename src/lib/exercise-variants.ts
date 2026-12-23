/**
 * Variantes de agarre/equipo de un mismo ejercicio.
 *
 * Cada variante se guarda como un ejercicio con su propio nombre (así el peso,
 * el historial y las métricas son independientes por agarre). El grupo solo
 * sirve para mostrarlas juntas en un slide dentro de la tarjeta del ejercicio.
 * La primera variante conserva el nombre original para no perder el historial.
 */
export type ExerciseVariant = {
  /** Nombre con el que se guarda en el entreno. */
  exercise: string;
  /** Etiqueta corta del slide. */
  label: string;
};

export type ExerciseVariantGroup = {
  id: string;
  title: string;
  variants: ExerciseVariant[];
};

export const EXERCISE_VARIANT_GROUPS: ExerciseVariantGroup[] = [
  {
    id: "press-banca",
    title: "Press de banca",
    variants: [
      { exercise: "Press banca", label: "Libre" },
      { exercise: "Press banca en máquina Smith", label: "Smith" },
      { exercise: "Press de banca en máquina", label: "Máquina" },
    ],
  },
  {
    id: "press-inclinado",
    title: "Press inclinado",
    variants: [
      { exercise: "Press inclinado con mancuernas", label: "Mancuernas" },
      { exercise: "Press inclinado en máquina Smith", label: "Smith" },
      { exercise: "Press inclinado con barra", label: "Libre" },
    ],
  },
  {
    id: "pec-deck",
    title: "Pec deck",
    variants: [
      { exercise: "Pec deck", label: "Máquina" },
      { exercise: "Aperturas con poleas", label: "Poleas" },
    ],
  },
  {
    id: "triceps-vertical",
    title: "Extensión de tríceps vertical",
    variants: [
      { exercise: "Extensión de tríceps con cuerda", label: "Cuerda" },
      { exercise: "Extensión de tríceps con barra recta", label: "Barra recta" },
    ],
  },
  {
    id: "press-militar",
    title: "Press militar",
    variants: [
      { exercise: "Press militar con mancuernas", label: "Mancuernas" },
      { exercise: "Press militar en máquina Smith", label: "Smith" },
    ],
  },
  {
    id: "elevaciones-laterales",
    title: "Elevaciones laterales",
    variants: [
      { exercise: "Elevaciones unilaterales con cable", label: "Cable" },
      { exercise: "Elevaciones unilaterales con mancuerna", label: "1 manc." },
      { exercise: "Elevaciones laterales con mancuernas", label: "2 manc." },
    ],
  },
  {
    id: "elevaciones-frente",
    title: "Elevaciones hacia el frente",
    variants: [
      { exercise: "Elevaciones hacia el frente unilaterales con cable", label: "Un brazo" },
      { exercise: "Elevaciones hacia el frente con barra recta en polea", label: "Barra recta" },
      { exercise: "Elevaciones hacia el frente con barra olímpica", label: "Olímpica" },
    ],
  },
  {
    id: "face-pull",
    title: "Face pull",
    variants: [
      { exercise: "Face pull", label: "Cuerda" },
      { exercise: "Aperturas posteriores en poleas cruzadas", label: "Poleas cruzadas" },
    ],
  },
  {
    id: "curl-biceps",
    title: "Curl de bíceps",
    variants: [
      { exercise: "Curl de bíceps con barra Z", label: "Predicador" },
      { exercise: "Curl de bíceps con barra Z de pie", label: "De pie" },
      { exercise: "Curl de bíceps en máquina", label: "Máquina" },
    ],
  },
  {
    id: "biceps-mancuernas",
    title: "Curl con mancuernas",
    variants: [
      { exercise: "Bíceps con mancuernas", label: "Dos brazos" },
      { exercise: "Bíceps con mancuernas unilateral", label: "Un brazo" },
    ],
  },
  {
    id: "biceps-concentrado",
    title: "Bíceps unilateral concentrado",
    variants: [
      { exercise: "Bíceps unilateral concentrado", label: "En la pierna" },
      { exercise: "Bíceps unilateral concentrado en banco", label: "En el banco" },
    ],
  },
  {
    id: "remo-unilateral",
    title: "Remo unilateral",
    variants: [
      { exercise: "Remo unilateral en máquina con discos", label: "Máquina" },
      { exercise: "Remo unilateral con agarre de polea", label: "Polea" },
      { exercise: "Remo unilateral en polea alta", label: "Polea alta" },
    ],
  },
  {
    id: "sentadilla",
    title: "Sentadilla",
    variants: [
      { exercise: "Sentadilla libre", label: "Libre" },
      { exercise: "Sentadilla en máquina Smith", label: "Máquina Smith" },
    ],
  },
  {
    id: "dominadas",
    title: "Dominadas",
    variants: [
      { exercise: "Dominadas agarre neutro", label: "Neutro" },
      { exercise: "Dominadas", label: "Prono" },
    ],
  },
  {
    id: "triceps-trasnuca",
    title: "Extensión de tríceps trasnuca",
    variants: [
      { exercise: "Extensión de tríceps trasnuca", label: "Cuerda" },
      { exercise: "Extensión de tríceps trasnuca con barra recta", label: "Barra recta" },
    ],
  },
];

const GROUP_BY_EXERCISE = new Map<string, ExerciseVariantGroup>(
  EXERCISE_VARIANT_GROUPS.flatMap((g) =>
    g.variants.map((v) => [v.exercise, g] as const),
  ),
);

export function getVariantGroup(exercise: string): ExerciseVariantGroup | null {
  return GROUP_BY_EXERCISE.get(exercise) ?? null;
}

/** Ejercicio que representa al grupo en la rutina (la primera variante). */
export function getGroupAnchor(group: ExerciseVariantGroup): string {
  return group.variants[0].exercise;
}
