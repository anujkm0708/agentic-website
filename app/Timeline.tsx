"use client";
import { useEffect, useRef } from "react";
export default function Timeline({
  rows,
  index,
  select,
  sliderLabel = "Inspect recovery event",
}: {
  sliderLabel?: string;
  rows: { time: number | string; label: string }[];
  index: number;
  select: (v: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const current = index >= 0 && index < rows.length ? index : rows.length - 1;
  useEffect(() => {
    const box = ref.current,
      el = box?.children[current] as HTMLElement;
    if (el)
      box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2;
  }, [current, rows.length]);
  if (!rows.length) return null;
  return (
    <div className="timeRail">
      <div className="railTitle">
        <b>Recovery timeline</b>
        <span>
          {current + 1} / {rows.length}
        </span>
      </div>
      <div ref={ref} className="ticks">
        {rows.map((r, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={i === current}
            onClick={() => select(i === rows.length - 1 ? -1 : i)}
          >
            <small>
              {i + 1} · {new Date(r.time).toLocaleTimeString()}
            </small>
            <span>{r.label}</span>
          </button>
        ))}
      </div>
      <input
        type="range"
        aria-label={sliderLabel}
        min={0}
        max={rows.length - 1}
        value={current}
        onChange={(e) =>
          select(+e.target.value === rows.length - 1 ? -1 : +e.target.value)
        }
      />
    </div>
  );
}
