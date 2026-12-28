import assert from "node:assert/strict";
import test from "node:test";
import { buildFamilies, compareVariants, familyOf } from "./exercise-families.ts";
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

test("las variantes forman una sola familia y solo salen las registradas", () => {
  const fams = buildFamilies([
    "Remo unilateral con agarre de polea",
    "Remo unilateral en máquina con discos",
    "Ejercicio raro",
  ]);
  assert.equal(fams.length, 2);
  const remo = fams.find((f) => f.id === "remo-unilateral")!;
  assert.deepEqual(remo.variants.map((v) => v.label), ["Máquina", "Polea"]);
  assert.equal(remo.muscle, "Espalda");
});

test("un ejercicio sin variantes es su propia familia", () => {
  const f = familyOf("Ejercicio raro");
  assert.equal(f.variants.length, 1);
  assert.equal(f.id, "Ejercicio raro");
});

test("la comparación mantiene separado el historial de cada variante", () => {
  const rows = compareVariants(workouts, familyOf("Remo unilateral con agarre de polea"));
  const polea = rows.find((r) => r.label === "Polea")!;
  const maquina = rows.find((r) => r.label === "Máquina")!;
  assert.equal(polea.sessions, 2);
  assert.equal(polea.bestWeightKg, 45);
  assert.equal(maquina.sessions, 1);
  assert.equal(maquina.bestWeightKg, 30);
  const sinRegistro = rows.find((r) => r.label === "Polea alta")!;
  assert.equal(sinRegistro.sessions, 0);
});
