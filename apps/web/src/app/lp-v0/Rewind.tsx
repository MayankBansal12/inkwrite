"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Rewind as RewindIcon, SkipForward } from "lucide-react";
import { count, useArrival } from "./arrival";
import { people, Portrait, type Person } from "./people";
import styles from "./scene.module.css";

// The afternoon's saved versions of the document above it. The page follows the
// timeline, as in the product (editor/Rewind.tsx): one stop per saved version,
// and nothing changes until a version is restored.
const lost = "I give up after a line or two.";
const lamp = "The lamp sits behind the laptop.";
type Version = { time: string; who: Person; edits: number; page: string[] };
const afternoon: Version[] = [
  { time: "4:12 pm", who: "you", edits: 5, page: [lamp] },
  { time: "4:14 pm", who: "you", edits: 14, page: [`${lamp} ${lost}`] },
  { time: "4:20 pm", who: "you", edits: 3, page: [`${lamp} ${lost}`, "Maybe a brighter bulb?"] },
  { time: "4:31 pm", who: "mira", edits: 24, page: [`${lamp} ${lost}`, "Move it to the left of the laptop."] },
  { time: "4:33 pm", who: "mira", edits: 6, page: [lamp, "Move it to the left of the laptop."] },
  { time: "4:36 pm", who: "sam", edits: 15, page: [lamp, "Move it to the left of the laptop.", "Lower it over the notebook."] },
  { time: "4:41 pm", who: "you", edits: 4, page: [lamp, "Move it to the left of the laptop.", "Lower it over the notebook. No more glare."] },
];
// Where the timeline rests: the last version that still has the line.
const found = 3;

// Levels joined at their midpoints, so each peak sits on a version.
function wave(values: number[]) {
  const dx = 1000 / (values.length - 1), max = Math.max(...values);
  const at = (n: number) => 21 * (n / max) ** .8;
  const half = (sign: number) => values.slice(1).reduce((path, value, i) => {
    const mid = dx * (i + .5);
    return `${path} C${mid} ${sign * at(values[i])} ${mid} ${sign * at(value)} ${dx * (i + 1)} ${sign * at(value)}`;
  }, `M0 0 V${sign * at(values[0])}`) + " V0 Z";
  return half(-1) + half(1);
}

export function Rewind() {
  const root = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const [versions, setVersions] = useState(afternoon);
  const [index, setIndex] = useState(found);
  // What each restore came from, for its undo.
  const [before, setBefore] = useState<{ versions: Version[]; index: number }[]>([]);
  const last = versions.length - 1;
  // No finish: whatever version is showing when someone reaches in is theirs.
  useArrival(root, {
    prime() { setIndex(last); },
    play() { return count(last - found, 420, 900, n => setIndex(last - n)); },
  });
  const { time, who, page } = versions[index];
  const at = (i: number) => `${(100 * i) / last}%`;

  function restore() {
    setVersions([...versions, { time: "Just now", who: "you", edits: 8, page }]);
    setBefore([...before, { versions, index }]);
    setIndex(versions.length);
  }
  function undo() {
    const previous = before[before.length - 1];
    setVersions(previous.versions);
    setIndex(previous.index);
    setBefore(before.slice(0, -1));
  }
  function step(to: number) {
    // The button is about to disable itself; keep the keyboard on the timeline.
    if (to === 0 || to === last) slider.current?.focus({ preventScroll: true });
    setIndex(to);
  }
  const justRestored = before.length > 0 && index === last;

  return <div ref={root} id="rewind-player" suppressHydrationWarning className={`${styles.scene} ${styles.history}`}>
    <div className={styles.rewind} role="group" aria-label="Rewind">
      <div className={styles.controls}>
        <strong><RewindIcon size={16}/>Rewind</strong>
        <span className={styles.when}><Portrait who={who} size={20}/>{people[who].name} · {time}</span>
        <span className={styles.steps}>
          <button type="button" aria-label="Older version" disabled={!index} onClick={() => step(index - 1)}><ChevronLeft size={18}/></button>
          <span>{index + 1} / {last + 1}</span>
          <button type="button" aria-label="Newer version" disabled={index === last} onClick={() => step(index + 1)}><ChevronRight size={18}/></button>
          <button type="button" disabled={index === last} onClick={() => step(last)}><SkipForward size={14}/>Latest</button>
        </span>
      </div>
      <div className={styles.track}>
        <div className={styles.scale} aria-hidden="true">
          <svg viewBox="0 -24 1000 48" preserveAspectRatio="none"><path d={wave(versions.map(v => v.edits))}/></svg>
          {versions.map((v, i) => <i key={i} style={{ left: at(i) }}/>)}
          <div className={styles.needle} style={{ left: at(index) }}/>
        </div>
        <input ref={slider} type="range" min={0} max={last} step={1} value={index} aria-label="Rewind through saved versions"
          aria-valuetext={`Version ${index + 1} of ${last + 1}, ${time}, ${people[who].name}`}
          onChange={event => setIndex(event.currentTarget.valueAsNumber)}/>
      </div>
    </div>
    <div className={styles.text}>
      {page.map((text, i) => {
        const [before, after] = text.split(lost);
        return <p key={i}>{before}{after !== undefined && <><u>{lost}</u>{after}</>}</p>;
      })}
    </div>
    <div className={styles.foot}>
      <span role="status">{justRestored ? "Restored. Every other version is still here."
        : index === last ? "The page as it is now." : "An earlier version."}</span>
      {justRestored
        ? <button type="button" className={styles.outline} onClick={undo}>Undo restore</button>
        : <button type="button" className={styles.outline} disabled={index === last} onClick={restore}>Restore this version</button>}
    </div>
  </div>;
}
