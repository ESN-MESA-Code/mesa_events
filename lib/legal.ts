// The facts the legal texts share (association, retention, notice
// version). They live with the texts in legal/details.json – edit them there.
import details from "../legal/details.json";

export const LEGAL = details;

/**
 * Version (date) of the data processing notice on the attendance form, stored
 * with each sign-in so we can show what a participant was told (Art. 5(2) GDPR).
 * Bump it in legal/details.json whenever that notice changes in substance.
 */
export const NOTICE_VERSION = details.notice_version;

/**
 * The notice as it was before the attendee key (legal/form-attendee-key.en.md):
 * what kiosk sign-ins and every sign-in while the `appreciation` feature is
 * off are shown – no key is stored for them.
 */
export const NOTICE_VERSION_WITHOUT_KEY = details.notice_version_without_key;

/** The version of the notice a sign-in was shown: with the attendee key line, or without. */
export function noticeVersion(withAttendeeKey: boolean): string {
  return withAttendeeKey ? NOTICE_VERSION : NOTICE_VERSION_WITHOUT_KEY;
}

/**
 * Version (date) of the participation terms (legal/terms.en.md and the short
 * version on the form), stored with each sign-in as proof of what the
 * participant accepted. Bump it in legal/details.json whenever the terms change.
 */
export const TERMS_VERSION = details.terms_version;

/**
 * Version (date) of the organisers' confidentiality rules
 * (legal/organiser-confidentiality.md). Changing it needs a migration that
 * changes public.confidentiality_version() – organisers are then asked again.
 */
export const CONFIDENTIALITY_VERSION = details.confidentiality_version;
