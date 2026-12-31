"use client";

import { useEffect, useRef, useState } from "react";
import { ChoiceMenu } from "@/cloud/ChoiceMenu";
import "@/cloud/share.css";
import { Check, Globe, Link2, LockKeyhole, X, choiceIcons } from "./icons";
import { useDemo, typing } from "./arrival";
import { Playback } from "./Playback";
import { Cursor, Portrait } from "./people";
import styles from "./scene.module.css";

// One document, three writers, and the link that let Ram in. The visitor picks
// what the link allows and sees what Ram can then do. Names, roles and hints are
// the product's own (cloud/Share.tsx); nothing here leaves the page.
const roles = [
  { key: "restricted", label: "Restricted" },
  { key: "viewer", label: "Viewer", hint: "Read the document and comments" },
  { key: "commenter", label: "Commenter", hint: "Read, comment and reply" },
  { key: "editor", label: "Editor", hint: "Edit and restore previous versions" },
] as const;
type Role = (typeof roles)[number]["key"];
const activity = {
  editor: "Ram can edit",
  viewer: "Ram is reading",
  commenter: "Ram can comment",
  restricted: "Ram needs access",
};
const place = "the back row";
const line = "Try again at showtime.";

const note = "Under the balcony or in front of it?";
const sentence = `Record from ${place}`;
const cues = [
  ...typing(sentence, 400, 75), ...typing(line, 1100, 70),
  ...typing(place, 2700, 40), 3420, ...typing(note, 4100, 42), 8200,
].sort((a,b) => a-b);

export function Together() {
  const root = useRef<HTMLDivElement>(null);
  const shareButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [sharing, setSharing] = useState<boolean | null>(null);
  useEffect(() => {
    if (sharing === true) closeButton.current?.focus();
    if (sharing === false) shareButton.current?.focus();
  }, [sharing]);
  const [role, setRole] = useState<Role>("editor");
  const [copied, setCopied] = useState<"success" | "error" | null>(null);
  const demo = useDemo(root, cues, 8950);
  const time = demo.state === "manual" ? 6200 : (demo.time ?? 6200);
  const written = sentence.slice(0, Math.max(0, 1 + Math.floor((time-400)/75)));
  const selected = Math.max(0, Math.min(place.length, 1 + Math.floor((time-2700)/40)));
  const typed = Math.max(0, 1 + Math.floor((time-1100)/70));
  const comment = note.slice(0, Math.max(0, 1 + Math.floor((time-4100)/42)));

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2600);
    return () => clearTimeout(timer);
  }, [copied]);

  function allow(next: Role) {
    setRole(next);
    if (matchMedia("(max-width:770px)").matches) {
      setSharing(false);
      requestAnimationFrame(() => root.current?.scrollIntoView({block:"center"}));
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/#together`);
      setCopied("success");
    } catch {
      setCopied("error");
    }
  }

  const restricted = role === "restricted";
  const writes = role === "editor";
  return <div ref={root} id="together-player" suppressHydrationWarning className={`${styles.scene} ${styles.together}`}>
    <div data-reset={time >= 8200}>
      <div className={styles.bar}>
        <b>Sound check</b>
        {!sharing && <button ref={shareButton} type="button" className={styles.outline} onClick={() => setSharing(true)}>Share</button>}
        <span className={styles.faces} role="img" aria-label={restricted ? "You and Parth are here" : "You, Parth and Ram are here"}>
          <span><Portrait who="you"/></span><span><Portrait who="parth"/></span>{!restricted && <span><Portrait who="ram"/></span>}
        </span>
      </div>
      <div className={styles.text}>
        <p>Clap once on stage.</p>
        <p>{selected ? <>Record from <Cursor who="parth">{place.slice(0, selected)}</Cursor>{place.slice(selected)}.</>
            : <>{written}<Cursor who="parth"/>{written === sentence && "."}</>}</p>
        <p>{line.slice(0, typed)}{writes && <Cursor who="ram"/>}&#8203;</p>
        <div className={styles.comment} data-hidden={time < 3420}>
          <q>{place}</q>
          <div><Portrait who="ram"/><b>Ram</b><output>{activity[role]}</output></div>
          <p>{comment || <span>•••</span>}</p>
        </div>
      </div>
    </div>
    {sharing !== false && <div data-open={sharing} className={`${styles.panel} ${styles.share}`}>
      <div className={styles.shareTitle}>
        <h3>Share “Sound check”</h3>
        <button ref={closeButton} type="button" aria-label="Close share panel" onClick={() => setSharing(false)}><X size={18}/></button>
      </div>
      <div className={styles.access}>
        <Portrait who="you" size={32}/>
        <span>Rishi (you)<small>rishi@example.test</small></span>
        <small>Owner</small>
      </div>
      <div className={styles.access}>
        <Portrait who="parth" size={32}/>
        <span>Parth<small>parth@example.test</small></span>
        <small>Editor</small>
      </div>
      <div className={styles.access}>
        <i>{restricted ? <LockKeyhole size={17}/> : <Globe size={17}/>}</i>
        <span>{restricted ? "Link access" : "Anyone with the link"}
          <small>{restricted ? "Only people added above" : "Sign-in required"}</small>
        </span>
        <ChoiceMenu icons={choiceIcons} label="General access" items={roles} value={role} container={root}
          choose={key => allow(key as Role)} />
      </div>
      <button type="button" className={styles.copy} onClick={copy} aria-live="polite">
        {copied === "success" ? <><Check size={16}/>Copied a link to this demo</>
          : copied === "error" ? "Couldn’t copy the link" : <><Link2 size={16}/>Copy demo link</>}
      </button>
    </div>}
    <Playback demo={demo} name="collaboration" onResume={() => {
      setSharing(null);
      setRole("editor");
      setCopied(null);
    }} />
  </div>;
}
