"use client";

import { useEffect, useRef } from "react";
import { Wordmark, Lettering, markBox } from "./Wordmark";
import { motionAllowed } from "./motion";
import styles from "./footer.module.css";

// Print misregistration: a marigold and a cool plate start 3–4 px out of
// register and snap in over three frames at 12 fps, with one frame where a
// horizontal slice of the key plate slips. Hover replays it, at most every 2 s.
const step = { easing: "steps(1, end)" };
function misprint(root: HTMLElement) {
  const [warm, cool, rest, slice, key] = Array.from(root.children) as HTMLElement[];
  const plate = (dx: number, dy: number) => [
    { transform: `translate(${dx}px, ${dy}px)`, opacity: 1, ...step },
    { transform: `translate(${dx * .6}px, ${dy * .6}px)`, opacity: 1, ...step },
    { transform: `translate(${dx * .25}px, 0px)`, opacity: 1, ...step },
    { transform: "none", opacity: 0 },
  ];
  const timing = { duration: 250 };
  warm.animate(plate(-3.5, 1), timing);
  cool.animate(plate(3.5, -1), timing);
  // Frame 2 only: the key drops out, its two halves stand in, one slipped.
  const frame2 = [{ opacity: 0, ...step }, { opacity: 1, ...step }, { opacity: 0, ...step }, { opacity: 0 }];
  rest.animate(frame2, timing);
  slice.animate([{ opacity: 0, transform: "none", ...step }, { opacity: 1, transform: "translateX(5px)", ...step }, { opacity: 0, transform: "none", ...step }, { opacity: 0 }], timing);
  key.animate([{ opacity: 1, ...step }, { opacity: 0, ...step }, { opacity: 1, ...step }, { opacity: 1 }], timing);
}

export function Mark() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    if (!node || !motionAllowed()) return;
    let last = Number.NEGATIVE_INFINITY;
    const play = () => {
      const now = performance.now();
      if (now - last < 2000) return;
      last = now;
      misprint(node);
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      play();
    }, { threshold: .6 });
    observer.observe(node);
    const hover = (e: PointerEvent) => { if (e.pointerType === "mouse") play(); };
    node.addEventListener("pointerenter", hover);
    return () => { observer.disconnect(); node.removeEventListener("pointerenter", hover); };
  }, []);
  const plate = (tone: "warm" | "cool") =>
    <svg viewBox={markBox} aria-hidden="true">
      <defs>
        <pattern id={`halftone-${tone}`} width="1.5" height="1.5" patternUnits="userSpaceOnUse" patternTransform="rotate(15)">
          <rect width="1.5" height="1.5" fill={tone === "warm" ? "#f2a71b" : "#62b6ec"} />
          <circle cx=".75" cy=".75" r=".42" fill={tone === "warm" ? "#ffd77a" : "#a9dcff"} />
        </pattern>
      </defs>
      <Lettering fill={`url(#halftone-${tone})`} />
    </svg>;
  const part = (className: string | undefined) =>
    <svg className={className} viewBox={markBox} aria-hidden="true">
      <Lettering />
    </svg>;
  return <div ref={root} className={styles.mark} data-motion="response">
    {plate("warm")}
    {plate("cool")}
    {part(styles.rest)}
    {part(styles.slice)}
    <Wordmark />
  </div>;
}

// On the way out, the plane makes one loop over the printed horizon.
// A new pass can be launched with a tap, or by focusing the final CTA.
const route = "M-85 153 C115 142 264 48 438 56 C625 69 553 200 456 135 C346 60 641 9 816 70 S1070 171 1300 22";

export function Flight() {
  const flight = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const node = flight.current;
    const action = node?.parentElement?.querySelector("a");
    if (!node || !action) return;
    const plane = node.querySelector("g");
    const trail = node.querySelector("path");
    function fly() {
      if (!motionAllowed() || !plane || !trail || plane.getAnimations().length) return;
      const timing = { duration:4200, easing:"cubic-bezier(.38,.12,.35,.94)" };
      plane.animate([{offsetDistance:"0%"},{offsetDistance:"100%"}],timing);
      trail.animate([{strokeDashoffset:1,opacity:.52},{strokeDashoffset:0,opacity:0}],timing);
    }
    const observer = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      observer.disconnect();
      fly();
    }, {threshold:.4});
    observer.observe(node);
    action.addEventListener("pointerenter",fly);
    action.addEventListener("focus",fly);
    node.addEventListener("pointerdown",fly);
    return () => {
      observer.disconnect();
      action.removeEventListener("pointerenter",fly);
      action.removeEventListener("focus",fly);
      node.removeEventListener("pointerdown",fly);
    };
  },[]);
  return <svg ref={flight} className={styles.flight} aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1200 185">
    <path d={route} stroke="currentColor" strokeDasharray="1" strokeDashoffset="1" strokeWidth="2" pathLength="1" fill="none"/>
    <g style={{offsetPath:`path("${route}")`,offsetAnchor:"0 0"}}>
      <path d="M-30 -15L32 0 -28 20 -19 0Z" fill="#fdf9ed" stroke="#494879" strokeWidth="1.5"/>
      <path d="M-19 0L32 0 -26 9Z" fill="#8e8aa2"/>
      <path d="M-30 -15L32 0 -17 -4Z" fill="#fff"/>
    </g>
  </svg>;
}
