import assert from "node:assert/strict";
import test from "node:test";
import {
  EXERCISE_VARIANT_GROUPS,
  getGroupAnchor,
  getVariantGroup,
} from "./exercise-variants.ts";

test("cada variante apunta a su grupo", () => {
  for (const g of EXERCISE_VARIANT_GROUPS) {
    for (const v of g.variants) assert.equal(getVariantGroup(v.exercise), g);
  }
});

test("press de banca agrupa libre, Smith y máquina", () => {
  const g = getVariantGroup("Press banca en máquina Smith");
  assert.ok(g);
  assert.equal(getGroupAnchor(g), "Press banca");
  assert.deepEqual(g.variants.map((v) => v.label), ["Libre", "Smith", "Máquina"]);
});

test("press inclinado agrupa mancuernas, Smith y libre", () => {
  const g = getVariantGroup("Press inclinado con barra");
  assert.ok(g);
  assert.equal(getGroupAnchor(g), "Press inclinado con mancuernas");
  assert.deepEqual(g.variants.map((v) => v.label), ["Mancuernas", "Smith", "Libre"]);
});

test("pec deck agrupa máquina y poleas", () => {
  const g = getVariantGroup("Aperturas con poleas");
  assert.ok(g);
  assert.equal(getGroupAnchor(g), "Pec deck");
});

test("un ejercicio sin variantes no tiene grupo", () => {
  assert.equal(getVariantGroup("Fondos"), null);
});

test("el ancla conserva el nombre histórico", () => {
  const g = getVariantGroup("Extensión de tríceps con barra recta");
  assert.ok(g);
  assert.equal(getGroupAnchor(g), "Extensión de tríceps con cuerda");
});

test("la trasnuca con barra recta comparte grupo con la de cuerda", () => {
  const g = getVariantGroup("Extensión de tríceps trasnuca con barra recta");
  assert.ok(g);
  assert.equal(getGroupAnchor(g), "Extensión de tríceps trasnuca");
});

test("las dominadas prono y neutro comparten slider sin cambiar de nombre", () => {
  const prono = getVariantGroup("Dominadas");
  assert.ok(prono);
  assert.equal(prono, getVariantGroup("Dominadas agarre neutro"));
  assert.deepEqual(
    prono.variants.map((v) => v.exercise),
    ["Dominadas agarre neutro", "Dominadas"],
  );
});

test("el press militar en Smith comparte grupo con el de mancuernas", () => {
  const g = getVariantGroup("Press militar en máquina Smith");
  assert.ok(g);
  assert.equal(getGroupAnchor(g), "Press militar con mancuernas");
});

test("las elevaciones laterales tienen cable, una y dos mancuernas", () => {
  const g = getVariantGroup("Elevaciones unilaterales con cable");
  assert.ok(g);
  assert.deepEqual(
    g.variants.map((v) => v.exercise),
    [
      "Elevaciones unilaterales con cable",
      "Elevaciones unilaterales con mancuerna",
      "Elevaciones laterales con mancuernas",
    ],
  );
});

test("las elevaciones al frente conservan el nombre histórico y van aparte de las laterales", () => {
  const g = getVariantGroup("Elevaciones hacia el frente con barra olímpica");
  assert.ok(g);
  assert.equal(g, getVariantGroup("Elevaciones hacia el frente con barra recta en polea"));
  assert.equal(getGroupAnchor(g), "Elevaciones hacia el frente unilaterales con cable");
  assert.notEqual(g, getVariantGroup("Elevaciones unilaterales con cable"));
});

test("face pull agrupa la cuerda y las poleas cruzadas", () => {
  const g = getVariantGroup("Aperturas posteriores en poleas cruzadas");
  assert.ok(g);
  assert.equal(getGroupAnchor(g), "Face pull");
});

test("los curls conservan los nombres con historial como primera variante", () => {
  const curl = getVariantGroup("Curl de bíceps en máquina");
  assert.ok(curl);
  assert.equal(curl, getVariantGroup("Curl de bíceps con barra Z de pie"));
  assert.equal(getGroupAnchor(curl), "Curl de bíceps con barra Z");
  const db = getVariantGroup("Bíceps con mancuernas unilateral");
  assert.ok(db);
  assert.equal(getGroupAnchor(db), "Bíceps con mancuernas");
  assert.equal(getVariantGroup("Curl martillo"), null);
});

test("el concentrado en banco comparte grupo con el de la pierna", () => {
  const g = getVariantGroup("Bíceps unilateral concentrado en banco");
  assert.ok(g);
  assert.equal(getGroupAnchor(g), "Bíceps unilateral concentrado");
});

test("el remo unilateral agrupa máquina, polea y polea alta sin renombrar el histórico", () => {
  const g = getVariantGroup("Remo unilateral con agarre de polea");
  assert.ok(g);
  assert.deepEqual(
    g.variants.map((v) => v.exercise),
    [
      "Remo unilateral en máquina con discos",
      "Remo unilateral con agarre de polea",
      "Remo unilateral en polea alta",
    ],
  );
  assert.equal(getVariantGroup("Remo en máquina con discos"), null);
});

test("la sentadilla libre conserva su nombre y suma la máquina Smith", () => {
  const g = getVariantGroup("Sentadilla en máquina Smith");
  assert.ok(g);
  assert.equal(getGroupAnchor(g), "Sentadilla libre");
  assert.equal(getVariantGroup("Peso muerto rumano"), null);
});

test("no hay ejercicios en dos grupos", () => {
  const all = EXERCISE_VARIANT_GROUPS.flatMap((g) => g.variants.map((v) => v.exercise));
  assert.equal(new Set(all).size, all.length);
});
