"use client";

// The 25-second product film (real tripOS screens, sample data) in a dialog.
// Nothing downloads until it opens. Phones held upright get the vertical cut;
// small screens and Save-Data get 720p; everyone else 1080p. Captions are
// burned in, so it works with the sound off.

import { useCallback, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { track } from "@/lib/track";

type Cut = "vertical" | "720" | "1080";

function pickCut(): Cut {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (w < 700 && h > w) return "vertical";
  if (conn?.saveData || w < 1100) return "720";
  return "1080";
}

const SRC: Record<Cut, { webm: string; mp4: string; poster: string }> = {
  vertical: { webm: "/media/home/film-vertical.webm", mp4: "/media/home/film-vertical.mp4", poster: "/media/home/film-poster-vertical.webp" },
  "720": { webm: "/media/home/film-720.webm", mp4: "/media/home/film-720.mp4", poster: "/media/home/film-poster.webp" },
  "1080": { webm: "/media/home/film-1080.webm", mp4: "/media/home/film-1080.mp4", poster: "/media/home/film-poster.webp" },
};

export function FilmButton({ children, className, cta }: { children: ReactNode; className?: string; cta: string }) {
  const [cut, setCut] = useState<Cut | null>(null);
  // Start with sound. Where the browser refuses (often iPhone Safari), start
  // muted instead: the captions are burned in.
  const start = useCallback((v: HTMLVideoElement | null) => {
    if (!v) return;
    v.play()?.catch(() => {
      v.muted = true;
      v.play()?.catch(() => {});
    });
  }, []);
  return (
    <DialogPrimitive.Root open={!!cut} onOpenChange={(o) => !o && setCut(null)}>
      {/* Trigger, so focus goes back to this button when the film closes. */}
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          className={className}
          onClick={() => {
            setCut(pickCut());
            track("cta_clicked", { cta });
          }}
        >
          {children}
        </button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-[#05090d]/85 backdrop-blur-sm" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={
            "fixed left-1/2 top-1/2 z-[61] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl bg-black shadow-2xl outline-none " +
            (cut === "vertical" ? "h-[min(88vh,calc(92vw*16/9))] aspect-[9/16]" : "w-[min(1120px,94vw)] aspect-video")
          }
        >
          <DialogPrimitive.Title className="sr-only">How tripOS works, in 25 seconds</DialogPrimitive.Title>
          {cut && (
            <video
              key={cut}
              ref={start}
              controls
              playsInline
              preload="auto"
              poster={SRC[cut].poster}
              className="h-full w-full bg-black"
            >
              <source src={SRC[cut].webm} type="video/webm" />
              <source src={SRC[cut].mp4} type="video/mp4" />
            </video>
          )}
          <DialogPrimitive.Close
            className="absolute right-3 top-3 rounded-full bg-black/60 p-2 text-white ring-1 ring-white/20 transition hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e3c98f]"
            aria-label="Close video"
          >
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
