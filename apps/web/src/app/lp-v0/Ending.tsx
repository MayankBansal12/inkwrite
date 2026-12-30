"use client";

import { Ink } from "@/components/Ink";
import { Arrow } from "./Wordmark";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Editor as Instance } from "@tiptap/react";
import player from "./player.module.css";
import { Character } from "./Character";
import { Ambient } from "./Ambient";
import { useGaze } from "./gaze";
import { soon } from "./soon";
import styles from "./ending.module.css";
import turn from "./turn.module.css";
import moment from "./moment.module.css";
import { starterLabels, starterNames } from "./starters";

function Takeaway(){
  // The server's plain field stays mounted, live and focused, until the
  // editor has taken over from it (Takeaway.tsx), including text entered
  // before hydration. Until then the page's inline script keeps every key
  // meant for the draft (pen.ts).
  const field=useRef<HTMLTextAreaElement>(null);
  const instance=useRef<Instance|null>(null);
  const [loaded,setLoaded]=useState<typeof import("./Takeaway")>();
  const [live,setLive]=useState(false);
  const takeOver=useCallback(()=>flushSync(()=>setLive(true)),[]);
  useEffect(()=>{
    const input=field.current!;
    const target=document.getElementById("your-turn")!;
    const focus=()=>{ if(input.isConnected)input.focus({preventScroll:true}); };
    target.addEventListener("take-pen",focus);
    let active=true;
    // A way to start chosen before the editor is here (pen.ts) loads it now.
    const chosen=()=>start();
    // The editor loads after the page, once near or idle, or at once when
    // someone starts writing in the plain field.
    const start=()=>{
      cancel();
      input.removeEventListener("focus",start);
      import("./Takeaway").then(module=>{
        if(active)setLoaded(module);
      }).catch(()=>{ /* Keep the draft accessible if the chunk failed. */ });
    };
    const cancel=soon(target,start);
    input.addEventListener("focus",start);
    target.addEventListener("starter-pending",chosen);
    if(document.activeElement===input||input.value||window.__pen?.starter)start();
    return ()=>{
      active=false;
      cancel();
      input.removeEventListener("focus",start);
      target.removeEventListener("starter-pending",chosen);
      target.removeEventListener("take-pen",focus);
    };
  },[]);
  return <>
    <div className={`${player.sheet} ${turn.page}`} id="draft-page">
      <div className={turn.starters}>
        <button type="button" data-start="" aria-pressed="true" suppressHydrationWarning>a blank page</button>
        {starterNames.map(name => <button key={name} type="button" data-start={name} aria-pressed="false" suppressHydrationWarning>{starterLabels[name]}</button>)}
      </div>
      {!live && <textarea ref={field} className={turn.initial} aria-label="Your draft" placeholder="What’s on your mind?"/>}
      {loaded && <loaded.Draft field={field} instance={instance} shown={live} takeOver={takeOver}/>}
    </div>
    {loaded && live ? <loaded.Open instance={instance}/> : <button type="button" className={turn.open} disabled>open in inkwrite <span><Arrow/></span></button>}
  </>;
}

function DeskInk() {
  const mascot=useRef<HTMLDivElement>(null);
  useGaze(mascot);
  return <div ref={mascot} className={styles.mascot} aria-hidden="true">
    <Character />
  </div>;
}
// Entrances marks direct children before these two islands hydrate.
export function YourTurn() {
  return (
    <section id="your-turn" className={moment.moment} suppressHydrationWarning>
      <Ambient band="turn" />
      <h2 suppressHydrationWarning>your turn</h2>
      <p suppressHydrationWarning>Write or sketch here. Your draft stays in this browser.</p>
      <div suppressHydrationWarning className={turn.turn}><DeskInk /><Takeaway /></div>
    </section>
  );
}

export function Ending() {
  return <>
    <section id="why" className={moment.moment} suppressHydrationWarning>
      <Ambient band="note" />
      <article suppressHydrationWarning className={styles.letter}>
        <div className={styles.note}>
          <h2>why I made this</h2>
          <p>I love writing. But I kept opening an editor, staring at the blank page and closing it again.</p>
          <p>Sometimes the first thing I have is a question. Sometimes it’s a sketch with an arrow pointing at the part I don’t understand yet.</p>
          <p>I built inkwrite so I could <mark>start there</mark> and find the words as I went.</p>
          <a href="https://github.com/MayankBansal12">Mayank</a>
          <div className={styles.postage} aria-hidden="true">
            <span><Ink size={42}/>inkwrite</span>
            <svg viewBox="0 0 142 62" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="32" cy="31" r="29"/><circle cx="32" cy="31" r="24"/>
              <path d="M15 29 49 19 31 44 27 34Z M27 34 49 19 30 36"/>
              {[19,27,35,43].map(y=><path key={y} d={`M65 ${y} q18 -10 36 0 t36 0`}/>)}
            </svg>
          </div>
        </div>
      </article>
    </section>
  </>;
}
