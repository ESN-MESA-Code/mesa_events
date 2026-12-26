"use client";

// The profile's visibility sliders: each change is saved (shortly after the
// slider settles) with a "Saved" message; a failed save puts it back.
import { callAction } from "@/lib/clientAction";
import { useEffect, useRef, useState } from "react";
import { setMyVisibility } from "@/app/actions/visibility";
import { describeError } from "@/components/ActionButton";
import { useFeedback } from "@/components/Feedback";
import type { VisibilityLevel, VisibilitySetting } from "@/lib/appreciation/visibility";
import { VisibilitySliders, type VisibilityValues } from "@/components/sugar/VisibilitySliders";

export function ProfileVisibility({ initial, name }: { initial: VisibilityValues; name: string }) {
  const [values, setValues] = useState(initial);
  const saved = useRef(initial);
  const timers = useRef(new Map<VisibilitySetting, ReturnType<typeof setTimeout>>());
  const { toast } = useFeedback();

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  function change(setting: VisibilitySetting, level: VisibilityLevel) {
    setValues((v) => ({ ...v, [setting]: level }));
    clearTimeout(timers.current.get(setting));
    timers.current.set(
      setting,
      setTimeout(async () => {
        if (saved.current[setting] === level) return;
        const r = await callAction(() => setMyVisibility({ [setting]: level }));
        if (r.ok) {
          saved.current = { ...saved.current, [setting]: level };
          toast("Saved");
        } else {
          setValues((v) => ({ ...v, [setting]: saved.current[setting] }));
          toast(describeError(r) ?? "Saving did not work.", { tone: "error" });
        }
      }, 450)
    );
  }

  return <VisibilitySliders values={values} name={name} onChange={change} />;
}
