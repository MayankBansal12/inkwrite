"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Globe, Link2 } from "lucide-react";
import { count, useArrival } from "./arrival";
import { motionAllowed } from "./motion";
import { Cursor, Portrait } from "./people";
import styles from "./scene.module.css";

// One document, three writers, and the link that let Sam in. The visitor picks
// what the link allows and sees what Sam can then do. Names, roles and hints are
// the product's own (cloud/Share.tsx); nothing here leaves the page.
const roles = [
  { key: "viewer", label: "Viewer", hint: "Read the document and comments" },
  { key: "commenter", label: "Commenter", hint: "Read, comment and reply" },
  { key: "editor", label: "Editor", hint: "Edit and restore previous versions" },
] as const;
type Role = (typeof roles)[number]["key"];
const place = "to the left of the laptop";
const line = "Lower it over the notebook.";

export function Together() {
  const root = useRef<HTMLDivElement>(null);
  const [role, setRole] = useState<Role>("editor");
  const [selected, setSelected] = useState(place.length);
  const [typed, setTyped] = useState(line.length);
  const [copied, setCopied] = useState("");
  const typing = useRef<(() => void) | undefined>(undefined);
  const type = (wait: number) => count(line.length, 42, wait, setTyped);
  useArrival(root, {
    prime() { setSelected(0); setTyped(0); },
    play() {
      const stop = [count(place.length, 26, 500, setSelected), type(900)];
      return () => stop.forEach(cancel => cancel());
    },
    finish() { setSelected(place.length); setTyped(line.length); },
  });
  useEffect(() => () => typing.current?.(), []);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(""), 2600);
    return () => clearTimeout(timer);
  }, [copied]);

  function allow(next: Role) {
    typing.current?.();
    setRole(next);
    if (next === "editor" && motionAllowed()) {
      setTyped(0);
      typing.current = type(320);
    } else setTyped(line.length);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + "/#together");
      setCopied("Copied a link to this demo");
    } catch {
      setCopied("Couldn't copy the link");
    }
  }

  const writes = role === "editor";
  return <div ref={root} id="together-player" suppressHydrationWarning className={`${styles.scene} ${styles.split} ${styles.together}`}>
    <div>
      <div className={styles.bar}>
        <b>My desk</b>
        <span className={styles.faces} role="img" aria-label="You, Mira and Sam are here">
          <span><Portrait who="you"/></span><span><Portrait who="mira"/></span><span><Portrait who="sam"/></span>
        </span>
      </div>
      <div className={styles.text}>
        <p>The lamp sits behind the laptop.{!writes && <Cursor who="sam"/>}</p>
        <p>Move it <Cursor who="mira">{place.slice(0, selected)}</Cursor>{place.slice(selected)}.</p>
        {writes && <p>{line.slice(0, typed)}<Cursor who="sam"/>&#8203;</p>}
        {role === "viewer" ? <div className={styles.comment}>
          <div><Portrait who="sam"/><b>Sam is reading</b></div>
          <p>A viewer sees the page and its comments, and can&apos;t change either.</p>
        </div> : <div className={styles.comment}>
          <q>{place}</q>
          <div><Portrait who="sam"/><b>Sam</b></div>
          <p>Does that get rid of the glare?</p>
        </div>}
      </div>
    </div>
    <div className={styles.panel}>
      <h3>Share &quot;My desk&quot;</h3>
      <div className={styles.access}>
        <i><Globe size={17}/></i>
        <span>Anyone with the link<small>Sign-in required</small></span>
      </div>
      <fieldset className={styles.roles} aria-label="What people with the link can do">
        {roles.map(({ key, label, hint }) => <label key={key}>
          <input type="radio" name="link-role" value={key} checked={role === key} onChange={() => allow(key)}/>
          <span>{label}<small>{hint}</small></span>
        </label>)}
      </fieldset>
      <button type="button" className={styles.copy} onClick={copy} aria-live="polite">
        {copied ? <><Check size={16}/>{copied}</> : <><Link2 size={16}/>Copy demo link</>}
      </button>
    </div>
  </div>;
}
