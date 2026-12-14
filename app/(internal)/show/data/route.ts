import { NextResponse, type NextRequest } from "next/server";
import { showAccess } from "@/lib/together/showAccess";

// GET /show/data?<the show's own parameters>: show mode's background
// refresh (every 5 minutes). The same checks as /show: a valid signed link
// for a public audience (anon data only), a member's session otherwise.
const STATUS = { expired: 410, invalid: 403, signin: 401, off: 404 } as const;

export async function GET(request: NextRequest) {
  const access = await showAccess(request.nextUrl.searchParams);
  const headers = { "Cache-Control": "no-store" };
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: STATUS[access.reason], headers });
  return NextResponse.json({ data: access.data, expiresAt: access.expiresAt, countryNames: access.countryNames }, { headers });
}
