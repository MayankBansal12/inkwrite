import { useId } from "react";
import ink from "@/components/ink.json";

export const markBox = "0 0 440 84";
type MarkProps = { solid?: boolean; hero?: boolean };

export function Lettering({ solid = false, hero = false, fill = "currentColor" }: MarkProps & { fill?: string }) {
  const id = useId();
  // At 100 units the Syahi i stem ends at y=25.5 and its dot starts
  // at y=21.8. Keep one shaped run and cut through the clear space.
  const center = solid ? 293.4 : 293.8;
  const width = hero ? 31 : solid ? 30 : 27;
  return <>
    <defs>
      <clipPath id={id}>
        <path d="M0 -20H280V23.5H307V-20H440V84H0Z" />
      </clipPath>
    </defs>
    <text clipPath={`url(#${id})`} x="4" y="77" textLength="432" lengthAdjust="spacingAndGlyphs"
      fontFamily={solid ? "Syahi Solid" : "Syahi"} fontWeight="700" fontSize="100" fill={fill}
      style={{ textTransform: "none", fontKerning: "none" }}>inkwrite.</text>
    <g transform={`translate(${center - width / 2} ${20 - width * ink.height / ink.width}) scale(${width / ink.width})`}>
      <g data-dot="" fill={hero ? "#23265f" : fill}>
        {/* At the hero's size Ink shows the same dry-ink marks as the lettering. */}
        <path d={hero ? ink.cut + ink.dry : ink.cut} fillRule="evenodd" />
        <g data-gaze="">
          <g data-eyes="" fill={hero || solid ? "#fff9e9" : "#23265f"}>
            <rect x="63" y="96" width="16" height="42" rx="7"/>
            <rect x="102" y="96" width="16" height="42" rx="7"/>
          </g>
        </g>
      </g>
    </g>
  </>;
}

export function Wordmark({ solid, hero }: MarkProps) {
  return (
    <svg role="img" aria-label="inkwrite" viewBox={markBox} overflow="visible">
      <Lettering solid={solid} hero={hero} />
    </svg>
  );
}

export function Arrow() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4.5 19.5 19 5M5 5h14v14" />
    </svg>
  );
}
