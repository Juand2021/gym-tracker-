import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MACHINE_SLEEVE_CAPACITY,
  OLYMPIC_BAR_LBS,
  OLYMPIC_SLEEVE_CAPACITY,
  SMITH_BAR_LBS,
  PLATE_LBS,
  addPlate,
  buildBarbellLoad,
  emptyBarbellLoad,
  getBaseEquipmentLbs,
  getLoadSides,
  getSleeveCapacity,
  hasBarbellPlatePicker,
  isPlateMachineExercise,
  isSmithExercise,
  lbsToKg,
  nearestPlateLoad,
  plateFits,
  removeOutermostPlate,
  sleeveUsed,
  totalKg,
  totalLbs,
} from "./barbell-plates.ts";
import { EXERCISE_VARIANT_GROUPS } from "./exercise-variants.ts";
import { hasMachineStackPicker } from "./machine-stacks.ts";

describe("barbell-plates", () => {
  it("define barra 45 lb y discos del gym", () => {
    assert.equal(OLYMPIC_BAR_LBS, 45);
    assert.deepEqual(PLATE_LBS, [2.5, 5, 10, 25, 45]);
  });

  it("activa Press banca, encogimientos, pierna y Remo en máquina con discos", () => {
    assert.equal(hasBarbellPlatePicker("Press banca"), true);
    assert.equal(hasBarbellPlatePicker("Encogimiento de hombros"), true);
    assert.equal(hasBarbellPlatePicker("Sentadilla libre"), true);
    assert.equal(hasBarbellPlatePicker("Elevaciones hacia el frente con barra olímpica"), true);
    assert.equal(hasBarbellPlatePicker("Elevaciones hacia el frente con barra recta en polea"), false);
    assert.equal(hasMachineStackPicker("Elevaciones hacia el frente con barra recta en polea"), true);
    assert.equal(hasBarbellPlatePicker("Peso muerto rumano"), true);
    assert.equal(hasBarbellPlatePicker("Remo en máquina con discos"), true);
    assert.equal(hasBarbellPlatePicker("Press francés con barra Z"), false);
    assert.equal(hasBarbellPlatePicker("Jalón al pecho"), false);
  });

  it("todo ejercicio en Smith se carga con discos, también los futuros", () => {
    for (const { exercise } of EXERCISE_VARIANT_GROUPS.flatMap((g) => g.variants)) {
      if (!exercise.includes("Smith")) continue;
      assert.equal(hasBarbellPlatePicker(exercise), true, exercise);
      assert.equal(hasMachineStackPicker(exercise), false, exercise);
    }
    for (const exercise of ["Sentadilla en máquina Smith", "Remo en maquina smith"]) {
      assert.equal(isSmithExercise(exercise), true);
      assert.equal(isPlateMachineExercise(exercise), false);
      assert.equal(hasBarbellPlatePicker(exercise), true);
      assert.equal(hasMachineStackPicker(exercise), false);
      assert.equal(getBaseEquipmentLbs(exercise), SMITH_BAR_LBS);
    }
    assert.equal(isSmithExercise("Press de banca en máquina"), false);
  });

  it("la máquina de curl suma los discos de un solo lado", () => {
    const exercise = "Curl de bíceps en máquina";
    assert.equal(hasBarbellPlatePicker(exercise), true);
    assert.equal(getBaseEquipmentLbs(exercise), 0);
    assert.equal(getLoadSides(exercise), 1);
    assert.equal(getLoadSides("Press banca"), 2);
    assert.equal(getLoadSides("Remo en máquina con discos"), 2);
    const load = buildBarbellLoad([25, 10, 2.5], 0, 1);
    assert.equal(load.totalLbs, 37.5);
    const recovered = nearestPlateLoad(load.totalKg, 0, MACHINE_SLEEVE_CAPACITY, 1);
    assert.deepEqual(recovered.platesPerSide, [25, 10, 2.5]);
  });

  it("el remo unilateral en máquina solo carga la palanca del brazo que trabaja", () => {
    const exercise = "Remo unilateral en máquina con discos";
    assert.equal(hasBarbellPlatePicker(exercise), true);
    assert.equal(getBaseEquipmentLbs(exercise), 0);
    assert.equal(getLoadSides(exercise), 1);
    assert.equal(hasBarbellPlatePicker("Remo unilateral con agarre de polea"), false);
  });

  it("calcula total espejado barra + discos", () => {
    assert.equal(totalLbs(45, []), 45);
    assert.equal(totalLbs(45, [45]), 135);
    assert.equal(totalLbs(45, [45, 10, 2.5]), 160);
    assert.equal(totalKg(45, []), lbsToKg(45));
    assert.equal(totalKg(45, [45]), lbsToKg(135));
    assert.equal(lbsToKg(45), 20.4);
    assert.equal(lbsToKg(135), 61.2);
  });

  it("add/remove discos por lado", () => {
    let plates = addPlate([], 45);
    plates = addPlate(plates, 10);
    assert.deepEqual(plates, [45, 10]);
    plates = removeOutermostPlate(plates);
    assert.deepEqual(plates, [45]);
    plates = removeOutermostPlate(plates);
    assert.deepEqual(plates, []);
    assert.deepEqual(removeOutermostPlate([]), []);
    assert.deepEqual(addPlate([], 99), []);
  });

  it("nearestPlateLoad recupera barra vacía y cargas típicas", () => {
    const empty = nearestPlateLoad(0);
    assert.deepEqual(empty.platesPerSide, []);
    assert.equal(empty.totalLbs, 45);

    const onlyBar = nearestPlateLoad(lbsToKg(45));
    assert.deepEqual(onlyBar.platesPerSide, []);
    assert.equal(onlyBar.totalKg, lbsToKg(45));

    const one45 = nearestPlateLoad(lbsToKg(135));
    assert.deepEqual(one45.platesPerSide, [45]);
    assert.equal(one45.totalLbs, 135);

    const mixed = buildBarbellLoad([45, 10, 2.5]);
    const recovered = nearestPlateLoad(mixed.totalKg);
    assert.deepEqual(recovered.platesPerSide, [45, 10, 2.5]);
    assert.equal(recovered.totalKg, mixed.totalKg);
  });

  it("emptyBarbellLoad es solo la barra", () => {
    const load = emptyBarbellLoad();
    assert.equal(load.barLbs, 45);
    assert.deepEqual(load.platesPerSide, []);
    assert.equal(load.totalLbs, 45);
  });
});

describe("barbell-plates: capacidad de la manga", () => {
  it("limita discos por lado según la manga", () => {
    let plates: number[] = [];
    for (let i = 0; i < 12; i++) plates = addPlate(plates, 45, OLYMPIC_SLEEVE_CAPACITY);
    assert.equal(plates.length, 7);
    assert.ok(sleeveUsed(plates) <= OLYMPIC_SLEEVE_CAPACITY);
    assert.equal(plateFits(plates, 2.5, OLYMPIC_SLEEVE_CAPACITY), false);
  });

  it("la máquina de remo tiene tubos más cortos", () => {
    assert.equal(getSleeveCapacity("Remo en máquina con discos"), MACHINE_SLEEVE_CAPACITY);
    assert.equal(getSleeveCapacity("Press banca"), OLYMPIC_SLEEVE_CAPACITY);
    const load = nearestPlateLoad(1000, 0, MACHINE_SLEEVE_CAPACITY);
    assert.ok(sleeveUsed(load.platesPerSide) <= MACHINE_SLEEVE_CAPACITY);
  });

  it("sin capacidad explícita mantiene el comportamiento anterior", () => {
    assert.deepEqual(addPlate([45, 45, 45, 45, 45, 45, 45, 45], 45).length, 9);
  });
});
