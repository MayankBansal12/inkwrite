"use client";

import { useEffect, useState } from "react";
import { containMenus } from "./menu";
import { Ink } from "@/components/Ink";
import { Wordmark, Arrow } from "./Wordmark";
import styles from "./header.module.css";

export function Header() {
  const [shown,setShown]=useState(false);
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
  useEffect(()=>{
    const hero=document.querySelector("section[aria-labelledby=name]");
    const turn=document.getElementById("your-turn");
    if (!hero || !turn) return;
    const update=()=>{
      setShown(hero.getBoundingClientRect().bottom <= 70 && turn.getBoundingClientRect().top > 90);
    }
    update();
    window.addEventListener("scroll",update,{passive:true});
    window.addEventListener("resize",update);
    return ()=>{
      window.removeEventListener("scroll",update);
      window.removeEventListener("resize",update);
    };
  },[]);
  return (
    <header className={styles.header} data-shown={shown} inert={!shown}>
      <a href="#top" aria-label="inkwrite home"><Ink size={24}/><Wordmark solid/></a>
      <nav aria-label="About inkwrite">
        <a href="#your-turn">try it</a>
        <a href="#pricing">pricing</a>
        <a href="#faq">faq</a>
      </nav>
      <a className={styles.start} href="/playground?start=blank">start writing <span><Arrow/></span></a>
    </header>
  );
}
