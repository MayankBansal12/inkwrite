import { SketchIcon } from "sketchicon/server";
import ArrowUpRight from "@sketchicon/hugeicons/icons/arrow-up-right-03";

export const markBox = "0 0 440 84";
export function Lettering({ solid = false, fill = "currentColor" }: { solid?: boolean; fill?: string }) {
  return (
    <text
      style={{ textTransform: "none" }}
      x="4"
      y="77"
      textLength="432"
      lengthAdjust="spacingAndGlyphs"
      fontFamily={solid ? "Syahi Mark" : "Syahi"}
      fontWeight="700"
      fontSize="100"
      fill={fill}
    >
      inkwrite.
    </text>
  );
}
export function Wordmark({ solid = false }: { solid?: boolean }) {
  return (
    <svg role="img" aria-label="inkwrite" viewBox={markBox}>
      <Lettering solid={solid} />
    </svg>
  );
}

export function Arrow() {
  return <SketchIcon icon={ArrowUpRight} size="1.35em" strokeWidth={1.6} />;
}
