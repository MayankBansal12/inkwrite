import ink from "./ink.json";

type Eyes = keyof typeof ink.eyes;

// Upright strokes, like two text cursors. The small set stays legible in a toolbar.
export function InkEyes({ size }: { size: Eyes }) {
  const { x, gap, width, height, radius } = ink.eyes[size];
  return [x, x + gap].map(at => <rect key={at} x={at - width / 2} y={ink.eyeLine - height / 2}
    width={width} height={height} rx={radius} />);
}

// Solid at these sizes. Character.tsx adds the dry-ink marks.
export function Ink({ size = 20 }: { size?: number }) {
  const { width, height, cut } = ink;
  return (
    <svg className="ink-mascot" aria-hidden="true" width={size} height={size}
      viewBox={`${(width - height) / 2} 0 ${height} ${height}`}>
      <path fill="var(--ink-body, #23265f)" d={cut} />
      <g fill="var(--ink-eyes, #fbf6ea)"><InkEyes size={size <= 30 ? "small" : "medium"} /></g>
    </svg>
  );
}
