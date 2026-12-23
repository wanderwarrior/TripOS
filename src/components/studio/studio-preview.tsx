"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Loader2, Monitor, Smartphone } from "lucide-react";
import type { ItineraryContent } from "@/lib/ai";
import type { TemplateId } from "@/lib/templates";
import type { StudioMessage } from "@/components/studio/studio-frame";
import { cn } from "@/lib/utils";

const DEVICES = {
  desktop: { width: 1100, label: "Desktop", icon: Monitor },
  phone: { width: 390, height: 844, label: "Phone", icon: Smartphone },
} as const;
export type Device = keyof typeof DEVICES;

/**
 * The client's view of the proposal in a frame at a real device width (so
 * the designs' phone layouts apply), updated live with unsaved edits.
 */
export function StudioPreview({
  tripId,
  itinerary,
  template,
  focusDay,
  device,
  onDeviceChange,
  className,
}: {
  tripId: string;
  itinerary: ItineraryContent;
  template: TemplateId;
  /** Day number to scroll the preview to (changes trigger a scroll). */
  focusDay: { day: number; at: number } | null;
  device: Device;
  onDeviceChange: (d: Device) => void;
  className?: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const post = (msg: StudioMessage) =>
    frame.current?.contentWindow?.postMessage(msg, window.location.origin);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if ((e.data as { type?: string })?.type === "studio:ready") setReady(true);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Live edits: send the latest content whenever it (or the frame) changes.
  useEffect(() => {
    if (ready) post({ type: "studio:update", itinerary, template });
  }, [ready, itinerary, template]);

  useEffect(() => {
    if (ready && focusDay) post({ type: "studio:focus", day: focusDay.day });
  }, [ready, focusDay]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const spec = DEVICES[device];
  let scale = 1;
  let frameW: number = spec.width;
  let frameH = 800;
  if (device === "desktop") {
    scale = size.w > 0 ? Math.min(1, size.w / spec.width) : 1;
    frameH = size.h > 0 ? size.h / scale : 800;
  } else {
    const h = DEVICES.phone.height;
    scale = size.h > 0 ? Math.min(1, (size.h - 24) / (h + 24), (size.w - 24) / (spec.width + 24)) : 1;
    frameW = spec.width;
    frameH = h;
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex items-center justify-between gap-3 pb-3">
        <p className="text-xs text-muted">What your client sees · updates as you type</p>
        <div role="tablist" className="inline-flex rounded-[9px] border border-line bg-paper p-[3px]">
          {(Object.keys(DEVICES) as Device[]).map((d) => {
            const Icon = DEVICES[d].icon;
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={device === d}
                onClick={() => onDeviceChange(d)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-xs transition-colors",
                  device === d ? "bg-inkwash text-[var(--on-dark)]" : "text-muted hover:text-ink"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {DEVICES[d].label}
              </button>
            );
          })}
        </div>
      </div>

      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-line bg-paper-2">
        {!ready && (
          // Opaque, so the frame's own loading state never shows through.
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-paper-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading preview…
          </div>
        )}
        <div
          className={cn(
            "absolute",
            device === "desktop" ? "left-0 top-0" : "left-1/2 top-3 rounded-[38px] border-[10px] border-inkwash bg-inkwash shadow-lift"
          )}
          style={{
            width: frameW + (device === "phone" ? 20 : 0),
            height: frameH + (device === "phone" ? 20 : 0),
            transform: device === "phone" ? `translateX(-50%) scale(${scale})` : `scale(${scale})`,
            transformOrigin: device === "phone" ? "top center" : "top left",
          }}
        >
          <iframe
            ref={frame}
            src={`/trips/${tripId}/studio/frame`}
            title="Proposal preview"
            className={cn("block bg-paper", device === "phone" && "rounded-[28px]")}
            style={{ width: frameW, height: frameH, border: 0 }}
          />
        </div>
      </div>
    </div>
  );
}
