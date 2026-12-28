"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BarbellPlatePicker } from "@/components/BarbellPlatePicker";
import { ExerciseCatalog } from "@/components/ExerciseCatalog";
import { ExerciseAnimation, hasExerciseAnimation } from "@/components/ExerciseAnimation";
import { getVariantGroup, type ExerciseVariantGroup } from "@/lib/exercise-variants";
import { PageHero } from "@/components/ui/PageHero";
import { fetchJsonCached, invalidateCachedJson, readCachedJson } from "@/lib/client-cache";
import { CatalogExercisePicker } from "@/components/CatalogExercisePicker";
import { DumbbellRackPicker } from "@/components/DumbbellRackPicker";
import { EzBarPlatePicker } from "@/components/EzBarPlatePicker";
import { MachineStackPicker } from "@/components/MachineStackPicker";
import {
  hasBarbellPlatePicker,
  isPlateMachineExercise,
} from "@/lib/barbell-plates";
import { hasDumbbellRackPicker } from "@/lib/dumbbell-rack";
import { hasEzBarPlatePicker } from "@/lib/ez-bar-rack";
import { getLoadHint, LOAD_CONVENTION_NOTE } from "@/lib/exercises";
import {
  formatStackKg,
  getMachineStack,
  hasMachineStackPicker,
} from "@/lib/machine-stacks";
import {
  getLastHistoryByExercise,
  type LastExerciseHistory,
} from "@/lib/metrics";
import {
  isValidReps,
  isValidWeight,
  parseDecimal,
} from "@/lib/numbers";
import {
  DAY_OPTIONS,
  getDayLabel,
  type ArmFocus,
  type DayType,
} from "@/lib/routines";
import { getExercisesForDayCustom } from "@/lib/custom-routines";
import { RoutineCustomizer } from "@/components/RoutineCustomizer";
import { MuscleGroupIcon } from "@/components/MuscleGroupIcon";
import type { Workout } from "@/lib/types";
import {
  clearWorkoutDraft,
  discardDraftBackup,
  getDraftBackup,
  getWorkoutDraft,
  saveWorkoutDraft,
  type WorkoutDraft,
  type DraftSet,
} from "@/lib/workout-draft";

function todayIso() {
  // Fecha local del teléfono: toISOString() usa UTC y en Colombia, desde las
  // 7 p. m., ya marcaba el día siguiente.
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isDayType(value: string | null): value is DayType {
  return value === "pecho" || value === "espalda" || value === "hombro" || value === "pierna";
}

function ExerciseBlock({
  exercise,
  sets,
  orderNumber,
  lastHistory,
  onAdd,
  onRemove,
  onDelete,
  onPointerDownDrag,
  embedded = false,
}: {
  embedded?: boolean;
  exercise: string;
  sets: DraftSet[];
  orderNumber: number;
  lastHistory?: LastExerciseHistory;
  onAdd: (weightKg: string, reps: string) => void;
  onRemove: (key: string) => void;
  onDelete?: () => void;
  onPointerDownDrag?: (e: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  const last = sets[sets.length - 1];
  const load = getLoadHint(exercise);
  const stackConfig = getMachineStack(exercise);
  const useStackPicker = hasMachineStackPicker(exercise);
  const useDumbbellPicker =
    !useStackPicker && hasDumbbellRackPicker(exercise);
  const useBarbellPicker =
    !useStackPicker && !useDumbbellPicker && hasBarbellPlatePicker(exercise);
  const useEzBarPicker =
    !useStackPicker &&
    !useDumbbellPicker &&
    !useBarbellPicker &&
    hasEzBarPlatePicker(exercise);
  const useVisualPicker =
    useStackPicker || useDumbbellPicker || useBarbellPicker || useEzBarPicker;
  const [weightKg, setWeightKg] = useState(last?.weightKg ?? "");
  const [reps, setReps] = useState(last?.reps ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const lastKey = last?.key ?? "";
  const [syncedKey, setSyncedKey] = useState(lastKey);

  if (lastKey !== syncedKey) {
    setSyncedKey(lastKey);
    if (last) {
      setWeightKg(last.weightKg);
      setReps(last.reps);
    }
  }

  function add() {
    const w = parseDecimal(weightKg);
    const r = parseDecimal(reps);
    if (!isValidWeight(w) || !isValidReps(r)) return;
    onAdd(String(w), String(r));
  }

  const parsedWeight = parseDecimal(weightKg);
  const weightLabel =
    weightKg && isValidWeight(parsedWeight)
      ? formatStackKg(parsedWeight)
      : "Elegir";

  return (
    <div
      {...(embedded ? {} : { "data-exercise-card": true })}
      className={
        embedded
          ? "space-y-3"
          : "card space-y-3 p-4 transition-all duration-150"
      }
    >
      {hasExerciseAnimation(exercise) ? (
        <ExerciseAnimation exercise={exercise} />
      ) : null}
      {embedded ? (
        <p className="en-ex-sub">
          {sets.length === 0
            ? "Sin series"
            : `${sets.length} serie${sets.length > 1 ? "s" : ""}`}
          {" · "}
          <span className="text-[#ffa47a]">{load.short}</span>
          {useStackPicker ? " · stack" : null}
        </p>
      ) : null}
      {embedded ? null : (
      <div className="en-ex-head">
        {/* Controles de secuencia y arrastre táctil */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            className="en-ex-grip cursor-grab active:cursor-grabbing touch-none select-none"
            title="Arrastra para reordenar"
            aria-label={`Reordenar ${exercise}`}
            onPointerDown={onPointerDownDrag}
          >
            <span className="text-sm font-mono tracking-tighter">⠿</span>
          </button>
          <span className="en-ex-order">#{orderNumber}</span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="en-ex-title">{exercise}</p>
          <p className="en-ex-sub">
            {sets.length === 0
              ? "Sin series"
              : `${sets.length} serie${sets.length > 1 ? "s" : ""}`}
            {" · "}
            <span className="text-[#ffa47a]">{load.short}</span>
            {useStackPicker ? " · stack" : null}
            {useDumbbellPicker ? " · rack" : null}
            {useBarbellPicker
              ? ` · ${isPlateMachineExercise(exercise) ? "discos" : "barra"}`
              : null}
            {useEzBarPicker ? " · barra Z" : null}
          </p>
        </div>

        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="en-ex-remove"
            title="Quitar ejercicio de la sesión"
            aria-label={`Quitar ${exercise}`}
          >
            ✕
          </button>
        ) : null}
      </div>
      )}

      {/* Último registro: franja completa; al tocarla se copian peso y reps */}
      {lastHistory && lastHistory.sets.length > 0 ? (
        <button
          type="button"
          className="en-last"
          title="Toca para usar este peso y repeticiones"
          onClick={() => {
            const targetSet = lastHistory.sets[lastHistory.sets.length - 1];
            if (targetSet) {
              setWeightKg(String(targetSet.weightKg));
              setReps(String(targetSet.reps));
            }
          }}
        >
          <span className="en-last-label">
            Último <b>{lastHistory.shortDate}</b>
          </span>
          <span className="en-last-sets">
            {lastHistory.sets.map((s, idx) => (
              <span key={idx} className="en-last-set">
                <b>{s.weightKg}</b>
                <i>×</i>
                {s.reps}
              </span>
            ))}
          </span>
        </button>
      ) : (
        <p className="en-last is-empty">Sin historial todavía</p>
      )}

      {sets.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {sets.map((set) => (
            <button
              key={set.key}
              type="button"
              onClick={() => onRemove(set.key)}
              className="chip min-h-10"
              title="Toca para quitar"
            >
              <span className="set-bullet" aria-hidden>
                ·
              </span>
              {set.weightKg}×{set.reps}
            </button>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
          <div className="field-wrap">
            <label className="label text-center" title={load.detail}>
              kg · {load.short}
            </label>
            {useVisualPicker ? (
              <button
                type="button"
                className="field stack-kg-trigger"
                onClick={() => setPickerOpen(true)}
                aria-label={
                  useDumbbellPicker
                    ? "Abrir selector de mancuernas"
                    : useBarbellPicker
                      ? isPlateMachineExercise(exercise)
                        ? "Abrir selector de discos"
                        : "Abrir selector de barra olímpica"
                      : useEzBarPicker
                        ? "Abrir selector de barra Z"
                        : "Abrir selector de placas"
                }
              >
                {weightLabel}
              </button>
            ) : (
              <input
                className="field text-center text-xl font-semibold tabular-nums"
                inputMode="decimal"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                title={load.detail}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add();
                  }
                }}
              />
            )}
          </div>
          <div className="field-wrap">
            <label className="label text-center">reps</label>
            <input
              className="field text-center text-xl font-semibold tabular-nums"
              inputMode="numeric"
              value={reps}
              onChange={(e) => setReps(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
          </div>
          <button
            type="button"
            className="btn btn-primary min-h-[var(--touch)] min-w-[3.4rem] shrink-0 self-end px-0 text-2xl"
            onClick={add}
            disabled={
              !isValidWeight(parseDecimal(weightKg)) ||
              !isValidReps(parseDecimal(reps))
            }
            aria-label="Añadir serie"
          >
            +
          </button>
        </div>
      </div>

      {stackConfig ? (
        <MachineStackPicker
          open={pickerOpen}
          config={stackConfig}
          valueKg={isValidWeight(parsedWeight) ? parsedWeight : null}
          onClose={() => setPickerOpen(false)}
          onConfirm={(kg) => {
            setWeightKg(formatStackKg(kg));
            setPickerOpen(false);
          }}
        />
      ) : null}

      {useDumbbellPicker ? (
        <DumbbellRackPicker
          open={pickerOpen}
          exercise={exercise}
          valueKg={isValidWeight(parsedWeight) ? parsedWeight : null}
          onClose={() => setPickerOpen(false)}
          onConfirm={(kg) => {
            setWeightKg(formatStackKg(kg));
            setPickerOpen(false);
          }}
        />
      ) : null}

      {useBarbellPicker ? (
        <BarbellPlatePicker
          open={pickerOpen}
          exercise={exercise}
          valueKg={isValidWeight(parsedWeight) ? parsedWeight : null}
          onClose={() => setPickerOpen(false)}
          onConfirm={(kg) => {
            setWeightKg(formatStackKg(kg));
            setPickerOpen(false);
          }}
        />
      ) : null}

      {useEzBarPicker ? (
        <EzBarPlatePicker
          open={pickerOpen}
          exercise={exercise}
          valueKg={isValidWeight(parsedWeight) ? parsedWeight : null}
          onClose={() => setPickerOpen(false)}
          onConfirm={(kg) => {
            setWeightKg(formatStackKg(kg));
            setPickerOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function VariantExerciseBlock({
  group,
  exercise,
  sets,
  orderNumber,
  historyByExercise,
  onAdd,
  onRemove,
  onDelete,
  onPointerDownDrag,
}: {
  group: ExerciseVariantGroup;
  exercise: string;
  sets: DraftSet[];
  orderNumber: number;
  historyByExercise: Record<string, LastExerciseHistory | undefined>;
  onAdd: (exercise: string, weightKg: string, reps: string) => void;
  onRemove: (key: string) => void;
  onDelete?: () => void;
  onPointerDownDrag?: (e: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(() => {
    // Abre en la variante con la serie más reciente (o la del ejercicio de la rutina).
    const lastSet = sets[sets.length - 1];
    const byLast = group.variants.findIndex((v) => v.exercise === lastSet?.exercise);
    if (byLast >= 0) return byLast;
    return Math.max(0, group.variants.findIndex((v) => v.exercise === exercise));
  });

  function goTo(index: number) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ left: index * el.clientWidth, behavior: "smooth" });
    setActive(index);
  }

  useEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollLeft = active * el.clientWidth;
    // Solo al montar: posiciona el slide inicial sin animación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div data-exercise-card className="card space-y-3 p-4 transition-all duration-150">
      <div className="en-ex-head">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            className="en-ex-grip cursor-grab active:cursor-grabbing touch-none select-none"
            title="Arrastra para reordenar"
            aria-label={`Reordenar ${group.title}`}
            onPointerDown={onPointerDownDrag}
          >
            <span className="text-sm font-mono tracking-tighter">⠿</span>
          </button>
          <span className="en-ex-order">#{orderNumber}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="en-ex-title">{group.title}</p>
        </div>
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="en-ex-remove"
            title="Quitar ejercicio de la sesión"
            aria-label={`Quitar ${group.title}`}
          >
            ✕
          </button>
        ) : null}
      </div>

      <div className="en-var-tabs" role="tablist" aria-label="Variantes del ejercicio">
        <span className="en-var-arrow" aria-hidden>‹</span>
        {group.variants.map((v, i) => (
          <button
            key={v.exercise}
            type="button"
            role="tab"
            aria-selected={i === active}
            className={`en-var-tab${i === active ? " is-active" : ""}`}
            onClick={() => goTo(i)}
          >
            {v.label}
          </button>
        ))}
        <span className="en-var-arrow" aria-hidden>›</span>
      </div>
      <p className="en-var-hint">Desliza a los lados para cambiar de agarre</p>

      <div
        ref={scrollerRef}
        className="en-var-scroller"
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / el.clientWidth);
          if (i !== active && i >= 0 && i < group.variants.length) setActive(i);
        }}
      >
        {group.variants.map((v) => (
          <div key={v.exercise} className="en-var-panel">
            <ExerciseBlock
              embedded
              exercise={v.exercise}
              orderNumber={orderNumber}
              sets={sets.filter((s) => s.exercise === v.exercise)}
              lastHistory={historyByExercise[v.exercise]}
              onAdd={(w, r) => onAdd(v.exercise, w, r)}
              onRemove={onRemove}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function EntrenoForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialDay = searchParams.get("day");

  const [step, setStep] = useState<"day" | "arms" | "log" | "customize" | "catalog">(() => {
    const draft = getWorkoutDraft();
    if (draft?.step && (!initialDay || draft.dayType === initialDay || (draft.sets && draft.sets.length > 0))) {
      return draft.step;
    }
    return isDayType(initialDay) ? (initialDay === "hombro" ? "arms" : "log") : "day";
  });

  const [dayType, setDayType] = useState<DayType | null>(() => {
    const draft = getWorkoutDraft();
    if (draft?.dayType && (!initialDay || draft.dayType === initialDay || (draft.sets && draft.sets.length > 0))) {
      return draft.dayType;
    }
    return isDayType(initialDay) ? initialDay : null;
  });

  const [armFocus, setArmFocus] = useState<ArmFocus | null>(() => {
    const draft = getWorkoutDraft();
    if (draft && (!initialDay || draft.dayType === initialDay || (draft.sets && draft.sets.length > 0))) {
      return draft.armFocus ?? null;
    }
    return null;
  });

  const [date, setDate] = useState<string>(() => {
    const draft = getWorkoutDraft();
    if (draft?.date && (!initialDay || draft.dayType === initialDay || (draft.sets && draft.sets.length > 0))) {
      return draft.date;
    }
    return todayIso();
  });

  const [notes, setNotes] = useState<string>(() => {
    const draft = getWorkoutDraft();
    if (draft?.notes && (!initialDay || draft.dayType === initialDay || (draft.sets && draft.sets.length > 0))) {
      return draft.notes;
    }
    return "";
  });

  const [sets, setSets] = useState<DraftSet[]>(() => {
    const draft = getWorkoutDraft();
    if (draft?.sets && (!initialDay || draft.dayType === initialDay || draft.sets.length > 0)) {
      return draft.sets;
    }
    return [];
  });

  const [extraExercises, setExtraExercises] = useState<string[]>(() => {
    const draft = getWorkoutDraft();
    if (draft?.extraExercises && (!initialDay || draft.dayType === initialDay || (draft.sets && draft.sets.length > 0))) {
      return draft.extraExercises;
    }
    return [];
  });

  const [exerciseOrder, setExerciseOrder] = useState<string[]>(() => {
    const draft = getWorkoutDraft();
    if (
      draft?.exerciseOrder &&
      draft.exerciseOrder.length > 0 &&
      (!initialDay || draft.dayType === initialDay || (draft.sets && draft.sets.length > 0))
    ) {
      return draft.exerciseOrder;
    }
    if (initialDay && isDayType(initialDay)) {
      return getExercisesForDayCustom(initialDay);
    }
    return [];
  });

  const [backup, setBackup] = useState<WorkoutDraft | null>(() => getDraftBackup());
  const [customExercise, setCustomExercise] = useState("");
  const [catalogPickerOpen, setCatalogPickerOpen] = useState(false);
  const [pastWorkouts, setPastWorkouts] = useState<Workout[]>([]);
  const [error, setError] = useState("");
  // La base llegó a su límite: el borrador sigue en el teléfono y el botón ofrece reintentar.
  const [canRetry, setCanRetry] = useState(false);
  const [saving, setSaving] = useState(false);

  // Cargar entrenamientos históricos para consultar sesiones anteriores de cada ejercicio
  useEffect(() => {
    let active = true;
    async function loadPastWorkouts() {
      const cached = readCachedJson<{ workouts?: Workout[] }>("/api/workouts");
      if (cached?.workouts) setPastWorkouts(cached.workouts);
      try {
        const { ok, data } = await fetchJsonCached<{ workouts?: Workout[] }>("/api/workouts");
        if (!ok) return;
        if (active && Array.isArray(data.workouts)) {
          setPastWorkouts(data.workouts);
        }
      } catch {
        // Ignorar silenciosamente
      }
    }
    void loadPastWorkouts();
    return () => {
      active = false;
    };
  }, []);

  const historyByExercise = useMemo(
    () => getLastHistoryByExercise(pastWorkouts),
    [pastWorkouts],
  );

  const templateExercises = useMemo(() => {
    if (!dayType) return [];
    if (dayType === "hombro" && !armFocus) return getExercisesForDayCustom("hombro");
    return getExercisesForDayCustom(dayType, armFocus);
  }, [dayType, armFocus]);

  // Lista unificada de ejercicios en su orden real
  const activeExercises = useMemo(() => {
    if (exerciseOrder.length === 0 && templateExercises.length > 0) {
      return [...templateExercises, ...extraExercises];
    }
    const allExpected = [...templateExercises, ...extraExercises];
    const missing = allExpected.filter((e) => !exerciseOrder.includes(e));
    if (missing.length > 0) {
      return [...exerciseOrder, ...missing];
    }
    return exerciseOrder;
  }, [exerciseOrder, templateExercises, extraExercises]);

  // Auto-guardar cualquier cambio en localStorage
  useEffect(() => {
    if (dayType || sets.length > 0 || notes.trim()) {
      saveWorkoutDraft({
        step: step === "customize" || step === "catalog" ? "day" : step,
        dayType,
        armFocus,
        date,
        notes,
        sets,
        extraExercises,
        exerciseOrder: activeExercises,
        updatedAt: Date.now(),
      });
    } else {
      clearWorkoutDraft();
    }
  }, [step, dayType, armFocus, date, notes, sets, extraExercises, activeExercises]);

  // Estados de arrastre táctil profesional (Pointer Drag & Drop con listeners globales y auto-scroll a 60fps)
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const [dragCardRect, setDragCardRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const [dragCurrentY, setDragCurrentY] = useState<number>(0);
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);

  // Refs de estado para callbacks síncronos en animación frame y eventos globales
  const dragClientYRef = useRef<number>(0);
  const isDraggingActiveRef = useRef<boolean>(false);
  const draggingIndexRef = useRef<number | null>(null);
  const targetIndexRef = useRef<number | null>(null);
  const autoScrollRaf = useRef<number | null>(null);
  const cardsContainerRef = useRef<HTMLDivElement>(null);

  // Lista simulada en tiempo real para el preview
  const previewOrder = useMemo(() => {
    if (draggingIndex === null || targetIndex === null || draggingIndex === targetIndex) {
      return activeExercises;
    }
    const list = [...activeExercises];
    const [moved] = list.splice(draggingIndex, 1);
    list.splice(targetIndex, 0, moved);
    return list;
  }, [activeExercises, draggingIndex, targetIndex]);

  // Recalcular dinámicamente sobre qué tarjeta se encuentra el puntero
  const updateTargetSlotFromY = (clientY: number) => {
    if (!cardsContainerRef.current) return;
    const cards = Array.from(
      cardsContainerRef.current.querySelectorAll<HTMLElement>("[data-exercise-card]"),
    );
    if (cards.length === 0) return;

    let found = cards.length - 1;
    for (let i = 0; i < cards.length; i++) {
      const rect = cards[i].getBoundingClientRect();
      const midpoint = rect.top + rect.height / 2;
      if (clientY <= midpoint) {
        found = i;
        break;
      }
    }
    targetIndexRef.current = found;
    setTargetIndex(found);
  };

  // Auto-scroll loop continuo a 60fps mientras se arrastra cerca de los bordes de la pantalla
  const startAutoScroll = () => {
    if (autoScrollRaf.current !== null) return;

    const scrollStep = () => {
      if (!isDraggingActiveRef.current) {
        autoScrollRaf.current = null;
        return;
      }

      const y = dragClientYRef.current;
      const topThreshold = 160;
      const bottomThreshold = window.innerHeight - 160;

      if (y > 0 && y < topThreshold) {
        const factor = (topThreshold - Math.max(0, y)) / topThreshold;
        const speed = Math.max(3, Math.round(factor * 20));
        window.scrollBy(0, -speed);
        updateTargetSlotFromY(y);
      } else if (y > bottomThreshold && y < window.innerHeight + 80) {
        const factor = Math.min(1, (y - bottomThreshold) / 160);
        const speed = Math.max(3, Math.round(factor * 20));
        window.scrollBy(0, speed);
        updateTargetSlotFromY(y);
      }

      autoScrollRaf.current = requestAnimationFrame(scrollStep);
    };

    autoScrollRaf.current = requestAnimationFrame(scrollStep);
  };

  const stopAutoScroll = () => {
    if (autoScrollRaf.current !== null) {
      cancelAnimationFrame(autoScrollRaf.current);
      autoScrollRaf.current = null;
    }
  };

  // Handlers globales registrados en window para evitar pérdida de captura al re-renderizar
  const onGlobalPointerMove = (e: PointerEvent) => {
    if (!isDraggingActiveRef.current) return;
    dragClientYRef.current = e.clientY;
    setDragCurrentY(e.clientY);
    updateTargetSlotFromY(e.clientY);
  };

  const onGlobalPointerUp = () => {
    if (!isDraggingActiveRef.current) return;
    isDraggingActiveRef.current = false;
    stopAutoScroll();

    window.removeEventListener("pointermove", onGlobalPointerMove);
    window.removeEventListener("pointerup", onGlobalPointerUp);
    window.removeEventListener("pointercancel", onGlobalPointerUp);

    const fromIdx = draggingIndexRef.current;
    const toIdx = targetIndexRef.current;

    if (fromIdx !== null && toIdx !== null && fromIdx !== toIdx) {
      moveExercise(fromIdx, toIdx);
    }

    draggingIndexRef.current = null;
    targetIndexRef.current = null;
    setDraggingIndex(null);
    setTargetIndex(null);
    setDragCardRect(null);
  };

  function handlePointerDownDrag(e: React.PointerEvent<HTMLButtonElement>, index: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const card = e.currentTarget.closest("[data-exercise-card]") as HTMLElement | null;
    if (card) {
      const rect = card.getBoundingClientRect();
      setDragCardRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });
      setDragOffsetY(e.clientY - rect.top);
    }

    isDraggingActiveRef.current = true;
    draggingIndexRef.current = index;
    targetIndexRef.current = index;
    dragClientYRef.current = e.clientY;

    setDragCurrentY(e.clientY);
    setDraggingIndex(index);
    setTargetIndex(index);

    window.addEventListener("pointermove", onGlobalPointerMove, { passive: false });
    window.addEventListener("pointerup", onGlobalPointerUp);
    window.addEventListener("pointercancel", onGlobalPointerUp);

    startAutoScroll();
  }

  // Cleanup de seguridad al desmontar
  useEffect(() => {
    return () => {
      stopAutoScroll();
      window.removeEventListener("pointermove", onGlobalPointerMove);
      window.removeEventListener("pointerup", onGlobalPointerUp);
      window.removeEventListener("pointercancel", onGlobalPointerUp);
    };
  }, []);

  function selectDay(day: DayType) {
    // Mismo día que el entreno en curso: retomarlo tal cual (antes se borraban las series)
    if (dayType === day && (sets.length > 0 || exerciseOrder.length > 0)) {
      setError("");
      setStep(day === "hombro" && !armFocus ? "arms" : "log");
      return;
    }
    if (dayType && dayType !== day && sets.length > 0) {
      const confirmChange = window.confirm(
        `Tienes ${sets.length} serie${sets.length > 1 ? "s" : ""} en curso de ${getDayLabel(dayType)}. ¿Iniciar ${getDayLabel(day)} y reiniciar las series actuales?`,
      );
      if (!confirmChange) return;
    }
    setDayType(day);
    setArmFocus(null);
    setSets([]);
    setExtraExercises([]);
    const defaultTemplate = getExercisesForDayCustom(day);
    setExerciseOrder(defaultTemplate);
    setError("");
    if (day === "hombro") {
      setStep("arms");
    } else {
      setStep("log");
    }
  }

  function selectArms(focus: ArmFocus) {
    if (armFocus === focus) {
      setStep("log");
      return;
    }
    if (armFocus && armFocus !== focus && sets.length > 0) {
      const confirmChange = window.confirm(
        `Tienes ${sets.length} serie${sets.length > 1 ? "s" : ""} en curso. ¿Deseas cambiar a ${focus === "biceps" ? "Bíceps" : "Tríceps"} y reiniciar las series?`,
      );
      if (!confirmChange) return;
    }
    setArmFocus(focus);
    setSets([]);
    const defaultTemplate = getExercisesForDayCustom("hombro", focus);
    setExerciseOrder(defaultTemplate);
    setStep("log");
  }

  function handleDiscard() {
    if (sets.length > 0 || notes.trim()) {
      const confirmDiscard = window.confirm(
        "¿Descartar este entrenamiento y borrar las series en curso?",
      );
      if (!confirmDiscard) return;
    }
    clearWorkoutDraft();
    // La copia queda disponible como "deshacer" en la pantalla de elegir día
    setBackup(getDraftBackup());
    setStep("day");
    setDayType(null);
    setArmFocus(null);
    setSets([]);
    setExtraExercises([]);
    setExerciseOrder([]);
    setNotes("");
    setError("");
    router.replace("/entreno");
  }

  /** Restaura el último entreno con series que quedó en la copia de seguridad. */
  function restoreBackup() {
    if (!backup) return;
    setDayType(backup.dayType);
    setArmFocus(backup.armFocus);
    setDate(backup.date || todayIso());
    setNotes(backup.notes || "");
    setSets(backup.sets);
    setExtraExercises(backup.extraExercises ?? []);
    setExerciseOrder(backup.exerciseOrder ?? []);
    setError("");
    setStep("log");
  }

  function handleBackStep() {
    if (dayType === "hombro" && step === "log") {
      setStep("arms");
    } else {
      setStep("day");
    }
  }

  function addSet(exercise: string, weightKg: string, reps: string) {
    setError("");
    setSets((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${prev.length}`,
        exercise,
        weightKg,
        reps,
      },
    ]);
  }

  function removeSet(key: string) {
    setSets((prev) => prev.filter((s) => s.key !== key));
  }

  function moveExercise(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    setExerciseOrder((prev) => {
      const list = prev.length > 0 ? [...prev] : [...activeExercises];
      if (toIndex >= list.length) return prev;
      const [item] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, item);
      return list;
    });
  }

  function removeExtraExercise(name: string) {
    const exerciseSets = sets.filter((s) => s.exercise === name);
    if (exerciseSets.length > 0) {
      const confirmRemove = window.confirm(
        `¿Quitar "${name}" y borrar sus ${exerciseSets.length} serie${exerciseSets.length > 1 ? "s" : ""}?`,
      );
      if (!confirmRemove) return;
      setSets((prev) => prev.filter((s) => s.exercise !== name));
    }
    setExtraExercises((prev) => prev.filter((e) => e !== name));
    setExerciseOrder((prev) => prev.filter((e) => e !== name));
  }

  function addCustomExercise() {
    const name = customExercise.trim();
    if (!name) return;
    if (activeExercises.includes(name)) {
      setCustomExercise("");
      return;
    }
    setExtraExercises((prev) => [...prev, name]);
    setExerciseOrder((prev) => [...prev, name]);
    setCustomExercise("");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!dayType) {
      setError("Elige un día de entreno.");
      return;
    }
    if (dayType === "hombro" && !armFocus) {
      setError("En día de hombro elige bíceps o tríceps.");
      return;
    }
    if (sets.length === 0) {
      setError("Añade al menos una serie.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      // Ordenar las series exactamente según el orden personalizado de activeExercises
      const ordered: DraftSet[] = [];
      for (const exercise of activeExercises) {
        ordered.push(...sets.filter((s) => s.exercise === exercise));
      }
      const leftovers = sets.filter((s) => !activeExercises.includes(s.exercise));
      const finalSets = [...ordered, ...leftovers];

      const byExerciseCount = new Map<string, number>();
      const payloadSets = finalSets.map((set) => {
        const weightKg = parseDecimal(set.weightKg);
        const reps = parseDecimal(set.reps);
        if (!isValidWeight(weightKg) || !isValidReps(reps)) {
          throw new Error(
            `Serie inválida en ${set.exercise}. Usa decimales con punto o coma (ej. 4,5).`,
          );
        }
        const n = (byExerciseCount.get(set.exercise) ?? 0) + 1;
        byExerciseCount.set(set.exercise, n);
        return {
          exercise: set.exercise,
          weightKg,
          reps,
          setNumber: n,
        };
      });

      const res = await fetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          notes,
          dayType,
          armFocus,
          sets: payloadSets,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; quota?: boolean; workout?: { id: string } };
      if (!res.ok) {
        setCanRetry(res.status === 503 || !!data.quota);
        throw new Error(data.error || "No se pudo guardar");
      }
      setCanRetry(false);

      // Limpiar el borrador local (y su copia de seguridad) tras guardar exitosamente
      clearWorkoutDraft({ dropBackup: true });
      invalidateCachedJson("/api/workouts");

      router.push(`/historial/${data.workout?.id ?? ""}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  if (step === "catalog") {
    return <ExerciseCatalog workouts={pastWorkouts} onBack={() => setStep("day")} />;
  }

  if (step === "customize") {
    return (
      <div className="pg">
        <RoutineCustomizer
          onBack={() => setStep("day")}
          onSaved={() => {
            if (dayType) {
              setExerciseOrder(getExercisesForDayCustom(dayType, armFocus));
            }
          }}
        />
      </div>
    );
  }

  if (step === "day") {
    return (
      <div className="pg">
        <PageHero
          kicker="Nuevo entreno"
          title="¿Qué toca hoy?"
          description="Elige tu rutina para cargar los ejercicios previstos."
        />

        {dayType && sets.length > 0 ? (
          <button type="button" className="glass-panel hm-draft text-left" onClick={() => selectDay(dayType)}>
            <span className="hm-live-dot" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="hm-draft-kicker">Entreno en curso</span>
              <span className="hm-draft-title">
                {getDayLabel(dayType)}
                {armFocus ? ` · ${armFocus === "biceps" ? "Bíceps" : "Tríceps"}` : ""}
              </span>
              <span className="hm-draft-meta">
                {sets.length} serie{sets.length === 1 ? "" : "s"} registrada{sets.length === 1 ? "" : "s"}
              </span>
            </span>
            <span className="hm-draft-go">Retomar →</span>
          </button>
        ) : backup && sets.length === 0 ? (
          <div className="glass-panel en-recover">
            <span className="min-w-0 flex-1">
              <span className="hm-draft-kicker">Entreno sin guardar</span>
              <span className="hm-draft-title">
                {backup.dayType ? getDayLabel(backup.dayType) : "Sesión"} · {backup.sets.length} serie
                {backup.sets.length === 1 ? "" : "s"}
              </span>
              <span className="hm-draft-meta">Se encontró una copia de tu último entreno.</span>
            </span>
            <span className="en-recover-actions">
              <button type="button" className="pg-pill" onClick={restoreBackup}>
                Recuperar
              </button>
              <button
                type="button"
                className="pg-pill is-danger"
                onClick={() => {
                  discardDraftBackup();
                  setBackup(null);
                }}
              >
                Descartar
              </button>
            </span>
          </div>
        ) : null}

        <div className="hm-days">
          {DAY_OPTIONS.map((opt, i) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => selectDay(opt.id)}
              className="glass-panel hm-day text-left"
              style={{ animationDelay: `${i * 55}ms` }}
            >
              <span className="hm-day-glow" aria-hidden="true" />
              <span className="hm-day-top">
                <span className="hm-day-icon">
                  <MuscleGroupIcon group={opt.id} className="h-[4.1rem] w-[4.1rem]" />
                </span>
              </span>
              <span className="hm-day-label">{opt.label}</span>
              <span className="hm-day-sub">{opt.subtitle}</span>
            </button>
          ))}
        </div>

        <button type="button" onClick={() => setStep("customize")} className="glass-panel en-action">
          <span className="en-action-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="en-action-title">Ajustar rutinas</span>
            <span className="en-action-text">Personaliza y guarda los ejercicios de cada día</span>
          </span>
          <span className="hs-arrow" aria-hidden="true">
            →
          </span>
        </button>

        <button type="button" onClick={() => setStep("catalog")} className="glass-panel en-action">
          <span className="en-action-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />
            </svg>
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="en-action-title">Catálogo de ejercicios</span>
            <span className="en-action-text">Animaciones, métricas e historial de cada ejercicio</span>
          </span>
          <span className="hs-arrow" aria-hidden="true">
            →
          </span>
        </button>
      </div>
    );
  }

  if (step === "arms") {
    return (
      <div className="pg">
        <PageHero
          kicker="Hombro"
          title="Enfoque de brazo"
          description="¿Con qué complementas hombro hoy?"
          back={{ label: "Cambiar día", onClick: handleBackStep }}
        />

        <div className="hm-days">
          {(
            [
              { id: "biceps", label: "Bíceps", sub: "Curls y antebrazo", icon: "M7 21c-1-4 0-8 3-10 1-3 4-5 7-4 2 1 2 4 0 5-2 1-3 2-3 4 0 2 2 3 4 3M10 11c2 0 4 1 5 3" },
              { id: "triceps", label: "Tríceps", sub: "Fondos y extensiones", icon: "M6 4c4 0 8 2 9 6 1 3 0 6-2 8M6 4c-1 4 0 9 4 12 1 1 2 2 3 2M10 9c2 1 3 3 3 6" },
            ] as const
          ).map((opt, i) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => selectArms(opt.id)}
              className="glass-panel hm-day text-left"
              style={{ animationDelay: `${i * 55}ms` }}
            >
              <span className="hm-day-glow" aria-hidden="true" />
              <span className="hm-day-top">
                <span className="hm-day-icon">
                  <svg viewBox="0 0 24 24" className="h-12 w-12" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={opt.icon} />
                  </svg>
                </span>
              </span>
              <span className="hm-day-label">{opt.label}</span>
              <span className="hm-day-sub">{opt.sub}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const exercisesWithSets = new Set(sets.map((s) => s.exercise)).size;

  return (
    <div className="pg">
      <PageHero
        kicker="Registro"
        title={
          <>
            {dayType ? getDayLabel(dayType) : "Entreno"}
            {armFocus ? (
              <span className="text-[var(--accent)]"> · {armFocus === "biceps" ? "Bíceps" : "Tríceps"}</span>
            ) : null}
          </>
        }
        description="Toca + en cada ejercicio. Arrastra desde ⠿ para reordenar según cómo entrenes hoy."
        back={{ label: "Cambiar rutina", onClick: handleBackStep }}
        action={
          sets.length > 0 || dayType ? (
            <button type="button" onClick={handleDiscard} className="pg-pill is-danger" title="Descartar borrador">
              Descartar
            </button>
          ) : undefined
        }
        stats={[
          { label: sets.length === 1 ? "Serie" : "Series", value: sets.length },
          { label: "Con series", value: `${exercisesWithSets}/${activeExercises.length}` },
        ]}
      >
        <p className="en-note">{LOAD_CONVENTION_NOTE}</p>
      </PageHero>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="card space-y-3 p-4">
          <div className="field-wrap">
            <label className="label" htmlFor="date">
              Fecha
            </label>
            <input
              id="date"
              type="date"
              className="field"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <div className="field-wrap">
            <label className="label" htmlFor="notes">
              Notas (opcional)
            </label>
            <input
              id="notes"
              className="field"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Energía, dolor, etc."
            />
          </div>
        </div>

        {/* Lista de ejercicios con reordenamiento dinámico y preview interactivo */}
        <div
          ref={cardsContainerRef}
          className="space-y-3 relative select-none"
        >
          {previewOrder.map((exercise, index) => {
            const isExtra = extraExercises.includes(exercise);
            const isBeingDragged = draggingIndex !== null && exercise === activeExercises[draggingIndex];

            if (isBeingDragged) {
              return (
                <div
                  key={`slot-${exercise}`}
                  data-exercise-card
                  className="flex items-center justify-center rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent)]/10 p-5 text-center shadow-inner transition-all duration-150 animate-pulse min-h-[80px]"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent)] uppercase tracking-wider">
                    <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                    <span>Soltar aquí · Posición #{index + 1}</span>
                  </div>
                </div>
              );
            }

            const group = getVariantGroup(exercise);
            const onPointerDownDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
              const originalIdx = activeExercises.indexOf(exercise);
              if (originalIdx !== -1) {
                handlePointerDownDrag(e, originalIdx);
              }
            };

            if (group) {
              const groupNames = new Set(group.variants.map((v) => v.exercise));
              return (
                <VariantExerciseBlock
                  key={exercise}
                  group={group}
                  exercise={exercise}
                  orderNumber={index + 1}
                  sets={sets.filter((s) => groupNames.has(s.exercise))}
                  historyByExercise={historyByExercise}
                  onAdd={addSet}
                  onRemove={removeSet}
                  onDelete={isExtra ? () => removeExtraExercise(exercise) : undefined}
                  onPointerDownDrag={onPointerDownDrag}
                />
              );
            }

            return (
              <ExerciseBlock
                key={exercise}
                exercise={exercise}
                orderNumber={index + 1}
                sets={sets.filter((s) => s.exercise === exercise)}
                lastHistory={historyByExercise[exercise]}
                onAdd={(weightKg, reps) => addSet(exercise, weightKg, reps)}
                onRemove={removeSet}
                onDelete={isExtra ? () => removeExtraExercise(exercise) : undefined}
                onPointerDownDrag={onPointerDownDrag}
              />
            );
          })}

          {/* Tarjeta flotante visual que sigue el dedo en tiempo real */}
          {draggingIndex !== null && dragCardRect !== null ? (
            <div
              className="fixed pointer-events-none z-50 transition-none"
              style={{
                top: Math.max(60, Math.min(window.innerHeight - 120, dragCurrentY - dragOffsetY)),
                left: dragCardRect.left,
                width: dragCardRect.width,
                transform: "scale(0.96)",
                opacity: 0.92,
              }}
            >
              <div className="card border-2 border-[var(--accent)] bg-[#181818] p-3.5 sm:p-4 shadow-[0_20px_60px_rgba(0,0,0,0.98)] ring-4 ring-[var(--accent)]/25">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 min-w-[2rem] px-1.5 items-center justify-center rounded bg-[var(--accent)] text-black font-bold text-xs">
                      #{(targetIndex ?? draggingIndex) + 1}
                    </span>
                    <p className="font-bold text-white text-base truncate max-w-[200px] sm:max-w-[280px]">
                      {activeExercises[draggingIndex]}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[var(--accent)]">
                    Moviendo a #{(targetIndex ?? draggingIndex) + 1}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="card space-y-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-base">Añadir del catálogo</p>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                Abdominales, brazos, pierna u otro ejercicio
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCatalogPickerOpen(true)}
              className="btn btn-primary shrink-0 min-h-[2.6rem] px-4 text-xs font-bold tracking-[0.08em]"
            >
              + Catálogo
            </button>
          </div>
        </div>

        <CatalogExercisePicker
          open={catalogPickerOpen}
          activeExercises={activeExercises}
          onSelect={(name) => {
            if (!activeExercises.includes(name)) {
              setExtraExercises((prev) => [...prev, name]);
              setExerciseOrder((prev) => [...prev, name]);
            }
          }}
          onClose={() => setCatalogPickerOpen(false)}
        />

        <div className="card space-y-3 p-4">
          <p className="font-semibold">Otro ejercicio</p>
          <div className="flex min-w-0 gap-2">
            <div className="field-wrap min-w-0 flex-1">
              <input
                className="field"
                value={customExercise}
                onChange={(e) => setCustomExercise(e.target.value)}
                placeholder="Nombre libre"
              />
            </div>
            <button
              type="button"
              className="btn btn-ghost shrink-0"
              onClick={addCustomExercise}
            >
              Añadir
            </button>
          </div>
        </div>

        {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}

        <div className="sticky-save">
          <button
            className="btn btn-primary en-save w-full"
            type="submit"
            disabled={saving}
          >
            {saving
              ? "Guardando…"
              : `${canRetry ? "Reintentar guardar" : "Guardar"} (${sets.length} serie${sets.length === 1 ? "" : "s"})`}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function EntrenoPage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Cargando…</p>}>
      <EntrenoForm />
    </Suspense>
  );
}
