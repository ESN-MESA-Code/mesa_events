// Google Calendar API client (REST, fetch-based), used only when a service
// account is configured (GOOGLE_MODE=real). It acts as each member through
// domain-wide delegation, so the calendar is the member's own. The scope only
// covers calendars this app created: a member's other calendars cannot be
// read or changed with it.
//
// Every call is idempotent, so the jobs runner can retry safely: entries have
// ids of our own, writing one that exists replaces it, deleting one that is
// gone is not an error.
import { accessToken, type Fetch, type ServiceAccount } from "@/lib/google/serviceAccount";
import type { CalendarClient, CalendarEntryBody, CalendarLabel } from "@/lib/google/types";

const API = "https://www.googleapis.com/calendar/v3";
export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";

/** The calendar is not there any more: the member deleted it in Google. */
export class CalendarGoneError extends Error {}
/** This person has no (active) Google account to act as – not a fault in the setup. */
export class NoCalendarAccountError extends Error {}

export class GoogleCalendarClient implements CalendarClient {
  constructor(
    private sa: ServiceAccount,
    private fetchFn: Fetch = fetch
  ) {}

  private async call(email: string, method: string, path: string, body?: unknown, okStatuses: number[] = []) {
    let token: string;
    try {
      token = await accessToken(this.sa, [CALENDAR_SCOPE], email, this.fetchFn);
    } catch (err) {
      // "invalid_grant": suspended or deleted. A missing delegation is "unauthorized_client" and stays an error.
      if (err instanceof Error && err.message.includes("invalid_grant")) throw new NoCalendarAccountError(err.message);
      throw err;
    }
    const res = await this.fetchFn(`${API}/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok && !okStatuses.includes(res.status)) throw new Error(`Calendar API ${method} ${path} failed (${res.status}): ${await res.text()}`);
    return res;
  }

  async createCalendar(email: string, { summary, description, labels }: { summary: string; description: string; labels: CalendarLabel[] }) {
    const res = await this.call(email, "POST", "calendars", {
      summary,
      description,
      timeZone: "Europe/Berlin",
      labelProperties: { eventLabels: labels.map((l) => ({ id: l.id, name: l.name, backgroundColor: l.color })) },
    });
    return ((await res.json()) as { id: string }).id;
  }

  async deleteCalendar(email: string, calendarId: string) {
    await this.call(email, "DELETE", `calendars/${encodeURIComponent(calendarId)}`, undefined, [404, 410]);
  }

  async putEntry(email: string, calendarId: string, id: string, body: CalendarEntryBody) {
    const events = `calendars/${encodeURIComponent(calendarId)}/events`;
    // eventLabelVersion=1: the entry's label is one of the calendar's own (not Google's fixed colours).
    const update = () => this.call(email, "PUT", `${events}/${id}?eventLabelVersion=1`, { ...body, id }, [404, 410]);
    const updated = await update();
    if (updated.ok) return;
    const created = await this.call(email, "POST", `${events}?eventLabelVersion=1`, { ...body, id }, [404, 409, 410]);
    if (created.ok) return;
    // 404 on creating: it is the calendar that is missing.
    if (created.status !== 409) throw new CalendarGoneError(`No calendar ${calendarId}`);
    const again = await update();
    if (!again.ok) throw new Error(`Calendar API PUT ${events}/${id} failed (${again.status}) for an entry that exists`);
  }

  async deleteEntry(email: string, calendarId: string, id: string) {
    await this.call(email, "DELETE", `calendars/${encodeURIComponent(calendarId)}/events/${id}`, undefined, [404, 410]);
  }
}
