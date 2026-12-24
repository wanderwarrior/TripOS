"use client";

// Review a supplier quote before it becomes a proposal: the original on the
// left, everything we read on the right (editable), with missing / uncertain
// / conflicting fields highlighted, live pricing and a leak check. Nothing
// is guessed: a blank price blocks the proposal until the agent fills it.

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { errorMessage, isNewVersionError, isUserError } from "@/lib/action-error";
import { dropEdits, editsToRestore, keepEdits, keptEdits, settleEdits } from "@/lib/unsaved-edits";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, CircleHelp, Eye, FileText, Loader2, Lock, Plus, ShieldAlert, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatINR } from "@/lib/utils";
import { computePricing, type LineItemCategory } from "@/types";
import {
  BASIS_LABEL,
  IMPORT_CURRENCIES,
  PRICE_BASES,
  checkExtraction,
  optionNames,
  payingTravellers,
  type ImportDraft,
  type ImportIssue,
  type IssueSeverity,
  type PriceBasis,
} from "@/lib/supplier-import/model";
import { MAX_OPTIONS } from "@/lib/package-options";
import { offerChoice, planProposal } from "@/lib/supplier-import/to-proposal";
import { cappedBySupplier, proposalValidUntil } from "@/lib/proposal-validity";
import { convertImportAction, deleteImportAction, saveImportDraftAction } from "@/server/actions/supplier-imports";

const CATS: LineItemCategory[] = ["Package", "Hotel", "Transport", "Activities", "Flights", "Other"];
/** Waits before retrying a failed autosave; then it waits for the next edit or the connection to return. */
const RETRY_DELAYS_MS = [3000, 10000, 30000, 60000];
const ROUND_STEPS = [0, 10, 50, 100, 500, 1000];

const SEV: Record<IssueSeverity, { label: string; ring: string; chip: string; Icon: typeof AlertTriangle }> = {
  missing: { label: "Missing", ring: "ring-2 ring-bad/60 border-bad/60", chip: "bg-bad-soft text-bad", Icon: X },
  conflict: { label: "Conflict", ring: "ring-2 ring-[#8b5cf6]/60 border-[#8b5cf6]/60", chip: "bg-[#ede9fe] text-[#6d28d9]", Icon: AlertTriangle },
  uncertain: { label: "Check", ring: "ring-2 ring-gold/70 border-gold/70", chip: "bg-gold-soft text-gold-deep", Icon: CircleHelp },
};

type Props = {
  id: string;
  status: "PROCESSING" | "READY" | "FAILED" | "CONVERTED";
  sourceKind: "PDF" | "IMAGE" | "TEXT";
  mimeType: string | null;
  fileName: string | null;
  sourceText: string | null;
  note: string | null;
  method: string | null;
  initial: ImportDraft;
  /** The saved draft's version (its updatedAt), for edits kept on this device. */
  version: string;
  trip: { id: string; destination: string } | null;
  contactId: string | null;
  convertedTripId: string | null;
};

const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
const numOrNull = (v: string) => {
  if (v.trim() === "") return null;
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};

export function ImportReview(p: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<ImportDraft>(p.initial);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [view, setView] = useState<"original" | "text">(p.sourceKind === "TEXT" ? "text" : "original");
  const [pane, setPane] = useState<"original" | "details">("details");
  const [target, setTarget] = useState<"new" | "trip">(p.trip ? "trip" : "new");
  const [replaceItinerary, setReplaceItinerary] = useState(true);
  const [converting, startConvert] = useTransition();
  const first = useRef(true);
  // Set while converting: the debounced autosave must not write to an import
  // that has just become a proposal.
  const convertingRef = useRef(false);
  const readOnly = p.status === "CONVERTED";

  // Edits stay on this device until the server has them, so a failed save,
  // a closed tab or a deploy mid-review loses nothing (see unsaved-edits).
  const keepKey = `import:${p.id}`;
  const serverVersion = useRef(p.version);
  // tripOS was deployed while this page was open: saving works again only
  // after a reload, so stop trying (the edits are kept).
  const [stale, setStale] = useState(false);
  const [retry, setRetry] = useState(0);
  const failures = useRef(0);
  const waiting = useRef(false); // a save failed and the edits are only on this device

  // Bring back edits that never reached the server.
  useEffect(() => {
    if (readOnly) return dropEdits(keepKey);
    const kept = keptEdits<ImportDraft>(keepKey);
    const restore = editsToRestore(kept, p.version, p.initial);
    if (!kept || !restore) return dropEdits(keepKey);
    setDraft(restore);
    const at = new Date(kept.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    // A tick later: the toaster comes after the page in the layout, so it only
    // starts listening once this first render's effects have run.
    const later = setTimeout(() =>
      toast.info(`Brought back your unsaved edits from ${at}.`, {
        duration: 10000,
        action: {
          label: "Discard",
          onClick: () => {
            dropEdits(keepKey);
            setDraft(p.initial);
          },
        },
      })
    );
    return () => clearTimeout(later);
    // Once, on open: later changes to the props come from this page's own saves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autosave the review (debounced).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (readOnly) return;
    keepEdits(keepKey, draft, serverVersion.current);
    if (stale) return setSaved("error");
    setSaved("saving");
    const t = setTimeout(() => {
      if (convertingRef.current) return;
      saveImportDraftAction(p.id, draft)
        .then((r) => {
          serverVersion.current = r.version;
          settleEdits(keepKey, draft, r.version);
          failures.current = 0;
          waiting.current = false;
          toast.dismiss("import-save");
          setSaved("saved");
        })
        .catch((e) => {
          setSaved("error");
          waiting.current = true;
          if (isNewVersionError(e)) setStale(true);
          // A dropped connection or a server hiccup: try again, backing off.
          // (A refusal, like a plan that has ended, won't change on retry.)
          else if (!isUserError(e) && failures.current < RETRY_DELAYS_MS.length)
            setTimeout(() => setRetry((n) => n + 1), RETRY_DELAYS_MS[failures.current++]);
          toast.error(errorMessage(e, "Couldn't save. Your edits are kept on this device."), { id: "import-save" });
        });
    }, 1200);
    return () => clearTimeout(t);
    // keepKey follows p.id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, p.id, readOnly, stale, retry]);

  // Back online: save what's waiting straight away.
  useEffect(() => {
    const online = () => {
      if (!waiting.current) return;
      failures.current = 0;
      setRetry((n) => n + 1);
    };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);

  function edit(fn: (d: ImportDraft) => void) {
    if (readOnly) return;
    setDraft((d) => {
      const next = structuredClone(d);
      fn(next);
      return next;
    });
  }

  const plan = useMemo(() => planProposal(draft), [draft]);
  const issues = useMemo(() => [...checkExtraction(draft), ...plan.checks], [draft, plan]);
  const issueAt = (path: string) => issues.find((i) => i.path === path);
  const priced = useMemo(
    () =>
      plan.options.map((o) => ({
        name: o.name,
        summary: computePricing({ items: o.items, markupPct: o.markupPct, markupFixed: o.markupFixed, roundTo: o.roundTo }),
      })),
    [plan],
  );
  const travellers = payingTravellers(draft) ?? 0;
  const opts = optionNames(draft);
  const choice = useMemo(() => offerChoice(draft), [draft]);
  const titleOf = (name: string) => draft.options.find((o) => o.name === name)?.title ?? null;
  const foreign = [...new Set([...draft.pricing.lines.map((l) => l.currency), ...draft.pricing.taxes.map((t) => t.currency)])].filter((c) => c !== "INR");

  function jump(i: ImportIssue) {
    setPane("details");
    const el = document.getElementById(`f-${i.path}`) ?? document.getElementById(`f-${i.path.split(".").slice(0, 2).join(".")}`) ?? document.getElementById(`f-${i.path.split(".")[0]}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) el.focus({ preventScroll: true });
  }

  function convert() {
    convertingRef.current = true;
    startConvert(async () => {
      try {
        // The last edits may still be waiting for the autosave delay: save
        // them first, or the proposal is built from the previous prices.
        if (!readOnly) {
          await saveImportDraftAction(p.id, draft);
          setSaved("saved");
        }
        const r = await convertImportAction({
          id: p.id,
          tripId: target === "trip" ? p.trip?.id ?? null : null,
          contactId: target === "new" ? p.contactId : null,
          replaceItinerary: target === "trip" ? replaceItinerary : undefined,
        });
        dropEdits(keepKey);
        toast.success("Proposal created — review it in the quote builder, then send");
        router.push(`/trips/${r.tripId}`);
      } catch (e) {
        convertingRef.current = false;
        if (isNewVersionError(e)) setStale(true);
        toast.error(errorMessage(e, "Couldn't create the proposal"));
      }
    });
  }

  function remove() {
    if (!confirm("Delete this import and its stored file? Proposals already made from it stay.")) return;
    startConvert(async () => {
      try {
        await deleteImportAction(p.id);
        dropEdits(keepKey);
        router.push("/imports");
      } catch (e) {
        toast.error(errorMessage(e, "Couldn't delete"));
      }
    });
  }

  const c: FieldCtx = {
    readOnly,
    ring: (path) => {
      const i = issueAt(path);
      return i ? SEV[i.severity].ring : "";
    },
    title: (path) => issueAt(path)?.message,
  };
  const ring = c.ring;

  const counts = { missing: 0, conflict: 0, uncertain: 0 } as Record<IssueSeverity, number>;
  issues.forEach((i) => (counts[i.severity] += 1));
  const fileUrl = `/api/supplier-imports/${p.id}/file`;

  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="tc-eyebrow">Supplier quote · review</p>
          <h1 className="truncate font-display text-2xl text-ink md:text-3xl">
            {draft.trip.destination || "Untitled quote"}
            {travellers ? <span className="text-muted"> · {travellers} pax</span> : null}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {p.method === "ai" ? "Read by AI" : p.method === "text" ? "Read from the document’s text (no AI)" : "Not read automatically — fill in the details"}
            {" · "}
            {readOnly ? "Proposal created" : saved === "saving" ? "Saving…" : saved === "saved" ? "All changes saved" : saved === "error" ? (stale ? "Not saved yet · kept on this device · reload to save" : "Not saved yet · kept on this device") : "Edits save automatically"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={remove} disabled={converting}>
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
          {readOnly && p.convertedTripId ? (
            <Button variant="accent" size="sm" onClick={() => router.push(`/trips/${p.convertedTripId}`)}>
              <Eye className="h-3.5 w-3.5" />
              Open the trip
            </Button>
          ) : null}
        </div>
      </div>
      {p.note ? (
        <p className="rounded-lg border border-[var(--gold-line)] bg-gold-soft px-3 py-2 text-sm text-ink">{p.note}</p>
      ) : null}

      {/* phone: switch panes */}
      <div className="flex gap-1 rounded-full border border-line bg-paper p-1 lg:hidden w-fit">
        {(["details", "original"] as const).map((x) => (
          <button key={x} onClick={() => setPane(x)} className={cn("rounded-full px-4 py-1.5 text-sm font-medium", pane === x ? "bg-inkwash text-[var(--on-dark)]" : "text-muted")}>
            {x === "details" ? "What we read" : "Original"}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* ORIGINAL */}
        <section className={cn("lg:sticky lg:top-20 lg:block lg:h-[calc(100vh-7rem)]", pane === "original" ? "block" : "hidden")} aria-label="Original quote">
          <div className="flex h-[75vh] flex-col overflow-hidden rounded-xl border border-line bg-paper lg:h-full">
            <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted">
                <Lock className="h-3 w-3 shrink-0" />
                <span className="truncate">{p.fileName ?? (p.sourceKind === "TEXT" ? "Pasted text" : "Original")} · private</span>
              </span>
              {p.sourceKind !== "TEXT" && p.sourceText ? (
                <div className="flex gap-1 text-xs">
                  <button onClick={() => setView("original")} className={cn("rounded px-2 py-0.5", view === "original" ? "bg-paper-2 font-medium text-ink" : "text-muted")}>Document</button>
                  <button onClick={() => setView("text")} className={cn("rounded px-2 py-0.5", view === "text" ? "bg-paper-2 font-medium text-ink" : "text-muted")}>Text</button>
                </div>
              ) : null}
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-paper-2">
              {view === "text" || p.sourceKind === "TEXT" ? (
                <pre className="whitespace-pre-wrap break-words p-4 font-sans text-[13px] leading-relaxed text-ink">{p.sourceText}</pre>
              ) : p.mimeType === "application/pdf" ? (
                <iframe src={fileUrl} title="Supplier quote PDF" className="h-full w-full" />
              ) : p.mimeType === "image/heic" ? (
                <div className="p-6 text-sm text-muted">HEIC photos can’t be shown in this browser. <a className="underline" href={fileUrl} target="_blank" rel="noreferrer">Open the photo</a>.</div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fileUrl} alt="Supplier quote" className="mx-auto max-w-full" />
              )}
            </div>
          </div>
        </section>

        {/* DETAILS */}
        <section className={cn("space-y-4 lg:block", pane === "details" ? "block" : "hidden")} aria-label="What we read">
          {/* issues */}
          <div className="rounded-xl border border-line bg-paper p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-ink">{issues.length ? `${issues.length} ${issues.length === 1 ? "thing" : "things"} to check` : "Nothing flagged"}</p>
              {(["missing", "conflict", "uncertain"] as const).map((s) =>
                counts[s] ? (
                  <span key={s} className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", SEV[s].chip)}>{counts[s]} {SEV[s].label.toLowerCase()}</span>
                ) : null,
              )}
            </div>
            {issues.length ? (
              <ul className="mt-2 max-h-52 space-y-1 overflow-auto pr-1">
                {issues.map((i, k) => {
                  const S = SEV[i.severity];
                  return (
                    <li key={k}>
                      <button onClick={() => jump(i)} className="flex w-full items-start gap-2 rounded-md px-1.5 py-1 text-left text-sm hover:bg-paper-2">
                        <span className={cn("mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full", S.chip)}><S.Icon className="h-2.5 w-2.5" /></span>
                        <span className="text-ink-2">{i.message}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted">Still compare the prices with the original before sending.</p>
            )}
          </div>

          {/* trip & travellers */}
          <Card title="Trip and travellers">
            <div className={DATE_FIELDS}>
              <Txt c={c} path="trip.destination" label="Destination" value={draft.trip.destination} onChange={(v) => edit((d) => void (d.trip.destination = v || null))} className="col-span-full" />
              <Txt c={c} path="trip.startDate" label="Start date" type="date" value={draft.trip.startDate} onChange={(v) => edit((d) => void (d.trip.startDate = v || null))} />
              <Txt c={c} path="trip.endDate" label="End date" type="date" value={draft.trip.endDate} onChange={(v) => edit((d) => void (d.trip.endDate = v || null))} />
            </div>
            <div className={cn(SMALL_FIELDS, "mt-2")}>
              <Txt c={c} path="trip.nights" label="Nights" type="number" value={draft.trip.nights} onChange={(v) => edit((d) => void (d.trip.nights = numOrNull(v)))} />
              <Txt c={c} path="trip.days" label="Days" type="number" value={draft.trip.days} onChange={(v) => edit((d) => void (d.trip.days = numOrNull(v)))} />
              <Txt c={c} path="travellers.adults" label="Adults" type="number" value={draft.travellers.adults} onChange={(v) => edit((d) => void (d.travellers.adults = numOrNull(v)))} />
              <Txt c={c} path="travellers.children" label="Children" type="number" value={draft.travellers.children} onChange={(v) => edit((d) => void (d.travellers.children = numOrNull(v)))} />
              <Txt c={c} path="travellers.childAges" label="Child ages" value={draft.travellers.childAges.join(", ")} placeholder="e.g. 6, 9" onChange={(v) => edit((d) => void (d.travellers.childAges = v.split(/[,\s]+/).map(Number).filter((n) => Number.isFinite(n) && n >= 0 && n < 18)))} />
              <Txt c={c} path="travellers.infants" label="Infants" type="number" value={draft.travellers.infants} onChange={(v) => edit((d) => void (d.travellers.infants = numOrNull(v)))} />
              <Txt c={c} path="travellers.rooms" label="Rooms" type="number" value={draft.travellers.rooms} onChange={(v) => edit((d) => void (d.travellers.rooms = numOrNull(v)))} />
            </div>
          </Card>

          {/* prices */}
          <Card title="Supplier prices" id="f-pricing.lines" ringClass={ring("pricing.lines")} hint="Net rates · never shown to the customer">
            <div className="space-y-2">
              {draft.pricing.lines.map((l, i) => (
                <div key={i} className="rounded-lg border border-line bg-paper-2 p-2">
                  <div className={FIELDS}>
                    <Txt c={c} path={`pricing.lines.${i}.label`} label="What" value={l.label} onChange={(v) => edit((d) => void (d.pricing.lines[i].label = v))} className="col-span-2" />
                    <label className="block space-y-0.5">
                      <span className="text-[11px] font-medium text-muted">Category</span>
                      <select disabled={readOnly} value={l.category} onChange={(e) => edit((d) => void (d.pricing.lines[i].category = e.target.value as LineItemCategory))} className="block h-8 w-full rounded-md border border-line bg-paper px-1.5 text-sm">
                        {CATS.map((c) => <option key={c} value={c}>{c === "Package" ? "Land package" : c}</option>)}
                      </select>
                    </label>
                    <Txt c={c} path={`pricing.lines.${i}.option`} label="Option" value={l.option} placeholder="All options" onChange={(v) => edit((d) => void (d.pricing.lines[i].option = v.trim() || null))} />
                    <Txt c={c} path={`pricing.lines.${i}.amount`} label="Amount" type="number" value={l.amount} placeholder="not stated" onChange={(v) => edit((d) => void (d.pricing.lines[i].amount = numOrNull(v)))} />
                    <label className="block space-y-0.5">
                      <span className="text-[11px] font-medium text-muted">Currency</span>
                      <select id={`f-pricing.lines.${i}.currency`} disabled={readOnly} value={l.currency} onChange={(e) => edit((d) => void (d.pricing.lines[i].currency = e.target.value))} className={cn("block h-8 w-full rounded-md border border-line bg-paper px-1.5 text-sm", ring(`pricing.lines.${i}.currency`))}>
                        {IMPORT_CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[11px] font-medium text-muted">Priced</span>
                      <select disabled={readOnly} value={l.basis} onChange={(e) => edit((d) => void (d.pricing.lines[i].basis = e.target.value as PriceBasis))} className="block h-8 w-full rounded-md border border-line bg-paper px-1.5 text-sm">
                        {PRICE_BASES.map((b) => <option key={b} value={b}>{BASIS_LABEL[b]}</option>)}
                      </select>
                    </label>
                    <Txt c={c} path={`pricing.lines.${i}.units`} label="× Units" type="number" value={l.units} placeholder={l.basis === "PER_PERSON" && travellers ? String(travellers) : "1"} onChange={(v) => edit((d) => void (d.pricing.lines[i].units = numOrNull(v)))} />
                    <Txt c={c} path={`pricing.lines.${i}.markupPct`} label="Markup %" type="number" value={l.markupPct} placeholder={String(draft.review.markupPct)} onChange={(v) => edit((d) => void (d.pricing.lines[i].markupPct = numOrNull(v)))} />
                  </div>
                  <div className="mt-1 flex items-start justify-between gap-2">
                    <p className="min-w-0 text-[11px] text-muted">{l.sourceText ? <>Read from: “<span className="italic">{l.sourceText}</span>”</> : "Added by you"}</p>
                    {!readOnly ? (
                      <button onClick={() => edit((d) => void d.pricing.lines.splice(i, 1))} className="shrink-0 text-[11px] text-muted hover:text-bad" aria-label={`Remove price line ${l.label}`}>Remove</button>
                    ) : null}
                  </div>
                </div>
              ))}
              {!readOnly ? (
                <Button variant="outline" size="sm" onClick={() => edit((d) => void d.pricing.lines.push({ label: "", category: "Package", amount: null, currency: d.currency || "INR", basis: "PER_PERSON", units: null, option: null, markupPct: null, sourceText: null }))}>
                  <Plus className="h-3.5 w-3.5" />Add price line
                </Button>
              ) : null}
            </div>
            <div className="mt-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Supplier taxes</p>
              {draft.pricing.taxes.map((t, i) => (
                <div key={i} id={`f-pricing.taxes.${i}`} className={cn("grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] items-end gap-1.5 rounded-md", ring(`pricing.taxes.${i}`))}>
                  <Txt c={c} path={`pricing.taxes.${i}.label`} label="Tax" value={t.label} onChange={(v) => edit((d) => void (d.pricing.taxes[i].label = v))} />
                  <Txt c={c} path={`pricing.taxes.${i}.ratePct`} label="Rate %" type="number" value={t.ratePct} onChange={(v) => edit((d) => void (d.pricing.taxes[i].ratePct = numOrNull(v)))} />
                  <Txt c={c} path={`pricing.taxes.${i}.amount`} label="Or amount" type="number" value={t.amount} onChange={(v) => edit((d) => void (d.pricing.taxes[i].amount = numOrNull(v)))} />
                  <label className="flex h-8 items-center gap-1.5 whitespace-nowrap text-xs text-ink">
                    <input type="checkbox" disabled={readOnly} checked={t.included} onChange={(e) => edit((d) => void (d.pricing.taxes[i].included = e.target.checked))} />
                    In prices
                  </label>
                  {!readOnly ? <button onClick={() => edit((d) => void d.pricing.taxes.splice(i, 1))} className="h-8 justify-self-start text-[11px] text-muted hover:text-bad">Remove</button> : null}
                </div>
              ))}
              {!readOnly ? (
                <button className="text-xs text-muted underline underline-offset-4 hover:text-ink" onClick={() => edit((d) => void d.pricing.taxes.push({ label: "GST", ratePct: null, amount: null, currency: d.currency || "INR", included: false }))}>+ Add a tax</button>
              ) : null}
              <div className={cn(DATE_FIELDS, "pt-1")}>
                <Txt c={c} path="pricing.statedTotal" label="Supplier’s stated total" type="number" value={draft.pricing.statedTotal} onChange={(v) => edit((d) => void (d.pricing.statedTotal = numOrNull(v)))} />
                <label className="block space-y-0.5">
                  <span className="text-[11px] font-medium text-muted">Total is</span>
                  <select disabled={readOnly} value={draft.pricing.statedTotalBasis} onChange={(e) => edit((d) => void (d.pricing.statedTotalBasis = e.target.value as "TOTAL" | "PER_PERSON"))} className="block h-8 w-full rounded-md border border-line bg-paper px-1.5 text-sm">
                    <option value="TOTAL">For everyone</option>
                    <option value="PER_PERSON">Per person</option>
                  </select>
                </label>
                <Txt c={c} path="pricing.validUntil" label="Rates valid until" type="date" value={draft.pricing.validUntil} onChange={(v) => edit((d) => void (d.pricing.validUntil = v || null))} />
              </div>
              <p className="text-[11px] text-muted">
                Your proposal will say it’s valid until{" "}
                <span className="font-medium text-ink">
                  {new Date(proposalValidUntil(new Date(), draft.pricing.validUntil)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                </span>
                {cappedBySupplier(new Date(), draft.pricing.validUntil) ? ", when the supplier’s rates end." : " (14 days; it moves on if you edit the price later, but never past the supplier’s date)."}
              </p>
            </div>
          </Card>

          {/* which supplier options the customer sees */}
          {choice.all.length > 1 ? (
            <Card title="Offer to customer" id="f-options" ringClass={ring("options")} hint={`Offering ${choice.offered.length} of ${choice.all.length} · up to ${MAX_OPTIONS}`}>
              {choice.suggested ? (
                <p className="mb-2 text-xs text-muted">
                  The supplier sent {choice.all.length} options and a proposal holds up to {MAX_OPTIONS}, so we picked a spread from the cheapest to the dearest. Change the ticks to offer others.
                </p>
              ) : null}
              <div className="space-y-1">
                {choice.all.map((o) => {
                  const on = choice.offered.includes(o.name);
                  const full = !on && choice.offered.length >= MAX_OPTIONS;
                  const inr = draft.pricing.lines.filter((l) => l.option === o.name).every((l) => l.currency === "INR");
                  return (
                    <label key={o.name} className={cn("flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-sm", on ? "bg-paper-2" : "bg-paper", full && "opacity-60")}>
                      <input
                        type="checkbox"
                        disabled={readOnly || full}
                        checked={on}
                        onChange={(e) =>
                          edit((d) => {
                            const set = new Set(offerChoice(d).offered);
                            if (e.target.checked) set.add(o.name);
                            else set.delete(o.name);
                            d.review.offer = choice.all.map((x) => x.name).filter((n) => set.has(n));
                          })
                        }
                      />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium text-ink">{o.title ?? o.name}</span>
                        {o.title ? <span className="text-muted"> · {o.name}</span> : null}
                      </span>
                      {o.price !== null && inr ? <span className="shrink-0 font-mono text-xs tabular-nums text-muted">cost {formatINR(o.price)}</span> : null}
                    </label>
                  );
                })}
              </div>
              {choice.offered.length >= MAX_OPTIONS && choice.all.length > MAX_OPTIONS ? (
                <p className="mt-1.5 text-[11px] text-muted">Untick one to offer a different option instead.</p>
              ) : null}
            </Card>
          ) : null}

          {/* your pricing */}
          <Card title="Your pricing" hint="Selling price = cost + markup">
            <div className={FIELDS}>
              <Txt c={c} path="review.markupPct" label="Markup %" type="number" value={draft.review.markupPct} onChange={(v) => edit((d) => void (d.review.markupPct = Math.max(0, Math.min(500, numOrNull(v) ?? 0))))} />
              <Txt c={c} path="review.markupFixed" label="Fixed markup ₹" type="number" value={draft.review.markupFixed || ""} onChange={(v) => edit((d) => void (d.review.markupFixed = Math.max(0, numOrNull(v) ?? 0)))} />
              <label className="block space-y-0.5">
                <span className="text-[11px] font-medium text-muted">Round up to</span>
                <select disabled={readOnly} value={draft.review.roundTo} onChange={(e) => edit((d) => void (d.review.roundTo = Number(e.target.value)))} className="block h-8 w-full rounded-md border border-line bg-paper px-1.5 text-sm">
                  {ROUND_STEPS.map((n) => <option key={n} value={n}>{n ? `₹${n.toLocaleString("en-IN")}` : "Exact"}</option>)}
                </select>
              </label>
              {foreign.map((cur) => (
                <Txt c={c} key={cur} path={`review.fx.${cur}`} label={`₹ per ${cur}`} type="number" value={draft.review.fxRates[cur] ?? ""} placeholder="today’s rate" onChange={(v) => edit((d) => {
                  const n = numOrNull(v);
                  if (n && n > 0) d.review.fxRates[cur] = n;
                  else delete d.review.fxRates[cur];
                })} />
              ))}
            </div>
            {foreign.length ? <p className="mt-1.5 text-[11px] text-muted">Use the rate you’ll actually pay the supplier at (bank or forex card), not a guess.</p> : null}

            <div className="mt-3 space-y-2">
              {priced.map((o, i) => (
                <div key={i} className="rounded-lg bg-inkwash px-4 py-3 text-[var(--on-dark)]">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">{o.name ?? "Package"}</span>
                    <span className="font-mono text-lg tabular-nums">{formatINR(o.summary.sellingPrice)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap justify-between gap-x-4 gap-y-0.5 font-mono text-[11px] tabular-nums text-on-dark/70">
                    <span>Cost {formatINR(o.summary.totalCost)}</span>
                    <span>Markup +{formatINR(o.summary.markupAmount)}{o.summary.roundingAmount ? ` · rounding +${formatINR(o.summary.roundingAmount)}` : ""}</span>
                    <span>Profit {formatINR(o.summary.profit)}</span>
                    {travellers ? <span>{formatINR(Math.round(o.summary.sellingPrice / travellers))} / person</span> : null}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* hotels */}
          <Card title="Hotels" id="f-hotels" ringClass={ring("hotels")} hint={opts.length ? `Options: ${opts.map((n) => (titleOf(n) ? `${n} (${titleOf(n)})` : n)).join(", ")}` : undefined}>
            <div className="space-y-2">
              {draft.hotels.map((h, i) => (
                <div key={i} className={cn(FIELDS, "rounded-lg border border-line bg-paper-2 p-2")}>
                  <Txt c={c} path={`hotels.${i}.name`} label="Hotel" value={h.name} onChange={(v) => edit((d) => void (d.hotels[i].name = v || null))} className="col-span-2" />
                  <Txt c={c} path={`hotels.${i}.city`} label="City" value={h.city} onChange={(v) => edit((d) => void (d.hotels[i].city = v || null))} />
                  <Txt c={c} path={`hotels.${i}.nights`} label="Nights" type="number" value={h.nights} onChange={(v) => edit((d) => void (d.hotels[i].nights = numOrNull(v)))} />
                  <Txt c={c} path={`hotels.${i}.roomType`} label="Room" value={h.roomType} onChange={(v) => edit((d) => void (d.hotels[i].roomType = v || null))} className="col-span-2" />
                  <Txt c={c} path={`hotels.${i}.option`} label="Option" value={h.option} placeholder="All" onChange={(v) => edit((d) => void (d.hotels[i].option = v.trim() || null))} />
                  <Txt c={c} path={`hotels.${i}.mealPlan`} label="Meal plan" value={h.mealPlan} placeholder="CP / MAP / AP" onChange={(v) => edit((d) => void (d.hotels[i].mealPlan = v || null))} />
                  <Txt c={c} path={`hotels.${i}.category`} label="Category" value={h.category} onChange={(v) => edit((d) => void (d.hotels[i].category = v || null))} />
                  <Txt c={c} path={`hotels.${i}.rooms`} label="Rooms" type="number" value={h.rooms} onChange={(v) => edit((d) => void (d.hotels[i].rooms = numOrNull(v)))} />
                  {!readOnly ? <button onClick={() => edit((d) => void d.hotels.splice(i, 1))} className="self-end text-[11px] text-muted hover:text-bad">Remove</button> : null}
                </div>
              ))}
              {!readOnly ? (
                <Button variant="outline" size="sm" onClick={() => edit((d) => void d.hotels.push({ city: null, name: null, category: null, roomType: null, rooms: null, nights: null, checkIn: null, checkOut: null, mealPlan: null, option: null }))}>
                  <Plus className="h-3.5 w-3.5" />Add hotel
                </Button>
              ) : null}
            </div>
          </Card>

          {/* days */}
          <Card title="Day by day" id="f-days" ringClass={ring("days")} hint="Supplier names and contacts are removed automatically">
            <div className="space-y-2">
              {draft.days.map((day, i) => (
                <div key={`${i}-${draft.days.length}`} className="rounded-lg border border-line bg-paper-2 p-2">
                  <div className="flex flex-wrap gap-1.5">
                    <Txt c={c} path={`days.${i}.day`} label="Day" type="number" value={day.day} onChange={(v) => edit((d) => void (d.days[i].day = Math.max(1, numOrNull(v) ?? 1)))} className="w-[4.5rem] shrink-0" />
                    <Txt c={c} path={`days.${i}.city`} label="City" value={day.city} onChange={(v) => edit((d) => void (d.days[i].city = v || null))} className="min-w-[7rem] flex-1" />
                    <Txt c={c} path={`days.${i}.meals`} label="Meals" value={day.meals} placeholder="B, D" onChange={(v) => edit((d) => void (d.days[i].meals = v || null))} className="w-20 shrink-0" />
                    <Txt c={c} path={`days.${i}.title`} label="Title" value={day.title} onChange={(v) => edit((d) => void (d.days[i].title = v || null))} className="basis-full" />
                  </div>
                  <Textarea rows={2} defaultValue={day.description ?? ""} disabled={readOnly} aria-label={`Day ${day.day} description`} onBlur={(e) => edit((d) => void (d.days[i].description = e.target.value.trim() || null))} className="mt-1.5 text-sm" />
                  <div className="mt-1 flex justify-between gap-2">
                    <Input defaultValue={day.activities.join(", ")} disabled={readOnly} aria-label={`Day ${day.day} activities`} placeholder="Sights and tours, comma separated" onBlur={(e) => edit((d) => void (d.days[i].activities = e.target.value.split(",").map((x) => x.trim()).filter(Boolean)))} className="h-8 text-xs" />
                    {!readOnly ? <button onClick={() => edit((d) => void d.days.splice(i, 1))} className="shrink-0 text-[11px] text-muted hover:text-bad">Remove</button> : null}
                  </div>
                </div>
              ))}
              {!readOnly ? (
                <Button variant="outline" size="sm" onClick={() => edit((d) => void d.days.push({ day: (d.days[d.days.length - 1]?.day ?? 0) + 1, date: null, city: null, title: null, description: null, activities: [], transfers: [], meals: null }))}>
                  <Plus className="h-3.5 w-3.5" />Add day
                </Button>
              ) : null}
            </div>
          </Card>

          {/* inclusions & terms */}
          <Card title="Inclusions and terms">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
              <div className="space-y-1.5">
                <ListBox c={c} key={`inc-${p.id}`} path="inclusions" label="Included" hint="one per line" value={draft.inclusions} onChange={(v) => edit((d) => void (d.inclusions = v))} />
                {plan.addedInclusions.length ? (
                  <div className="rounded-md bg-paper-2 px-2.5 py-2 text-[11px] text-muted">
                    <p className="font-medium text-ink-2">Also listed as included, from this quote’s stays and transport:</p>
                    <ul className="mt-0.5 list-disc pl-4">
                      {plan.addedInclusions.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                    <p className="mt-0.5">Write your own line for any of these above to replace it.</p>
                  </div>
                ) : null}
              </div>
              <ListBox c={c} key={`exc-${p.id}`} path="exclusions" label="Not included" hint="one per line" value={draft.exclusions} onChange={(v) => edit((d) => void (d.exclusions = v))} />
              <ListBox c={c} key={`can-${p.id}`} path="cancellationPolicy" label="Cancellation policy" hint="shown to the customer" value={draft.cancellationPolicy} onChange={(v) => edit((d) => void (d.cancellationPolicy = v))} />
              <ListBox c={c} key={`not-${p.id}`} path="importantNotes" label="Good to know" hint="visas, check-in, local fees · shown to the customer" value={draft.importantNotes} onChange={(v) => edit((d) => void (d.importantNotes = v))} />
              <ListBox c={c} key={`pay-${p.id}`} path="paymentTerms" label="Supplier payment terms" hint="internal notes only" value={draft.paymentTerms} onChange={(v) => edit((d) => void (d.paymentTerms = v))} rows={3} />
              <label className="flex items-start gap-2 self-start rounded-lg border border-line bg-paper-2 p-3 text-sm">
                <input type="checkbox" className="mt-1" disabled={readOnly} checked={draft.review.showPolicies} onChange={(e) => edit((d) => void (d.review.showPolicies = e.target.checked))} />
                <span>
                  <span className="font-medium text-ink">Show the cancellation policy and notes on the proposal</span>
                  <span className="block text-xs text-muted">Above your agency’s own booking terms. Recommended: customers must see the cancellation rules before paying.</span>
                </span>
              </label>
            </div>
          </Card>

          {/* supplier (private) */}
          <Card title="Supplier" hint="Private · internal notes only">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2">
              <Txt c={c} path="supplier.name" label="Company" value={draft.supplier.name} onChange={(v) => edit((d) => void (d.supplier.name = v || null))} />
              <Txt c={c} path="supplier.contactPerson" label="Contact" value={draft.supplier.contactPerson} onChange={(v) => edit((d) => void (d.supplier.contactPerson = v || null))} />
              <Txt c={c} path="supplier.reference" label="Quote ref" value={draft.supplier.reference} onChange={(v) => edit((d) => void (d.supplier.reference = v || null))} />
              <Txt c={c} path="supplier.phone" label="Phone" value={draft.supplier.phone} onChange={(v) => edit((d) => void (d.supplier.phone = v || null))} />
              <Txt c={c} path="supplier.email" label="Email" value={draft.supplier.email} onChange={(v) => edit((d) => void (d.supplier.email = v || null))} />
              <Txt c={c} path="supplier.website" label="Website" value={draft.supplier.website} onChange={(v) => edit((d) => void (d.supplier.website = v || null))} />
            </div>
          </Card>

          {/* make the proposal */}
          {!readOnly ? (
            <div className="sticky bottom-3 z-10 rounded-xl border border-line bg-paper p-4 shadow-lift">
              {plan.leaks.length ? (
                <div className="mb-3 rounded-lg border border-bad/30 bg-bad-soft p-3 text-sm">
                  <p className="inline-flex items-center gap-1.5 font-medium text-bad"><ShieldAlert className="h-4 w-4" />{plan.leaks.every((l) => l.kind === "internal") ? "Internal notes in customer text" : "Supplier or internal details in customer text"}</p>
                  <ul className="mt-1 list-disc pl-5 text-xs text-ink-2">
                    {plan.leaks.slice(0, 6).map((l, i) => <li key={i}>{l.where}: {l.kind === "cost" ? "a supplier cost figure" : l.kind === "trade" ? "trade wording" : l.kind === "internal" ? "a note for your team" : `the supplier’s ${l.kind}`} (“{l.text.slice(0, 60)}”)</li>)}
                  </ul>
                  <p className="mt-1 text-xs text-muted">Edit those lines above. You can still create the proposal, but check it before sending.</p>
                </div>
              ) : null}
              {plan.blockers.length ? (
                <div className="mb-3 text-sm">
                  <p className="font-medium text-ink">Before the proposal can be made:</p>
                  <ul className="mt-1 list-disc pl-5 text-xs text-bad">
                    {plan.blockers.slice(0, 6).map((b) => <li key={b}>{b}</li>)}
                  </ul>
                </div>
              ) : null}
              {p.trip ? (
                <div className="mb-3 flex flex-col gap-1.5 text-sm">
                  <label className="flex items-center gap-2"><input type="radio" checked={target === "trip"} onChange={() => setTarget("trip")} />Add to {p.trip.destination}</label>
                  {target === "trip" ? (
                    <label className="ml-6 flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={replaceItinerary} onChange={(e) => setReplaceItinerary(e.target.checked)} />Replace the trip’s day-by-day with this quote’s</label>
                  ) : null}
                  <label className="flex items-center gap-2"><input type="radio" checked={target === "new"} onChange={() => setTarget("new")} />Create a new trip</label>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted">
                  {plan.options.length > 1 ? `${plan.options.length} options on one link, each with its own price.` : "One priced proposal."} Supplier name, contacts and net rates stay internal.
                </p>
                <Button variant="accent" onClick={convert} disabled={converting || plan.blockers.length > 0 || stale} title={stale ? "tripOS was updated: reload the page first. Your edits are kept." : undefined}>
                  {converting ? <Loader2 className="h-4 w-4 animate-spin" /> : plan.blockers.length ? <X className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                  Create branded proposal
                </Button>
              </div>
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ink"><Check className="h-4 w-4 text-ok" />The proposal was created from this quote.</p>
          )}
          <p className="flex items-center gap-1.5 text-[11px] text-muted"><FileText className="h-3 w-3" />AI can misread scans. Prices, dates and availability come only from your supplier — confirm before you send.</p>
        </section>
      </div>
    </div>
  );
}

// Field rows wrap by the space the column actually has, not by the window's
// width: beside the PDF on a laptop this column is ~400px wide, and a fixed
// 12-column row there cut "42500" to "4250" and dates to "14/02/202".
const FIELDS = "grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-1.5";
const DATE_FIELDS = "grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2";
const SMALL_FIELDS = "grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2";

type FieldCtx = { readOnly: boolean; ring: (path: string) => string; title: (path: string) => string | undefined };

function Txt({ c, path, label, value, onChange, className, placeholder, type = "text" }: { c: FieldCtx; path: string; label: string; value: string | number | null; onChange: (v: string) => void; className?: string; placeholder?: string; type?: string }) {
  return (
    <label className={cn("block space-y-0.5", className)}>
      <span className="text-[11px] font-medium text-muted">{label}</span>
      <Input
        id={`f-${path}`}
        type={type}
        value={value ?? ""}
        placeholder={placeholder}
        disabled={c.readOnly}
        onChange={(e) => onChange(e.target.value)}
        className={cn("h-8 px-2.5 text-sm", c.ring(path))}
        title={c.title(path)}
      />
    </label>
  );
}

function ListBox({ c, path, label, value, onChange, hint, rows = 4 }: { c: FieldCtx; path: string; label: string; value: string[]; onChange: (v: string[]) => void; hint?: string; rows?: number }) {
  return (
    <label className="block space-y-0.5">
      <span className="text-[11px] font-medium text-muted">{label}{hint ? <span className="font-normal"> · {hint}</span> : null}</span>
      <Textarea id={`f-${path}`} rows={rows} defaultValue={value.join("\n")} disabled={c.readOnly} onBlur={(e) => onChange(lines(e.target.value))} className={cn("text-sm", c.ring(path))} />
    </label>
  );
}

function Card({ title, hint, id, ringClass, children }: { title: string; hint?: string; id?: string; ringClass?: string; children: React.ReactNode }) {
  return (
    <div id={id} className={cn("rounded-xl border border-line bg-paper p-4", ringClass)}>
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}
