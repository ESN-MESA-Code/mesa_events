"use client";

// The last resort, when a root layout itself failed: no stylesheet, no navigation.
// Inline styles as attributes would need a CSP exception, so this stays plain HTML.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong – ESN MESA</title>
        <main>
          <h1>Something went wrong</h1>
          <p>This page could not be shown. Please try again in a moment.</p>
          <p>
            <button type="button" onClick={() => retry()}>
              Try again
            </button>{" "}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load: there is no router left */}
            <a href="/">Back to the start page</a>
          </p>
        </main>
      </body>
    </html>
  );
}
