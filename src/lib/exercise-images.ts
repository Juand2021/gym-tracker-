/** Miniaturas locales con estilo unificado para la rutina. */
export const EXERCISE_IMAGES: Record<string, string> = {
  "Press banca": "/exercises/press-banca.png",
  "Press banca en máquina Smith": "/exercises/press-banca-smith.png",
  "Press de banca en máquina": "/exercises/press-banca-maquina.png",
  "Press inclinado con mancuernas": "/exercises/press-inclinado-mancuernas.png",
  "Press inclinado en máquina Smith": "/exercises/press-inclinado-smith.png",
  "Press inclinado con barra": "/exercises/press-inclinado-barra.png",
  "Pec deck": "/exercises/pec-deck.png",
  "Cruce de poleas alto": "/exercises/cruce-poleas-alto.png",
  "Aperturas con poleas": "/exercises/aperturas-poleas.png",
  Fondos: "/exercises/fondos.png",
  "Press francés con barra Z": "/exercises/press-frances-barra-z.png",
  "Extensión de tríceps con cuerda": "/exercises/extension-triceps-cuerda.png",
  "Extensión de tríceps con barra recta": "/exercises/triceps-barra-recta.png",
  "Extensión de tríceps trasnuca": "/exercises/trasnuca-cuerda.png",
  "Extensión de tríceps trasnuca con barra recta": "/exercises/trasnuca-barra-recta.png",
  "Extensión de tríceps unilateral": "/exercises/extension-triceps-unilateral.png",
  Dominadas: "/exercises/dominadas.png",
  "Jalón al pecho": "/exercises/jalon-pecho.png",
  "Remo en máquina con discos": "/exercises/remo-maquina-discos.png",
  "Remo con máquina de discos": "/exercises/remo-maquina-discos.png",
  "Remo con máquina": "/exercises/remo-maquina-discos.png",
  "Remo unilateral con agarre de polea": "/exercises/remo-unilateral.png",
  "Remo unilateral en máquina con discos": "/exercises/remo-unilateral-discos.png",
  "Remo unilateral en polea alta": "/exercises/remo-unilateral-polea-alta.png",
  "Remo unilateral (agarre al tronco)": "/exercises/remo-unilateral.png",
  "Face pull": "/exercises/face-pull.png",
  "Aperturas posteriores en poleas cruzadas": "/exercises/posterior-poleas-cruzadas.png",
  "Curl martillo": "/exercises/curl-martillo.png",
  "Bíceps con mancuernas": "/exercises/biceps-mancuernas.png",
  "Bíceps con mancuernas unilateral": "/exercises/biceps-mancuerna-unilateral.png",
  "Bíceps unilateral concentrado": "/exercises/biceps-concentrado.png",
  "Bíceps unilateral concentrado en banco": "/exercises/biceps-concentrado-banco.png",
  "Curl de bíceps con polea": "/exercises/curl-biceps-polea.png",
  "Bíceps con polea": "/exercises/curl-biceps-polea.png",
  "Bíceps polea": "/exercises/curl-biceps-polea.png",
  "Curl bíceps polea": "/exercises/curl-biceps-polea.png",
  "Bíceps barra Z": "/exercises/biceps-barra-z.png",
  "Curl de bíceps con barra Z": "/exercises/biceps-predicador.png",
  "Curl de bíceps con barra Z de pie": "/exercises/biceps-barra-z.png",
  "Curl de bíceps en máquina": "/exercises/biceps-maquina.png",
  "Curl de antebrazo con mancuernas": "/exercises/curl-antebrazo-mancuernas.png",
  "Curl inverso de antebrazo con mancuernas":
    "/exercises/curl-inverso-antebrazo-mancuernas.png",
  // Nombres libres usados al registrar la sesión
  "Contracción de antebrazo": "/exercises/contraccion-antebrazo.png",
  "Contraccion de antebrazo": "/exercises/contraccion-antebrazo.png",
  "Contracción Antebrazo": "/exercises/contraccion-antebrazo.png",
  "Contraccion Antebrazo": "/exercises/contraccion-antebrazo.png",
  "Aducción de antebrazo": "/exercises/aduccion-antebrazo.png",
  "Aduccion de antebrazo": "/exercises/aduccion-antebrazo.png",
  "Aducción Antebrazo": "/exercises/aduccion-antebrazo.png",
  "Aduccion Antebrazo": "/exercises/aduccion-antebrazo.png",
  "Dominadas agarre neutro": "/exercises/dominadas-neutro.png",
  "Press militar con mancuernas": "/exercises/press-militar-mancuernas.png",
  "Press militar en máquina Smith": "/exercises/press-militar-smith.png",
  "Elevaciones unilaterales con cable": "/exercises/elevaciones-laterales-cable.png",
  "Elevaciones unilaterales con mancuerna": "/exercises/lateral-mancuerna.png",
  "Elevaciones laterales con mancuernas": "/exercises/lateral-dos-mancuernas.png",
  "Elevaciones hacia el frente unilaterales con cable":
    "/exercises/elevaciones-frente-cable.png",
  "Elevaciones hacia el frente con barra recta en polea":
    "/exercises/frontal-barra-polea.png",
  "Elevaciones hacia el frente con barra olímpica": "/exercises/frontal-olimpica.png",
  "Face-pull o reverse peck deck": "/exercises/reverse-peck-deck.png",
  "Encogimiento de hombros": "/exercises/encogimiento-hombros.png",
  "Sentadilla libre": "/exercises/sentadilla-libre.png",
  "Sentadilla en máquina Smith": "/exercises/sentadilla-smith.png",
  "Peso muerto rumano": "/exercises/peso-muerto-rumano.png",
  "Extensión de espalda": "/exercises/extension-espalda.png",
  "Extensión de cuádriceps": "/exercises/extension-cuadriceps.png",
  "Prensa de pierna": "/exercises/prensa-pierna.png",
  "Extensión de gemelos": "/exercises/extension-gemelos.png",
  "Aducción de cadera": "/exercises/aduccion-cadera.png",
  "Dragon Fly en el piso": "/exercises/dragon-fly.png",
  "Dragon fly en el piso": "/exercises/dragon-fly.png",
  "Crunch de polea alta": "/exercises/crunch-polea-alta.png",
  "Elevación de piernas": "/exercises/elevacion-piernas.png",
  "Rueda abdominal": "/exercises/rueda-abdominal.png",
  "Plancha abdominal": "/exercises/plancha.png",
  "Crunch abdominal": "/exercises/crunch.png",
  "Oblicuos en polea": "/exercises/oblicuos-polea.png",
  "Crunch en polea alta": "/exercises/crunch-polea-alta.png",
};

function normalizeExerciseKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const IMAGE_BY_NORMALIZED = new Map(
  Object.entries(EXERCISE_IMAGES).map(([name, src]) => [
    normalizeExerciseKey(name),
    src,
  ]),
);

/** Alias de nombres libres → imagen canónica. */
const IMAGE_ALIASES: Record<string, string> = {
  "contraccion de antebrazo": "/exercises/contraccion-antebrazo.png",
  "contraccion del antebrazo": "/exercises/contraccion-antebrazo.png",
  "contraccion antebrazo": "/exercises/contraccion-antebrazo.png",
  "aduccion de antebrazo": "/exercises/aduccion-antebrazo.png",
  "aduccion del antebrazo": "/exercises/aduccion-antebrazo.png",
  "aduccion antebrazo": "/exercises/aduccion-antebrazo.png",
  "elevacion de antebrazo": "/exercises/aduccion-antebrazo.png",
  "elevacion de mancuernas antebrazo": "/exercises/aduccion-antebrazo.png",
  "curl de antebrazo": "/exercises/curl-antebrazo-mancuernas.png",
  "curl de antebrazo con mancuernas": "/exercises/curl-antebrazo-mancuernas.png",
  "curl inverso de antebrazo": "/exercises/curl-inverso-antebrazo-mancuernas.png",
  "curl inverso de antebrazo con mancuernas":
    "/exercises/curl-inverso-antebrazo-mancuernas.png",
  "dragon fly en el piso": "/exercises/dragon-fly.png",
  "dragon fly piso": "/exercises/dragon-fly.png",
  "dragon fly": "/exercises/dragon-fly.png",
  "dragonfly en el piso": "/exercises/dragon-fly.png",
  "dragonfly": "/exercises/dragon-fly.png",
  "dragon flag en el piso": "/exercises/dragon-fly.png",
  "dragon flag": "/exercises/dragon-fly.png",
  "crunch de polea alta": "/exercises/crunch-polea-alta.png",
  "crunch en polea alta": "/exercises/crunch-polea-alta.png",
  "crunch polea alta": "/exercises/crunch-polea-alta.png",
  "crunch polea": "/exercises/crunch-polea-alta.png",
};

export function getExerciseImage(exercise: string): string | null {
  if (!exercise) return null;
  const direct = EXERCISE_IMAGES[exercise];
  if (direct) return direct;

  const key = normalizeExerciseKey(exercise);
  return IMAGE_ALIASES[key] ?? IMAGE_BY_NORMALIZED.get(key) ?? null;
}
