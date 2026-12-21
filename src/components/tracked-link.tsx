"use client";

// A Next.js link that records a cta_clicked event (consent-aware, public
// pages only; see lib/track.ts) before navigating.

import Link from "next/link";
import type { ComponentProps } from "react";
import { track } from "@/lib/track";

type Props = ComponentProps<typeof Link> & { event?: Record<string, string> };

export function TrackedLink({ event, onClick, ...props }: Props) {
  return (
    <Link
      {...props}
      onClick={(e) => {
        if (event) track("cta_clicked", event);
        onClick?.(e);
      }}
    />
  );
}
