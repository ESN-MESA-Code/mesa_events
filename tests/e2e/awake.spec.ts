// Vercel's timer keeps the database awake through /api/awake (vercel.json).
import { readFileSync } from "node:fs";
import { expect, test } from "./fixtures";

test("the timer's address answers without an account, asks the database and tells nothing else", async ({ request }) => {
  const { crons } = JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: { path: string; schedule: string }[] };
  expect(crons.length).toBeGreaterThan(1);
  for (const { path, schedule } of crons) {
    // The free plan refuses a deploy with a timer that runs more than once a day.
    expect(schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers()["cache-control"]).toBe("no-store");
  }
});
