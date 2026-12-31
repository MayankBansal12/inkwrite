"use client";

import dynamic from "next/dynamic";
import type { JSONContent } from "@tiptap/react";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Check, History, RotateCcw, X, choiceIcons, rewindIcons } from "./icons";
import { diffLines } from "diff";
import { ChoiceMenu } from "@/cloud/ChoiceMenu";
import { cursorInk } from "@/cloud/Avatar";
import { Rewind as Timeline } from "@/editor/Rewind";
import "@/cloud/cloud.css";
import "@/cloud/versions.css";
import "@/cloud/share.css";
import { useDemo } from "./arrival";
import { Playback } from "./Playback";
import { people, type Person } from "./people";
import styles from "./product.module.css";

const WritingPage = dynamic(() => import("./WritingPage"), { ssr:false });
const noop = () => {};
function soundCheck(...page:string[]):JSONContent {
  return {type:"doc",content:["Sound check",...page].map((text,i) => ({
    type:i ? "paragraph" : "heading",attrs:i ? {} : {level:3},content:[{type:"text",text}],
  }))};
}

// Keep rich blocks in history. Only the preview and line diff need plain text.
function blockText(node:JSONContent):string {
  if (node.type === "hardBreak") return "\n";
  return node.text ?? node.content?.map(blockText).join("") ?? "";
}
function textOf(version:Version) {
  return version.doc.content?.map(blockText).join("\n") ?? "";
}

// The afternoon's saved versions of the document above it. The page follows the
// timeline, as in the product (editor/Rewind.tsx): one stop per saved version,
// and nothing changes until a version is restored.
const opening = "In the empty hall, a clap lingered for 2.4 seconds.";
const detail = "With a full house, it lasted 1.2 seconds.";
type Version = { id?: number; restoredFrom?: string; time: string; who: Person; edits: number; doc: JSONContent };
const afternoon: Version[] = [
  { time: "4:12 pm", who: "you", edits: 5, doc: soundCheck("We tested the hall.") },
  { time: "4:14 pm", who: "you", edits: 14, doc: soundCheck("We clapped once on stage.") },
  { time: "4:20 pm", who: "you", edits: 3, doc: soundCheck("We clapped once on stage.", "The echo lasted 2.4 seconds.") },
  { time: "4:31 pm", who: "parth", edits: 24, doc: soundCheck(opening, detail) },
  { time: "4:33 pm", who: "ram", edits: 6, doc: soundCheck("The echo faded faster with an audience.") },
  { time: "4:36 pm", who: "ram", edits: 15, doc: soundCheck("The audience changed the acoustics.") },
  { time: "4:41 pm", who: "you", edits: 4, doc: soundCheck("The audience changed the acoustics.", "The echo faded faster.") },
];
// Parth's original opening, before the rewrite.
const found = 3;
const cues = [780, 1480, 2650, 3650, 4900];

function restoredVersion({doc, who, time}: Version, id:number): Version {
  const restoredFrom = time === "Just now" ? "an earlier draft" : people[who].name + "’s " + time + " draft";
  return { id, time:"Just now", who:"you", edits:8, doc, restoredFrom };
}

export function Rewind() {
  const root = useRef<HTMLDivElement>(null);
  const demo = useDemo(root, cues, 8200);
  const clock = demo.time ?? 3000;
  const [edited, setVersions] = useState<Version[]>();
  const [picked, setIndex] = useState<number>();
  const [localDraft, setLocalDraft] = useState<JSONContent>();
  const restored = clock >= 4900;
  const versions = edited ?? (restored ? [...afternoon, restoredVersion(afternoon[found],afternoon.length)] : afternoon);
  const last = versions.length - 1;
  const index = picked ?? (clock < 780 || restored ? last : clock < 1480 ? last-1 : clock < 2650 ? last-2 : found);
  const { who, doc } = versions[index];

  const [compare, setCompare] = useState("");
  const [show, setShow] = useState(false);
  const [confirm, setConfirm] = useState<boolean>();
  const [hidden, setClosed] = useState<boolean>();
  const closed = hidden ?? restored;
  const comparing = compare === "" ? index-1 : Number(compare);
  const changed = show && comparing >= 0;
  const newest = [...versions].reverse();
  const moments = newest.map(({time, who, edits}) => ({
    label:time, author:people[who].name, steps:edits,
  }));
  const tint = (person: Person) => ({ "--writer":cursorInk(people[person].avatar) }) as CSSProperties;
  const earlier = versions[Math.max(0,Math.min(index,comparing))];
  const later = versions[Math.max(index,comparing)];
  const matches = JSON.stringify(doc) === JSON.stringify(versions[last].doc);

  // Keep selection inside the version list without scrolling the outer page.
  useLayoutEffect(() => {
    const item = root.current?.querySelector<HTMLElement>("nav [aria-pressed=true]");
    const list = item?.parentElement;
    if (!list || !item) return;
    const center = () => {
      const box = item.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      // Leave the list still if the selected row is already fully visible.
      if (box.top < bounds.top) list.scrollTop += box.top - bounds.top - 10;
      if (box.bottom > bounds.bottom) list.scrollTop += box.bottom - bounds.bottom + 10;
      list.scrollLeft += box.left - bounds.left + (box.width - bounds.width)/2;
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(list);
    observer.observe(item);
    return () => observer.disconnect();
  }, [index,closed]);

  useLayoutEffect(() => {
    if (confirm) root.current?.querySelector("footer")?.scrollIntoView({block:"nearest"});
  }, [confirm]);

  function choose(i:number) {
    setIndex(i);
    setCompare("");
    setShow(false);
    setConfirm(false);
  }
  function restore() {
    setVersions([...versions, restoredVersion(versions[index],versions.length)]);
    choose(versions.length);
    setLocalDraft(undefined);
    setClosed(true);
  }
  function resume() {
    setVersions(undefined);
    setIndex(undefined);
    setCompare("");
    setShow(false);
    setConfirm(undefined);
    setClosed(undefined);
    setLocalDraft(undefined);
  }
  function reopen() {
    // Preserve further edits as a new demo version before reopening history.
    if (localDraft && JSON.stringify(localDraft) !== JSON.stringify(versions[last].doc)) {
      setVersions([...versions,{id:versions.length, time:"Just now", who:"you", edits:1, doc:localDraft}]);
      choose(versions.length);
    }
    setClosed(false);
  }
  const draft = (snapshot:JSONContent) => <article className={styles.draft}>
    {snapshot.content?.map((node,i) => node.type === "heading"
      ? <h3 key={i}>{blockText(node)}</h3>
      : <p key={i}>{blockText(node)}</p>)}
  </article>;
  return <div ref={root} id="rewind-player" suppressHydrationWarning className={styles.frame} data-product-demo="">
    {closed ? <div className={styles.closed} data-guided={!hidden}>
      <div className={styles.returned}>
        {versions[last].restoredFrom && <output><Check size={17}/>Restored {versions[last].restoredFrom}.</output>}
        <button type="button" className="cloud-button" onClick={reopen}><History size={16}/>Version history</button>
      </div>
      {hidden ? <WritingPage doc={localDraft ?? versions[last].doc} focus ready={noop} save={setLocalDraft}/>
        : draft(versions[last].doc)}
    </div> : <section className={`cloud-history ${styles.history}`} aria-label="Version history">
      <header>
        <History size={19}/><h2>Version history</h2>
        <button type="button" aria-label="Close version history" onClick={() => { choose(last); setClosed(true); }}><X size={18}/></button>
      </header>
      <Timeline icons={rewindIcons} moments={moments} index={last-index} choose={i => choose(last-i)} onDrag={() => {}}/>
      <div className="versions-layout">
        <nav aria-label="Saved versions">
          {newest.map(({id,time,who},i) => <button type="button" key={id ?? time} className="cloud-version" aria-pressed={index===last-i}
            style={tint(who)} onClick={() => choose(last-i)}>
            <strong>{time === "Just now" ? time : "Dec 27, "+time}</strong>
            <span><i/>{people[who].name}{who==="you" && " (you)"}{i===0 && <small>Current</small>}</span>
          </button>)}
        </nav>
        <section className="versions-review" aria-label="Version preview">
          <div className="versions-controls">
            <div className="versions-tools">
              <strong>{people[who].name}</strong>
              {/* biome-ignore lint/a11y/noLabelWithoutControl: ChoiceMenu renders the labelled trigger button. */}
              <label>Compare with
                <ChoiceMenu icons={choiceIcons} label="Compare with" container={root} value={compare}
                  choose={key => { setCompare(key); setShow(true); }}
                  items={[{key:"",label:"Previous version"}, ...newest.flatMap((v,i) =>
                    index===last-i || index-1===last-i ? [] : [{
                      key:String(last-i),label:i===0 ? "Current version" : v.time+" · "+people[v.who].name,
                    }])]}/>
              </label>
            </div>
            {comparing>=0 && <div className="versions-legend">
              <button type="button" onClick={() => setShow(!show)}>{show ? "View selected version" : "Show changes"}</button>
              {changed && <span style={tint(later.who)}><i/>{people[later.who].name}</span>}
            </div>}
          </div>
          {changed ? <div className="versions-paper" style={tint(later.who)}>
            {textOf(earlier)===textOf(later) && <p>No text changes.</p>}
            {diffLines(textOf(earlier),textOf(later)).map(({added,removed,value}) =>
              added ? <ins key={value}>{value}</ins> : removed ? <del key={value}>{value}</del> : value)}
          </div> : <div key={index} className="versions-page">{draft(doc)}</div>}
          <footer>
            {(confirm ?? clock===3650) && !matches ? <>
              <span>Replace the document for everyone? The current version stays in history.</span>
              <button type="button" className="cloud-button" onClick={() => setConfirm(false)}>Cancel</button>
              <button type="button" className="cloud-primary" onClick={restore}>Restore for everyone</button>
            </> : <>
              <span>{changed ? <><u>Added</u> · <s>Removed</s> · Oldest to newest</> : "Selected version"}</span>
              {index!==last && matches && <span>Matches the current document</span>}
              {!matches && <button type="button" className="cloud-primary" onClick={() => setConfirm(true)}>
                <RotateCcw size={15}/>Restore this version
              </button>}
            </>}
          </footer>
        </section>
      </div>
    </section>}
    <Playback demo={demo} name="Rewind" onResume={resume}/>
  </div>;
}
