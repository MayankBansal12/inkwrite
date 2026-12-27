"use client";

import { useRef, useState } from "react";
import { Check, CheckCheck, ChevronDown, ChevronUp, RotateCcw, Undo2, X } from "lucide-react";
import { Ink } from "@/components/Ink";
import { count, useArrival } from "./arrival";
import styles from "./scene.module.css";

// Two of Ink's suggestions, shown in the writing as the editor's own review shows
// them (editor/Review.tsx). Each is applied or rejected by the visitor.
const changes = [
  { was: "So now the lamp is lower and off to the side, and the light falls", now: "The lamp is lower now, so the light falls" },
  { was: "Maybe ", now: "" },
];
type Choice = "applied" | "rejected" | null;
const undecided: Choice[] = [null, null];

function outcome([shorter, maybe]: Choice[]) {
  if (shorter === "applied") return maybe === "applied" ? "Both changes are in." : "Shorter, and you kept your \"Maybe\".";
  return maybe === "applied" ? "One change is in." : "Kept just as you wrote it.";
}

export function AskInk() {
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [choices, setChoices] = useState(undecided);
  const [past, setPast] = useState<Choice[][]>([]);
  const [active, setActive] = useState(0);
  // How many suggestions have appeared on the page.
  const [shown, setShown] = useState(changes.length);
  useArrival(root, {
    prime() { setShown(0); },
    play() { return count(changes.length, 650, 700, setShown); },
    finish() { setShown(changes.length); },
  });
  const open = changes.flatMap((_, i) => choices[i] ? [] : [i]);

  function settle(next: Choice[]) {
    setPast([...past, choices]);
    setChoices(next);
    setActive(next.indexOf(null));
    // The button just pressed may be gone; keep the keyboard in the bar.
    bar.current?.focus({ preventScroll: true });
  }
  const decide = (choice: Choice) => settle(choices.map((c, i) => i === active ? choice : c));
  const rest = (choice: Choice) => settle(choices.map(c => c ?? choice));
  function step(by: number) {
    setActive(open[(open.indexOf(active) + by + open.length) % open.length]);
  }
  function undo() {
    const before = past[past.length - 1];
    setPast(past.slice(0, -1));
    setChoices(before);
    setActive(before.indexOf(null));
    bar.current?.focus({ preventScroll: true });
  }

  function startOver() {
    setChoices(undecided);
    setPast([]);
    setActive(0);
    bar.current?.focus({ preventScroll: true });
  }

  function change(i: number) {
    const { was, now } = changes[i];
    if (choices[i] || i >= shown) return choices[i] === "applied" ? now : was;
    return <span className={styles.change} data-current={active === i} onClick={() => setActive(i)}>
      <del>{was}</del>{now && <> <ins>{now}</ins></>}
    </span>;
  }

  const { was, now } = changes[active] ?? changes[0];
  const spoken = !open.length ? outcome(choices)
    : `Change ${open.indexOf(active) + 1} of ${open.length}: ${now ? `replace "${was}" with "${now}"` : `remove "${was.trim()}"`}`;

  return <div ref={root} id="ask-ink-player" suppressHydrationWarning className={`${styles.scene} ${styles.split} ${styles.review}`}>
    <div className={styles.text}>
      <p>{change(0)} on the page instead of the screen. {change(1)}I&apos;ll write every night.</p>
      <p>Tomorrow, one page.</p>
    </div>
    <div className={styles.panel}>
      <div className={styles.asked}>you</div>
      <p>Can you make this shorter?</p>
      <div className={styles.asked} data-ink><Ink size={17}/>Ink</div>
      <p>I found two places to trim. The second is only one word, so see if you miss it.</p>
    </div>
    <p className={styles.spoken} role="status">{spoken}</p>
    <div ref={bar} className={styles.decide} role="group" aria-label="Review suggestions" tabIndex={-1}>
      {open.length > 0 ? <>
        {open.length > 1 && <>
          <button type="button" aria-label="Previous change" onClick={() => step(-1)}><ChevronUp size={17}/></button>
          <span>{open.indexOf(active) + 1} / {open.length}</span>
          <button type="button" aria-label="Next change" onClick={() => step(1)}><ChevronDown size={17}/></button>
          <i/>
        </>}
        <button type="button" className={styles.no} onClick={() => decide("rejected")}><X size={16}/>Reject</button>
        <button type="button" className={styles.yes} onClick={() => decide("applied")}><Check size={16}/>Apply</button>
        <i/>
        {open.length > 1 ? <>
          <button type="button" className={styles.drop} onClick={() => rest("rejected")}>Discard all</button>
          <button type="button" className={styles.all} onClick={() => rest("applied")}><CheckCheck size={16}/>Accept all</button>
        </> : <button type="button" className={styles.undo} onClick={undo}><Undo2 size={15}/>Undo</button>}
      </> : <>
        <span className={styles.outcome} aria-hidden="true">{outcome(choices)}</span>
        <button type="button" className={styles.undo} onClick={undo}><Undo2 size={15}/>Undo</button>
        <button type="button" onClick={startOver}><RotateCcw size={15}/>Start over</button>
      </>}
    </div>
  </div>;
}
