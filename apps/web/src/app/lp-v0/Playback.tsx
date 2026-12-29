import { Pause, Play } from "lucide-react";
import type { useDemo } from "./arrival";
import styles from "./scene.module.css";

export function Playback({ demo, name }: { demo: ReturnType<typeof useDemo>; name: string }) {
  if (demo.state === "manual") return null;
  const playing = demo.state === "playing";
  const label = demo.state === "waiting" ? (name === "Rewind" ? "watch the restore" : "watch both edits")
    : demo.state === "done" ? "replay" : playing ? "pause" : "play";
  return <button type="button" data-transport="" data-wait={demo.state === "waiting"} className={styles.transport} onClick={demo.toggle}
    aria-label={demo.state === "waiting" ? label : `${playing ? "Pause" : "Play"} ${name} demo`}>
    {playing ? <Pause size={13} fill="currentColor"/> : <Play size={13} fill="currentColor"/>}
    {label}
  </button>;
}
