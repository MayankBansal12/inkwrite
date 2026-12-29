"use client";

import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/react";
import { Copy, PencilLine } from "lucide-react";
import { model } from "./model";
import { page } from "./recording";
import { useTransport } from "./transport";
import { soon } from "./soon";
import styles from "./player.module.css";

const WritingPage=memo(dynamic(()=>import("./WritingPage").catch(()=>()=>null),{ssr:false}));
const key="wavmo.v1.hall";

function occupancy(time:number) {
  // Settle halfway so the reader can try either end of the range.
  const t=Math.max(0, Math.min(1,(time-360)/2700));
  return Math.round(25*(1-Math.cos(t*Math.PI)));
}

export function Player({children}:{children:ReactNode}) {
  const root=useRef<HTMLDivElement>(null);
  const [moved,setMoved]=useState(false);
  const [copied,setCopied]=useState("");
  useEffect(()=>{
    if(!copied) return;
    const timer = window.setTimeout(()=>setCopied(""),3000);
    return ()=>window.clearTimeout(timer);
  },[copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(model);
      setCopied("Copied HTML");
    } catch { setCopied("Use Edit HTML to copy"); }
  }
  const [live,setLive]=useState(false);
  const [painted,setPainted]=useState(false);
  const {time,ready,onReady,resting}=useTransport(root,live || painted,live || moved);
  const [restored,setRestored]=useState<JSONContent>();
  // The editor loads after the page, once near or idle; until
  // then the resting HTML stands in. A restored draft needs it at once.
  const [wanted,setWanted]=useState(false);
  useEffect(()=>{
    if(root.current) return soon(root.current,()=>setWanted(true));
  },[]);
  const hall=useRef<Window|null>(null);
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
      if (event.data?.hallDrag) {
        // The iframe already owns the pointer and ignores any queued clock
        // messages once the visitor has grabbed the range input.
        setMoved(true);
      } else if (event.data?.hallReady) {
        hall.current=win;
        setPainted(true);
      }
    }
    window.addEventListener("message",receive);
    return ()=>window.removeEventListener("message",receive);
  },[]);
  useEffect(()=>{
    hall.current?.postMessage({occupancy:occupancy(time)},"*");
  },[time,live,painted]);

  // Entrances may have marked this card before its island hydrates.
  return <div ref={root} suppressHydrationWarning className={styles.player} id="diagram-player" data-id="diagram" data-time={time}
    data-live={live} data-resting={resting} data-ready={ready}>
    <div className={styles.card} onFocusCapture={event=>{
      // The HTML block focuses its source below a tall preview. Reveal
      // the field inside the document, then account for a short viewport.
      const source=event.target.closest(".html-editor");
      const pane=source?.closest(".write-pane");
      if (!source || !pane) return;
      requestAnimationFrame(()=>{
        if (!source.isConnected) return;
        const top=source.getBoundingClientRect().top-pane.getBoundingClientRect().top;
        pane.scrollTop+=Math.max(0,top-Math.max(0,pane.clientHeight-source.clientHeight-18));
        source.scrollIntoView({block:"nearest"});
      });
    }}>
      <div className={styles.sheet}>
        <div data-rest hidden={!resting}>{children}</div>
        {(wanted || live) && <WritingPage key={restored?"restored":"original"} doc={page} live={live} ready={onReady}
          interactive={live || !resting} restored={restored} save={save}/>}
      </div>
    </div>

    {!live && <div className={styles.actions}>
      <button type="button" className={styles.try} onClick={copy}><Copy size={15}/>{copied || "copy HTML"}</button>
      <button type="button" className={styles.try} disabled={!ready} onClick={()=>setLive(true)}><PencilLine size={15}/>edit this page</button>
    </div>}
  </div>;
}
