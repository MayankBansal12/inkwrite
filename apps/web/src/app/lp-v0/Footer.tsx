"use client";

import { useEffect, useRef } from "react";
import { Character } from "./Character";
import { Arrow, Wordmark, Lettering, markBox } from "./Wordmark";
import { useGaze } from "./gaze";
import { motionAllowed, wakeWhileVisible } from "./motion";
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

function Mark() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current!;
    if (!motionAllowed()) return;
    let last = -Infinity;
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
    <svg className={styles.plate} viewBox={markBox} aria-hidden="true">
      <defs>
        <pattern id={"halftone-" + tone} width="1.5" height="1.5" patternUnits="userSpaceOnUse" patternTransform="rotate(15)">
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

function PaperBoat() {
  const boat = useRef<HTMLDivElement>(null);
  useGaze(boat);
  useEffect(() => wakeWhileVisible(boat.current!), []);
  return <div className={styles.boat} ref={boat} aria-hidden="true">
    <svg viewBox="0 0 144 104">
      <path fill="#a39ab4" d="M1 62 72 48 143 54 80 93Z"/>
      <path fill="#e7d5bf" d="M51 78 93 25 115 73Z"/>
      <path fill="#fff8e3" d="M93 25 115 73 83 80Z"/>
    </svg>
    <Character/>
    <svg viewBox="0 0 144 104">
      <path fill="#fff9e8" d="m1 62 69 18 73-26-36 47H36Z"/>
      <path fill="#ddcbbb" d="m1 62 69 18 37 21H36Z"/>
      <path fill="#b1a1aa" d="M70 80 36 101l45-15Z"/>
      <path fill="#f8e8cd" d="M36 101 143 54 70 80Z"/>
      <path fill="none" stroke="#fffefa" strokeWidth="1.6" d="M2 62 70 80 142 54M38 100l99-43"/>
    </svg>
  </div>;
}

export function Footer(){
  // The landing script may mark data-near and data-painted before this island hydrates.
  return <footer id="footer" className={styles.footer} suppressHydrationWarning>
    <Mark/>
    <p>write something you&apos;d want to read again.</p>
    <a href={process.env.NEXT_PUBLIC_CLOUD_ENABLED === "true" ? "/docs" : "/playground"}>
      start writing <span><Arrow/></span>
    </a>
    <PaperBoat/>
    <small>© 2026 inkwrite <span>free for individuals · assistant included</span></small>
  </footer>;
}
