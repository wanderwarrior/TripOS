"use client";

import { useState, useTransition } from "react";
import { ImageIcon, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { checkStockPhotosAction } from "@/server/actions/platform";
import type { PhotoCheck } from "@/server/services/trip-photos";

// What each outcome means, in plain words, so the fix is obvious.
function verdict(r: PhotoCheck): { ok: boolean; text: string } {
  if (!r.keySet) return { ok: false, text: "PIXABAY_API_KEY isn't reaching the app. Add it in Vercel (Production) and redeploy." };
  if (r.search.status === null) return { ok: false, text: `Couldn't reach Pixabay (${r.search.error ?? "network error"}).` };
  if (r.search.status === 400 || r.search.status === 401 || r.search.status === 403)
    return { ok: false, text: `Pixabay refused the key (HTTP ${r.search.status}). Check the key value in Vercel.` };
  if (r.search.status === 429) return { ok: false, text: "Pixabay rate limit hit (HTTP 429). Try again in a minute." };
  if (r.search.status !== 200) return { ok: false, text: `Pixabay search failed (HTTP ${r.search.status}).` };
  if (r.search.hits === 0) return { ok: false, text: "Search worked but found no photos." };
  if (!r.downloads.some((d) => d.image)) return { ok: false, text: "Search works, but image downloads fail. See the rows below." };
  if (r.storage !== "r2") return { ok: false, text: "Photos download, but R2 storage isn't configured, so they can't be saved." };
  return { ok: true, text: "Stock photos work: search, download and storage are all fine." };
}

export function StockPhotoCheck() {
  const [result, setResult] = useState<PhotoCheck | null>(null);
  const [pending, start] = useTransition();
  const v = result ? verdict(result) : null;

  return (
    <div className="rounded-2xl border bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium flex items-center gap-2">
            <ImageIcon className="h-4 w-4" /> Stock photos (Pixabay)
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            Runs one live search for &ldquo;Shimla&rdquo; and downloads one photo. Nothing is saved.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              try {
                setResult(await checkStockPhotosAction());
              } catch {
                setResult(null);
              }
            })
          }
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Run check
        </Button>
      </div>
      {result && v ? (
        <div className="mt-4 space-y-2 text-sm">
          <p className={v.ok ? "text-ok-ink font-medium" : "text-bad-ink font-medium"}>{v.text}</p>
          <ul className="text-muted-foreground space-y-0.5 tnum">
            <li>Key in this deployment: {result.keySet ? "yes" : "no"}</li>
            <li>Storage: {result.storage === "r2" ? "R2" : "local disk (not durable on Vercel)"}</li>
            {result.keySet ? (
              <li>
                Search: {result.search.status ?? result.search.error ?? "—"} · {result.search.hits} photos
              </li>
            ) : null}
            {result.downloads.map((d) => (
              <li key={d.size}>
                Download ({d.size}): {d.status ?? d.error ?? "—"}
                {d.status === 200 ? ` · ${d.image ? "JPEG/PNG" : "not an image"} · ${Math.round(d.bytes / 1024)} KB` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
