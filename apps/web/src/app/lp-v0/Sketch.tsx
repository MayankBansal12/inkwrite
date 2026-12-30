"use client";

import { useRef } from "react";
import { MousePointer2, Pencil, Redo2, Type, Undo2 } from "lucide-react";
import { typing, useDemo } from "./arrival";
import { Playback } from "./Playback";
import styles from "./sketch.module.css";
import scene from "./scene.module.css";

const lead = "What makes a paper plane turn?";
const answer = "Bend one wing up just a little.";
// Path, drawing time and ink. The pencil follows the same curves as the strokes.
const strokes = [
  ["M290 68 Q384 51 517 18 L397 153 374 102 289 68", 680, "#23265f"],
  ["M373 101 Q454 49 516 19 L351 94", 380, "#23265f"],
  ["M352 93 L342 134 395 150 M343 134 Q366 120 377 112", 270, "#23265f"],
  ["M24 126 C106 48 166 45 178 98 C188 155 79 154 123 88 Q157 39 269 86", 960, "#535ab0"],
  ["M253 69 L272 86 249 91", 160, "#535ab0"],
  ["M288 70 L305 48 334 60", 180, "#e26934"],
  ["M272 55 Q273 34 302 22 M289 20 L304 21 300 34", 240, "#e26934"],
] as const;
const start = 1660;
let end = start;
const paths = strokes.map(([d, ms, color]) => {
  const from = end;
  end += ms + 64;
  return { d, ms, color, from };
});
const cues = [
  ...typing(lead.slice(17), 120, 42), ...typing("/draw", 820, 90), 1490,
  ...Array.from({length: Math.ceil((end-start)/12)}, (_, i) => start + i*12),
  end + 290, ...typing(answer, end + 580, 52), end + 4600,
];

export function Sketch() {
  const root = useRef<HTMLDivElement>(null);
  const demo = useDemo(root, cues, end + 5100);
  const time = demo.time ?? end + 3200;
  const drawing = time >= 1490 && time < end + 290;
  const command = time >= 820 && time < 1490;
  const caret = <i className={styles.caret}/>;
  return <div ref={root} data-illustration="" data-step={drawing || command ? "draw" : time < 820 ? "words" : "back"} id="sketch-player" className={scene.scene} suppressHydrationWarning>
    <div className={styles.paper} data-reset={time >= end + 4600} aria-hidden="true">
      <div>{lead.slice(0, Math.max(17, 18 + Math.floor((time-120)/42)))}{time < 820 && caret}</div>
      <div className={styles.block} data-drawing={drawing}>
        {command && <div className={styles.command}>
          {"/draw".slice(0, 1 + Math.floor((time-820)/90))}{caret}
          <span><Pencil size={16}/> Drawing</span>
        </div>}
        <div className={styles.tools}>
          <MousePointer2 size={16}/><b><Pencil size={16}/></b><Type size={16}/><Undo2 size={16}/><Redo2 size={16}/>
        </div>
        <svg aria-hidden="true" viewBox="0 0 548 178" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* A light pencil guide keeps the subject visible while the pen
              is still writing the question or crossing the page. */}
          {time < end && <g stroke="#465590" opacity=".25" strokeWidth="2" strokeDasharray="6 5">
            {paths.map(({d, from, ms}) => time < from + ms && <path key={d} d={d}/>)}
          </g>}
          {paths.map(({d, ms, color, from}) => {
            const fraction = Math.min(1, (time-from)/ms);
            return fraction < 0 ? null : <g key={d}>
              <path d={d} stroke={color} strokeWidth="3.2" pathLength="1" strokeDasharray="1" strokeDashoffset={1-fraction}/>
              {fraction < 1 && <g style={{offsetPath:`path("${d}")`,offsetDistance:`${100*fraction}%`,offsetRotate:"0deg",offsetAnchor:"0 0"}}>
                <path d="M0 0L5 -15 39 -49Q43 -53 47 -49L53 -43Q56 -40 53 -37L17 -3Z" stroke="#23265f" strokeWidth="2" fill="#ffbd34"/>
                <path d="M0 0L5 -15 17 -3Z" fill="#fff2cc" stroke="#23265f" strokeWidth="2"/>
                <path d="M0 0L2 -7 8 -1ZM34 -44L42 -51 55 -39 47 -31Z" fill="#23265f"/>
              </g>}
            </g>;
          })}
        </svg>
      </div>
      <div>{answer.slice(0, Math.max(0, 1 + Math.floor((time-end-580)/52)))}{time >= end + 290 && caret}</div>
    </div>
    <span className={scene.spoken}>{lead} A sketch of a paper plane turning. {answer}</span>
    <Playback demo={demo} name="sketch" />
  </div>;
}
