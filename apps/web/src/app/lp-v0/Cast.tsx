"use client";

import { useEffect, useRef } from "react";
import { useGaze } from "./gaze";
import { Character } from "./Character";
import { motionAllowed } from "./motion";
import styles from "./hero.module.css";

// Where each droplet lands beside Ink, and how high it goes, in Ink's own widths.
const splash = [[-.95, .5], [-.6, .85], [.55, .75], [.9, .45]];

/** Ink, sitting on the top edge of the demo film. It perks up under the pointer and jumps when pressed. */
export function Cast() {
  const root = useRef<HTMLDivElement>(null);
  const leaps = useRef(0);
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

  /** Move Ink's body, starting from wherever the last movement has got to. */
  function move(easing: string, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const body = root.current!.querySelector("svg")!;
    const from = getComputedStyle(body).transform;
    for (const old of body.getAnimations()) old.cancel();
    body.animate([{ transform: from, easing }, ...frames], options);
  }
  function perk() {
    const body = root.current!.querySelector("svg")!;
    if (!motionAllowed() || body.getAnimations().length) return;
    move("ease-out", [
      { transform: "scale(1.07,.92)", offset: .22, easing: "ease-out" },
      { transform: "translateY(-11%) scale(.96,1.06) rotate(-3deg)", offset: .5, easing: "ease-in" },
      { transform: "scale(1.05,.95)", offset: .78, easing: "ease-out" },
      { transform: "none" },
    ], { duration: 460 });
  }
  function squash() {
    if (motionAllowed()) move("ease-out", [{ transform: "scale(1.16,.78)" }], { duration: 110, fill: "forwards" });
  }
  function settle() {
    if (motionAllowed()) move("cubic-bezier(.3,1.5,.5,1)", [{ transform: "none" }], { duration: 260 });
  }
  function leap() {
    if (!motionAllowed()) return;
    const lean = leaps.current++ % 2 ? -9 : 9, duration = 680, landing = .74;
    move("cubic-bezier(.15,.7,.4,1)", [
      { transform: `translateY(-52%) scale(.9,1.13) rotate(${lean}deg)`, offset: .36, easing: "cubic-bezier(.5,0,.8,.5)" },
      { transform: "scale(1.2,.76)", offset: landing, easing: "ease-out" },
      { transform: "translateY(-5%) scale(.95,1.07)", offset: .88, easing: "ease-in-out" },
      { transform: "none" },
    ], { duration });
    const { width } = root.current!.getBoundingClientRect();
    root.current!.querySelectorAll("i").forEach((drop, i) => {
      const [x, up] = splash[i];
      for (const old of drop.getAnimations()) old.cancel();
      drop.animate([
        { transform: "scale(.5)", opacity: 1, easing: "cubic-bezier(.2,.7,.5,1)" },
        { transform: `translate(${x * width * .7}px,${-up * width * .6}px)`, opacity: 1, offset: .45, easing: "cubic-bezier(.5,0,.8,.5)" },
        { transform: `translate(${x * width}px,${width * .12}px) scale(.55)`, opacity: 0 },
      ], { duration: 440 + 40 * i, delay: duration * landing * .96 });
    });
  }

  return <div ref={root} className={styles.cast} aria-hidden="true"
    onPointerEnter={event => { if (event.pointerType === "mouse") perk(); }}
    onPointerDown={event => { if (!event.button) squash(); }}
    onPointerCancel={settle} onPointerLeave={event => { if (event.buttons) settle(); }}
    onClick={leap}>
    <Character hero />
    {splash.map((_, i) => <i key={i} />)}
  </div>;
}
