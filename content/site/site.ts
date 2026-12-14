// Facts and navigation of the public website. Texts come from the current
// site (docs/website/content-inventory.md, current-site/*.json); anything not
// confirmed there is marked TODO(content).

export const SITE = {
  name: "ESN MESA München",
  longName: "Münchner Erasmus Studenten Assoziation (MESA) e.V.",
  description:
    "The Erasmus Student Network Munich, a non-profit student organisation, is the local association of students taking care of Erasmus and international students during their exchange in Munich.",
  office: {
    street: "Schellingstraße 7, Raum 012",
    city: "80799 München",
    directions: "Ground floor, follow the corridor about 5 m to the first door on the right",
    hours: "Tuesdays 18:00–19:30 during the semester",
    mapQuery: "Schellingstraße 7, 80799 München",
  },
  postal: ["Münchner Erasmus Studenten Assoziation (MESA) e.V.", "c/o Referat Internationale Angelegenheiten", "Geschwister-Scholl-Platz 1", "D-80539 München"],
  // TODO(content): two general addresses are in use – info@lmu-mesa.org (footer,
  // imprint) and info[at]esnmesa.org (team page). Ask the board which one stays.
  footerEmail: "info@lmu-mesa.org",
  instagram: { url: "https://www.instagram.com/esnmesa/", handle: "@esnmesa" },
  tickets: "https://tickets.esn-germany.de/esnmesamunich/",
  esncardPrice: "15,00 €",
} as const;

/** Main navigation, in this order (design doc: Events first). */
export const NAV = [
  { href: "/events", label: "Events" },
  { href: "/together", label: "Together" },
  { href: "/esncard", label: "ESNcard" },
  // The partners section of the ESNcard page.
  { href: "/esncard#partners", label: "Partners" },
  { href: "/get-involved", label: "Get involved" },
  { href: "/about", label: "About us" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
] as const;

export const EXTERNAL_LINKS = [
  { href: "https://esncard.org/", label: "ESNcard.org" },
  { href: "https://erasmusintern.org/", label: "ErasmusIntern.org" },
  { href: "https://esn.org/", label: "ESN International" },
  { href: "https://esn-germany.de/", label: "ESN Germany" },
  { href: "https://learning-agreement.eu/", label: "Learning-Agreement.eu" },
] as const;

export const SUPPORTED_BY = {
  label: "Lokale Erasmus+ Initiativen (DAAD)",
  href: "https://eu.daad.de/service/ansprechpartner/lei/de/46405-lokale-erasmus-initiativen/",
} as const;

/** The website's own pages in the footer (the app's pages are added in the footer itself). */
export const FOOTER_PAGES = [
  { href: "/faq", label: "FAQ" },
  { href: "/code-of-conduct", label: "Code of Conduct" },
  { href: "/satzung", label: "Statutes (Satzung)" },
  { href: "/impressum", label: "Impressum" },
  { href: "/datenschutz", label: "Datenschutz" },
] as const;

/**
 * Position mailboxes (team page of the current site). Shown as name[at]esnmesa.org,
 * as on the current site – no clickable addresses for spam harvesters.
 */
export const MAILBOXES = [
  { role: "General information", box: "info" },
  { role: "President", box: "president" },
  { role: "Vice President", box: "vicepresident" },
  { role: "Treasurer", box: "finance" },
  { role: "Public Relations", box: "pr" },
  { role: "Partnership Manager", box: "partnership" },
  { role: "HR", box: "hr" },
  { role: "Event Manager", box: "event" },
  { role: "Travel Manager", box: "travel" },
  { role: "Local Representative", box: "lr" },
  { role: "Social Erasmus", box: "social-impact" },
  { role: "IT", box: "it" },
] as const;

export const mailbox = (box: string) => `${box}[at]esnmesa.org`;
