"use client";

import { useEffect, useRef } from "react";
import { useGaze } from "./gaze";
import { Wordmark } from "./Wordmark";
import { motionAllowed } from "./motion";

export function Cast() {
  const root = useRef<HTMLHeadingElement>(null);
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

  return <h1 ref={root} id="name"><Wordmark hero /></h1>;
}
