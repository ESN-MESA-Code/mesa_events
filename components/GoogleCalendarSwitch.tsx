"use client";

import { CalendarPanel } from "@/components/CalendarPanel";
import { Button } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { setMyGoogleCalendar } from "@/app/actions/calendar";
import { LABELS } from "@/lib/googleCalendar";

/** "MESA Events" in the member's Google Calendar (2026-12-26): what it shows, and the switch. */
export function GoogleCalendarSwitch({ state, syncedAt }: { state: "on" | "waiting" | "off"; syncedAt: string | null }) {
  const { run, pending, error, confirm } = useAction();
  return (
    <CalendarPanel label="Google Calendar" title="In your Google Calendar" testId="google-calendar">
      {state === "off" ? (
        <p className="text-gray-600">Turned off. Turn it on to get a calendar “MESA Events” in your @esnmesa.org Google Calendar that keeps itself up to date.</p>
      ) : (
        <p className="text-gray-600">
          The calendar “MESA Events” in your @esnmesa.org Google Calendar has every event you can see here. New, moved and cancelled events and roster changes arrive by themselves, within a few minutes.
        </p>
      )}
      {state !== "off" && (
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-gray-700" aria-label="Colours">
          {Object.values(LABELS).map((l) => (
            <li key={l.id} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: l.color }} aria-hidden="true" />
              {l.name}
            </li>
          ))}
        </ul>
      )}
      {state !== "off" && (
        <p className="text-gray-500" data-testid="google-calendar-state">
          {state === "waiting" ? "Being set up – look into Google Calendar in a few minutes." : `Up to date${syncedAt ? `, last looked over ${syncedAt}` : ""}.`}
        </p>
      )}
      <Button
        type="button"
        size="sm"
        variant={state === "off" ? "default" : "outline"}
        disabled={pending}
        onClick={async () => {
          if (state === "off") return run(setMyGoogleCalendar, { on: true }, undefined, "Turned on – the calendar appears in Google Calendar in a few minutes.");
          if (await confirm({ title: "Turn off your MESA calendar?", body: "“MESA Events” disappears from your Google Calendar. You can turn it on again any time.", confirmLabel: "Turn off", danger: true })) run(setMyGoogleCalendar, { on: false }, undefined, "Turned off – it disappears from Google Calendar in a few minutes.");
        }}
      >
        {state === "off" ? "Turn on" : "Turn off"}
      </Button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </CalendarPanel>
  );
}
