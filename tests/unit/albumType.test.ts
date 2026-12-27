import { describe, expect, it } from "vitest";
import { albumTypeOf, suggestAlbumType, withoutType, withType, type AlbumInput } from "@/lib/albumType";

const i = (over: Partial<AlbumInput> = {}): AlbumInput => ({ title: "Something", type: "standard", audience: "everyone", startsAt: "2026-11-25T18:00:00Z", endsAt: null, category: null, place: "Local Events", ...over });

describe("the type of a public photo album", () => {
  it("follows the category as agreed", () => {
    const by: Record<string, string> = {
      "Social impact": "Social Impact",
      Sports: "Sport",
      "Dance & Yoga": "Sport",
      "Party & Nightlife": "Party",
      "Museums & Culture": "Culture",
      "Festivals & Traditions": "Culture",
      "City tours & Visits": "Culture",
      "Creative workshops": "Social",
      "Food & Drinks": "Social",
      "Games & Quiz": "Social",
      "Karaoke & Music": "Social",
      "Language & Meet-ups": "Social",
      "Movies & Watch parties": "Social",
      "Rally & Scavenger hunt": "Social",
    };
    for (const [category, type] of Object.entries(by)) expect(suggestAlbumType(i({ category })), category).toBe(type);
  });
  it("trips and hikes come first: by the place, else as the place would be suggested", () => {
    for (const [place, type] of [["Weekend Trips", "Weekend Trip"], ["Hikes", "Hike"], ["Day Trips", "Day Trip"]]) expect(suggestAlbumType(i({ place, category: "Museums & Culture" }))).toBe(type);
    expect(suggestAlbumType(i({ place: null, type: "weekend_trip" }))).toBe("Weekend Trip");
    expect(suggestAlbumType(i({ place: null, type: "day_trip", category: "Museums & Culture" }))).toBe("Day Trip");
    expect(suggestAlbumType(i({ place: null, type: "day_trip", title: "Hike to the Herzogstand" }))).toBe("Hike");
  });
  it("nothing known, internal or network: none; what the series says wins, but never for members only", () => {
    expect(suggestAlbumType(i())).toBeNull();
    expect(suggestAlbumType(i({ place: "Network Events", category: "Party & Nightlife" }))).toBeNull();
    expect(albumTypeOf(i({ category: "Food & Drinks" }), "Culture")).toBe("Culture");
    expect(albumTypeOf(i({ place: "Network Events" }), "Culture")).toBeNull();
    expect(albumTypeOf(i({ category: "Food & Drinks" }), "Nonsense")).toBe("Social");
    expect(albumTypeOf(i({ audience: "members", category: "Party & Nightlife" }), "Party")).toBeNull();
  });
  it("is there once, whatever the title says", () => {
    expect(withType("2026-11-25 Ballet", "Culture")).toBe("2026-11-25 Ballet (Culture)");
    expect(withType("2026-11-25 Blood Donation (Social Impact)", "Social Impact")).toBe("2026-11-25 Blood Donation (Social Impact)");
    expect(withType("2026-11-25 Ballet (party)", "Culture")).toBe("2026-11-25 Ballet (Culture)");
    expect(withType("2026-11-25 Ballet (2)", null)).toBe("2026-11-25 Ballet (2)");
    expect(withoutType("2026-11-25 Quiz (Round 2)")).toBe("2026-11-25 Quiz (Round 2)");
  });
});
