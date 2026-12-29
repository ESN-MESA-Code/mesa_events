import NextLink from "next/link";

/**
 * The member area's link: loads nothing until it is clicked (2026-12-29).
 *
 * Next.js' own Link asks the server about every link on the screen – 35
 * requests for opening Home, 42 for the Calendar. The pages are built per
 * member, so the answers hold next to nothing, but each burst made Vercel
 * start further copies of the app, and whoever got one waited a second or
 * more. The menu and the page tabs load ahead on hover: components/HoverLink.tsx.
 */
export default function Link(props: React.ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
