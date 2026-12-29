import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isWorkspaceUser, safeNext, signedInUser } from "@/lib/auth";
import { clientIp } from "@/lib/clientIp";
import {
  LOCKED_ROBOTS_TXT,
  SITE_ACCESS_COOKIE,
  SITE_ACCESS_MAX_AGE,
  SITE_UNLOCK_PATH,
  lockPageHtml,
  mayViewSite,
  openWhileLocked,
  siteAccessCookieValue,
  siteAccessSecret,
  siteUnlockLimiter,
  verifySitePassword,
  type LockReason,
  type SiteAccessState,
} from "@/lib/siteAccess";
import { siteAccessState } from "@/lib/siteAccessState";
import { isPublicPath, publicSiteHeaders, securityHeaders } from "@/lib/securityHeaders";
import { isStaging } from "@/lib/staging";
import { isPublicHost, routeRequest, SITE_NOT_FOUND_PATH, type SiteRoute } from "@/lib/site/hostRouting";
import { publicSiteHosts, publicSiteUrl, sitePreviewEnabled } from "@/lib/site/config";

// Every request: a CSP nonce and the security headers, a refreshed Supabase
// session, and the member area behind the Google Workspace login and the
// confidentiality rules (/confidentiality). Open without login: the public
// attendance form (/event/[token]), legal pages, sign-in routes and the
// jobs runner (/api/jobs/run checks its own secret).
//
// The public website (docs/website/DEPLOY.md) is decided first, by host:
// on a public host only its allowlisted paths answer (rewritten to /site/…),
// with its own CSP and without a Supabase session. Until the website goes
// public, it asks for a password first (lib/siteAccess.ts, Admin → Public
// website): every website response – public host and /site preview – passes
// the lock in publicSiteResponse(), the form posts to SITE_UNLOCK_PATH.
export async function proxy(request: NextRequest) {
  const onPublicHost = isPublicHost(request.headers.get("host"), publicSiteHosts());
  if (request.nextUrl.pathname === SITE_UNLOCK_PATH && (onPublicHost || sitePreviewEnabled())) return unlockSite(request, onPublicHost);

  const { site, route } = routeRequest(
    { host: request.headers.get("host"), pathname: request.nextUrl.pathname, search: request.nextUrl.searchParams, method: request.method },
    { publicHosts: publicSiteHosts(), preview: sitePreviewEnabled(), publicOrigin: publicSiteHosts().length ? publicSiteUrl() : undefined }
  );
  if (route.kind === "redirect") return NextResponse.redirect(route.location, 308);
  if (site) return await publicSiteResponse(request, route);
  if (route.kind === "not-found") return new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const headers = securityHeaders(nonce, {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    dev: process.env.NODE_ENV !== "production",
    https: (process.env.APP_BASE_URL ?? "").startsWith("https://"),
    noindex: isStaging(),
  });

  // Next.js reads the nonce from the request's CSP header for its own scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // Where the member was going, for the first-start visibility step (app/(internal)/(app)/layout.tsx).
  requestHeaders.set("x-pathname", request.nextUrl.pathname + request.nextUrl.search);
  requestHeaders.set("Content-Security-Policy", headers["Content-Security-Policy"]);

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const finish = (res: NextResponse) => {
    for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
    return res;
  };

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, cacheHeaders) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(cacheHeaders ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { pathname, search } = request.nextUrl;
  if (isPublicPath(pathname)) {
    // Keep the session fresh on the login pages too.
    if (pathname === "/login" || pathname.startsWith("/auth/")) await signedInUser(supabase);
    return finish(response);
  }

  const user = await signedInUser(supabase);

  if (!isWorkspaceUser(user)) {
    if (pathname.startsWith("/api/")) return finish(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    return finish(redirectTo(request, "/login", pathname + search));
  }

  // The token is genuine; whether its session still exists and the account is
  // not blocked only the database knows (public.entry_check()). Members see
  // nothing before they accepted the confidentiality rules (the database
  // refuses them too, see public.is_workspace_member()).
  const { data: entry } = await supabase.rpc("entry_check");
  if (entry === "signed_out") {
    if (pathname.startsWith("/api/")) return finish(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    return finish(redirectTo(request, "/login", pathname + search));
  }
  if (entry !== "ok" && !pathname.startsWith("/confidentiality")) {
    if (pathname.startsWith("/api/")) {
      return finish(NextResponse.json({ error: "Confidentiality rules not accepted" }, { status: 403 }));
    }
    return finish(redirectTo(request, "/confidentiality", pathname + search));
  }

  return finish(response);
}

function siteHeaders(request: NextRequest, access: SiteAccessState) {
  return publicSiteHeaders({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    dev: process.env.NODE_ENV !== "production",
    https: publicSiteUrl().startsWith("https://"),
    // The preview on the app host (/site/…), staging and a website behind its password stay out of search engines.
    noindex: isStaging() || !isPublicHost(request.headers.get("host"), publicSiteHosts()) || access.enabled,
  });
}

// The public website: static pages, no session, no login wall – but its password while it is not public yet.
async function publicSiteResponse(request: NextRequest, route: SiteRoute) {
  const access = await siteAccessState();
  const headers = siteHeaders(request, access);
  const { pathname, search } = request.nextUrl;
  const locked =
    access.enabled &&
    route.kind !== "method-not-allowed" &&
    !openWhileLocked(pathname) &&
    !mayViewSite(access, request.cookies.get(SITE_ACCESS_COOKIE)?.value, siteAccessSecret());
  let res: NextResponse;
  if (locked) {
    res = pathname === "/robots.txt" || pathname === "/site/robots.txt"
      ? new NextResponse(LOCKED_ROBOTS_TXT, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } })
      : lockPage(pathname + search, access, "locked", 401);
  } else if (route.kind === "rewrite") {
    const url = request.nextUrl.clone();
    url.pathname = route.pathname;
    res = NextResponse.rewrite(url);
  } else if (route.kind === "pass") {
    res = NextResponse.next();
  } else if (route.kind === "method-not-allowed") {
    res = new NextResponse("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" } });
  } else {
    // Deny by default: the website's 404 page, with a 404 status.
    const url = request.nextUrl.clone();
    url.pathname = SITE_NOT_FOUND_PATH;
    url.search = "";
    res = NextResponse.rewrite(url);
  }
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  // Behind the password nothing of the site may sit in a shared cache.
  if (access.enabled) res.headers.set("Cache-Control", "private, no-store");
  return res;
}

// A redirect to a path of this host, built like redirectTo() below.
function seeOther(request: NextRequest, path: string) {
  const target = new URL(path, "http://site.invalid");
  const url = request.nextUrl.clone();
  url.pathname = target.pathname;
  url.search = target.search;
  return NextResponse.redirect(url, 303);
}

function lockPage(next: string, access: SiteAccessState, reason: LockReason, status: number) {
  return new NextResponse(lockPageHtml({ next, reason, hasPassword: Boolean(access.passwordHash) }), {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// The website's password form: a correct password leaves the signed cookie
// (lib/siteAccess.ts) and returns to the page the visitor came from.
async function unlockSite(request: NextRequest, onPublicHost: boolean) {
  const home = onPublicHost ? "/" : "/site";
  if (request.method !== "POST") return seeOther(request, home);
  const access = await siteAccessState();
  const finish = (res: NextResponse) => {
    for (const [k, v] of Object.entries(siteHeaders(request, access))) res.headers.set(k, v);
    res.headers.set("Cache-Control", "no-store");
    return res;
  };

  let password = "";
  let next = home;
  if (Number(request.headers.get("content-length") ?? "0") <= 4096) {
    try {
      const form = await request.formData();
      password = String(form.get("password") ?? "");
      next = String(form.get("next") ?? home);
    } catch {
      // Not a form: a wrong password.
    }
  }
  // Back to a page of the website only (the preview lives under /site).
  let target = safeNext(next);
  if (!onPublicHost && target !== "/site" && !target.startsWith("/site/")) target = home;
  if (target === SITE_UNLOCK_PATH) target = home;
  if (!access.enabled) return finish(seeOther(request, target));

  const key = clientIp(request.headers);
  if (!siteUnlockLimiter.allowed(key)) return finish(lockPage(target, access, "too_many", 429));
  const value = siteAccessCookieValue(access.passwordHash, siteAccessSecret());
  if (!value || !verifySitePassword(password, access.passwordHash)) {
    siteUnlockLimiter.fail(key);
    return finish(lockPage(target, access, access.passwordHash ? "wrong" : "no_password", 401));
  }
  siteUnlockLimiter.succeed(key);
  const res = seeOther(request, target);
  res.cookies.set(SITE_ACCESS_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: (onPublicHost ? publicSiteUrl() : (process.env.APP_BASE_URL ?? "")).startsWith("https://"),
    path: "/",
    maxAge: SITE_ACCESS_MAX_AGE,
  });
  return finish(res);
}

function redirectTo(request: NextRequest, pathname: string, next: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    // Everything but static files (they get headers from next.config.ts).
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|pretzel.svg|esn-mesa-logo.*\\.png).*)",
  ],
};
