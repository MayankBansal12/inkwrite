import { ChevronLeft, ChevronRight, Rewind as RewindIcon, SkipForward } from "lucide-react";
import { useRef, useState } from "react";
import "./rewind.css";

export type Moment = {
  label: string | number;
  author?: string;
  words?: number;
  added?: number;
  removed?: number;
  steps?: number;
};

const dateOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" } as const;
const shortDate = new Intl.DateTimeFormat(undefined, dateOptions);
const preciseDate = new Intl.DateTimeFormat(undefined, { ...dateOptions, second: "2-digit" });

// Show seconds only where adjacent saves would otherwise read alike.
function dateLabel(moments: Moment[], index: number) {
  const time = moments[index].label;
  if (typeof time === "string") return time;
  const sameMinute = (other?: string | number) =>
    typeof other === "number" && Math.floor(time / 60000) === Math.floor(other / 60000);
  const precise = sameMinute(moments[index - 1]?.label) || sameMinute(moments[index + 1]?.label);
  return (precise ? preciseDate : shortDate).format(time);
}

function summary(m: Moment) {
  if (m.words == null) return "";
  return m.words.toLocaleString() + (m.words === 1 ? " word" : " words");
}

// Join levels at their midpoints so every peak lines up with a selectable save.
// Square-root scaling keeps small edits visible alongside a pasted paragraph.
function wave(values: number[], max: number, direction: number) {
  const dx = 1000 / (values.length - 1);
  const level = (n: number) => direction * 21 * Math.sqrt(n / max);
  let path = "M0 0 V" + level(values[0]);
  for (let i = 1; i < values.length; i++) {
    const mid = dx * (i - 0.5);
    path += ` C${mid} ${level(values[i - 1])} ${mid} ${level(values[i])} ${dx * i} ${level(values[i])}`;
  }
  return path + " V0 Z";
}

function Stats({ moment }: { moment: Moment }) {
  return (
    <>
      {moment.words != null && <span>{summary(moment)}</span>}
      {moment.added != null && (
        <span className="rewind-delta">
          <span className="rewind-add" title="Words added">
            +{moment.added}
          </span>
          <span className="rewind-cut" title="Words removed">
            −{moment.removed}
          </span>
        </span>
      )}
    </>
  );
}

// Both history stores expose newest first. The slider runs left to right in time.
const defaultIcons = { ChevronLeft, ChevronRight, RewindIcon, SkipForward };

export function Rewind({
  moments,
  index,
  choose,
  onDrag,
  partial,
  loadEarlier,
  icons: { ChevronLeft, ChevronRight, RewindIcon, SkipForward } = defaultIcons,
}: {
  icons?: Record<keyof typeof defaultIcons, React.ComponentType<{ size: number }>>;
  moments: Moment[];
  partial?: boolean;
  loadEarlier?: () => void;
  onDrag: (active: boolean) => void;
  index: number;
  choose: (index: number) => void;
}) {
  const slider = useRef<HTMLInputElement>(null);
  const [hover, setHover] = useState<number>();
  const last = moments.length - 1;
  if (last < 1 || !moments[index]) return null;
  const current = moments[index];
  const over = hover == null ? undefined : moments[last - hover];
  const additions = moments.map((m) => m.added ?? m.steps ?? 0).reverse();
  const removals = moments.map((m) => m.removed ?? 0).reverse();
  const max = Math.max(1, ...additions, ...removals);
  function step(i: number) {
    if (i === last || i === 0) slider.current?.focus({ preventScroll: true });
    choose(i);
  }
  const position = (i: number) => (100 * i) / last + "%";
  const value = last - index;
  const date = dateLabel(moments, index);
  const label = [
    `Version ${value + 1} of ${moments.length}${partial ? " loaded" : ""}`,
    date,
    current.author,
    summary(current),
    current.added != null
      ? `${current.added} ${current.added === 1 ? "word" : "words"} added, ${current.removed} removed`
      : "",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="rewind" role="group" aria-label="Rewind">
      <div className="rewind-bar">
        <strong>
          <RewindIcon size={15} />
          Rewind
        </strong>
        <div className="rewind-info">
          <span className="rewind-date">{date}</span>
          <Stats moment={current} />
          {partial && !value && (
            <button
              type="button"
              className="rewind-more"
              disabled={!loadEarlier}
              onClick={() => {
                slider.current?.focus({ preventScroll: true });
                loadEarlier?.();
              }}
            >
              {loadEarlier ? "Load earlier versions" : "Loading…"}
            </button>
          )}
        </div>
        <div className="rewind-nav">
          <button
            type="button"
            aria-label="Older version"
            disabled={index === last}
            onClick={() => step(index + 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {value + 1} / {last + 1}
            {partial && "+"}
          </span>
          <button type="button" aria-label="Newer version" disabled={!index} onClick={() => step(index - 1)}>
            <ChevronRight size={16} />
          </button>
          <button type="button" disabled={!index} onClick={() => step(0)}>
            <SkipForward size={14} />
            Latest
          </button>
        </div>
      </div>
      <div className="rewind-track" data-dense={last > 36 ? "many" : undefined}>
        <div className="rewind-scale" aria-hidden="true">
          <svg viewBox="0 -24 1000 48" preserveAspectRatio="none">
            <path
              className={moments.some((m) => m.steps != null) ? "rewind-edits" : "rewind-add"}
              d={wave(additions, max, -1)}
            />
            <path className="rewind-cut" d={wave(removals, max, 1)} />
          </svg>
          <div className="rewind-line" style={{ width: position(value) }} />
          {moments.map((_, i) => (
            <i key={i} style={{ left: position(last - i) }} />
          ))}
          {over && hover !== undefined && hover !== value && (
            <div className="rewind-hover" style={{ left: position(hover) }}>
              <div style={{ transform: `translateX(-${position(hover)})` }}>
                <b>{dateLabel(moments, last - hover)}</b>
                {over.author && <span>{over.author}</span>}
                <Stats moment={over} />
              </div>
            </div>
          )}
          <div className="rewind-needle" style={{ left: position(value) }} />
        </div>
        <input
          ref={slider}
          type="range"
          aria-label="Rewind through saved versions"
          min={0}
          max={last}
          step={1}
          value={value}
          aria-valuetext={label}
          onChange={(e) => choose(last - e.currentTarget.valueAsNumber)}
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse" || e.buttons) return;
            const rect = e.currentTarget.getBoundingClientRect();
            setHover(
              Math.max(
                0,
                Math.min(last, Math.round((last * (e.clientX - rect.left - 9)) / (rect.width - 18))),
              ),
            );
          }}
          onPointerLeave={() => setHover(undefined)}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setHover(undefined);
            onDrag(true);
          }}
          onLostPointerCapture={() => onDrag(false)}
          onPointerCancel={() => onDrag(false)}
          onPointerUp={() => onDrag(false)}
          onKeyDown={() => setHover(undefined)}
        />
      </div>
    </div>
  );
}
