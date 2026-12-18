/**
 * Muñeco de líneas (SVG) que repite el movimiento del ejercicio en bucle.
 * Es un dibujo vectorial animado con SMIL: pesa casi nada y se ve nítido en
 * cualquier pantalla. Cada variante de agarre tiene su propio dibujo.
 */
type Grip = "rope" | "bar";

const ANIMATIONS: Record<string, { kind: "pushdown"; grip: Grip }> = {
  "Extensión de tríceps con cuerda": { kind: "pushdown", grip: "rope" },
  "Extensión de tríceps con barra recta": { kind: "pushdown", grip: "bar" },
};

export function hasExerciseAnimation(exercise: string): boolean {
  return exercise in ANIMATIONS;
}

const STROKE = "var(--accent, #ff8a55)";
const BODY = "rgba(255,255,255,0.88)";
const GEAR = "rgba(255,255,255,0.34)";

// Geometría (vista de perfil, mirando a la derecha). Coordenadas del viewBox.
const SHOULDER = { x: 92, y: 74 };
const ELBOW = { x: 98, y: 110 };
const FOREARM = 38;
const PULLEY = { x: 124, y: 16 };
// Ángulo del antebrazo (grados, 0 = horizontal hacia delante, positivo = hacia abajo).
const TOP_ANGLE = -55;
const BOTTOM_ANGLE = 82;

function hand(angleDeg: number) {
  const a = (angleDeg * Math.PI) / 180;
  return {
    x: ELBOW.x + FOREARM * Math.cos(a),
    y: ELBOW.y + FOREARM * Math.sin(a),
  };
}

const DUR = "2.4s";
// Sube y baja con una pausa corta arriba y abajo, como la repetición real.
const KEY_TIMES = "0;0.45;0.5;0.95;1";
const KEY_SPLINES =
  "0.45 0 0.55 1;0 0 1 1;0.45 0 0.55 1;0 0 1 1";

function PushdownFigure({ grip }: { grip: Grip }) {
  const top = hand(TOP_ANGLE);
  const bottom = hand(BOTTOM_ANGLE);
  const angles = `${TOP_ANGLE};${BOTTOM_ANGLE};${BOTTOM_ANGLE};${TOP_ANGLE};${TOP_ANGLE}`;
  const xs = `${top.x};${bottom.x};${bottom.x};${top.x};${top.x}`;
  const ys = `${top.y};${bottom.y};${bottom.y};${top.y};${top.y}`;
  const anim = {
    dur: DUR,
    repeatCount: "indefinite",
    calcMode: "spline",
    keyTimes: KEY_TIMES,
    keySplines: KEY_SPLINES,
  } as const;

  return (
    <svg
      viewBox="0 0 200 250"
      role="img"
      aria-label={
        grip === "rope"
          ? "Animación: extensión de tríceps con cuerda"
          : "Animación: extensión de tríceps con barra recta"
      }
      className="ex-anim"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Torre de polea */}
      <line x1="150" y1="8" x2="150" y2="238" stroke={GEAR} strokeWidth="5" />
      <line x1="150" y1="16" x2={PULLEY.x} y2={PULLEY.y} stroke={GEAR} strokeWidth="5" />
      <circle cx={PULLEY.x} cy={PULLEY.y} r="8" stroke={GEAR} strokeWidth="3" />
      {/* Suelo */}
      <line x1="20" y1="238" x2="184" y2="238" stroke={GEAR} strokeWidth="3" />

      {/* Cable hasta la mano */}
      <line
        x1={PULLEY.x - 7}
        y1={PULLEY.y + 3}
        x2={top.x}
        y2={top.y}
        stroke={STROKE}
        strokeWidth="2"
        strokeDasharray="1 5"
      >
        <animate attributeName="x2" values={xs} {...anim} />
        <animate attributeName="y2" values={ys} {...anim} />
      </line>

      {/* Cuerpo */}
      <g stroke={BODY} strokeWidth="5">
        <circle cx="86" cy="46" r="14" />
        <line x1="88" y1="60" x2={SHOULDER.x} y2={SHOULDER.y} />
        {/* torso */}
        <line x1={SHOULDER.x} y1={SHOULDER.y} x2="86" y2="150" />
        {/* piernas */}
        <polyline points="86,150 92,196 84,236" />
        <polyline points="86,150 98,192 100,236" opacity="0.6" />
        {/* brazo: arriba fijo pegado al torso */}
        <line x1={SHOULDER.x} y1={SHOULDER.y} x2={ELBOW.x} y2={ELBOW.y} />
      </g>

      {/* Antebrazo: gira alrededor del codo */}
      <g transform={`translate(${ELBOW.x} ${ELBOW.y})`}>
        <g>
          <animateTransform
            attributeName="transform"
            type="rotate"
            values={angles
              .split(";")
              .map((a) => `${a} 0 0`)
              .join(";")}
            {...anim}
          />
        <line x1="0" y1="0" x2={FOREARM} y2="0" stroke={BODY} strokeWidth="5" />
        {grip === "rope" ? (
          // Cuerda: dos puntas que se abren al final del recorrido
          <g stroke={STROKE} strokeWidth="4">
            <line x1={FOREARM} y1="0" x2={FOREARM + 12} y2="-7" />
            <line x1={FOREARM} y1="0" x2={FOREARM + 12} y2="7" />
            <circle cx={FOREARM + 14} cy="-8" r="2.5" fill={STROKE} />
            <circle cx={FOREARM + 14} cy="8" r="2.5" fill={STROKE} />
          </g>
        ) : (
          // Barra recta: de perfil se ve como una barra corta atravesada
          <line
            x1={FOREARM}
            y1="-11"
            x2={FOREARM}
            y2="11"
            stroke={STROKE}
            strokeWidth="6"
          />
        )}
        </g>
      </g>
    </svg>
  );
}

export function ExerciseAnimation({ exercise }: { exercise: string }) {
  const def = ANIMATIONS[exercise];
  if (!def) return null;
  return (
    <div className="ex-anim-wrap" aria-hidden={false}>
      <PushdownFigure grip={def.grip} />
    </div>
  );
}
