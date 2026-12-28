import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalExerciseName } from "./exercise-aliases.ts";
import { EXERCISE_VARIANT_GROUPS } from "./exercise-variants.ts";
import { ALL_ROUTINE_EXERCISES } from "./routines.ts";

describe("exercise-aliases", () => {
  it("unifica Face-pull o reverse peck deck con Face pull", () => {
    assert.equal(canonicalExerciseName("Face-pull o reverse peck deck"), "Face pull");
    assert.equal(canonicalExerciseName("  Face-pull o reverse peck deck "), "Face pull");
    assert.equal(canonicalExerciseName("Face pull"), "Face pull");
  });

  it("mantiene el alias histórico del remo unilateral", () => {
    assert.equal(
      canonicalExerciseName("Remo unilateral (agarre al tronco)"),
      "Remo unilateral con agarre de polea",
    );
  });

  it("une los nombres de agosto con su ejercicio actual, sin tocar los demás", () => {
    assert.equal(canonicalExerciseName("Remo con máquina"), "Remo en máquina con discos");
    assert.equal(canonicalExerciseName("Bíceps barra Z"), "Curl de bíceps con barra Z");
    assert.equal(canonicalExerciseName("Contracción Antebrazo"), "Curl de antebrazo con mancuernas");
    assert.equal(canonicalExerciseName("Aducción Antebrazo"), "Curl inverso de antebrazo con mancuernas");
    // Son otros ejercicios: siguen aparte.
    assert.equal(canonicalExerciseName("Curl de bíceps con polea"), "Curl de bíceps con polea");
    assert.equal(canonicalExerciseName("Hip trush"), "Hip trush");
  });

  it("unifica todas las variantes del crunch en polea", () => {
    for (const variant of [
      "Crunch de polea alta",
      "Crunch de polea",
      "Crunch en polea alta",
      "Crunch abdominal en polea",
      "crunch polea",
      "CRUNCH DE POLEA ALTA ",
      "Crunch  en  polea",
    ]) {
      assert.equal(canonicalExerciseName(variant), "Crunch de polea alta", variant);
    }
  });

  it("los nombres oficiales no cambian (protege el historial)", () => {
    const names = [
      ...ALL_ROUTINE_EXERCISES,
      ...EXERCISE_VARIANT_GROUPS.flatMap((g) => g.variants.map((v) => v.exercise)),
    ];
    for (const name of names) assert.equal(canonicalExerciseName(name), name);
  });

  it("deja intactos los demás nombres", () => {
    assert.equal(canonicalExerciseName("Press banca"), "Press banca");
    // Sin polea es otro ejercicio (peso corporal)
    assert.equal(canonicalExerciseName("Crunch abdominal"), "Crunch abdominal");
    assert.equal(canonicalExerciseName("Oblicuos en polea"), "Oblicuos en polea");
  });
});
