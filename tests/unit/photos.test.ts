// Photo folder names (round 2026-12-25: public and internal events, semesters
// that sort by time) and the "photos handed in" rule.
import { describe, expect, it } from "vitest";
import { driveFolderUrl, photoFolderName, photoFolderPath, photosIn, semesterFolderName, semesterOf, semesterMeant } from "@/lib/photos";
import { photoStartMessage, photoUploadMessage } from "@/lib/chatMessages";

describe("semesters", () => {
  it("names the semester folders after the year they start in, all the same length", () => {
    expect(semesterFolderName("2026-04-01")).toBe("2026 SoSe");
    expect(semesterFolderName("2026-03-31")).toBe("2025 WiSe");
    expect(semesterFolderName("2026-09-30")).toBe("2026 SoSe");
    expect(semesterFolderName("2026-10-01")).toBe("2026 WiSe");
    expect(semesterFolderName("2026-12-31")).toBe("2026 WiSe");
    expect(semesterFolderName("2000-01-15")).toBe("1999 WiSe");
  });

  it("names the Sheet's semester tabs like the bot (semesterOf_)", () => {
    expect(semesterOf("2026-11-02")).toEqual({ key: "2026-2", name: "WiSe 26/27" });
    expect(semesterOf("2027-02-10")).toEqual({ key: "2026-2", name: "WiSe 26/27" });
    expect(semesterOf("2026-05-01")).toEqual({ key: "2026-1", name: "SoSe 26" });
  });
});

describe("event folders", () => {
  it("is <yyyy-MM-dd Title> inside the semester, public and internal events apart, slashes replaced", () => {
    expect(photoFolderPath("2026-11-02", "Pub quiz", "public")).toEqual(["Public Events", "2026 WiSe", "2026-11-02 Pub quiz"]);
    expect(photoFolderPath("2027-01-18", "Volunteer party", "members")).toEqual(["Internal Events", "2026 WiSe", "2027-01-18 Volunteer party"]);
    expect(photoFolderName("2026-05-01", "  Hike / Tegernsee\\Day  ")).toBe("2026-05-01 Hike - Tegernsee-Day");
    expect(driveFolderUrl("abc")).toBe("https://drive.google.com/drive/folders/abc");
  });

  it("counts as handed in with a file in the folder or the tick", () => {
    expect(photosIn(null)).toBe(false);
    expect(photosIn({ photo_count: null, marked_uploaded_at: null })).toBe(false);
    expect(photosIn({ photo_count: 0, marked_uploaded_at: null })).toBe(false);
    expect(photosIn({ photo_count: 3, marked_uploaded_at: null })).toBe(true);
    expect(photosIn({ photo_count: 0, marked_uploaded_at: "2026-11-03T09:00:00Z" })).toBe(true);
    expect(photosIn({ photo_count: 0, marked_uploaded_at: null, no_photos_at: "2026-11-07T09:00:00Z" })).toBe(true);
  });
});

describe("reminders in the event's space", () => {
  it("says to take pictures at the start, with @all", () => {
    expect(photoStartMessage("Pub quiz")).toBe("<users/all> 📸 *Pub quiz* starts now – please take lots of pictures and videos for our socials! 🎉");
  });

  it("links the folder the next morning, and the report until it is in", () => {
    const folder = { url: "https://drive.google.com/drive/folders/f1", name: "2026-11-02 Pub quiz" };
    const post = photoUploadMessage("Pub quiz", folder, "https://events.test/events/1/hand-in#event-report");
    expect(post.text).toContain("<users/all> 📤 Thanks for making *Pub quiz* happen! Please upload your pictures and videos to the folder “2026-11-02 Pub quiz”.");
    expect(post.text).toContain("fill in the short event report (for ESN Activities).");
    expect(post.buttons).toEqual([{ label: "Upload photos", url: folder.url }, { label: "Write the event report", url: "https://events.test/events/1/hand-in#event-report" }]);
    expect(photoUploadMessage("Pub quiz", folder, null).text).not.toContain("event report");
  });
});

it("a semester, however its folder is called", () => {
  for (const n of ["2026 WiSe", "WiSe_26-27", "Wise_26", "WiSe 26/27", "WS 2026/27", "26/27 WiSe", "Wintersemester 2026"]) expect(semesterMeant(n), n).toBe("2026 WiSe");
  expect(semesterMeant("SoSe_26")).toBe("2026 SoSe");
  for (const n of ["Public Events", "2026", "WiSe", "2026 WiSe - 2026-10-23 Berlin", "Winter hike 26 km"]) expect(semesterMeant(n), n).toBeNull();
});
