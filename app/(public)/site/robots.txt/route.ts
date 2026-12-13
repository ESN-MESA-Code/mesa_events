import { publicSiteUrl } from "@/lib/site/config";

// robots.txt of the public host (/robots.txt there; the app host keeps app/robots.ts).
// /together is also noindex in its metadata: volunteers' names stay out of search results.
export const revalidate = 86400;

export function GET() {
  const base = publicSiteUrl();
  const body = ["User-agent: *", "Allow: /", "Disallow: /together", "Disallow: /site/", "", `Sitemap: ${base}/sitemap.xml`, ""].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
