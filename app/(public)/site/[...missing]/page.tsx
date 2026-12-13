import { notFound } from "next/navigation";

// Every address the website does not know: its own 404 page (not-found.tsx).
// proxy.ts sends all non-allowlisted paths on the public host here.
export default function Missing() {
  notFound();
}
