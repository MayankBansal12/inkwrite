import { Pause, Play } from "lucide-react";
import type { useDemo } from "./arrival";
import styles from "./scene.module.css";

export function Playback({ demo, name, onResume }: {
  demo: ReturnType<typeof useDemo>;
  name: string;
  onResume?: () => void;
}) {
  const playing = demo.state === "playing";
  return <button type="button" data-transport="" className={styles.transport} onClick={() => {
    if (demo.state === "manual") onResume?.();
    demo.toggle();
  }} aria-label={`${playing ? "Pause" : "Play"} ${name} demo`}>
    {playing ? <Pause size={13} fill="currentColor"/> : <Play size={13} fill="currentColor"/>}
    {playing ? "pause" : "play"}
  </button>;
}
