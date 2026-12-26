"use client";

import { ErrorNotice } from "@/components/ErrorNotice";

// Pages without the navigation (attendance form, kiosk, sign-in, welcome) and the member area's own frame.
export default function InternalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="px-4 py-16">
      <ErrorNotice error={error} retry={retry} />
    </main>
  );
}
