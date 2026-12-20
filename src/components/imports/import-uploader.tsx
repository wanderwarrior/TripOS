"use client";

// Upload a supplier quote: PDF, a photo/scan of each page, or pasted text.
// Photos are shrunk in the browser first (phones take 5–12 MB pictures).

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPaste, FileText, Loader2, ShieldCheck, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const MAX_BYTES = 4 * 1024 * 1024;
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic";

async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1024 * 1024) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
}

export function ImportUploader({
  tripId,
  contactId,
  aiLeft,
  aiEnabled,
}: {
  tripId?: string | null;
  contactId?: string | null;
  /** AI reads left this month (null = not metered here). */
  aiLeft: number | null;
  aiEnabled: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState<null | "upload" | "read">(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(f: File | null | undefined) {
    setError(null);
    if (!f) return;
    const shrunk = await shrinkImage(f);
    if (shrunk.size > MAX_BYTES) {
      setError("That file is over 4 MB. Export a smaller PDF, or take a photo of each page.");
      return;
    }
    setFile(shrunk);
  }

  async function submit() {
    setError(null);
    const body = new FormData();
    if (mode === "file") {
      if (!file) return setError("Choose the supplier's PDF or a photo of the quote.");
      body.set("file", file);
    } else {
      if (text.trim().length < 40) return setError("Paste the whole quotation: the itinerary, hotels and prices.");
      body.set("text", text);
    }
    if (tripId) body.set("tripId", tripId);
    setBusy("upload");
    const timer = setTimeout(() => setBusy("read"), 1200);
    try {
      const res = await fetch("/api/supplier-imports", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (json.id) {
        const q = new URLSearchParams();
        if (contactId) q.set("contactId", contactId);
        router.push(`/imports/${json.id}${q.size ? `?${q}` : ""}`);
        return;
      }
      setError(json.error ?? "Couldn't read this quote. Try again, or paste its text.");
    } catch {
      setError("Network problem. Check your connection and try again.");
    } finally {
      clearTimeout(timer);
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex justify-center gap-1 rounded-full border border-line bg-paper p-1 w-fit mx-auto" role="tablist">
        {([
          ["file", "PDF or photo", Upload],
          ["text", "Paste text", ClipboardPaste],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={mode === id}
            onClick={() => setMode(id)}
            className={cn("inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium", mode === id ? "bg-inkwash text-[var(--on-dark)]" : "text-muted hover:text-ink")}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {mode === "file" ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            void pick(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-paper px-6 py-12 text-center transition-colors",
            drag ? "border-ink bg-paper-2" : "border-line hover:border-ink/40",
          )}
        >
          <FileText className="h-8 w-8 text-gold-deep" />
          {file ? (
            <>
              <span className="text-sm font-medium text-ink">{file.name}</span>
              <span className="text-xs text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB · tap to choose another</span>
            </>
          ) : (
            <>
              <span className="text-sm font-medium text-ink">Drop the supplier’s quote here, or tap to choose</span>
              <span className="text-xs text-muted">PDF, scanned PDF or a phone photo (JPG, PNG, HEIC) · up to 4 MB</span>
            </>
          )}
          <input ref={input} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
        </button>
      ) : (
        <Textarea
          rows={12}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"Paste the DMC's email or WhatsApp quote here — itinerary, hotels, inclusions, prices and terms."}
          aria-label="Supplier quote text"
          className="text-sm"
        />
      )}

      {error ? <p role="alert" className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p> : null}

      <div className="flex flex-col items-center gap-2">
        <Button size="lg" variant="accent" onClick={submit} disabled={!!busy} className="min-w-[240px]">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {busy === "read" ? "Reading the quote…" : busy === "upload" ? "Uploading…" : "Read this quote"}
        </Button>
        <p className="text-xs text-muted text-center max-w-md">
          {busy === "read"
            ? "Usually 10–40 seconds for a few pages. Keep this tab open."
            : aiEnabled
              ? aiLeft !== null
                ? aiLeft > 0
                  ? `${aiLeft} AI reads left this month. Pasted text and digital PDFs still work after that, read without AI.`
                  : "This month’s AI reads are used. Digital PDFs and pasted text are read without AI; check every field."
                : null
              : "Read without AI on this server: works for digital PDFs and pasted text."}
        </p>
        <p className="inline-flex items-center gap-1.5 text-[11px] text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-ok" />
          Stored encrypted and private to your agency. Supplier names, contacts and net rates never reach your customer.
        </p>
      </div>
    </div>
  );
}
