// Where an event's workspace belongs in Drive (lib/workspace.ts): the edition's name, the suggested category and series.
import { describe, expect, it } from "vitest";
import { destinationOf, editionName, likelySeries, looksLikeEdition, suggestSeriesCategory, type SeriesInput } from "@/lib/workspace";

const of = (more: Partial<SeriesInput>) => suggestSeriesCategory({ title: "Pub quiz", type: "standard", audience: "public", startsAt: "2026-11-05T19:00:00Z", endsAt: null, category: null, ...more });

describe("the edition's folder", () => {
  it("semester and first day, winter named after its October", () => {
    expect(editionName("2026-10-23", "Berlin")).toBe("2026 WiSe - 2026-10-23 Berlin");
    expect(editionName("2027-03-31", "Late / winter")).toBe("2026 WiSe - 2027-03-31 Late - winter");
    expect(editionName("2027-04-01", "Spring")).toBe("2027 SoSe - 2027-04-01 Spring");
  });
  it("made by hand: the same day, or the same semester without a day", () => {
    for (const n of ["2026 WiSe - 2026-10-23 Berlin", "Berlin 2026-10-23", "2026 WiSe - Berlin"]) expect(looksLikeEdition(n, "2026-10-23"), n).toBe(true);
    for (const n of ["2026 WiSe - 2026-11-20 Berlin", "2025 WiSe - Berlin", "Guides & Templates"]) expect(looksLikeEdition(n, "2026-10-23"), n).toBe(false);
  });
});

it("the category: the first rule that fits", () => {
  expect(of({ title: "National Assembly Köln", audience: "members", type: "weekend_trip" })).toBe("Network Events");
  expect(of({ audience: "members", type: "weekend_trip" })).toBe("Internal Events");
  expect(of({ title: "Overnight hike", endsAt: "2026-11-06T15:00:00Z", type: "day_trip" })).toBe("Weekend Trips");
  expect(of({ title: "Hike to the Kampenwand", type: "day_trip" })).toBe("Hikes");
  expect(of({ title: "Eibsee", category: "Hiking & Outdoors", type: "day_trip" })).toBe("Hikes");
  expect(of({ title: "Picnic", category: "Hiking & Outdoors" })).toBe("Local Events");
  expect(of({ title: "Salt mine", category: "Trips & Excursions" })).toBe("Day Trips");
  // Until four in the morning is no night away.
  expect(of({ title: "Party", endsAt: "2026-11-06T03:00:00Z" })).toBe("Local Events");
});

it("the series of the same name, that of the likely category first", () => {
  const all = [{ id: "1", category: "Hikes", name: "Berlin" }, { id: "2", category: "Weekend Trips", name: "Berlin" }, { id: "3", category: "Local Events", name: "Pub Quiz Night" }];
  expect(likelySeries(["Trip to Berlin"], "Weekend Trips", all)?.id).toBe("2");
  expect(likelySeries(["Trip to Berlin"], "Day Trips", all)).toBeNull();
  expect(likelySeries(["Pub Quiz Night #7"], "Day Trips", all)?.id).toBe("3");
  expect(likelySeries(["Prague"], "Weekend Trips", all)).toBeNull();
});

it("trips are named after where they go", () => {
  for (const [title, name] of [["Hike to the Herzogstand", "Herzogstand"], ["Weekend in Berlin", "Berlin"], ["Weekend Trip to Lake Constance", "Lake Constance"], ["Day trip to Regensburg", "Regensburg"], ["Wanderung auf den Wank", "Wank"], ["Weekend trip", "Weekend trip"], ["Pub Quiz in the Office", "Pub Quiz in the Office"], ["Hike & Swim", "Hike & Swim"]] as const) expect(destinationOf(title)).toBe(name);
});
