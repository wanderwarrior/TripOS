import { Loader2 } from "lucide-react";

// The studio and its preview frame are full-screen, without the app shell, so
// they don't use the trip page's skeleton (which drew the whole app sidebar
// inside the "What your client sees" frame while it loaded).
export default function Loading() {
  return (
    <div className="flex h-[100dvh] items-center justify-center gap-2 bg-canvas text-sm text-muted">
      <Loader2 className="h-4 w-4 animate-spin" />
      Loading…
    </div>
  );
}
