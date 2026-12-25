import { useMemo } from "react";
import { qrShape } from "@/lib/qr";
import { cn } from "@/lib/utils";

/** A QR code as inline SVG (lib/qr.ts). If it cannot be made, it says so instead of staying empty. */
export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const shape = useMemo(() => {
    try {
      return qrShape(text);
    } catch (e) {
      console.error("QR code failed", e);
      return null;
    }
  }, [text]);
  if (!shape) {
    return (
      <p role="alert" className="max-w-xs rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-sm text-red-800" data-testid="qr-error">
        The QR code could not be made. Share the link instead.
      </p>
    );
  }
  return (
    <svg viewBox={`0 0 ${shape.size} ${shape.size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={cn("block shrink-0 bg-white", className)} data-testid="qr-code">
      <path fill="#fff" d={`M0 0h${shape.size}v${shape.size}H0z`} />
      <path fill="#000" d={shape.path} />
    </svg>
  );
}
