// Titles as folder names (lib/folderName.ts): nothing said twice, nothing lost, nothing guessed.
import { describe, expect, it } from "vitest";
import { folderTitle, seriesTitle, titleDoubts } from "@/lib/folderName";
import { photoFolderName } from "@/lib/photos";
import { editionName } from "@/lib/workspace";

/** Saturday. */
const e = { start: "2026-12-05", end: null };
const trip = { start: "2026-10-23", end: "2026-10-25" };

describe("what the folder says already goes", () => {
  it.each([
    ["Pub Quiz — 05.12 WiSe26", "Pub Quiz"],
    ["Pub  Quiz   05.12.", "Pub Quiz"],
    ["Pub Quiz (05.12.2026)", "Pub Quiz"],
    ["2026-12-05 Pub Quiz", "Pub Quiz"],
    ["Pub Quiz on Saturday, 5 December", "Pub Quiz"],
    ["Pub Quiz | Sa, 5.12.26", "Pub Quiz"],
    ["Pub Quiz – Dec 5th, 2026 – Shamrock", "Pub Quiz – Shamrock"],
    ["International dinner – Dec WiSe26", "International dinner"],
    ["Pub Quiz WiSe 26/27", "Pub Quiz"],
    ["Pub Quiz [WiSe_26-27]", "Pub Quiz"],
    ["Pub Quiz 2026 WiSe -", "Pub Quiz"],
    ["Pub Quiz December 2026", "Pub Quiz"],
    ["Nikolausfeier am 5. Dezember", "Nikolausfeier"],
  ])("%s", (title, name) => {
    expect(folderTitle(title, e)).toBe(name);
    expect(titleDoubts(title, e)).toEqual([]);
  });
  it("a trip's days, when both are the event's", () => {
    for (const t of ["Berlin 23.-25.10.", "Berlin 23.10. – 25.10.2026", "Berlin, 23–25 October"]) expect(folderTitle(t, trip), t).toBe("Berlin");
    // The end is not known: said nowhere else, so it stays.
    expect(folderTitle("Berlin 23.-25.10.", { start: "2026-10-23" })).toBe("Berlin 23.-25.10.");
    expect(titleDoubts("Berlin 23.-25.10.", { start: "2026-10-23" })).toEqual([]);
  });
});

it.each(["ESN MESA x TUMi Pub Quiz (2)", "Football Watch Party: MEX - RSA", "Language Café #12", "[CANCELLED] Pub Quiz", "Pub Quiz (cancelled)", "Pub Quiz @ Bahnwärter Thiel", "Hike 7.5 km", "Party 5.10 € entry", "Dinner 18.30 Uhr", "24-7 Prayer", "80s-90s Party", "Mr. X (1)", "Christmas Party 2026", "May the 4th be with you!", "1-2 Marathon", "Oktoberfest", "Sunday brunch", "Rock 'n' Roll 50-50"])("stays as it is: %s", (title) => {
  expect(folderTitle(title, e)).toBe(title);
  expect(seriesTitle(title)).toBe(title);
});

describe("another day or semester than the event's: kept, and shown", () => {
  it.each([
    ["Pub Quiz 06.12", ["06.12"], "Pub Quiz 06.12"],
    ["Pub Quiz 05.12.2025", ["05.12.2025"], "Pub Quiz 05.12.2025"],
    ["Pub Quiz SoSe26", ["SoSe26"], "Pub Quiz SoSe26"],
    ["Pub Quiz WiSe 25/26", ["WiSe 25/26"], "Pub Quiz WiSe 25-26"],
    ["Pub Quiz Sunday, 5 December", ["Sunday, 5 December"], "Pub Quiz Sunday, 5 December"],
    ["Pub Quiz 05.12 – new date 12.12", ["12.12"], "Pub Quiz – new date 12.12"],
  ])("%s", (title, doubts, name) => {
    expect(titleDoubts(title, e)).toEqual(doubts);
    expect(folderTitle(title, e)).toBe(name);
  });
  it("a trip that ends on another day", () => expect(titleDoubts("Berlin 23.-26.10.", trip)).toEqual(["23.-26.10."]));
});

it("nothing left is no name: the title stays; cleaning twice changes nothing", () => {
  expect(folderTitle("05.12.2026", e)).toBe("05.12.2026");
  expect(seriesTitle("WiSe 26/27")).toBeNull();
  for (const t of ["Pub Quiz — 05.12 WiSe26", "A / B – 05.12 – 06.12", "05.12 - 05.12 - x", "Pub Quiz WiSe 25/26", "05/12/2025 Quiz", "((05.12)) – (1)", "- x -", "Quiz 05.12 WiSe26 , 5 Dec"]) {
    const once = folderTitle(t, e);
    expect(folderTitle(once, e), t).toBe(once);
    const s = seriesTitle(t);
    if (s) expect(seriesTitle(s), t).toBe(s);
  }
});

it("one semester, one day, one name", () => {
  expect(editionName("2026-10-23", "Berlin — 23.10 WiSe26")).toBe("2026 WiSe - 2026-10-23 Berlin");
  expect(photoFolderName("2026-10-23", "Berlin — 23.10 WiSe26")).toBe("2026-10-23 Berlin");
  expect(seriesTitle("Berlin 2024-11-29 WiSe 24/25")).toBe("Berlin");
});
