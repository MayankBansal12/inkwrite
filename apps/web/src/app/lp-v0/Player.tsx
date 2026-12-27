"use client";

import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/react";
import { editLength, page } from "./recording";
import { useTransport } from "./transport";
import { soon } from "./soon";
import styles from "./player.module.css";

const WritingPage=memo(dynamic(()=>import("./WritingPage").catch(()=>()=>null),{ssr:false}));
const ramp=(t:number,start:number,length:number)=>Math.max(0,Math.min(1,(t-start)/length));
const key="wavmo.v5.lamp";

function positionAt(time:number) {
  return Math.cos(Math.PI*ramp(time,950,2200))**2;
}

/** The first lines of the film: the lamp's light, redrawn on the sketch. */
function Reink({time}:{time:number}) {
  if(time>=980)return null;
  const tip=ramp(time,90,660);
  return <svg className={styles.reink} viewBox="0 0 638 299.465" aria-hidden="true"
    style={{opacity:ramp(time,0,90)-ramp(time,750,230)}}>
    <path d="M128 139C111 183 97 228 87 256C117 253 149 254 220 253C206 217 194 181 178 139L128 139"
      fill="none" stroke="var(--ink)" strokeWidth="2.6" pathLength="1" strokeDasharray={tip+" 1"}/>
    <g transform={`translate(${151+tip*3} ${144+tip*92})`}>
      <path d={`M0 0v${-tip*92}`} stroke="var(--ink)" strokeWidth="2" strokeDasharray="8 9"/>
    </g>
  </svg>;
}

export function Player({children}:{children:ReactNode}) {
  const root=useRef<HTMLDivElement>(null);
  const [live,setLive]=useState(false);
  const [painted,setPainted]=useState(false);
  const {time,ready,onReady,resting}=useTransport(root,live || painted,live);
  const [restored,setRestored]=useState<JSONContent>();
  // The editor (and KaTeX) loads after the page, once near or idle; until
  // then the resting HTML stands in. A restored draft needs it at once.
  const [wanted,setWanted]=useState(false);
  useEffect(()=>soon(root.current!,()=>setWanted(true)),[]);
  const lamp=useRef<Window|null>(null);
  const save=useCallback((doc:JSONContent)=>{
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

  useEffect(()=>{
    function receive(event:MessageEvent) {
      const win=root.current?.querySelector("iframe")?.contentWindow;
      if (!win || event.source!==win) return;
      if (event.data?.lampDrag) {
        // The iframe already owns the pointer and ignores any queued clock
        // messages once the visitor has grabbed the range input.
        setLive(true);
      } else if (event.data?.lampReady) {
        lamp.current=win;
        win.postMessage({lampPosition:1},"*");
        setPainted(true);
      }
    }
    window.addEventListener("message",receive);
    return ()=>window.removeEventListener("message",receive);
  },[]);
  useEffect(()=>{
    lamp.current?.postMessage({lampPosition:positionAt(time),offer:live || time>=editLength},"*");
  },[time,live]);

  return <div ref={root} className={styles.player} id="lamp-player" data-id="lamp" data-time={time}
    data-live={live} data-resting={resting} data-ready={ready}>
    <div className={styles.card}>
      <div className={styles.sheet}>
        {/* Keep the model under the sandbox when Chrome culls an offscreen iframe. */}
        <div data-rest aria-hidden={!resting} hidden={!resting && live}>{children}</div>
        {(wanted || live) && <WritingPage key={restored?"restored":"original"} doc={page} live={live} ready={onReady}
          interactive={live || !resting} restored={restored} save={save}/>}
      </div>
    </div>
    {!live && <Reink time={time}/>}
    {!live && <button className={styles.try} disabled={!ready} onClick={()=>setLive(true)}>try it</button>}
  </div>;
}
