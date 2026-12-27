import { useId } from "react";
import { InkEyes } from "@/components/Ink";
import ink from "@/components/ink.json";

export function Character({ hero = false }: { hero?: boolean }) {
  const { width, height, cut, dry } = ink;
  const id = useId();
  return (
    <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true"
      height={hero?undefined:16} width={hero?undefined:16 * width / height}>
      <defs>
        <filter id={id} colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".041" numOctaves="2" result="edge"/>
          <feDisplacementMap in="SourceGraphic" in2="edge" scale="4" xChannelSelector="R" yChannelSelector="G" result="paper"/>
          <feTurbulence baseFrequency=".58" numOctaves="3" type="fractalNoise"/>
          <feColorMatrix type="saturate" values="0"/>
          <feComposite in2="paper" operator="in"/>
          <feComposite in2="paper" operator="arithmetic" k2=".25" k3=".88"/>
        </filter>
      </defs>
      {/* Syahi's own dry-ink marks, bent round the belly and cut out of the body. */}
      <path d={cut + dry} fillRule="evenodd" filter={`url(#${id})`} fill="var(--ink-body, #23265f)" />
      {/* The outer group looks toward the pointer (gaze.ts); the inner one blinks. */}
      <g data-gaze>
        <g data-eyes fill="var(--paper)">
          <InkEyes size={hero ? "large" : "medium"} />
        </g>
      </g>
    </svg>
  );
}
