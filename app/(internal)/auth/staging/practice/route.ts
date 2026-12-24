import { NextResponse, type NextRequest } from "next/server";
import { createSessionClient } from "@/lib/supabase/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { WORKSPACE_DOMAIN } from "@/lib/auth";
import { stagingSignInEnabled, supabaseProjectRef } from "@/lib/staging";
import { ACCESS_COOKIE, hasAccess } from "@/lib/staging/access";
import { createPracticeAccount, practiceEventOf, practiceNumber, PracticeError } from "@/lib/staging/practice";

// "Get my own practice account" on /staging (lib/staging/practice.ts):
// creates a practice member with their own event and signs in as them.
// Staging only, after the access code; 404 unless every staging gate holds.
// Someone already signed in as a practice member goes back to their event
// instead of getting a second account.
export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_APP_ENV !== "staging" || !stagingSignInEnabled()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!hasAccess(req.cookies.get(ACCESS_COOKIE)?.value, process.env.STAGING_ACCESS_CODE, supabaseProjectRef(process.env.NEXT_PUBLIC_SUPABASE_URL))) {
    return NextResponse.redirect(new URL("/staging", req.url), 303);
  }

  const supabase = await createSessionClient();
  const admin = supabaseAdmin();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.email && practiceNumber(user.email, WORKSPACE_DOMAIN) !== null) {
    const existing = await practiceEventOf(admin, user.id, WORKSPACE_DOMAIN);
    if (existing) return NextResponse.redirect(new URL(`/events/${existing}`, req.url), 303);
  }

  const form = await req.formData();
  let account;
  try {
    account = await createPracticeAccount(admin, {
      serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
      domain: WORKSPACE_DOMAIN,
      name: String(form.get("name") ?? ""),
    });
  } catch (e) {
    if (e instanceof PracticeError) return NextResponse.redirect(new URL(`/staging?error=practice_${e.code}`, req.url), 303);
    console.error("Creating a practice account failed:", e);
    return NextResponse.redirect(new URL("/staging?error=practice_failed", req.url), 303);
  }

  const { error } = await supabase.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error) {
    console.error(`Signing in as ${account.email} failed:`, error.message);
    return NextResponse.redirect(new URL("/staging?error=practice_failed", req.url), 303);
  }
  return NextResponse.redirect(new URL(`/events/${account.eventId}`, req.url), 303);
}
