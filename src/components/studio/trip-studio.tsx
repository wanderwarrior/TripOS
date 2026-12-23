"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Eye,
  Loader2,
  MapPin,
  PenLine,
  Plus,
  Receipt,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ImageUpload } from "@/components/ui/image-upload";
import { SuggestInput } from "@/components/ui/suggest-input";
import { StockPhotoButton } from "@/components/stock-photo-button";
import { Swatches } from "@/components/proposals/template-gallery";
import { StudioPreview, type Device } from "@/components/studio/studio-preview";
import { saveItineraryAction } from "@/server/actions/itineraries";
import { activitiesFor, findActivity, normalize, searchCities } from "@/lib/catalog";
import { inferMealsFromPlan, readDay, type ItineraryContent, type ItineraryDay } from "@/lib/ai";
import { MEAL_PLANS } from "@/lib/meal-plans";
import { TEMPLATES, TEMPLATE_ORDER, type TemplateId } from "@/lib/templates";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { errorMessage, isNewVersionError } from "@/lib/action-error";
import { dropEdits, editsToRestore, keepEdits, keptEdits, settleEdits } from "@/lib/unsaved-edits";
import { cn } from "@/lib/utils";

const AUTOSAVE_MS = 1200;
const RETRY_MS = 5000;

type Status = "saved" | "saving" | "unsaved" | "error" | "conflict" | "stale";

/**
 * The itinerary customizer: simple controls on the left, the client's view
 * on the right, saved automatically. Days can be added, removed or
 * reordered in the detailed editor on the trip page.
 */
export function TripStudio({
  tripId,
  destination,
  travelType,
  initial,
  template: initialTemplate,
  canEdit,
  version: initialVersion = null,
}: {
  tripId: string;
  destination: string;
  travelType: string;
  initial: ItineraryContent;
  template: TemplateId;
  canEdit: boolean;
  /** The itinerary's updatedAt when loaded: saves are refused if it moved on. */
  version?: string | null;
}) {
  const router = useRouter();
  const [content, setContent] = useState<ItineraryContent>(() => ({
    ...initial,
    // Explicit meals, so changing a meal plan here updates the chips.
    days: initial.days.map((d) => readDay(d)),
  }));
  const [design, setDesign] = useState<TemplateId>(initialTemplate);
  const [open, setOpen] = useState<number | null>(0);
  const [focusDay, setFocusDay] = useState<{ day: number; at: number } | null>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [tab, setTab] = useState<"edit" | "preview">("edit");

  // --- autosave ------------------------------------------------------------------
  const [status, setStatus] = useState<Status>("saved");
  const latest = useRef(content);
  const edits = useRef(0);
  const saving = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const version = useRef<string | null>(initialVersion);
  // Set once another tab saved first: autosave stops so this stale copy
  // can't overwrite the newer itinerary.
  const conflicted = useRef(false);
  // Edits stay on this device until the server has them (see unsaved-edits).
  // Set once tripOS was deployed while this page was open: saving needs a
  // reload then, so autosave stops and only keeps the edits here.
  const keepKey = `studio:${tripId}`;
  const stale = useRef(false);
  const loaded = useRef(content);

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (conflicted.current) return;
    if (stale.current) {
      if (version.current) keepEdits(keepKey, latest.current, version.current);
      return;
    }
    if (saving.current) {
      await saving.current;
      if (edits.current === 0) return;
    }
    if (edits.current === 0) return;
    const pending = edits.current;
    const snapshot = latest.current;
    if (version.current) keepEdits(keepKey, snapshot, version.current);
    setStatus("saving");
    let failed = false;
    saving.current = (async () => {
      try {
        const res = await saveItineraryAction(tripId, snapshot, { baseVersion: version.current });
        if (!res.ok) {
          conflicted.current = true;
          setStatus("conflict");
          toast.error("This itinerary was changed in another tab or by a teammate.", {
            description: "Reload to get the latest version. Your last edits here were not saved.",
            duration: Infinity,
            action: { label: "Reload", onClick: () => window.location.reload() },
          });
          return;
        }
        version.current = res.version;
        settleEdits(keepKey, snapshot, res.version);
        // Edits made while saving stay pending for the next save.
        edits.current -= pending;
        setStatus(edits.current === 0 ? "saved" : "unsaved");
      } catch (e) {
        failed = true;
        if (isNewVersionError(e)) {
          // Retrying can't work until a reload; the toaster shows one lasting Reload notice.
          stale.current = true;
          setStatus("stale");
          toast.error(errorMessage(e, ""));
          return;
        }
        setStatus("error");
        // One toast, updated in place: autosave retries, so a dropped
        // connection must not stack a new error every few seconds.
        toast.error(errorMessage(e, "Couldn't save your changes. Check your connection; we'll keep trying."), { id: "studio-save" });
      } finally {
        saving.current = null;
      }
    })();
    await saving.current;
    if (!failed) toast.dismiss("studio-save");
    if (edits.current > 0 && !timer.current && !conflicted.current && !stale.current)
      timer.current = setTimeout(() => void flush(), failed ? RETRY_MS : AUTOSAVE_MS);
  }, [tripId, keepKey]);

  const update = useCallback(
    (fn: (c: ItineraryContent) => ItineraryContent) => {
      if (!canEdit) return;
      setContent((c) => {
        const next = fn(c);
        latest.current = next;
        return next;
      });
      edits.current += 1;
      setStatus(conflicted.current ? "conflict" : stale.current ? "stale" : "unsaved");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), AUTOSAVE_MS);
    },
    [canEdit, flush]
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // Bring back edits that never reached the server (a failed save, a closed
  // tab, a deploy mid-edit), if the server still has the version they were
  // made on.
  useEffect(() => {
    if (!canEdit || !initialVersion) return;
    const kept = keptEdits<ItineraryContent>(keepKey);
    const restore = editsToRestore(kept, initialVersion, loaded.current);
    if (!kept || !restore) return dropEdits(keepKey);
    update(() => restore);
    const at = new Date(kept.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    // A tick later: the toaster comes after the page in the layout, so it only
    // starts listening once this first render's effects have run.
    const later = setTimeout(() =>
      toast.info(`Brought back your unsaved edits from ${at}.`, {
        duration: 10000,
        action: { label: "Discard", onClick: () => update(() => loaded.current) },
      })
    );
    return () => clearTimeout(later);
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useUnsavedChanges(status === "unsaved" || status === "saving" || status === "error");
  // (A conflicted tab has nothing it can save, so leaving it never warns.)

  const updateDay = (i: number, patch: Partial<ItineraryDay>) =>
    update((c) => ({ ...c, days: c.days.map((d, j) => (j === i ? { ...d, ...patch } : d)) }));

  function chooseDesign(id: TemplateId) {
    setDesign(id);
    update((c) => ({ ...c, template: id }));
  }

  async function go(href: string) {
    await flush();
    router.push(href);
  }

  function toggleDay(i: number) {
    const next = open === i ? null : i;
    setOpen(next);
    if (next !== null) setFocusDay({ day: next + 1, at: Date.now() });
  }

  const photos = [content.coverImageUrl, ...content.days.map((d) => d.imageUrl)];

  return (
    <div className="flex h-[100dvh] flex-col bg-canvas">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-paper px-3 md:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => void go(`/trips/${tripId}`)}
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Trip</span>
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">Customize · {destination}</p>
            <SaveStatus status={status} canEdit={canEdit} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void go(`/trips/${tripId}#trip-tabs`)} className="hidden md:inline-flex">
            <PenLine className="h-3.5 w-3.5" />
            Detailed editor
          </Button>
          <Button variant="outline" size="sm" onClick={() => void go(`/trips/${tripId}#quote-editor`)} className="hidden md:inline-flex">
            <Receipt className="h-3.5 w-3.5" />
            Quote
          </Button>
          <Button variant="accent" size="sm" onClick={() => void go(`/trips/${tripId}/preview`)}>
            <Eye className="h-3.5 w-3.5" />
            Preview &amp; send
          </Button>
        </div>
      </header>

      <div className="flex shrink-0 border-b border-line bg-paper lg:hidden" role="tablist">
        {(["edit", "preview"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => {
              setTab(t);
              if (t === "preview") setDevice("phone");
            }}
            className={cn(
              "flex-1 py-2.5 text-sm",
              tab === t ? "border-b-2 border-gold-deep font-medium text-ink" : "text-muted"
            )}
          >
            {t === "edit" ? "Edit" : "Preview"}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "w-full shrink-0 overflow-y-auto border-r border-line bg-paper lg:block lg:w-[440px]",
            tab === "edit" ? "block" : "hidden"
          )}
        >
          <fieldset disabled={!canEdit} className="space-y-6 p-4 md:p-5">
            {!canEdit && (
              <p className="rounded-[8px] bg-paper-2 px-3 py-2 text-xs text-muted">
                You have view access. Ask an owner or editor to make changes.
              </p>
            )}

            <Section title="Design">
              <div className="grid grid-cols-2 gap-2">
                {TEMPLATE_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => chooseDesign(id)}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-[9px] border px-3 py-2 text-left text-sm transition-colors",
                      design === id
                        ? "border-inkwash bg-inkwash text-[var(--on-dark)]"
                        : "border-line bg-paper text-ink hover:border-[var(--gold-line)]"
                    )}
                  >
                    <span className="truncate">{TEMPLATES[id].name}</span>
                    <Swatches template={id} />
                  </button>
                ))}
              </div>
            </Section>

            <Section title="Trip overview">
              <Textarea
                rows={3}
                value={content.summary ?? ""}
                onChange={(e) => update((c) => ({ ...c, summary: e.target.value }))}
                placeholder="Two or three sentences that set the mood for the whole trip."
                className="text-sm"
              />
              <div>
                <FieldLabel>Cover photo</FieldLabel>
                <ImageUpload
                  value={content.coverImageUrl}
                  onChange={(url) => update((c) => ({ ...c, coverImageUrl: url }))}
                  height="h-32"
                  label="Upload a cover photo"
                />
                {canEdit && (
                  <StockPhotoButton
                    tripId={tripId}
                    target="cover"
                    value={content.coverImageUrl}
                    taken={photos}
                    onChange={(url) => update((c) => ({ ...c, coverImageUrl: url }))}
                  />
                )}
              </div>
            </Section>

            <Section title={`Day by day · ${content.days.length} days`}>
              <div className="space-y-2">
                {content.days.map((day, i) => (
                  <DayPanel
                    key={i}
                    tripId={tripId}
                    index={i}
                    day={day}
                    open={open === i}
                    onToggle={() => toggleDay(i)}
                    onChange={(patch) => updateDay(i, patch)}
                    travelType={travelType}
                    photos={photos}
                    canEdit={canEdit}
                  />
                ))}
              </div>
              <p className="text-xs text-muted">
                To add, remove or reorder days, use the{" "}
                <button type="button" className="underline hover:text-ink" onClick={() => void go(`/trips/${tripId}#trip-tabs`)}>
                  detailed editor
                </button>
                .
              </p>
            </Section>
          </fieldset>
        </aside>

        <section className={cn("min-w-0 flex-1 p-3 md:p-4 lg:flex", tab === "preview" ? "flex" : "hidden")}>
          <StudioPreview
            tripId={tripId}
            itinerary={{ ...content, template: design }}
            template={design}
            focusDay={focusDay}
            device={device}
            onDeviceChange={setDevice}
            className="h-full w-full"
          />
        </section>
      </div>
    </div>
  );
}

function SaveStatus({ status, canEdit }: { status: Status; canEdit: boolean }) {
  if (!canEdit) return <p className="text-[11px] text-muted">View only</p>;
  const map: Record<Status, ReactNode> = {
    saved: (
      <>
        <Check className="h-3 w-3 text-ok" /> All changes saved
      </>
    ),
    saving: (
      <>
        <Loader2 className="h-3 w-3 animate-spin" /> Saving…
      </>
    ),
    unsaved: <>Unsaved changes</>,
    error: <span className="text-bad">Not saved. Check your connection.</span>,
    stale: <span className="text-bad">Not saved yet · kept on this device · reload to save</span>,
    conflict: (
      <span className="text-bad">
        Changed elsewhere.{" "}
        <button type="button" className="underline" onClick={() => window.location.reload()}>
          Reload
        </button>
      </span>
    ),
  };
  return (
    <p className="flex items-center gap-1 text-[11px] text-muted" aria-live="polite">
      {map[status]}
    </p>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-[11px] font-medium uppercase tracking-[0.18em] text-gold-deep">{title}</h2>
      {children}
    </section>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-xs font-medium text-ink">{children}</p>;
}

function DayPanel({
  tripId,
  index,
  day,
  open,
  onToggle,
  onChange,
  travelType,
  photos,
  canEdit,
}: {
  tripId: string;
  index: number;
  day: ItineraryDay;
  open: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<ItineraryDay>) => void;
  travelType: string;
  photos: (string | null | undefined)[];
  canEdit: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [more, setMore] = useState(false);
  const city = day.city ?? "";
  const acts = day.activities ?? [];
  const onDay = new Set(acts.map(normalize));
  const ideas = activitiesFor(city, { travelType })
    .filter((a) => !onDay.has(normalize(a.name)))
    .slice(0, 4);
  const title = day.title.replace(/^Day\s*\d+\s*[:\-–·]\s*/i, "");

  function addActivity(text: string) {
    const clean = text.trim();
    if (!clean || onDay.has(normalize(clean))) return;
    onChange({ activities: [...acts, clean] });
    setDraft("");
  }

  return (
    <div className={cn("rounded-[10px] border bg-paper-2", open ? "border-[var(--gold-line)]" : "border-line")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-2.5 text-left">
        {day.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={day.imageUrl} alt="" className="h-10 w-14 shrink-0 rounded-[6px] object-cover" />
        ) : (
          <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded-[6px] bg-gold-soft text-gold-deep">
            <MapPin className="h-4 w-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-gold-deep">
            Day {index + 1}
            {city ? ` · ${city}` : ""}
          </span>
          <span className="block truncate text-sm text-ink">{title || "Untitled day"}</span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-line p-3">
          <div>
            <FieldLabel>Headline</FieldLabel>
            <Input
              value={title}
              onChange={(e) => onChange({ title: `Day ${index + 1}: ${e.target.value}` })}
              placeholder="e.g. Temples, tuk-tuks and the river at dusk"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <FieldLabel>City</FieldLabel>
              <SuggestInput
                aria-label={`City for day ${index + 1}`}
                value={city}
                onChange={(t) => onChange({ city: t })}
                suggest={(q) => searchCities(q).map((c) => ({ key: c.id, label: c.name, sub: c.label }))}
                onPick={(s) => onChange({ city: s.label })}
                placeholder="City"
              />
            </div>
            <div>
              <FieldLabel>Meal plan</FieldLabel>
              <select
                value={day.mealPlan ?? ""}
                onChange={(e) =>
                  onChange({ mealPlan: e.target.value || null, meals: inferMealsFromPlan(e.target.value || null) })
                }
                className="h-10 w-full rounded-[9px] border border-line bg-paper px-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold-line)]"
              >
                <option value="">Not set</option>
                {MEAL_PLANS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.short}
                  </option>
                ))}
                {day.mealPlan && !MEAL_PLANS.some((m) => m.value === day.mealPlan) && (
                  <option value={day.mealPlan}>{day.mealPlan}</option>
                )}
              </select>
            </div>
          </div>

          <div>
            <FieldLabel>Hotel</FieldLabel>
            <Input
              value={day.hotel ?? ""}
              onChange={(e) => onChange({ hotel: e.target.value })}
              placeholder="Hotel name (shown to the client)"
            />
          </div>

          <div>
            <FieldLabel>Activities</FieldLabel>
            {acts.length > 0 && (
              <ul className="mb-2 space-y-1.5">
                {acts.map((a) => {
                  const lib = findActivity(city, a);
                  return (
                    <li key={a} className="flex items-start gap-2 rounded-[8px] border border-line bg-paper px-2.5 py-1.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-deep" />
                      <span className="min-w-0 flex-1 text-sm text-ink">
                        {a}
                        {lib && <span className="ml-1.5 text-xs text-muted">{lib.duration}</span>}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onChange({ activities: acts.filter((x) => x !== a) })}
                          className="mt-0.5 text-muted hover:text-bad"
                          aria-label={`Remove ${a}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <SuggestInput
              aria-label={`Add an activity to day ${index + 1}`}
              value={draft}
              onChange={setDraft}
              suggest={(q) => {
                const key = normalize(q);
                return activitiesFor(city, { travelType })
                  .filter((a) => !onDay.has(normalize(a.name)) && (!key || normalize(a.name).includes(key)))
                  .slice(0, 8)
                  .map((a) => ({ key: a.id, label: a.name, sub: a.duration }));
              }}
              onPick={(s) => addActivity(s.label)}
              onEnter={addActivity}
              placeholder={city ? `Add an activity in ${city}…` : "Add an activity…"}
              inputClassName="h-9 text-sm"
            />
            {ideas.length > 0 && canEdit && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ideas.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    title={a.blurb}
                    onClick={() => addActivity(a.name)}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-1 text-xs text-ink transition-colors hover:border-[var(--gold-line)]"
                  >
                    <Plus className="h-3 w-3 text-gold-deep" />
                    {a.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <FieldLabel>Description</FieldLabel>
            <Textarea
              rows={5}
              value={day.summary ?? ""}
              onChange={(e) => onChange({ summary: e.target.value })}
              className="text-sm"
            />
          </div>

          <div>
            <FieldLabel>Photo</FieldLabel>
            <ImageUpload value={day.imageUrl} onChange={(url) => onChange({ imageUrl: url })} height="h-28" label="Upload a photo" />
            {canEdit && (
              <StockPhotoButton
                tripId={tripId}
                target={index}
                value={day.imageUrl}
                city={day.city}
                activities={acts}
                taken={photos}
                onChange={(url) => onChange({ imageUrl: url })}
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
          >
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", more && "rotate-180")} />
            Food and travel notes
          </button>
          {more && (
            <div className="space-y-3">
              <div>
                <FieldLabel>Food note</FieldLabel>
                <Textarea rows={2} value={day.foodNote ?? ""} onChange={(e) => onChange({ foodNote: e.target.value })} className="text-sm" />
              </div>
              <div>
                <FieldLabel>Tips and logistics</FieldLabel>
                <Textarea rows={3} value={day.notes ?? ""} onChange={(e) => onChange({ notes: e.target.value })} className="text-sm" />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
