"use client";

import { useEffect, useRef } from "react";
import { Demo } from "./Demo";
import { Cast } from "./Cast";
import { Arrow, markBox, Wordmark } from "./Wordmark";
import { wet } from "./wet";
import { edition } from "./daylight";
import { motionAllowed } from "./motion";
import styles from "./hero.module.css";

function Plane() {
  const plane = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const page = document.getElementById("top");
    if (!page) return;
    let timer: number;
    const sync = () => {
      window.clearTimeout(timer);
      page.dataset.look = edition();
      const now = new Date();
      timer = window.setTimeout(sync, 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pageshow", sync);
    window.addEventListener("popstate", sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  function fly() {
    const page = document.getElementById("top");
    if (!page) return;
    const url = new URL(location.href);
    const next = edition() === "press" ? "dusk" : "press";
    url.searchParams.set("look", next);
    window.history.replaceState(null, "", url);
    const change = () => { page.dataset.look = edition(); };
    if (!motionAllowed()) return change();
    const button = plane.current;
    const paper = button?.querySelector("svg");
    if (!button || !paper) return change();
    for (const flight of paper.getAnimations()) flight.cancel();
    paper.animate([
      { transform: "none" },
      { transform: "translate(-8%, 6%) rotate(-7deg)", offset: .16 },
      { transform: "translate(86%, -72%) rotate(-11deg)", opacity: 0, offset: .46 },
      { transform: "translate(-85%, 64%) rotate(9deg)", opacity: 0, offset: .47 },
      { transform: "none", opacity: 1 },
    ], { duration: 670, easing: "ease-in-out" });
    if (!document.startViewTransition) return change();
    const box = button.getBoundingClientRect();
    const at = `${box.x + box.width / 2}px ${box.y + box.height / 2}px`;
    const transition = document.startViewTransition(change);
    transition.ready.then(() => {
      // Keep the old page visible outside the expanding circle.
      document.documentElement.animate(
        { opacity: [1, 1], mixBlendMode: ["normal", "normal"] },
        { duration: 560, pseudoElement: "::view-transition-old(root)" },
      );
      document.documentElement.animate(
        { opacity: [1, 1], mixBlendMode: ["normal", "normal"], clipPath: [`circle(0 at ${at})`, `circle(150vmax at ${at})`] },
        { duration: 560, easing: "cubic-bezier(.3,.05,.2,1)", pseudoElement: "::view-transition-new(root)" },
      );
    }, () => { /* Another click can supersede the transition. */ });
  }

  return (
    <button ref={plane} type="button" className={styles.plane} onClick={fly}>
    <span><svg viewBox="0 0 105 66" aria-hidden="true">
      <path fill="#f9ebd7" d="m2 22 101-20-45 61-17-24Z"/>
      <path fill="#b0a9bd" d="m41 39-4 18 66-55Z"/>
      <path fill="#897f9d" d="m37 57 24-10L103 2Z"/>
      <path fill="#fffdf0" d="M2 22 103 2 29 34Z"/>
      <path fill="#fff9e5" d="m48 42 55-40-45 61Z"/>
      <path fill="#e3d7cd" d="m48 42 55-40-63 50Z"/>
      <path fill="none" d="M4 22 102 2 59 62M49 42 101 3" stroke="#fffef4" strokeWidth="1.6"/>
    </svg>
    </span>
    <span className={styles.mode}>
      Switch to{" "}
      <span className={styles.night}>night mode</span>
      <span className={styles.day}>day mode</span>
    </span>
    </button>
  );
}

export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="name">
      <Plane />
      <div className={styles.intro}>
      {/* The same letters, solid, lie over the lettering and fade as the ink dries (hero.module.css). */}
      <h1 id="name"><Wordmark /><svg className={styles.wet} viewBox={markBox} aria-hidden="true"><path d={wet} /></svg></h1>
      <p>an editor for explaining your ideas <br/>and expressing your thoughts</p>
      <a className={styles.start} href="/playground?start=blank">
        start writing <span><Arrow /></span>
      </a>
      </div>
      <div className={styles.film}>
        <Cast />
        <Demo />
      </div>
    </section>
  );
}
