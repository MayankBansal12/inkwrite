"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { ambientAllowed, wakeWhileVisible } from "./motion";
import styles from "./ambient.module.css";

export type Band = "late" | "pool" | "evening" | "note" | "turn";

// [left %, top %, rise px, seconds, delay s, size px, opacity]
type Mote = [number, number, number, number, number, number, number];
const motes: Partial<Record<Band, { wide: Mote[]; phone: Mote[] }>> = {
  pool: {
    wide: [[10, 70, 120, 14, 0, 2, .3], [15.5, 82, 90, 17, 3.5, 1, .26], [19, 62, 140, 12, 6, 1.5, .22], [13, 56, 100, 16, 9, 1, .3],
      [82, 74, 130, 15, 1.5, 2, .26], [86.5, 64, 100, 13, 5, 1, .3], [90, 84, 110, 18, 8, 1.5, .22], [84, 52, 90, 16, 11, 1, .28]],
    phone: [[2.6, 58, 90, 15, 0, 1.5, .28], [3.8, 80, 70, 17, 5, 1, .24], [96.2, 66, 100, 14, 2.5, 1.5, .3], [97, 86, 80, 16, 8, 1, .22], [95.6, 48, 70, 13, 11, 1, .26], [2.8, 40, 60, 18, 13, 1, .22]],
  },
  note: {
    wide: [[76, 64, 110, 15, 0, 1.5, .3], [80.5, 78, 90, 17, 4, 1, .24], [84, 54, 130, 13, 7, 2, .22], [78, 44, 80, 16, 10, 1, .28],
      [88, 70, 100, 14, 2, 1, .26], [24, 72, 90, 18, 6, 1, .2]],
    phone: [[95.5, 62, 90, 15, 0, 1.5, .28], [97, 80, 70, 17, 6, 1, .22], [96, 44, 80, 14, 3, 1, .26], [3, 70, 80, 16, 9, 1, .2], [2.6, 52, 60, 18, 12, 1, .22], [96.8, 30, 60, 13, 14, 1, .2]],
  },
  turn: {
    wide: [[12, 72, 120, 15, 0, 2, .26], [17, 58, 100, 13, 4, 1, .3], [20.5, 82, 90, 17, 7.5, 1, .22], [80, 66, 130, 14, 2, 1.5, .28],
      [85, 80, 90, 16, 5.5, 1, .24], [88.5, 54, 110, 18, 9, 1.5, .22], [15, 46, 80, 16, 11, 1, .24]],
    phone: [[2.8, 64, 90, 15, 0, 1.5, .26], [3.6, 82, 70, 17, 6, 1, .22], [96.4, 70, 100, 14, 2.5, 1.5, .28], [97, 50, 70, 16, 9, 1, .24], [96, 88, 60, 13, 12, 1, .22], [2.6, 46, 60, 18, 14, 1, .2]],
  },
};

function Size({ band, size }: { band: Band; size: "wide" | "phone" }) {
  return <div className={styles[size]}>
    {motes[band]?.[size].map(([x, y, rise, seconds, delay, px, alpha], i) =>
      <b key={i} className={styles.mote} style={{
        left: `${x}%`, top: `${y}%`, width: px, height: px,
        "--rise": `${-rise}px`, "--mote": `${seconds}s`, "--delay": `${delay}s`, "--alpha": alpha,
      } as CSSProperties} />)}
  </div>;
}

export function Ambient({ band }: { band: Band }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current!;
    if (ambientAllowed()) node.dataset.grain = "";
    return wakeWhileVisible(node);
  }, []);

  return (
    <div ref={root} className={styles.ambient} data-ambient={band} data-motion="ambient" aria-hidden="true">
      {band !== "note" && <div className={styles.shadow}>
        <i className={styles.far} />
        <i className={styles.near} />
      </div>}
      <Size band={band} size="wide" />
      <Size band={band} size="phone" />
      <i className={styles.grain} />
    </div>
  );
}
