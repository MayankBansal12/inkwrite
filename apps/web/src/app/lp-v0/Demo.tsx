"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CodeXml, Maximize, Minimize, Pause, Pencil, Play, Sigma, Type } from "lucide-react";
import { chapters } from "./cues";
import { films, startFilm } from "./film";
import styles from "./demo.module.css";

const icons = {write:Type, sketch:Pencil, maths:Sigma, diagram:CodeXml};
const phone = "(max-width: 650px)";
const clock = (time: number) => Math.floor(time / 60) + ":" + String(Math.floor(time % 60)).padStart(2, "0");

export function Demo() {
  const control = useRef<HTMLButtonElement>(null);
  const frame = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);
  const intent = useRef<"auto" | "play" | "pause">("auto");

  function play() {
    const player = video.current!;
    if (player.error) player.load();
    setFailed(false);
    startFilm(player, films, matchMedia(phone).matches).catch(error => {
      if (error.name === "AbortError") return;
      intent.current = "pause";
      setPlaying(false);
    });
  }

  useEffect(() => {
    const player = video.current!;
    const size = matchMedia(phone);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
    // pen.ts may have already started this very element.
    player.dataset.live = "true";
    if (document.activeElement === player) control.current?.focus({ preventScroll: true });
    player.controls = false;
    if (player.hasAttribute("src")) {
      intent.current = player.paused ? "pause" : "play";
      setPlaying(!player.paused);
      setStarted(player.readyState >= 2);
      setElapsed(player.currentTime);
      if (Number.isFinite(player.duration)) setDuration(player.duration);
    }
    setReady(true);

    let visible = false;
    const sync = () => {
      const automatic = intent.current === "auto" && document.readyState === "complete"
        && !reduce.matches && !connection?.saveData;
      if (visible && !document.hidden && (automatic || intent.current === "play")) {
        if (player.paused) play();
      } else player.pause();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(player);
    const resize = () => {
      if (!player.paused) play();
    };
    const fullscreen = () => setExpanded(document.fullscreenElement === frame.current);
    window.addEventListener("load", sync);
    document.addEventListener("visibilitychange", sync);
    document.addEventListener("fullscreenchange", fullscreen);
    reduce.addEventListener("change", sync);
    connection?.addEventListener?.("change", sync);
    size.addEventListener("change", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("load", sync);
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("fullscreenchange", fullscreen);
      reduce.removeEventListener("change", sync);
      connection?.removeEventListener?.("change", sync);
      size.removeEventListener("change", resize);
    };
  }, []);

  function toggle() {
    const player = video.current!;
    if (player.paused) {
      intent.current = "play";
      play();
    } else {
      intent.current = "pause";
      player.pause();
    }
  }
  function seek(at: number, resume = false) {
    const player = video.current!;
    if (player.paused && (resume || !player.hasAttribute("src"))) {
      intent.current = "play";
      play();
    }
    player.currentTime = at;
    setElapsed(at);
  }
  function enlarge() {
    if (expanded) void document.exitFullscreen();
    else if (document.fullscreenEnabled) void frame.current!.requestFullscreen().catch(() => {});
    else {
      const player = video.current! as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
      if (!player.hasAttribute("src")) toggle();
      player.webkitEnterFullscreen?.();
    }
  }

  // Until the first play there is no media request, so use an estimated range.
  const length = duration || 20;
  const current = chapters.findLast(c => c.at <= elapsed);
  const label = playing ? "Pause demo" : "Play demo";
  return <figure ref={frame} className={styles.sheet} aria-label="inkwrite demo" data-ready={ready}>
    <figcaption className={styles.bar}>
      <button type="button" ref={control} className={styles.toggle} aria-label={label} onClick={toggle}>
        {playing ? <Pause size={16} fill="currentColor"/> : <Play size={16} fill="currentColor"/>}
      </button>
      <span>{started ? current?.caption ?? "Can one sound cancel another?" : "inkwrite in 20 seconds"}</span>
      <time>{duration > 0 && `${clock(elapsed)} / ${clock(duration)}`}</time>
      <button type="button" aria-label={expanded ? "Exit fullscreen" : "Full screen"} onClick={enlarge}>
        {expanded ? <Minimize size={18}/> : <Maximize size={18}/>}
      </button>
      <input type="range" aria-label="Seek demo" min={0} max={length} step={0.1} value={elapsed}
        aria-valuetext={clock(elapsed) + " of " + clock(length)}
        style={{ "--progress": elapsed / length * 100 + "%" } as CSSProperties}
        onChange={event => seek(event.currentTarget.valueAsNumber)}/>
    </figcaption>
    <div className={styles.screen}>
      <picture>
        <source media={phone} srcSet={films.posterPhone}/>
        <img src={films.poster} alt="" fetchPriority="low" decoding="async"/>
      </picture>
      <video ref={video} aria-label="Writing in inkwrite" muted playsInline loop preload="none"
        suppressHydrationWarning data-started={started} onClick={toggle}
        onPlaying={() => {
          if (frame.current?.querySelector("a:focus")) control.current?.focus({ preventScroll: true });
          setPlaying(true);
          setStarted(true);
        }}
        onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)}
        onTimeUpdate={event => setElapsed(event.currentTarget.currentTime)}
        onDurationChange={event => {
          if (Number.isFinite(event.currentTarget.duration)) setDuration(event.currentTarget.duration);
        }}
        onError={() => { setFailed(true); setPlaying(false); setStarted(false); }}/>
      {(!started || failed) && (["wide", "phone"] as const).map(size =>
        <a key={size} href={films[size]} data-film={size} onClick={event => {
          if (failed || event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
          event.preventDefault();
          toggle();
        }}>
          <span>{playing ? <Pause size={17}/> : <Play fill="currentColor" size={17}/>}{failed ? "open video" : playing ? "loading…" : "play demo"}</span>
        </a>)}
    </div>
    <div role="group" aria-label="Jump to a chapter" className={styles.chapters}>
      {chapters.map(c => {
        const Icon = icons[c.label];
        return <button key={c.label} type="button" disabled={!ready} aria-current={current === c ? "true" : undefined}
          onClick={() => seek(c.at, true)}><Icon aria-hidden size={17}/>{c.label}</button>;
      })}
    </div>
  </figure>;
}
