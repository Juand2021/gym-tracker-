import assert from "node:assert/strict";
import test from "node:test";
import { buildCatalogEntries, getExerciseStats } from "./exercise-catalog.ts";
import type { Workout } from "./types.ts";

const workouts: Workout[] = [
  {
    id: "a", date: "2026-12-01", notes: "", createdAt: "",
    sets: [
      { id: "1", exercise: "Press banca", weightKg: 60, reps: 10, setNumber: 1 },
      { id: "2", exercise: "Press banca", weightKg: 70, reps: 5, setNumber: 2 },
    ],
  },
  {
    id: "b", date: "2026-12-10", notes: "", createdAt: "",
    sets: [
      { id: "3", exercise: "Press banca", weightKg: 65, reps: 8, setNumber: 1 },
      { id: "4", exercise: "Ejercicio raro", weightKg: 10, reps: 10, setNumber: 1 },
    ],
  },
];

test("estadísticas: sesiones, mejor peso y 1RM, la más reciente primero", () => {
  const s = getExerciseStats(workouts, "Press banca");
  assert.equal(s.sessions, 2);
  assert.equal(s.totalSets, 3);
  assert.equal(s.bestWeightKg, 70);
  assert.equal(s.best1rm, 82.3);
  assert.equal(s.lastDate, "2026-12-10");
  assert.equal(s.history[0].date, "2026-12-10");
});

test("estadísticas: ceros si nunca se hizo", () => {
  const s = getExerciseStats(workouts, "Nada");
  assert.equal(s.sessions, 0);
  assert.equal(s.lastDate, null);
});

test("catálogo: marca animación y manda a 'Otros' lo que no está", () => {
  const entries = buildCatalogEntries(["Press banca"], workouts);
  assert.equal(entries.find((e) => e.name === "Press banca")?.hasAnimation, true);
  const raro = entries.find((e) => e.name === "Ejercicio raro");
  assert.equal(raro?.group, "Otros");
  assert.equal(raro?.hasAnimation, false);
});
