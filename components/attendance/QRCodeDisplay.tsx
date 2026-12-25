"use client";

import { useEffect, useRef, useState } from "react";
import { QrCode } from "@/components/QrCode";
import { qrShape, qrSvg } from "@/lib/qr";

interface Props {
  /** Absolute, from the server – the same text on the server and in the browser (usability review #24). */
  url: string;
  /** Shown above the full-screen code. */
  title?: string;
}

/** The download's size in pixels: sharp on a printed poster. */
const DOWNLOAD_PX = 1000;

function save(href: string, name: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.click();
}

export default function QRCodeDisplay({ url, title }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);

  // Full screen for projecting it (usability review #26): as large as the screen allows.
  useEffect(() => {
    if (!full) return;
    overlayRef.current?.requestFullscreen?.().catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    const onExit = () => !document.fullscreenElement && setFull(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onExit);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onExit);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [full]);

  /** A PNG for posters and slides; where the browser cannot paint one, the SVG. */
  function handleDownload() {
    setFailed(false);
    try {
      const shape = qrShape(url);
      const scale = Math.ceil(DOWNLOAD_PX / shape.size);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = shape.size * scale;
      const c = canvas.getContext("2d");
      if (!c) return save(`data:image/svg+xml,${encodeURIComponent(qrSvg(shape, DOWNLOAD_PX))}`, "event-qr.svg");
      c.fillStyle = "#fff";
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.scale(scale, scale);
      c.fillStyle = "#000";
      c.fill(new Path2D(shape.path));
      save(canvas.toDataURL("image/png"), "event-qr.png");
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <QrCode text={url} label="QR code to the sign-in form" className="h-[200px] w-[200px]" />
      <div className="flex flex-wrap justify-center gap-4">
        <button type="button" onClick={() => setFull(true)} className="text-sm font-medium text-esn hover:underline">
          Show QR full screen
        </button>
        <button type="button" onClick={handleDownload} className="text-sm text-esn hover:underline">
          Download QR Code
        </button>
      </div>
      {failed && (
        <p role="alert" className="text-xs text-red-700">
          The download did not work in this browser – take a screenshot, or copy the link.
        </p>
      )}
      <p className="text-xs text-gray-400 break-all max-w-xs text-center">{url}</p>
      {full && (
        <div ref={overlayRef} role="dialog" aria-modal="true" aria-label="QR code, full screen" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white p-4" data-testid="qr-full">
          {title && <p className="text-center text-2xl font-bold text-gray-900">{title}</p>}
          <QrCode text={url} label="QR code to the sign-in form, large" className="h-[min(80vw,70dvh)] w-[min(80vw,70dvh)]" />
          <p className="text-center text-lg text-gray-700">Scan to sign in</p>
          <button type="button" autoFocus onClick={() => setFull(false)} className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
            Close (Esc)
          </button>
        </div>
      )}
    </div>
  );
}
