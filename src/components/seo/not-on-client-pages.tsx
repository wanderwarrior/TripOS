"use client";

import { usePathname } from "next/navigation";
import { isClientFacingPath } from "@/lib/attribution";

// The agency's client pages (/share, /v) carry only the agency's identity, so
// tripOS's own site-wide markup (structured data) is left out there.
export function NotOnClientPages({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return path && isClientFacingPath(path) ? null : <>{children}</>;
}
