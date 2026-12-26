"use client";

import { ErrorNotice } from "@/components/ErrorNotice";

// A page of the member area failed: the navigation stays.
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorNotice error={error} retry={retry} />;
}
