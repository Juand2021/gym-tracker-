"use client";

/**
 * Maniquí 3D musculoso que repite el ejercicio en bucle (Three.js).
 * Three.js se descarga solo cuando aparece una animación, y el render solo
 * corre mientras la tarjeta está a la vista (ahorra batería y contextos WebGL).
 */
import { useEffect, useRef } from "react";
import type { ExerciseScene } from "@/components/exercise3d/pushdown";

type Three = typeof import("three");

/** Ejercicio → escena 3D (todas usan el mismo maniquí base). */
const ANIMATIONS: Record<string, { label: string; load: () => Promise<(three: Three) => ExerciseScene> }> = {
  "Extensión de tríceps con cuerda": {
    label: "Animación 3D: extensión de tríceps con cuerda",
    load: async () => {
      const m = await import("@/components/exercise3d/pushdown");
      return (three) => m.buildPushdownScene(three, "rope");
    },
  },
  "Extensión de tríceps con barra recta": {
    label: "Animación 3D: extensión de tríceps con barra recta",
    load: async () => {
      const m = await import("@/components/exercise3d/pushdown");
      return (three) => m.buildPushdownScene(three, "bar");
    },
  },
  "Press banca": {
    label: "Animación 3D: press de banca con barra libre",
    load: async () => {
      const m = await import("@/components/exercise3d/bench-press");
      return (three) => m.buildBenchPressScene(three, "free");
    },
  },
  "Press banca en máquina Smith": {
    label: "Animación 3D: press de banca en máquina Smith",
    load: async () => {
      const m = await import("@/components/exercise3d/bench-press");
      return (three) => m.buildBenchPressScene(three, "smith");
    },
  },
  "Press inclinado con mancuernas": {
    label: "Animación 3D: press inclinado con mancuernas",
    load: async () => {
      const m = await import("@/components/exercise3d/incline-press");
      return (three) => m.buildInclinePressScene(three, "dumbbell");
    },
  },
  "Press inclinado en máquina Smith": {
    label: "Animación 3D: press inclinado en máquina Smith",
    load: async () => {
      const m = await import("@/components/exercise3d/incline-press");
      return (three) => m.buildInclinePressScene(three, "smith");
    },
  },
  "Press inclinado con barra": {
    label: "Animación 3D: press inclinado con barra libre",
    load: async () => {
      const m = await import("@/components/exercise3d/incline-press");
      return (three) => m.buildInclinePressScene(three, "free");
    },
  },
  "Pec deck": {
    label: "Animación 3D: pec deck en máquina",
    load: async () => {
      const m = await import("@/components/exercise3d/fly");
      return (three) => m.buildFlyScene(three, "machine");
    },
  },
  "Aperturas con poleas": {
    label: "Animación 3D: aperturas de pie con poleas",
    load: async () => {
      const m = await import("@/components/exercise3d/fly");
      return (three) => m.buildFlyScene(three, "cable");
    },
  },
  "Extensión de tríceps trasnuca": {
    label: "Animación 3D: extensión de tríceps trasnuca con cuerda",
    load: async () => {
      const m = await import("@/components/exercise3d/overhead-extension");
      return (three) => m.buildOverheadExtensionScene(three, "rope");
    },
  },
  "Extensión de tríceps trasnuca con barra recta": {
    label: "Animación 3D: extensión de tríceps trasnuca con barra recta",
    load: async () => {
      const m = await import("@/components/exercise3d/overhead-extension");
      return (three) => m.buildOverheadExtensionScene(three, "bar");
    },
  },
  "Dominadas agarre neutro": {
    label: "Animación 3D: dominadas con agarre neutro",
    load: async () => {
      const m = await import("@/components/exercise3d/pull-up");
      return (three) => m.buildPullUpScene(three, "neutral");
    },
  },
  "Dominadas": {
    label: "Animación 3D: dominadas con agarre prono",
    load: async () => {
      const m = await import("@/components/exercise3d/pull-up");
      return (three) => m.buildPullUpScene(three, "prone");
    },
  },
  "Press militar con mancuernas": {
    label: "Animación 3D: press militar con mancuernas",
    load: async () => {
      const m = await import("@/components/exercise3d/shoulder-press");
      return (three) => m.buildShoulderPressScene(three, "dumbbell");
    },
  },
  "Press militar en máquina Smith": {
    label: "Animación 3D: press militar en máquina Smith",
    load: async () => {
      const m = await import("@/components/exercise3d/shoulder-press");
      return (three) => m.buildShoulderPressScene(three, "smith");
    },
  },
  "Elevaciones unilaterales con cable": {
    label: "Animación 3D: elevaciones laterales a un brazo con cable",
    load: async () => {
      const m = await import("@/components/exercise3d/lateral-raise");
      return (three) => m.buildLateralRaiseScene(three, "cable");
    },
  },
  "Elevaciones unilaterales con mancuerna": {
    label: "Animación 3D: elevaciones laterales a un brazo con mancuerna",
    load: async () => {
      const m = await import("@/components/exercise3d/lateral-raise");
      return (three) => m.buildLateralRaiseScene(three, "dumbbell-single");
    },
  },
  "Elevaciones laterales con mancuernas": {
    label: "Animación 3D: elevaciones laterales a dos brazos con mancuernas",
    load: async () => {
      const m = await import("@/components/exercise3d/lateral-raise");
      return (three) => m.buildLateralRaiseScene(three, "dumbbell-both");
    },
  },
  "Elevaciones hacia el frente unilaterales con cable": {
    label: "Animación 3D: elevaciones hacia el frente a un brazo con polea",
    load: async () => {
      const m = await import("@/components/exercise3d/front-raise");
      return (three) => m.buildFrontRaiseScene(three, "cable-single");
    },
  },
  "Elevaciones hacia el frente con barra recta en polea": {
    label: "Animación 3D: elevaciones hacia el frente con barra recta en polea",
    load: async () => {
      const m = await import("@/components/exercise3d/front-raise");
      return (three) => m.buildFrontRaiseScene(three, "cable-bar");
    },
  },
  "Elevaciones hacia el frente con barra olímpica": {
    label: "Animación 3D: elevaciones hacia el frente con barra olímpica",
    load: async () => {
      const m = await import("@/components/exercise3d/front-raise");
      return (three) => m.buildFrontRaiseScene(three, "barbell");
    },
  },
  "Face pull": {
    label: "Animación 3D: face pull sentado con cuerda",
    load: async () => {
      const m = await import("@/components/exercise3d/face-pull");
      return m.buildFacePullScene;
    },
  },
  "Aperturas posteriores en poleas cruzadas": {
    label: "Animación 3D: aperturas posteriores en poleas cruzadas",
    load: async () => {
      const m = await import("@/components/exercise3d/face-pull");
      return m.buildReverseCableFlyScene;
    },
  },
  "Curl de bíceps con barra Z": {
    label: "Animación 3D: curl con barra Z en banco predicador",
    load: async () => {
      const m = await import("@/components/exercise3d/curls");
      return (three) => m.buildBarCurlScene(three, "preacher");
    },
  },
  "Curl de bíceps con barra Z de pie": {
    label: "Animación 3D: curl con barra Z de pie",
    load: async () => {
      const m = await import("@/components/exercise3d/curls");
      return (three) => m.buildBarCurlScene(three, "standing");
    },
  },
  "Curl de bíceps en máquina": {
    label: "Animación 3D: curl de bíceps en máquina de discos",
    load: async () => {
      const m = await import("@/components/exercise3d/curls");
      return (three) => m.buildBarCurlScene(three, "machine");
    },
  },
  "Bíceps con mancuernas": {
    label: "Animación 3D: curl sentado con dos mancuernas",
    load: async () => {
      const m = await import("@/components/exercise3d/curls");
      return (three) => m.buildDumbbellCurlScene(three, "both");
    },
  },
  "Bíceps con mancuernas unilateral": {
    label: "Animación 3D: curl sentado a un brazo",
    load: async () => {
      const m = await import("@/components/exercise3d/curls");
      return (three) => m.buildDumbbellCurlScene(three, "single");
    },
  },
  "Curl martillo": {
    label: "Animación 3D: curl martillo sentado",
    load: async () => {
      const m = await import("@/components/exercise3d/curls");
      return (three) => m.buildDumbbellCurlScene(three, "hammer");
    },
  },
  "Encogimiento de hombros": {
    label: "Animación 3D: encogimiento de hombros con barra olímpica",
    load: async () => {
      const m = await import("@/components/exercise3d/curls");
      return m.buildShrugScene;
    },
  },
  "Bíceps unilateral concentrado": {
    label: "Animación 3D: curl concentrado con el codo en la pierna",
    load: async () => {
      const m = await import("@/components/exercise3d/curls");
      return (three) => m.buildConcentrationCurlScene(three, "thigh");
    },
  },
  "Bíceps unilateral concentrado en banco": {
    label: "Animación 3D: curl concentrado con el brazo en el respaldo del banco",
    load: async () => {
      const m = await import("@/components/exercise3d/curls");
      return (three) => m.buildConcentrationCurlScene(three, "bench");
    },
  },
  "Jalón al pecho": {
    label: "Animación 3D: jalón al pecho en máquina",
    load: async () => {
      const m = await import("@/components/exercise3d/back-rows");
      return m.buildLatPulldownScene;
    },
  },
  "Remo en máquina con discos": {
    label: "Animación 3D: remo en máquina con discos",
    load: async () => {
      const m = await import("@/components/exercise3d/back-rows");
      return (three) => m.buildPlateRowScene(three, false);
    },
  },
  "Remo unilateral en máquina con discos": {
    label: "Animación 3D: remo a un brazo en máquina con discos",
    load: async () => {
      const m = await import("@/components/exercise3d/back-rows");
      return (three) => m.buildPlateRowScene(three, true);
    },
  },
  "Remo unilateral con agarre de polea": {
    label: "Animación 3D: remo a un brazo en polea al frente",
    load: async () => {
      const m = await import("@/components/exercise3d/back-rows");
      return (three) => m.buildCableRowScene(three, "front");
    },
  },
  "Remo unilateral en polea alta": {
    label: "Animación 3D: remo a un brazo en polea alta",
    load: async () => {
      const m = await import("@/components/exercise3d/back-rows");
      return (three) => m.buildCableRowScene(three, "high");
    },
  },
  "Sentadilla libre": {
    label: "Animación 3D: sentadilla libre con barra",
    load: async () => {
      const m = await import("@/components/exercise3d/squat-deadlift");
      return (three) => m.buildSquatScene(three, "free");
    },
  },
  "Sentadilla en máquina Smith": {
    label: "Animación 3D: sentadilla en máquina Smith",
    load: async () => {
      const m = await import("@/components/exercise3d/squat-deadlift");
      return (three) => m.buildSquatScene(three, "smith");
    },
  },
  "Peso muerto rumano": {
    label: "Animación 3D: peso muerto rumano con barra olímpica",
    load: async () => {
      const m = await import("@/components/exercise3d/squat-deadlift");
      return m.buildRomanianDeadliftScene;
    },
  },
  "Extensión de espalda": {
    label: "Animación 3D: extensión de espalda en banco con disco",
    load: async () => {
      const m = await import("@/components/exercise3d/leg-machines");
      return m.buildBackExtensionScene;
    },
  },
  "Extensión de cuádriceps": {
    label: "Animación 3D: extensión de cuádriceps en máquina",
    load: async () => {
      const m = await import("@/components/exercise3d/leg-machines");
      return m.buildLegExtensionScene;
    },
  },
  "Prensa de pierna": {
    label: "Animación 3D: prensa de pierna",
    load: async () => {
      const m = await import("@/components/exercise3d/leg-machines");
      return m.buildLegPressScene;
    },
  },
  "Extensión de gemelos": {
    label: "Animación 3D: extensión de gemelos en máquina con discos",
    load: async () => {
      const m = await import("@/components/exercise3d/leg-machines");
      return m.buildCalfRaiseScene;
    },
  },
  "Aducción de cadera": {
    label: "Animación 3D: aducción de cadera en máquina",
    load: async () => {
      const m = await import("@/components/exercise3d/leg-machines");
      return m.buildHipAdductionScene;
    },
  },
  "Cruce de poleas alto": {
    label: "Animación 3D: cruce de poleas alto",
    load: async () => {
      const m = await import("@/components/exercise3d/fly");
      return (three) => m.buildFlyScene(three, "cable-high");
    },
  },
  Fondos: {
    label: "Animación 3D: fondos en barras paralelas",
    load: async () => {
      const m = await import("@/components/exercise3d/chest-extras");
      return (three) => m.buildDipsScene(three);
    },
  },
  "Press francés con barra Z": {
    label: "Animación 3D: press francés con barra Z",
    load: async () => {
      const m = await import("@/components/exercise3d/chest-extras");
      return (three) => m.buildSkullCrusherScene(three);
    },
  },
  "Press de banca en máquina": {
    label: "Animación 3D: press de banca en máquina sentado",
    load: async () => {
      const m = await import("@/components/exercise3d/bench-press");
      return (three) => m.buildBenchPressScene(three, "machine");
    },
  },
};

/** Nombres de todos los ejercicios que tienen animación 3D. */
export function listAnimatedExercises(): string[] {
  return Object.keys(ANIMATIONS);
}

export function hasExerciseAnimation(exercise: string): boolean {
  return exercise in ANIMATIONS;
}

export function ExerciseAnimation({ exercise }: { exercise: string }) {
  const def = ANIMATIONS[exercise];
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !def) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const three = await import("three");
      const { RoomEnvironment } = await import(
        "three/examples/jsm/environments/RoomEnvironment.js"
      );
      const build = await def.load();
      if (disposed || !host) return;

      const built: ExerciseScene = build(three);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      let renderer: import("three").WebGLRenderer | null = null;
      let canvas: HTMLCanvasElement | null = null;
      let raf = 0;
      let visible = false;
      let t0 = 0;
      let envTarget: import("three").WebGLRenderTarget | null = null;

      const resize = () => {
        if (!renderer) return;
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        built.camera.aspect = w / h;
        built.camera.updateProjectionMatrix();
      };

      const start = () => {
        if (renderer || disposed) return;
        canvas = document.createElement("canvas");
        canvas.className = "ex-anim-canvas";
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", def.label);
        host.appendChild(canvas);
        renderer = new three.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.toneMapping = three.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.95;
        const pmrem = new three.PMREMGenerator(renderer);
        envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
        built.scene.environment = envTarget.texture;
        built.scene.environmentIntensity = 0.35;
        pmrem.dispose();
        resize();
        t0 = performance.now();
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          built.update((now - t0) / 1000);
          renderer?.render(built.scene, built.camera);
        };
        if (reduce) {
          built.update(0.9);
          renderer.render(built.scene, built.camera);
        } else {
          raf = requestAnimationFrame(loop);
        }
      };

      const stop = () => {
        cancelAnimationFrame(raf);
        raf = 0;
        if (renderer) {
          envTarget?.dispose();
          envTarget = null;
          built.scene.environment = null;
          renderer.dispose();
          renderer.forceContextLoss();
          renderer = null;
        }
        canvas?.remove();
        canvas = null;
      };

      const io = new IntersectionObserver(
        (entries) => {
          visible = entries.some((e) => e.isIntersecting);
          if (visible) start();
          else stop();
        },
        { threshold: 0.15 },
      );
      io.observe(host);
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      cleanup = () => {
        io.disconnect();
        ro.disconnect();
        stop();
        built.dispose();
      };
      if (disposed) cleanup();
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [def]);

  if (!def) return null;
  return <div ref={hostRef} className="ex-anim-wrap" />;
}
