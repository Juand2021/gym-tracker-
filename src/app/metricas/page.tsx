"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnalyticsKpiCards } from "@/components/analytics/AnalyticsKpiCards";
import { IntensityScatterChart } from "@/components/analytics/IntensityScatterChart";
import { MuscleGroupVolumeChart } from "@/components/analytics/MuscleGroupVolumeChart";
import { StrengthProgressionChart } from "@/components/analytics/StrengthProgressionChart";
import { WeeklyVolumeChart } from "@/components/analytics/WeeklyVolumeChart";
import { CatalogExercisePicker } from "@/components/CatalogExercisePicker";
import { PageHero } from "@/components/ui/PageHero";
import {
  getExerciseMuscleGroup,
  WorkoutAnalyticsService,
  type TimeRange,
} from "@/lib/analytics";
import { getExerciseImage } from "@/lib/exercise-images";
import { getLoadHint } from "@/lib/exercises";
import { loadCustomRoutines } from "@/lib/custom-routines";
import { fetchJsonCached, readCachedJson, readSession, writeSession } from "@/lib/client-cache";
import { formatShortDate } from "@/lib/exercise-history";
import { computeExercisePrs } from "@/lib/metrics";
import {
  buildFamilies,
  compareVariants,
  defaultVariant,
  familyOf,
  variantLabelOf,
} from "@/lib/exercise-families";
import type { BodyWeightEntry, Workout } from "@/lib/types";

function fmt(n: number, digits = 1) {
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

export default function MetricasPage() {
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [weights, setWeights] = useState<BodyWeightEntry[]>([]);
  const [exercise, setExercise] = useState("");
  /** Ejercicios de las rutinas del usuario (aunque aún no tengan series). */
  const [routineExercises, setRoutineExercises] = useState<string[]>([]);
  const [timeRange, setTimeRange] = useState<TimeRange>("all");
  const [filterHighReps, setFilterHighReps] = useState(true);
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    type WData = { workouts?: Workout[]; error?: string };
    type BData = { entries?: BodyWeightEntry[]; error?: string };

    // Ejercicio a mostrar: el que tenías elegido en esta sesión, o uno de los principales
    function pickExercise(list: Workout[], routineNames: string[]) {
      const names = new Set(list.flatMap((w) => w.sets.map((s) => s.exercise)));
      const saved = readSession<string>("metricas:exercise");
      if (
        saved &&
        buildFamilies([...names, ...routineNames]).some((f) => f.variants.some((v) => v.exercise === saved))
      ) {
        setExercise(saved);
        return;
      }

      const preferred = [
        "Press banca",
        "Sentadilla libre",
        "Peso muerto rumano",
        "Press militar con mancuernas",
        "Dominadas",
      ];
      const firstPreferred = preferred.find((name) => names.has(name));
      const firstAny = list.flatMap((w) => w.sets.map((s) => s.exercise)).find(Boolean);
      if (firstPreferred || firstAny) {
        setExercise(firstPreferred || firstAny || "");
      }
    }

    async function load() {
      // Filtros de la sesión anterior
      const savedRange = readSession<TimeRange>("metricas:range");
      if (savedRange) setTimeRange(savedRange);
      const savedPrecise = readSession<boolean>("metricas:precise");
      if (typeof savedPrecise === "boolean") setFilterHighReps(savedPrecise);

      const routineNames = [...new Set(Object.values(loadCustomRoutines()).flat())];
      const cw = readCachedJson<WData>("/api/workouts");
      const cb = readCachedJson<BData>("/api/body-weight");
      if (cw && cb) {
        setWorkouts(cw.workouts ?? []);
        setWeights(cb.entries ?? []);
        setRoutineExercises(routineNames);
        pickExercise(cw.workouts ?? [], routineNames);
        setLoading(false);
      }
      try {
        const [w, b] = await Promise.all([
          fetchJsonCached<WData>("/api/workouts"),
          fetchJsonCached<BData>("/api/body-weight"),
        ]);
        if (!w.ok) throw new Error(w.data.error || "Error");
        if (!b.ok) throw new Error(b.data.error || "Error");
        const list = w.data.workouts ?? [];
        setWorkouts(list);
        setWeights(b.data.entries ?? []);
        setRoutineExercises(routineNames);
        if (!cw) pickExercise(list, routineNames);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  // Recordar lo que el usuario elige mientras la app siga abierta.
  // Se guarda al elegir (no en un efecto, que pisaría lo guardado con los valores por defecto).
  function chooseExercise(name: string) {
    setExercise(name);
    writeSession("metricas:exercise", name);
  }
  function chooseRange(range: TimeRange) {
    setTimeRange(range);
    writeSession("metricas:range", range);
  }
  function choosePrecise(value: boolean) {
    setFilterHighReps(value);
    writeSession("metricas:precise", value);
  }

  const loggedExercises = useMemo(() => {
    return [
      ...new Set(workouts.flatMap((w) => w.sets.map((s) => s.exercise))),
    ].sort();
  }, [workouts]);

  /** De la rutina, pero sin series todavía (p. ej. un ejercicio recién agregado). */
  const pendingExercises = useMemo(() => {
    const logged = new Set(loggedExercises);
    return routineExercises.filter((name) => !logged.has(name)).sort();
  }, [loggedExercises, routineExercises]);

  const exerciseOptions = useMemo(
    () => [...loggedExercises, ...pendingExercises],
    [loggedExercises, pendingExercises],
  );

  const analyticsOptions = useMemo(
    () => ({
      timeRange,
      maxRepsThreshold: filterHighReps ? 20 : 50,
      movingAverageWindow: 3,
    }),
    [timeRange, filterHighReps],
  );

  // Familias: todos los ejercicios de la app, cada uno con todas sus variantes
  const families = useMemo(() => buildFamilies(exerciseOptions), [exerciseOptions]);
  const loggedSet = useMemo(() => new Set(loggedExercises), [loggedExercises]);
  const family = useMemo(() => (exercise ? familyOf(exercise) : null), [exercise]);
  const comparison = useMemo(
    () =>
      family && family.variants.length > 1
        ? compareVariants(workouts, weights, family, analyticsOptions)
        : [],
    [family, workouts, weights, analyticsOptions],
  );

  // 1. KPIs
  const kpiSummary = useMemo(() => {
    return WorkoutAnalyticsService.getKpiSummary(
      workouts,
      weights,
      exercise,
      analyticsOptions,
    );
  }, [workouts, weights, exercise, analyticsOptions]);

  // 2. Progresión 1RM + Media Móvil
  const strengthSeries = useMemo(() => {
    return WorkoutAnalyticsService.getSession1RMProgression(
      workouts,
      weights,
      exercise,
      analyticsOptions,
    );
  }, [workouts, weights, exercise, analyticsOptions]);

  // 3. Volumen Semanal por Ejercicio
  const weeklyVolumeSeries = useMemo(() => {
    return WorkoutAnalyticsService.getWeeklyVolumeSeries(
      workouts,
      weights,
      exercise,
      analyticsOptions,
    );
  }, [workouts, weights, exercise, analyticsOptions]);

  // 4. Dispersión Reps vs Peso (Scatter)
  const scatterSets = useMemo(() => {
    return WorkoutAnalyticsService.getScatterSets(
      workouts,
      weights,
      exercise,
      analyticsOptions,
    );
  }, [workouts, weights, exercise, analyticsOptions]);

  // 5. Distribución por Grupo Muscular (Global del rango)
  const muscleGroupVolume = useMemo(() => {
    return WorkoutAnalyticsService.getMuscleGroupVolumeBreakdown(
      workouts,
      weights,
      analyticsOptions,
    );
  }, [workouts, weights, analyticsOptions]);

  // 6. PRs Históricos de todos los ejercicios
  const prs = useMemo(
    () => computeExercisePrs(workouts, weights).slice(0, 8),
    [workouts, weights],
  );

  // 7. Peso corporal histórico
  const weightSeries = useMemo(() => {
    return [...weights]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((w) => ({ date: w.date, weightKg: w.weightKg }));
  }, [weights]);

  const loadHint = exercise ? getLoadHint(exercise) : null;
  const exerciseImage = exercise ? getExerciseImage(exercise) : null;
  const exerciseGroup = exercise ? getExerciseMuscleGroup(exercise) : null;

  const axisStyle = { fontSize: 11, fill: "#8b8b86" };
  const tooltipStyle = {
    background: "#141414",
    border: "1px solid #3a3a3a",
    borderRadius: 8,
    color: "#f3f3f1",
  };

  return (
    <div className="pg mt-page">
      <PageHero
        kicker="Análisis y rendimiento"
        title="Métricas"
        description="Evolución de 1RM, media móvil, volumen de carga y zonas de intensidad."
      />

      {/* Estados de carga y error */}
      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="card h-24 animate-pulse bg-white/5 p-4"
              />
            ))}
          </div>
          <div className="card h-72 animate-pulse bg-white/5 p-4" />
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 p-4 text-sm text-[var(--danger)]">
          {error}
        </div>
      ) : null}

      {/* Con un error (p. ej. la base llegó a su límite del día) se sigue mostrando la última copia guardada. */}
      {!loading && (!error || workouts.length > 0) ? (
        <>
          {/* Barra de Filtros y Selectores */}
          <section className="card space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              {/* Selector de Ejercicio */}
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="exercise-select" className="label text-xs">
                    Ejercicio Seleccionado
                  </label>
                  {exerciseGroup ? (
                    <span className="rounded-full bg-[var(--accent)]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                      {exerciseGroup}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <select
                      id="exercise-select"
                      value={family?.id ?? ""}
                      onChange={(e) => {
                        const fam = families.find((f) => f.id === e.target.value);
                        if (fam) chooseExercise(defaultVariant(workouts, fam));
                      }}
                      disabled={families.length === 0}
                      className="field mt-select"
                    >
                      {families.length === 0 ? (
                        <option value="">Sin datos de entrenamiento</option>
                      ) : (
                        [...new Set(families.map((f) => f.muscle))].map((muscle) => (
                          <optgroup key={muscle} label={muscle}>
                            {families
                              .filter((f) => f.muscle === muscle)
                              .map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.title}
                                  {f.variants.length > 1 ? ` · ${f.variants.length}` : ""}
                                  {f.variants.some((v) => loggedSet.has(v.exercise)) ? "" : " (sin registros)"}
                                </option>
                              ))}
                          </optgroup>
                        ))
                      )}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsCatalogOpen(true)}
                    className="pg-pill shrink-0"
                    title="Ver catálogo completo"
                  >
                    Catálogo
                  </button>
                </div>

                {family && family.variants.length > 1 ? (
                  <div className="mt-range mt-variants" role="tablist" aria-label="Variante del ejercicio">
                    {family.variants.map((v) => (
                      <button
                        key={v.exercise}
                        type="button"
                        role="tab"
                        aria-selected={v.exercise === exercise}
                        onClick={() => chooseExercise(v.exercise)}
                        className={`mt-range-btn ${v.exercise === exercise ? "is-active" : ""}`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Selector de Rango Temporal */}
              <div className="space-y-1.5">
                <label className="label text-xs">Rango Temporal</label>
                <div className="mt-range">
                  {(
                    [
                      { id: "1m", label: "1M" },
                      { id: "3m", label: "3M" },
                      { id: "6m", label: "6M" },
                      { id: "all", label: "Todo" },
                    ] as const
                  ).map((range) => (
                    <button
                      key={range.id}
                      type="button"
                      onClick={() => chooseRange(range.id)}
                      className={`mt-range-btn ${timeRange === range.id ? "is-active" : ""}`}
                    >
                      {range.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Hint de Carga y Configuración de precisión */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
              {loadHint ? (
                <div>
                  <span className="font-semibold text-[var(--ink)]">
                    Modo de carga:
                  </span>{" "}
                  <span className="text-[var(--accent)]">{loadHint.short}</span>{" "}
                  — {loadHint.detail}
                  {loadHint.mode === "bodyweight"
                    ? " (se suma tu peso corporal al 1RM)."
                    : ""}
                </div>
              ) : (
                <div />
              )}

              <label className="flex items-center gap-2 cursor-pointer select-none text-[11px]">
                <input
                  type="checkbox"
                  checked={filterHighReps}
                  onChange={(e) => choosePrecise(e.target.checked)}
                  className="rounded border-[var(--line)] bg-[#111] accent-[var(--accent)]"
                />
                <span>Filtro de precisión 1RM (≤20 reps)</span>
              </label>
            </div>
          </section>

          {/* Ejercicio seleccionado: la ilustración se ve completa, sin recortes */}
          {exerciseImage ? (
            <section className="mt-spot">
              <Image src={exerciseImage} alt="" fill aria-hidden className="mt-spot-fill" sizes="64px" />
              <div className="mt-spot-art">
                <Image
                  src={exerciseImage}
                  alt={`Ilustración de ${exercise}`}
                  fill
                  className="mt-spot-img"
                  sizes="(max-width: 768px) 85vw, 336px"
                  priority
                />
              </div>
              <div className="mt-spot-info">
                <div className="min-w-0">
                  {exerciseGroup ? <p className="hm-kicker">{exerciseGroup}</p> : null}
                  <h2 className="mt-spot-title">{exercise}</h2>
                </div>
                {kpiSummary.allTimeMax1rm ? (
                  <div className="pg-stat mt-spot-pr">
                    <span className="pg-stat-value">
                      {kpiSummary.allTimeMax1rm}
                      <small> kg</small>
                    </span>
                    <span className="pg-stat-label">PR histórico</span>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* Comparación de variantes del mismo ejercicio */}
          {comparison.length > 1 ? (
            <section className="card space-y-2 p-4 sm:p-5" aria-label="Comparar variantes">
              <h3 className="label text-xs">Comparar variantes · {family?.title} · histórico</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[var(--muted)]">
                    <tr>
                      <th className="py-1 pr-2 font-semibold">Variante</th>
                      <th className="py-1 pr-2 text-right font-semibold">Mejor</th>
                      <th className="py-1 pr-2 text-right font-semibold">1RM</th>
                      <th className="py-1 pr-2 text-right font-semibold">Ses.</th>
                      <th className="py-1 text-right font-semibold">Última</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.map((row) => (
                      <tr
                        key={row.exercise}
                        className={row.exercise === exercise ? "text-[var(--accent)]" : ""}
                        onClick={() => chooseExercise(row.exercise)}
                      >
                        <td className="py-1.5 pr-2">
                          <span className="font-semibold">{row.label}</span>
                          <span className="block text-[10px] text-[var(--muted)]">
                            {getLoadHint(row.exercise)?.short}
                          </span>
                        </td>
                        <td className="py-1.5 pr-2 text-right">{row.sessions ? `${fmt(row.bestWeightKg)} kg` : "—"}</td>
                        <td className="py-1.5 pr-2 text-right">{row.best1rm ? `${fmt(row.best1rm)} kg` : "—"}</td>
                        <td className="py-1.5 pr-2 text-right">{row.sessions}</td>
                        <td className="py-1.5 text-right">{row.lastDate ? formatShortDate(row.lastDate) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {/* Tarjetas de KPIs */}
          <AnalyticsKpiCards kpi={kpiSummary} exerciseName={exercise} />

          {/* Gráfica 1: Progresión de Fuerza y Media Móvil */}
          <StrengthProgressionChart
            data={strengthSeries}
            exerciseName={exercise}
          />

          {/* Gráfica 2: Volumen de Carga Semanal (Tonelaje) */}
          <WeeklyVolumeChart
            data={weeklyVolumeSeries}
            exerciseName={exercise}
          />

          {/* Gráfica 3: Dispersión Repeticiones vs. Peso (Scatter) */}
          <IntensityScatterChart data={scatterSets} exerciseName={exercise} />

          {/* Gráfica 4: Distribución por Grupo Muscular */}
          <MuscleGroupVolumeChart data={muscleGroupVolume} />

          {/* Récords Históricos (PRs) */}
          <section className="card space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold uppercase tracking-wide text-[var(--ink)]">
                  Mejores Marcas Históricas (PRs)
                </p>
                <p className="text-xs text-[var(--muted)]">
                  Top ejercicios con mayor 1RM estimado y evolución
                </p>
              </div>
            </div>

            {prs.length > 0 ? (
              <div className="mt-pr-list">
                {prs.map((pr) => {
                  const thumb = getExerciseImage(pr.exercise);
                  const isSelected = pr.exercise === exercise;
                  return (
                    <div
                      key={pr.exercise}
                      onClick={() => chooseExercise(pr.exercise)}
                      className={`mt-pr ${isSelected ? "is-selected" : ""}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {thumb ? (
                          <div className="mt-thumb">
                            <Image
                              src={thumb}
                              alt=""
                              fill
                              className="object-cover"
                              sizes="64px"
                            />
                          </div>
                        ) : null}
                        <div className="min-w-0">
                          <p className="font-semibold text-sm leading-snug truncate text-[var(--ink)]">
                            {familyOf(pr.exercise).title}
                            {variantLabelOf(pr.exercise) ? (
                              <span className="text-[var(--accent)]"> · {variantLabelOf(pr.exercise)}</span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--muted)]">
                            {pr.bestWeight} kg × {pr.bestReps} · {pr.date}
                            {pr.relative != null
                              ? ` · ${fmt(pr.relative, 2)}×PC`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-[family-name:var(--font-display)] text-xl tracking-tight text-[var(--ink)] tabular-nums">
                          {fmt(pr.best1rm)}
                          <span className="ml-0.5 text-xs font-normal text-[var(--muted)]">
                            kg
                          </span>
                        </p>
                        <p
                          className={`text-xs font-semibold tabular-nums ${
                            pr.deltaPct == null
                              ? "text-[var(--muted)]"
                              : pr.deltaPct >= 0
                                ? "text-[#10b981]"
                                : "text-[var(--danger)]"
                          }`}
                        >
                          {pr.deltaPct == null
                            ? "PR"
                            : `${pr.deltaPct > 0 ? "+" : ""}${fmt(pr.deltaPct)}%`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                Cuando registres series con peso y repeticiones, aparecerán tus mejores marcas.
              </p>
            )}
          </section>

          {/* Gráfico de Peso Corporal */}
          <section className="card space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold uppercase tracking-wide text-[var(--ink)]">
                  Evolución de Peso Corporal
                </p>
                <p className="text-xs text-[var(--muted)]">
                  Seguimiento de peso en la báscula
                </p>
              </div>
            </div>
            {weightSeries.length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weightSeries}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#222"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      tick={axisStyle}
                      stroke="#333"
                      tickFormatter={(val: string) => val.slice(5)}
                    />
                    <YAxis
                      tick={axisStyle}
                      domain={["auto", "auto"]}
                      stroke="#333"
                      unit="kg"
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line
                      type="monotone"
                      dataKey="weightKg"
                      name="Peso Corporal"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "#10b981" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                Aún no hay registros de peso corporal.
              </p>
            )}

            {/* Explicación y Guía de Interpretación */}
            <div className="rounded-xl border border-[var(--line)] bg-[#0a0a0a]/70 p-3.5 text-xs text-[var(--muted)] space-y-2.5">
              <div className="flex items-center gap-2 font-bold text-[var(--ink)]">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#10b981]" />
                <span className="uppercase tracking-wider text-[11px] text-[#10b981]">
                  Interpretación y análisis
                </span>
              </div>
              <div className="grid gap-3 text-[11px] leading-relaxed sm:grid-cols-3">
                <div className="rounded-lg bg-black/40 p-2.5 border border-white/5">
                  <p className="font-semibold text-[var(--ink)]">
                    ¿Qué está midiendo?
                  </p>
                  <p className="mt-1 text-[var(--muted)]">
                    La trayectoria y fluctuación de tu <strong className="text-[var(--ink)]">masa corporal</strong> a lo largo del tiempo.
                  </p>
                </div>
                <div className="rounded-lg bg-black/40 p-2.5 border border-white/5">
                  <p className="font-semibold text-[var(--ink)]">
                    ¿Cómo lo mide?
                  </p>
                  <p className="mt-1 text-[var(--muted)]">
                    Traza los valores registrados en la báscula y se cruza con tus marcas de entrenamiento para calcular tu <strong className="text-[var(--ink)]">fuerza relativa (1RM ÷ Peso)</strong>.
                  </p>
                </div>
                <div className="rounded-lg bg-black/40 p-2.5 border border-white/5">
                  <p className="font-semibold text-[var(--ink)]">
                    Impacto en tu entreno
                  </p>
                  <p className="mt-1 text-[var(--muted)]">
                    Si tu peso se mantiene o baja mientras tu 1RM sube, estás logrando una <strong className="text-[#10b981]">recomposición corporal óptima</strong> y aumentando tu ratio de fuerza por kg de peso.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </>
      ) : null}

      {/* Modal de Catálogo para explorar y seleccionar ejercicios */}
      <CatalogExercisePicker
        open={isCatalogOpen}
        activeExercises={[]}
        onSelect={(name) => {
          chooseExercise(name);
          setIsCatalogOpen(false);
        }}
        onClose={() => setIsCatalogOpen(false)}
      />
    </div>
  );
}
