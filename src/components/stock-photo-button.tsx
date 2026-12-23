"use client";

import { useTransition } from "react";
import { errorMessage } from "@/lib/action-error";
import { Loader2, Shuffle } from "lucide-react";
import { toast } from "sonner";
import { anotherPhotoAction } from "@/server/actions/itineraries";
import { isStockPhoto } from "@/lib/photo-plan";

/**
 * "Try another photo" under a cover or day image: swaps in the next stock
 * photo for the place, never one already used on the trip. Shows the
 * Pixabay credit when the current image is one of theirs.
 */
export function StockPhotoButton({
  tripId,
  target,
  value,
  city,
  activities,
  taken,
  onChange,
}: {
  tripId: string;
  target: "cover" | number;
  value: string | null | undefined;
  city?: string | null;
  activities?: string[];
  /** Every image URL on the trip right now, so no photo repeats. */
  taken: (string | null | undefined)[];
  onChange: (url: string) => void;
}) {
  const [pending, start] = useTransition();

  function swap() {
    start(async () => {
      try {
        const { url } = await anotherPhotoAction(tripId, {
          target,
          city: city ?? null,
          activities: activities ?? [],
          taken: taken.map((t) => t ?? null),
        });
        if (url) onChange(url);
        else toast.message("No other photo found for this place. You can upload your own.");
      } catch (e) {
        toast.error(errorMessage(e, "Couldn't load another photo"));
      }
    });
  }

  return (
    <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-muted">
      <button
        type="button"
        onClick={swap}
        disabled={pending}
        className="inline-flex items-center gap-1.5 rounded-[7px] border border-line bg-paper px-2.5 py-1 text-ink hover:border-[var(--gold-line)] disabled:opacity-60 transition-colors"
      >
        {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Shuffle className="h-3 w-3 text-gold-deep" />}
        {value ? "Try another photo" : "Find a photo"}
      </button>
      {isStockPhoto(value) && (
        <a href="https://pixabay.com/" target="_blank" rel="noopener noreferrer" className="hover:text-ink">
          Photo: Pixabay
        </a>
      )}
    </div>
  );
}
