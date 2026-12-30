"use client";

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
  return (
    <div className={`${player.sheet} ${turn.page}`} id="draft-page">
      <div className={turn.starters} role="group" aria-label="Start with an example">
        <button type="button" data-start="" aria-label="a blank page" aria-pressed="true" suppressHydrationWarning>
          <span>a </span>blank<span> page</span>
        </button>
        {starterNames.map(name => <button key={name} type="button" data-start={name}
          aria-label={starterLabels[name]} aria-pressed="false" suppressHydrationWarning>
          <span>{starterLabels[name]}</span><span className={turn.short}>{name}</span>
        </button>)}
      </div>
      {!live && <textarea ref={field} className={turn.initial} aria-label="Your draft" placeholder="I keep thinking about…"/>}
      {loaded && <loaded.Draft field={field} instance={instance} shown={live} takeOver={takeOver}/>}
      <div className={turn.actions}>
        {loaded && live ? <loaded.Open instance={instance}/> : <button type="button" className={turn.open} disabled>open in inkwrite <span><Arrow/></span></button>}
      </div>
    </div>
  );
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
  return (
    <section id="why" className={moment.moment} suppressHydrationWarning>
      <Ambient band="note" />
      <h2 suppressHydrationWarning>why I made this</h2>
      <div className={styles.note} suppressHydrationWarning>
        <p>I love writing. But I kept opening a blank document, staring at it and closing it again.</p>
        <p>On paper, I can start with a sketch, draw an arrow to the part I don’t understand and write a question next to it. The first sentence usually comes a little later.</p>
        <p>I made inkwrite so I could start that way here, too.</p>
        <a href="https://github.com/MayankBansal12">Mayank</a>
      </div>
    </section>
  );
}
