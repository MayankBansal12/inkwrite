"use client";

import { useEffect, useRef } from "react";
import { useGaze } from "./gaze";
import { Character } from "./Character";
import { motionAllowed } from "./motion";
import styles from "./hero.module.css";

/** Ink, sitting on the top edge of the demo film. */
export function Cast() {
  const root = useRef<HTMLDivElement>(null);
  useGaze(root);
  useEffect(() => {
    const eyes = root.current!.querySelector<SVGGElement>("[data-eyes]")!;
    let timer: number;
    function schedule() {
      timer = window.setTimeout(() => {
        if (!document.hidden && motionAllowed() && eyes.getBoundingClientRect().bottom > 0) {
          eyes.animate({ transform: ["scaleY(1)", "scaleY(.08)", "scaleY(1)"] }, 120);
        }
        schedule();
      }, 5000 + Math.random() * 3000);
    }
    schedule();
    return () => clearTimeout(timer);
  }, []);

  return <div ref={root} className={styles.cast} aria-hidden="true"><Character hero /></div>;
}
