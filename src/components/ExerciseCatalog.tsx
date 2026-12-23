"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import {
  ExerciseAnimation,
  listAnimatedExercises,
} from "@/components/ExerciseAnimation";
import { PageHero } from "@/components/ui/PageHero";
import {
  buildCatalogEntries,
  getExerciseStats,
  type CatalogEntry,
} from "@/lib/exercise-catalog";
import { formatShortDate } from "@/lib/exercise-history";
import { getExerciseImage } from "@/lib/exercise-images";
import { getLoadHint } from "@/lib/exercises";
import type { Workout } from "@/lib/types";

type AnimFilter = "all" | "with" | "without";

const ANIM_FILTERS: Array<{ id: AnimFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "with", label: "Con animación" },
  { id: "without", label: "Sin animación" },
];

function fmtKg(n: number): string {
  return `${Number.isInteger(n) ? n : n.toFixed(1)} kg`;
}

export function ExerciseCatalog({
  workouts,
  onBack,
}: {
  workouts: Workout[];
  onBack: () => void;
}) {
  const [group, setGroup] = useState("Todos");
  const [anim, setAnim] = useState<AnimFilter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const entries = useMemo(
    () => buildCatalogEntries(listAnimatedExercises(), workouts),
    [workouts],
  );
  const groups = useMemo(
    () => ["Todos", ...Array.from(new Set(entries.map((e) => e.group)))],
    [entries],
  );
  const withAnim = entries.filter((e) => e.hasAnimation).length;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter(
      (e) =>
        (group === "Todos" || e.group === group) &&
        (anim === "all" || (anim === "with") === e.hasAnimation) &&
        (!q || e.name.toLowerCase().includes(q)),
    );
  }, [entries, group, anim, search]);

  const current: CatalogEntry | undefined = selected
    ? entries.find((e) => e.name === selected)
    : undefined;
  const stats = useMemo(
    () => (current ? getExerciseStats(workouts, current.name) : null),
    [workouts, current],
  );

  if (current && stats) {
    const load = getLoadHint(current.name);
    return (
      <div className="pg">
        <PageHero
          kicker={current.group}
          title={current.name}
          back={{ label: "Catálogo", onClick: () => setSelected(null) }}
        />

        {current.hasAnimation ? (
          <ExerciseAnimation exercise={current.name} />
        ) : (
          <div className="glass-panel cg-noanim">Este ejercicio todavía no tiene animación.</div>
        )}

        <section className="glass-panel cg-stats" aria-label="Métricas">
          <div>
            <b>{stats.sessions}</b>
            <span>Sesiones</span>
          </div>
          <div>
            <b>{stats.bestWeightKg > 0 ? fmtKg(stats.bestWeightKg) : "—"}</b>
            <span>Mejor peso</span>
          </div>
          <div>
            <b>{stats.best1rm > 0 ? fmtKg(stats.best1rm) : "—"}</b>
            <span>1RM estimado</span>
          </div>
          <div>
            <b>{stats.lastDate ? formatShortDate(stats.lastDate) : "—"}</b>
            <span>Última vez</span>
          </div>
        </section>
        <p className="ct-count" title={load.detail}>
          Carga: {load.short} · {stats.totalSets} series en total
        </p>

        <section className="cg-history" aria-label="Historial">
          <h3 className="cg-h">Historial</h3>
          {stats.history.length === 0 ? (
            <div className="ct-empty">Aún no registras este ejercicio.</div>
          ) : (
            stats.history.map((s) => (
              <div key={s.date} className="glass-panel cg-session">
                <b>{formatShortDate(s.date)}</b>
                <span>
                  {s.sets.map((x) => `${fmtKg(x.weightKg)} × ${x.reps}`).join("  ·  ")}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="pg">
      <PageHero
        kicker="Biblioteca"
        title="Catálogo de ejercicios"
        description={`${entries.length} ejercicios · ${withAnim} con animación · ${entries.length - withAnim} sin animación`}
        back={{ label: "Entreno", onClick: onBack }}
      />

      <div className="ct-tools">
        <div className="ct-search">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar ejercicio"
            aria-label="Buscar ejercicio"
          />
        </div>
        <div className="pg-filters" role="tablist" aria-label="Filtrar por animación">
          {ANIM_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={anim === f.id}
              onClick={() => setAnim(f.id)}
              className={`pg-filter ${anim === f.id ? "is-active" : ""}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="pg-filters" role="tablist" aria-label="Filtrar por grupo muscular">
          {groups.map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={group === g}
              onClick={() => setGroup(g)}
              className={`pg-filter ${group === g ? "is-active" : ""}`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="ct-list">
        <p className="ct-count">
          {visible.length} {visible.length === 1 ? "ejercicio" : "ejercicios"}
        </p>
        {visible.length === 0 ? (
          <div className="ct-empty">No hay ejercicios con ese filtro.</div>
        ) : (
          visible.map((e) => {
            const thumb = getExerciseImage(e.name);
            return (
              <button
                key={e.name}
                type="button"
                className="ct-row"
                onClick={() => {
                  setSelected(e.name);
                  window.scrollTo({ top: 0 });
                }}
              >
                <span className={`ct-thumb ${thumb ? "" : "is-empty"}`}>
                  {thumb ? (
                    <Image src={thumb} alt="" fill className="object-cover" sizes="64px" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="ct-name">{e.name}</span>
                  <span className="ct-meta">
                    <span className="hm-chip">{e.group}</span>
                    <span className={`cg-badge ${e.hasAnimation ? "is-on" : ""}`}>
                      {e.hasAnimation ? "Con animación" : "Sin animación"}
                    </span>
                  </span>
                </span>
                <span className="hs-arrow" aria-hidden="true">→</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
