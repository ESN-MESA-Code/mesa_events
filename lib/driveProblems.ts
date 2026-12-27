// Why the app stopped at an event's Drive folder (2026-12-27): the codes in
// event_workspaces.drive_problem / event_photo_folders.drive_problem, in words.
export type DriveProblem = "missing" | "trashed" | "moved_out" | "no_access" | "conflict" | "ambiguous" | "namesake" | "access" | "name_taken" | "shared" | "guests" | "restricted" | "place" | "series" | "series_folder";

export const DRIVE_PROBLEMS: Record<DriveProblem, string> = {
  missing: "The folder is no longer in Drive, or the app may not open it.",
  trashed: "The folder is in Drive's bin. Restore it there, or make a new one.",
  moved_out: "The folder was moved out of the place the app looks after. Move it back, or make a new one.",
  no_access: "Drive does not let the app into the folder. Please tell IT.",
  conflict: "Another event has the same folder. IT checks which event owns it and arranges a new folder for the other event.",
  ambiguous: "Drive has more than one folder made for this event. Nobody should delete one before looking into each: please tell IT, or make a new one.",
  namesake: "Drive already has a folder with this name, or one that looks like this event's, that the app did not make.",
  access: "The event moved to another semester or series. The folder stays where it is, because other people could open it in the new place. Please tell IT.",
  name_taken: "The folder keeps its old name: Drive has another folder with the new one in the same place. Rename or move that one, then the app goes on by itself.",
  shared: "The folder is open to people outside the shared drive, so the app writes nothing into it. It goes on by itself once that is undone in Drive.",
  guests: "The event is for members only, but its photo folder is shared with others. The app neither counts nor links the photos until that is undone in Drive.",
  restricted: "Not everybody who can open the event's workspace can open the photo folder. The app neither counts nor links the photos until that is undone in Drive.",
  place: "The photo folder is not where the event's photos belong: “Public Events”, or “Internal Events” for members only. The app neither counts nor links the photos until somebody moves it there in Drive.",
  series: "The app does not know yet where the workspace belongs. Choose a series, then it is made.",
  series_folder: "Drive already has a folder with the name of this series that the app did not make. IT checks whether it is the right folder.",
};

/** Somebody may ask for a new folder (resolve_event_folder() checks the same list). */
export const canMakeNew = (p: string | null | undefined) => ["missing", "trashed", "moved_out", "conflict", "ambiguous", "namesake"].includes(p ?? "");

/** The folder's link leads somewhere useful. (Photo folders: private.photos_held() in the database is the same list.) */
export const folderUsable = (p: string | null | undefined) => !p || p === "access" || p === "name_taken" || p === "shared" || p === "series_folder";

export const problemText = (p: string | null | undefined): string | null => (p ? (DRIVE_PROBLEMS[p as DriveProblem] ?? "Something is wrong with the folder in Drive.") : null);

/** The app's own files in a workspace: "Event description", "Event info", the shortcut "Photos" (event_workspaces.file_problems). */
export type FileProblem = "missing" | "unknown" | "ambiguous" | "duplicate" | "moved_out" | "conflict" | "kind" | "shared" | "trashed" | "choose" | "readonly" | "unclear";

export const FILE_PROBLEMS: Record<FileProblem, string> = {
  missing: "cannot be found in Drive any more.",
  unknown: "may have been made, but Drive does not show it.",
  ambiguous: "is there more than once, and the app cannot tell which one is its own. Put all but one in the bin.",
  duplicate: "has a copy next to it that the app does not keep up to date.",
  moved_out: "was moved out of the event's folder. Move it back, or put it in the bin.",
  conflict: "belongs to another event now. Please tell IT.",
  kind: "is another kind of file now. Please tell IT.",
  shared: "is open to people outside the shared drive, so the app does not write into it until that is undone.",
  trashed: "is in Drive's bin. Restore it there, or have a new one made.",
  choose: "may be there already: a document of the team looks like it. Say which one it is, or have a new one made.",
  readonly: "cannot be edited by everybody who may edit the event's folder. Undo that in Drive, or choose another document.",
  unclear: "may be closed to some of the team: Drive does not say who can edit it. Please tell IT, or choose another document.",
};

/** The app cannot be sure that there is none; a person can (resolve_event_file() checks the same list). */
export const canRemake = (p: string, file: string) => p === "missing" || p === "unknown" || (file === "plan" && ["trashed", "moved_out", "conflict", "kind", "choose", "readonly"].includes(p));
