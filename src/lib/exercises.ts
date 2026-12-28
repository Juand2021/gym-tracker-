import { ALL_ROUTINE_EXERCISES } from "@/lib/routines";

export const DEFAULT_EXERCISES: string[] = ALL_ROUTINE_EXERCISES;

/**
 * Convención de carga (siempre lo que ves/agarras, no sumas mentales):
 * - barra: peso total (barra + discos)
 * - mancuerna: peso de UNA mancuerna
 * - lado: peso de un solo lado (cable/unilateral)
 * - máquina: lo que marca el pin/stack o la carga de la máquina
 * - corporal: lastre añadido (0 si vas a peso corporal)
 */
export type LoadMode = "bar" | "dumbbell" | "side" | "machine" | "bodyweight";

const LOAD_BY_EXERCISE: Record<string, LoadMode> = {
  "Press banca": "bar",
  "Press banca en máquina Smith": "bar",
  "Press de banca en máquina": "machine",
  "Press inclinado con mancuernas": "dumbbell",
  "Press inclinado en máquina Smith": "bar",
  "Press inclinado con barra": "bar",
  "Pec deck": "machine",
  "Aperturas con poleas": "side",
  "Cruce de poleas alto": "side",
  Fondos: "bodyweight",
  "Press francés con barra Z": "bar",
  "Extensión de tríceps con cuerda": "machine",
  "Extensión de tríceps con barra recta": "machine",
  "Extensión de tríceps trasnuca": "machine",
  "Extensión de tríceps trasnuca con barra recta": "machine",
  "Extensión de tríceps unilateral": "side",
  Dominadas: "bodyweight",
  "Jalón al pecho": "machine",
  "Remo en máquina con discos": "bar",
  "Remo con máquina de discos": "bar",
  "Remo con máquina": "bar",
  "Remo unilateral con agarre de polea": "side",
  "Remo unilateral en máquina con discos": "side",
  "Remo unilateral en polea alta": "side",
  "Remo unilateral (agarre al tronco)": "side",
  "Face pull": "machine",
  "Aperturas posteriores en poleas cruzadas": "side",
  "Curl martillo": "dumbbell",
  "Bíceps con mancuernas": "dumbbell",
  "Bíceps con mancuernas unilateral": "dumbbell",
  "Bíceps unilateral concentrado": "dumbbell",
  "Bíceps unilateral concentrado en banco": "dumbbell",
  "Curl de bíceps con polea": "machine",
  "Bíceps con polea": "machine",
  "Bíceps barra Z": "bar",
  "Curl de bíceps con barra Z": "bar",
  "Curl de bíceps con barra Z de pie": "bar",
  "Curl de bíceps en máquina": "machine",
  "Curl de antebrazo con mancuernas": "dumbbell",
  "Curl inverso de antebrazo con mancuernas": "dumbbell",
  "Contracción de antebrazo": "dumbbell",
  "Aducción de antebrazo": "dumbbell",
  "Dominadas agarre neutro": "bodyweight",
  "Press militar con mancuernas": "dumbbell",
  "Press militar en máquina Smith": "bar",
  "Elevaciones unilaterales con cable": "side",
  "Elevaciones unilaterales con mancuerna": "dumbbell",
  "Elevaciones laterales con mancuernas": "dumbbell",
  "Elevaciones hacia el frente unilaterales con cable": "side",
  "Elevaciones hacia el frente con barra recta en polea": "machine",
  "Elevaciones hacia el frente con barra olímpica": "bar",
  "Face-pull o reverse peck deck": "machine",
  "Encogimiento de hombros": "bar",
  "Sentadilla libre": "bar",
  "Sentadilla en máquina Smith": "bar",
  "Peso muerto rumano": "bar",
  "Extensión de espalda": "machine",
  "Extensión de cuádriceps": "machine",
  "Prensa de pierna": "machine",
  "Extensión de gemelos": "machine",
  "Aducción de cadera": "machine",
  "Dragon Fly en el piso": "bodyweight",
  "Dragon fly en el piso": "bodyweight",
  "Crunch de polea alta": "machine",
  "Crunch en polea alta": "machine",
  "Crunch abdominal en polea": "machine",
  "Elevación de piernas": "bodyweight",
  "Rueda abdominal": "bodyweight",
  "Plancha abdominal": "bodyweight",
  "Crunch abdominal": "bodyweight",
  "Oblicuos en polea": "side",
};

const LOAD_HINT: Record<LoadMode, { short: string; detail: string }> = {
  bar: {
    short: "total",
    detail: "Peso total de la barra",
  },
  dumbbell: {
    short: "1 manc.",
    detail: "Peso de una sola mancuerna (no sumes las dos)",
  },
  side: {
    short: "1 lado",
    detail: "Peso de un solo lado",
  },
  machine: {
    short: "máquina",
    detail: "Lo que marca la máquina / stack",
  },
  bodyweight: {
    short: "lastre",
    detail: "Lastre añadido (0 si vas a peso corporal)",
  },
};

function inferLoadMode(exercise: string): LoadMode {
  const name = exercise.toLowerCase();
  if (name.includes("mancuerna")) return "dumbbell";
  if (name.includes("unilateral") || name.includes("por lado")) return "side";
  if (
    name.includes("dominada") ||
    name.includes("fondo") ||
    name.includes("fondos") ||
    name.includes("dragon") ||
    name.includes("plancha") ||
    name.includes("elevación de piernas") ||
    name.includes("elevacion de piernas") ||
    name.includes("rueda")
  ) {
    return "bodyweight";
  }
  if (
    name.includes("smith") ||
    name.includes("barra") ||
    name.includes("sentadilla") ||
    name.includes("peso muerto") ||
    name.includes("press banca")
  ) {
    return "bar";
  }
  if (
    name.includes("máquina") ||
    name.includes("maquina") ||
    name.includes("polea") ||
    name.includes("jalón") ||
    name.includes("jalon") ||
    name.includes("prensa") ||
    name.includes("peck") ||
    name.includes("deck") ||
    name.includes("cuerda") ||
    name.includes("cable")
  ) {
    return "machine";
  }
  return "machine";
}

export function getLoadMode(exercise: string): LoadMode {
  return LOAD_BY_EXERCISE[exercise] ?? inferLoadMode(exercise);
}

export function getLoadHint(exercise: string): {
  mode: LoadMode;
  short: string;
  detail: string;
} {
  const mode = getLoadMode(exercise);
  return { mode, ...LOAD_HINT[mode] };
}

export const LOAD_CONVENTION_NOTE =
  "Convención: barra = peso total; mancuernas = una sola; unilateral/cable = un lado; máquina = lo del pin; dominadas/fondos = lastre (0 si no hay).";

export function epleyOneRm(weightKg: number, reps: number): number {
  if (reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}
