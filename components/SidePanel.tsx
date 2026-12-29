"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** A form beside the page it belongs to: a modal <dialog> at the right edge (focus stays inside, Esc closes it). Mounted while open. */
export function SidePanel({ title, description, onClose, children, testId }: { title: string; description?: React.ReactNode; onClose: () => void; children: React.ReactNode; testId?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    const before = document.activeElement as HTMLElement | null;
    if (d && !d.open) d.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-lg border-0 bg-white p-0 shadow-2xl backdrop:bg-gray-900/40 open:flex open:flex-col"
      data-testid={testId}
    >
      <header className="flex items-start gap-3 border-b border-gray-200 px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          {description && <div className="text-sm text-gray-600">{description}</div>}
        </div>
        <button type="button" onClick={() => dialog.current?.close()} className="-mr-2 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900" aria-label="Close">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-5">{children}</div>
    </dialog>
  );
}

/** The panel's buttons, in view at its bottom. */
export function SidePanelFooter({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 -mx-5 flex flex-wrap items-center gap-2 border-t border-gray-200 bg-white px-5 py-3">{children}</div>;
}
