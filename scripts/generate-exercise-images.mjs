// Genera las ilustraciones que faltan (una por variante) con el estilo de las que ya existen: cada
// petición lleva como referencia una imagen de public/exercises.
//   node --env-file=.env.local scripts/generate-exercise-images.mjs                       → lista lo que falta (gratis)
//   node --env-file=.env.local scripts/generate-exercise-images.mjs --prompts             → además muestra los textos
//   node --env-file=.env.local scripts/generate-exercise-images.mjs --write --only=press-banca-smith
//   node --env-file=.env.local scripts/generate-exercise-images.mjs --write               → todas las que falten
// Con --write cada imagen se COBRA a la cuenta de OPENAI_API_KEY. Nunca reemplaza un archivo que ya existe.
import { createReadStream, existsSync, writeFileSync } from "node:fs";
import OpenAI, { toFile } from "openai";

const DIR = "public/exercises";
const MODEL = process.env.IMAGE_MODEL ?? "gpt-image-2";
const QUALITY = process.env.IMAGE_QUALITY ?? "medium";

const STYLE =
  "Match the reference image exactly in style: the same hyperrealistic 3D anatomical man (short dark hair, clean-shaven, " +
  "black shorts, barefoot), monochrome grey skin with visible muscle fibres, dark grey gym equipment, plain light-grey " +
  "seamless studio background, soft lighting. Use the reference only for style and character, not for pose or equipment. " +
  "Only the target muscles are solid vivid orange; everything else is greyscale. Whole body and equipment in frame, " +
  "correct anatomy (two arms, two legs, five fingers per hand). No text, logos or watermark.";

/** [archivo nuevo, ejercicio, imagen de referencia, músculos en naranja, escena] */
const IMAGES = [
  ["press-banca-smith", "Press banca en máquina Smith", "press-banca", "pectorals", "flat bench press on a Smith machine: lying on a flat bench, pressing a straight barbell with plates that slides on two vertical guide rails, carriages and safety hooks visible"],
  ["press-banca-maquina", "Press de banca en máquina", "press-banca", "pectorals", "seated chest press machine: back against the vertical pad, pushing two horizontal handles forward at chest height, machine arms and weight stack visible"],
  ["press-inclinado-smith", "Press inclinado en máquina Smith", "press-inclinado-mancuernas", "upper pectorals", "incline bench press on a Smith machine: lying on a bench inclined 30 to 45 degrees, pressing a barbell with plates that slides on two vertical guide rails"],
  ["press-inclinado-barra", "Press inclinado con barra", "press-inclinado-mancuernas", "upper pectorals", "incline bench press with a free Olympic barbell: lying on a bench inclined 30 to 45 degrees with rack uprights, no guide rails"],
  ["aperturas-poleas", "Aperturas con poleas", "cruce-poleas-alto", "pectorals", "standing cable fly: between two cable towers with pulleys at chest height, arms wide open and slightly bent, one handle in each hand"],
  ["triceps-barra-recta", "Extensión de tríceps con barra recta", "extension-triceps-cuerda", "triceps", "standing triceps pushdown with a short straight bar attached to a high pulley, overhand grip, elbows tight to the torso, no rope"],
  ["press-militar-smith", "Press militar en máquina Smith", "press-militar-mancuernas", "front and side deltoids", "seated overhead press on a Smith machine: back supported by an upright bench, pressing a barbell with plates that slides on two vertical guide rails"],
  ["lateral-mancuerna", "Elevaciones unilaterales con mancuerna", "elevaciones-laterales-cable", "side deltoid of the raised arm", "standing single-arm lateral raise with one dumbbell: one arm raised sideways to shoulder height, the other arm hanging empty, no cables"],
  ["lateral-dos-mancuernas", "Elevaciones laterales con mancuernas", "elevaciones-laterales-cable", "both side deltoids", "standing lateral raise with two dumbbells: both arms raised sideways to shoulder height, no cables"],
  ["frontal-barra-polea", "Elevaciones hacia el frente con barra recta en polea", "elevaciones-frente-cable", "both front deltoids", "standing front raise with a short straight bar on a low pulley: back to the cable tower, cable passing between the legs, both hands on the bar at shoulder height"],
  ["frontal-olimpica", "Elevaciones hacia el frente con barra olímpica", "elevaciones-frente-cable", "both front deltoids", "standing front raise with a straight Olympic barbell held with both hands, arms extended forward at shoulder height, no cables"],
  ["posterior-poleas-cruzadas", "Aperturas posteriores en poleas cruzadas", "face-pull", "rear deltoids", "standing reverse cable fly seen from behind: between two cable towers, cables crossed in front, arms opened wide at shoulder height, each hand holding the opposite cable"],
  ["biceps-predicador", "Curl de bíceps con barra Z", "biceps-barra-z", "biceps", "preacher curl with an EZ bar: seated at a preacher bench, upper arms resting on the sloped pad, curling the bar"],
  ["biceps-maquina", "Curl de bíceps en máquina", "biceps-barra-z", "biceps", "biceps curl machine: seated, upper arms on the pad, curling the handles of a machine loaded with weight plates"],
  ["biceps-mancuerna-unilateral", "Bíceps con mancuernas unilateral", "biceps-mancuernas", "biceps of the working arm", "standing single-arm dumbbell curl: one arm curling one dumbbell, the other arm hanging empty"],
  ["biceps-concentrado-banco", "Bíceps unilateral concentrado en banco", "biceps-concentrado", "biceps of the working arm", "single-arm dumbbell curl with the back of the upper arm resting on the steep backrest of an inclined bench, standing behind the bench"],
  ["remo-unilateral-discos", "Remo unilateral en máquina con discos", "remo-maquina-discos", "latissimus dorsi of the working side", "single-arm row on a plate-loaded machine seen from behind: chest against the pad, only one arm pulling its handle back, the other hand resting"],
  ["remo-unilateral-polea-alta", "Remo unilateral en polea alta", "remo-unilateral", "latissimus dorsi of the working side", "single-arm pull from a high pulley: one hand on a single handle, cable coming diagonally from above, elbow driving down to the hip"],
  ["sentadilla-smith", "Sentadilla en máquina Smith", "sentadilla-libre", "quadriceps and glutes", "squat on a Smith machine: barbell with plates across the upper back sliding on two vertical guide rails, thighs parallel to the floor"],
  ["trasnuca-cuerda", "Extensión de tríceps trasnuca", "extension-triceps-cuerda", "triceps", "overhead triceps extension with a rope: facing away from the cable tower, rope attached to the pulley behind, elbows beside the head, arms extending"],
  ["trasnuca-barra-recta", "Extensión de tríceps trasnuca con barra recta", "extension-triceps-cuerda", "triceps", "overhead triceps extension with a short straight bar: facing away from the cable tower, bar attached to the pulley behind, elbows beside the head, arms extending"],
  ["elevacion-piernas", "Elevación de piernas", "crunch-polea-alta", "abdominals", "hanging leg raise: hanging from a pull-up bar, straight legs raised to hip height"],
  ["rueda-abdominal", "Rueda abdominal", "dragon-fly", "abdominals", "ab wheel rollout: on the knees, body extended forward, both hands on an ab wheel"],
  ["plancha", "Plancha abdominal", "dragon-fly", "abdominals", "forearm plank: body in a straight line, resting on forearms and toes, side view"],
  ["crunch", "Crunch abdominal", "dragon-fly", "abdominals", "floor crunch: lying on the back, knees bent, shoulders lifted off the floor, hands by the head"],
  ["oblicuos-polea", "Oblicuos en polea", "crunch-polea-alta", "obliques", "standing cable woodchop: both hands on one handle of a high pulley, torso rotating diagonally downward"],
];

const promptFor = ([, , , muscles, scene]) => `Exercise: ${scene}. Target muscles in orange: ${muscles}. ${STYLE}`;
const target = (id) => `${DIR}/${id}.webp`;

const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const unknown = only?.filter((id) => !IMAGES.some((i) => i[0] === id)) ?? [];
if (unknown.length) throw new Error(`No existe: ${unknown.join(", ")}`);
const todo = IMAGES.filter(([id]) => (!only || only.includes(id)) && !existsSync(target(id)));

console.log(`Faltan ${todo.length} imágenes (modelo ${MODEL}, calidad ${QUALITY})`);
for (const image of todo) {
  console.log(`  ${image[0]}.webp  ${image[1]}  (referencia: ${image[2]}.png)`);
  if (process.argv.includes("--prompts")) console.log(`    ${promptFor(image)}\n`);
}

if (process.argv.includes("--write") && todo.length) {
  if (!process.env.OPENAI_API_KEY) throw new Error("Falta OPENAI_API_KEY en .env.local");
  const client = new OpenAI();
  for (const image of todo) {
    const [id, , reference] = image;
    const result = await client.images.edit({
      model: MODEL,
      image: await toFile(createReadStream(`${DIR}/${reference}.png`), `${reference}.png`, { type: "image/png" }),
      prompt: promptFor(image),
      size: "1024x1024",
      quality: QUALITY,
      output_format: "webp",
    });
    // Se guarda una por una: si algo falla, lo ya pagado no se pierde y al repetir sigue donde quedó.
    writeFileSync(target(id), Buffer.from(result.data[0].b64_json, "base64"));
    console.log(`  ✓ ${target(id)}`);
  }
}
