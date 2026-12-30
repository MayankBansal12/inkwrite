"use client";

import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/react";
import { page } from "./recording";
import { model, playback } from "./model";
import { useDemo } from "./arrival";
import { Playback } from "./Playback";
import { soon } from "./soon";
import styles from "./player.module.css";

const WritingPage=memo(dynamic(()=>import("./WritingPage").catch(()=>()=>null),{ssr:false}));
const key="wavmo.v1.hall";

// Ease from empty to full and back, holding each reading long enough to read.
// Only wake when the next seat changes colour.
const fill = Array.from({length:101}, (_, i) => 650 + Math.round(3200 * Math.acos(1-i/50) / Math.PI));
const cues = [...fill, ...fill.map(t => t + 5000)];
function occupancy(time:number | null) {
  if (time===null) return 50;
  const seats = Math.max(0, fill.indexOf(time % 5000));
  return time < 5000 ? seats : 100-seats;
}

export function Player({children}:{children:ReactNode}) {
  const root=useRef<HTMLDivElement>(null);
  const [live,setLive]=useState(false);
  const [painted,setPainted]=useState(false);
  const [mounted,setMounted]=useState(false);
  const ready=useCallback(()=>setMounted(true),[]);
  const resting=!mounted || (!painted && !live);
  const demo=useDemo(root,cues,10000,painted && !resting);
  const [restored,setRestored]=useState<JSONContent>();
  const [wanted,setWanted]=useState(false);
  useEffect(()=>{
    if(root.current) return soon(root.current,()=>setWanted(true));
  },[]);
  const hall=useRef<Window|null>(null);
  const save=useCallback((doc:JSONContent)=>{
    if (!doc.content?.some(node => node.type === "htmlBlock" && node.attrs?.html === model)) {
      setLive(true);
      setPainted(false);
    }
    try {sessionStorage.setItem(key,JSON.stringify(doc));} catch {}
  },[]);
  useEffect(()=>{
    try {
      const previous=JSON.parse(sessionStorage.getItem(key)||"null");
      if (previous?.type==="doc") {
        setRestored(previous);
        setLive(true);
      }
    } catch {}
  },[]);

  const {takeOver}=demo;
  useEffect(()=>{
    function receive(event:MessageEvent) {
      const win=root.current?.querySelector("iframe")?.contentWindow;
      if (!win || event.source!==win) return;
      if (event.data?.hallDrag) {
        takeOver();
      } else if (event.data?.hallReady) {
        hall.current=win;
        setPainted(true);
      }
    }
    window.addEventListener("message",receive);
    return ()=>window.removeEventListener("message",receive);
  },[takeOver]);
  useEffect(()=>{
    if (demo.state!=="manual" && !resting) {
      hall.current?.postMessage({occupancy:occupancy(demo.time)},"*");
    }
  },[demo.time,demo.state,resting]);

  return <div ref={root} suppressHydrationWarning className={styles.player} id="diagram-player" data-id="diagram"
    data-live={live} data-resting={resting}>
    <div className={styles.card} onLoadCapture={event=>{
      // The source preview changes before the edited block is saved.
      const frame = event.target;
      if (frame instanceof HTMLIFrameElement && !frame.srcdoc.includes(playback)) setPainted(false);
    }} onFocusCapture={event=>{
      if(event.target.matches(".prose")) setLive(true);
      const source=event.target.closest(".html-editor");
      const pane=source?.closest(".write-pane");
      if (!source || !pane) return;
      setLive(true);
      requestAnimationFrame(()=>{
        if (!source.isConnected) return;
        const top=source.getBoundingClientRect().top-pane.getBoundingClientRect().top;
        pane.scrollTop+=Math.max(0,top-Math.max(0,pane.clientHeight-source.clientHeight-18));
        source.scrollIntoView({block:"nearest"});
      });
    }}>
      <div className={styles.sheet}>
        <div data-rest hidden={!resting}>{children}</div>
        {(wanted || live) && <WritingPage key={restored?"restored":"original"} doc={restored ?? page}
          ready={ready} interactive={!resting} save={save}/>}
      </div>
    </div>
    {painted && <Playback demo={demo} name="diagram" onResume={() => hall.current?.postMessage({resume:true},"*")}/>}
  </div>;
}
