"use client";

import { useEffect } from "react";
import { followScroll } from "./navigation";
import { containMenus } from "./menu";
import { Ink } from "@/components/Ink";
import { Wordmark, Arrow } from "./Wordmark";
import styles from "./header.module.css";

export function Header() {
  useEffect(followScroll, []);
  useEffect(containMenus,[]);
  // Browsers also match :focus-visible after a mouse click in editable text.
  useEffect(()=>{
    const page=document.getElementById("top");
    if (!page) return;
    const keyboard=(e:KeyboardEvent)=>{if(e.key==="Tab")page.dataset.keyboard="true";};
    const pointer=()=>{delete page.dataset.keyboard;};
    document.addEventListener("keydown",keyboard,true);
    document.addEventListener("pointerdown",pointer,true);
    return ()=>{
      document.removeEventListener("keydown",keyboard,true);
      document.removeEventListener("pointerdown",pointer,true);
    };
  },[]);
  return (
    <header className={styles.header} data-shown="false" inert suppressHydrationWarning>
      <a href="#top" aria-label="inkwrite home"><Ink size={24}/><Wordmark solid/></a>
      <nav aria-label="About inkwrite">
        <a href="#pricing">pricing</a>
        <a href="#faq">questions</a>
      </nav>
      <a className={styles.start} href="/playground?start=blank">start writing <span><Arrow/></span></a>
    </header>
  );
}
