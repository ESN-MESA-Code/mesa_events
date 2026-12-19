"use client";

// "How visible do you want to be?" (spec "Privacy settings and onboarding"):
// one slider per visual – a native range input with three snap points
// (Public · Members only · Not at all), aria-valuetext set to the label, a
// one-line explanation that updates live and a tiny preview (a named dot,
// an unnamed dot, nothing). Used by the first-start step and the profile.
import { useId } from "react";
import { LEVEL_LABELS, SETTING_LABELS, levelExplanation, type VisibilityLevel, type VisibilitySetting } from "@/lib/appreciation/visibility";
import { cn } from "@/lib/utils";

export const LEVELS: VisibilityLevel[] = ["public", "members", "hidden"];
// Only the notes setting is shown since round 2026-12-19 (no Quilt, Constellation or show mode any more).
export const SETTINGS: VisibilitySetting[] = ["screens"];
export type VisibilityValues = Record<VisibilitySetting, VisibilityLevel>;

/** The tiny preview: a dot with the name, a dot without, or nothing. */
function Preview({ level, name, setting }: { level: VisibilityLevel; name: string; setting: VisibilitySetting }) {
  const shape = setting === "constellation" ? "star" : setting === "screens" ? "note" : "dot";
  return (
    <div aria-hidden="true" className="flex h-12 w-24 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1D1B3A] px-2 text-white">
      {level === "hidden" ? (
        <span className="h-3 w-3 rounded-full border border-dashed border-white/40" />
      ) : (
        <>
          {shape === "star" ? (
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#A9A6F5]" fill="currentColor">
              <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z" />
            </svg>
          ) : shape === "note" ? (
            <span className="h-3.5 w-4 shrink-0 rotate-[-6deg] rounded-[3px] bg-[#FBE3F1]" />
          ) : (
            <span className="h-3 w-3 shrink-0 rounded-full bg-esn-magenta" />
          )}
          <span className={cn("truncate text-[11px] font-semibold transition-opacity", level === "public" ? "opacity-100" : "opacity-0")}>{name}</span>
        </>
      )}
    </div>
  );
}

export function VisibilitySlider({
  setting,
  value,
  onChange,
  name,
}: {
  setting: VisibilitySetting;
  value: VisibilityLevel;
  onChange: (level: VisibilityLevel) => void;
  name: string;
}) {
  const id = useId();
  const index = LEVELS.indexOf(value);
  return (
    <div className="rounded-2xl border border-[#E2DDE8] bg-white p-4" data-testid={`visibility-${setting}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="block text-[15px] font-bold text-[#1D1B3A]">
            {SETTING_LABELS[setting]}
          </label>
          <p className="mt-0.5 min-h-10 text-[13px] leading-snug text-[#5E5A72]" id={`${id}-text`}>
            {levelExplanation(setting, value)}
          </p>
        </div>
        <Preview level={value} name={name} setting={setting} />
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={2}
        step={1}
        value={index}
        aria-valuetext={LEVEL_LABELS[value]}
        aria-describedby={`${id}-text`}
        onChange={(e) => onChange(LEVELS[Number(e.target.value)]!)}
        className="mt-3 w-full cursor-pointer accent-esn-magenta"
      />
      <div className="mt-1 grid grid-cols-3 text-xs" aria-hidden="true">
        {LEVELS.map((l, i) => (
          <button
            key={l}
            type="button"
            tabIndex={-1}
            onClick={() => onChange(l)}
            className={cn("py-1", i === 0 ? "text-left" : i === 1 ? "text-center" : "text-right", l === value ? "font-semibold text-[#1D1B3A]" : "text-[#5E5A72]")}
          >
            {LEVEL_LABELS[l]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function VisibilitySliders({ values, onChange, name }: { values: VisibilityValues; onChange: (setting: VisibilitySetting, level: VisibilityLevel) => void; name: string }) {
  return (
    <div className="space-y-3">
      {SETTINGS.map((s) => (
        <VisibilitySlider key={s} setting={s} value={values[s]} name={name} onChange={(l) => onChange(s, l)} />
      ))}
    </div>
  );
}
