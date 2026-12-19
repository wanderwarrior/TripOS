import { destinationGradient, destinationPhoto } from "@/lib/destination-photos";
import { cn } from "@/lib/utils";

/**
 * Small square destination picture for lists: our library photo when we have
 * one, else the destination's initial on its warm gradient.
 */
export function TripThumb({
  destination,
  size = "md",
  className,
}: {
  destination: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const photo = destinationPhoto(destination, "sm");
  return (
    <span
      aria-hidden
      className={cn(
        "keep-serif relative flex shrink-0 items-center justify-center overflow-hidden font-display text-white",
        size === "sm" && "h-9 w-9 rounded-[9px] text-base",
        size === "md" && "h-12 w-12 rounded-[11px] text-lg",
        size === "lg" && "h-14 w-14 rounded-[13px] text-xl",
        className
      )}
      style={{ background: destinationGradient(destination) }}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- small static thumbnail
        <img src={photo} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        destination.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}
