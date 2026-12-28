import assert from "node:assert/strict";
import test from "node:test";
import { getExerciseMuscleGroup } from "./analytics.ts";
import { buildFamilies, compareVariants, defaultVariant, familyOf } from "./exercise-families.ts";
import { EXERCISE_VARIANT_GROUPS } from "./exercise-variants.ts";
import { ALL_ROUTINE_EXERCISES } from "./routines.ts";
import type { Workout } from "./types.ts";

const workouts: Workout[] = [
  {
    id: "a", date: "2026-12-01", notes: "", createdAt: "",
    sets: [
      { id: "1", exercise: "Remo unilateral con agarre de polea", weightKg: 40, reps: 10, setNumber: 1 },
      { id: "2", exercise: "Remo unilateral en máquina con discos", weightKg: 30, reps: 10, setNumber: 1 },
    ],
  },
  {
    id: "b", date: "2026-12-08", notes: "", createdAt: "",
    sets: [
      { id: "3", exercise: "Remo unilateral con agarre de polea", weightKg: 45, reps: 8, setNumber: 1 },
    ],
  },
];

test("todos los ejercicios de la app están en una familia, con todas sus variantes y un músculo real", () => {
  const families = buildFamilies(["Ejercicio raro"]);
  const all = families.flatMap((f) => f.variants.map((v) => v.exercise));
  assert.equal(new Set(all).size, all.length);
  for (const name of ALL_ROUTINE_EXERCISES) assert.ok(all.includes(name), name);
  for (const g of EXERCISE_VARIANT_GROUPS) {
    const family = families.find((f) => f.id === g.id)!;
    assert.deepEqual(family.variants, g.variants);
    for (const v of g.variants) assert.equal(getExerciseMuscleGroup(v.exercise), family.muscle, v.exercise);
  }
  for (const f of families) if (f.id !== "Ejercicio raro") assert.notEqual(f.muscle, "Otros", f.title);
});

test("al elegir la familia se abre la última variante entrenada", () => {
  const remo = familyOf("Remo unilateral en polea alta");
  assert.equal(defaultVariant(workouts, remo), "Remo unilateral con agarre de polea");
  assert.equal(defaultVariant([], remo), "Remo unilateral en máquina con discos");
});

test("el 1RM de dominadas suma el peso corporal", () => {
  const sets = [{ id: "d", exercise: "Dominadas", weightKg: 0, reps: 10, setNumber: 1 }];
  const rows = compareVariants(
    [{ id: "d", date: "2026-12-01", notes: "", createdAt: "", sets }],
    [{ id: "p", date: "2026-12-01", weightKg: 75 }],
    familyOf("Dominadas"),
  );
  assert.equal(rows.find((r) => r.label === "Prono")!.best1rm, 100);
  assert.equal(rows.find((r) => r.label === "Neutro")!.best1rm, null);
});

test("un ejercicio sin variantes es su propia familia", () => {
  const f = familyOf("Ejercicio raro");
  assert.equal(f.variants.length, 1);
  assert.equal(f.id, "Ejercicio raro");
});

test("la comparación mantiene separado el historial de cada variante", () => {
  const rows = compareVariants(workouts, [], familyOf("Remo unilateral con agarre de polea"));
  const polea = rows.find((r) => r.label === "Polea")!;
  const maquina = rows.find((r) => r.label === "Máquina")!;
  assert.equal(polea.sessions, 2);
  assert.equal(polea.bestWeightKg, 45);
  assert.equal(maquina.sessions, 1);
  assert.equal(maquina.bestWeightKg, 30);
  const sinRegistro = rows.find((r) => r.label === "Polea alta")!;
  assert.equal(sinRegistro.sessions, 0);
});
