// Page copy of the public website written for the redesign. Texts taken
// from the current site live in copy.generated.ts, faq.ts and legal.ts.
import { WHY_JOIN_RAW } from "./copy.generated";

export const HOME = {
  hero: {
    // Design doc headline; supporting line from the homepage mockup.
    title: "Your exchange in Munich starts here.",
    lead: "ESN MESA helps international students settle in, meet people and discover Munich, with events every week of the semester.",
    primary: { href: "/events", label: "See upcoming events" },
    secondary: { href: "/esncard", label: "Get your ESNcard" },
  },
  events: { eyebrow: "Next up", title: "Upcoming events", all: "All events", empty: "New events are on their way. Follow us on Instagram so you don't miss them." },
  life: { eyebrow: "Life at ESN MESA", title: "A semester full of people", more: "More on Instagram" },
  newHere: {
    title: "New in Munich?",
    tiles: [
      { href: "/esncard", title: "ESNcard", text: "Discounts across Europe and reduced entry at some of our events. Here is how to get yours.", cta: "Get your card", tone: "orange" },
      { href: "/faq", title: "Your first weeks", text: "Housing, getting around Munich, useful links and how to join an event: our FAQ for incomings.", cta: "Read the FAQ", tone: "blue" },
      // TODO(content): the design doc has a "Buddy match" tile; the current site has no buddy programme – add it when there is one.
      { href: "/get-involved", title: "Get involved", text: "Join the team that makes it all happen: organise events and meet people from all over the world.", cta: "Become a member", tone: "green" },
    ],
  },
  together: {
    eyebrow: "Made together",
    title: "Every event is made by volunteers. Here is what people say to them.",
    link: "See the semester quilt",
  },
  partners: { eyebrow: "Our partners", empty: "Want to reach thousands of international students in Munich?", become: "Become a partner" },
} as const;

export const EVENTS_PAGE = {
  title: "Events",
  // From the current site (main_information.eventpage_text).
  lead: "Welcome to our events! Our events are open to everyone. As long as the event description doesn't show any information about registration, you can just come by and say hi. We're looking forward to meeting you!",
  weeks: { eyebrow: "All upcoming events", title: "Week by week" },
  freeOnly: "Free only",
  all: "All",
  past: "Earlier this semester",
  none: "No upcoming events match this filter.",
  noneAtAll: "New events are on their way. Follow us on Instagram so you don't miss them.",
} as const;

export const TOGETHER_PAGE = {
  title: "Made together",
  lead: "Every ESN MESA event is organised by volunteers. This page is how we say thank you: notes that participants and members wrote to the people behind the events, the semester's quilt of events and helpers, and what we did together this semester.",
  privacy: "Only notes and names that the people involved chose to show publicly appear here.",
  sky: {
    eyebrow: "The Constellation",
    title: "Our sky this semester",
    text: "Every star is one of our volunteers. Every event draws lines between the people who made it happen, and the stardust is everyone who came. Press play, or pick a star.",
  },
  quilt: {
    eyebrow: "The Semester Quilt",
    title: "Stitched together, week by week",
    text: "Every patch is an event. Every dot is someone who made it happen; the stitches around it are the people who came.",
  },
} as const;

/** "Why joining ESN MESA?" – reason 4 dropped: its text repeats reason 3 on the current site. */
// TODO(content): write a real "Experience Munich's nightlife!" text, or leave it out for good.
export const WHY_JOIN = WHY_JOIN_RAW.filter((r) => !/nightlife/i.test(r.title));

export const GET_INVOLVED = {
  title: "Get involved",
  lead: "ESN MESA is run entirely by volunteers – international and local students who make the semester happen for everyone else.",
  // From the current site's welcome text ("Interested in becoming part of our team?").
  apply: {
    title: "How to join the team",
    text: "Contact our HR via email (hr[at]esnmesa.org). We will be happy to provide you with information about our association and how to get involved. Don't be shy!",
    // TODO(content): application form in the app or an external form (open question in the design doc).
  },
  abroad: {
    title: "Going abroad as a German student?",
    text: "Within the frame of Erasmus+, you can either go abroad as a student or an intern. Get more information at your university's International Office.",
    ola: { href: "https://esn-germany.de/news#the-online-learning-agreement-in-a-nutshell", label: "The Online Learning Agreement in a nutshell (ESN Germany)" },
  },
} as const;

export const CODE_OF_CONDUCT = {
  title: "Code of Conduct",
  // TODO(content): the current site's Code of Conduct page is empty (broken). Get the text from the board.
  placeholder: "Our Code of Conduct is being updated. The text follows here soon.",
} as const;
