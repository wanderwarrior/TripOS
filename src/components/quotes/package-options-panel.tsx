"use client";

// Budget / Standard / Premium inside the quote builder. Each option is its
// own quote (own items, markup and profit); this panel edits what the
// customer sees differ: name, badge, hotels per stay, highlights, notes.

import { useMemo, useState, useTransition } from "react";
import { errorMessage } from "@/lib/action-error";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Copy, Layers, Lightbulb, Loader2, Star, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { QuoteStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ItineraryContent } from "@/lib/ai";
import { MAX_OPTIONS, OPTION_PRESETS, normalizeOverrides, stayBlocks, type OptionOverrides } from "@/lib/package-options";
import {
  createOptionsAction,
  duplicateOptionAction,
  moveOptionAction,
  removeOptionAction,
  suggestUpgradesAction,
  updateOptionAction,
} from "@/server/actions/package-options";
import { cn } from "@/lib/utils";

export type OptionQuote = {
  id: string;
  status: QuoteStatus;
  groupId: string | null;
  optionName: string | null;
  optionBadge: string | null;
  optionPosition: number;
  optionOverrides: unknown;
};

/** Shown on a single draft quote: turn it into options. */
export function OfferOptionsCard({ quoteId, disabled }: { quoteId: string; disabled?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [names, setNames] = useState<string[]>([...OPTION_PRESETS]);
  const [open, setOpen] = useState(false);
  function create() {
    start(async () => {
      try {
        await createOptionsAction(quoteId, names.map((n) => n.trim()).filter(Boolean));
        toast.success(`${names.length} options created — change only what differs in each`);
        router.refresh();
      } catch (e) {
        toast.error(errorMessage(e, "Couldn't create options"));
      }
    });
  }
  return (
    <div className="mb-4 rounded-[10px] border border-line bg-paper-2 p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-paper text-gold-deep">
          <Layers className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink">Offer options on one link</p>
          <p className="mt-0.5 text-xs text-muted">
            Budget, Standard and Premium side by side. Each option copies this quote; you change only the hotels and prices that differ. The customer compares and accepts one.
          </p>
          {open ? (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap gap-2">
                {names.map((n, i) => (
                  <Input
                    key={i}
                    value={n}
                    maxLength={40}
                    aria-label={`Option ${i + 1} name`}
                    onChange={(e) => setNames((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))}
                    className="h-8 w-32 text-xs"
                  />
                ))}
                {names.length < MAX_OPTIONS ? (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setNames((xs) => [...xs, `Option ${xs.length + 1}`])}>+ Add</Button>
                ) : null}
                {names.length > 2 ? (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setNames((xs) => xs.slice(0, -1))}>− Remove</Button>
                ) : null}
              </div>
              <p className="text-[11px] text-muted">This quote becomes “{names[0] || "Option 1"}”.</p>
              <Button size="sm" variant="accent" onClick={create} disabled={pending || disabled || names.some((n) => !n.trim())}>
                {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Layers className="h-3.5 w-3.5" />}
                Create {names.length} options
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="outline" className="mt-2.5" onClick={() => setOpen(true)} disabled={disabled}>
              Offer Budget · Standard · Premium
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function PackageOptionsPanel({
  quote,
  group,
  itinerary,
  editable,
  onSwitch,
}: {
  quote: OptionQuote;
  group: OptionQuote[];
  itinerary: ItineraryContent | null;
  editable: boolean;
  onSwitch: (id: string) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(quote.optionName ?? "");
  const [ov, setOv] = useState<OptionOverrides>(() => normalizeOverrides(quote.optionOverrides));
  const [highlights, setHighlights] = useState((normalizeOverrides(quote.optionOverrides).highlights ?? []).join("\n"));
  const [ideas, setIdeas] = useState<{ ideas: string[]; source: string } | null>(null);
  const blocks = useMemo(() => stayBlocks(itinerary), [itinerary]);
  const index = group.findIndex((q) => q.id === quote.id);
  const accepted = group.some((q) => q.status === "ACCEPTED");

  function run(label: string, fn: () => Promise<unknown>, after?: () => void) {
    start(async () => {
      try {
        await fn();
        if (label) toast.success(label);
        after?.();
        router.refresh();
      } catch (e) {
        toast.error(errorMessage(e, "Something went wrong"));
      }
    });
  }

  function saveOverrides(next: OptionOverrides) {
    run("Option saved", () => updateOptionAction(quote.id, { overrides: next }));
  }

  function setStay(block: (typeof blocks)[number], field: "hotel" | "roomType" | "mealPlan", value: string) {
    setOv((o) => {
      const days = { ...(o.days ?? {}) };
      for (const i of block.dayIndexes) {
        const cur = { ...(days[String(i)] ?? {}) };
        const base = field === "hotel" ? block.hotel : field === "roomType" ? block.roomType : block.mealPlan;
        if (!value.trim() || value.trim() === (base ?? "")) delete cur[field];
        else cur[field] = value;
        if (Object.keys(cur).length) days[String(i)] = cur;
        else delete days[String(i)];
      }
      return { ...o, days };
    });
  }

  function stayValue(block: (typeof blocks)[number], field: "hotel" | "roomType" | "mealPlan") {
    const o = ov.days?.[String(block.dayIndexes[0])];
    return (o?.[field] ?? "") as string;
  }

  const fieldsDisabled = !editable || pending;

  return (
    <div className="mb-4 rounded-[10px] border border-line bg-paper-2 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] uppercase tracking-[0.18em] text-gold-deep">
          Option {index + 1} of {group.length}
        </p>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" aria-label="Move option left" disabled={pending || index <= 0} onClick={() => run("", () => moveOptionAction(quote.id, -1))}>
            <ArrowLeft className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" aria-label="Move option right" disabled={pending || index >= group.length - 1} onClick={() => run("", () => moveOptionAction(quote.id, 1))}>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1">
          <Label htmlFor="option-name" className="text-xs">Option name (customer sees this)</Label>
          <Input
            id="option-name"
            value={name}
            maxLength={40}
            disabled={accepted || pending}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== quote.optionName && run("Renamed", () => updateOptionAction(quote.id, { name: name.trim() }))}
            className="h-9"
          />
        </div>
        <div className="space-y-1">
          <span className="text-xs font-medium text-ink">Highlight</span>
          <div className="flex gap-1">
            {([
              ["RECOMMENDED", "Recommended", Star],
              ["BEST_VALUE", "Best value", Tag],
            ] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                disabled={accepted || pending}
                aria-pressed={quote.optionBadge === value}
                onClick={() => run("", () => updateOptionAction(quote.id, { badge: quote.optionBadge === value ? null : value }))}
                className={cn(
                  "inline-flex h-9 items-center gap-1 rounded-[8px] border px-2.5 text-xs font-medium transition-colors disabled:opacity-50",
                  quote.optionBadge === value ? "border-ink bg-inkwash text-[var(--on-dark)]" : "border-line text-ink hover:bg-paper",
                )}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {blocks.length ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-ink">Hotels in this option <span className="font-normal text-muted">— leave blank to keep the trip’s hotel</span></p>
          {blocks.map((b, i) => (
            <div key={i} className="rounded-[8px] border border-line bg-paper p-2.5">
              <p className="text-[11px] text-muted">
                {b.city ? `${b.city} · ` : ""}{b.nights} {b.nights === 1 ? "night" : "nights"} · trip hotel: <span className="text-ink">{b.hotel}</span>
                {b.roomType ? `, ${b.roomType}` : ""}{b.mealPlan ? `, ${b.mealPlan}` : ""}
              </p>
              <div className="mt-1.5 grid gap-1.5 sm:grid-cols-[2fr_1.4fr_1fr]">
                <Input aria-label={`Hotel for stay ${i + 1}`} placeholder={b.hotel ?? "Hotel"} value={stayValue(b, "hotel")} disabled={fieldsDisabled} onChange={(e) => setStay(b, "hotel", e.target.value)} className="h-8 text-xs" />
                <Input aria-label={`Room for stay ${i + 1}`} placeholder={b.roomType ?? "Room type"} value={stayValue(b, "roomType")} disabled={fieldsDisabled} onChange={(e) => setStay(b, "roomType", e.target.value)} className="h-8 text-xs" />
                <Input aria-label={`Meal plan for stay ${i + 1}`} placeholder={b.mealPlan ?? "Meal plan"} value={stayValue(b, "mealPlan")} disabled={fieldsDisabled} onChange={(e) => setStay(b, "mealPlan", e.target.value)} className="h-8 text-xs" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">Add hotels to the itinerary’s days to compare stays between options.</p>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="opt-highlights" className="text-xs">What this option adds (one per line)</Label>
          <Textarea id="opt-highlights" rows={3} value={highlights} disabled={fieldsDisabled} onChange={(e) => setHighlights(e.target.value)} placeholder={"Private pool villa in Ubud\nSunset dinner cruise"} className="text-xs" />
        </div>
        <div className="space-y-2">
          <div className="space-y-1">
            <Label htmlFor="opt-flight" className="text-xs">Flights note</Label>
            <Input id="opt-flight" value={ov.flightNote ?? ""} disabled={fieldsDisabled} onChange={(e) => setOv((o) => ({ ...o, flightNote: e.target.value }))} placeholder="e.g. Economy, 20 kg bags" className="h-8 text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="opt-transfer" className="text-xs">Transfers note</Label>
            <Input id="opt-transfer" value={ov.transferNote ?? ""} disabled={fieldsDisabled} onChange={(e) => setOv((o) => ({ ...o, transferNote: e.target.value }))} placeholder="e.g. Private car throughout" className="h-8 text-xs" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {editable ? (
          <Button
            size="sm"
            variant="accent"
            disabled={pending}
            onClick={() => saveOverrides({ ...ov, highlights: highlights.split("\n").map((h) => h.trim()).filter(Boolean) })}
          >
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Save option
          </Button>
        ) : (
          <span className="text-xs text-muted">Revert to draft to change this option.</span>
        )}
        {group.length < MAX_OPTIONS && !accepted ? (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              const n = window.prompt("Name the new option", `${quote.optionName ?? "Option"} copy`);
              if (n?.trim()) run("Option added", () => duplicateOptionAction(quote.id, n.trim()).then((r) => onSwitch(r.quoteId)));
            }}
          >
            <Copy className="h-3.5 w-3.5" />
            Duplicate as new option
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              try {
                setIdeas(await suggestUpgradesAction(quote.id));
              } catch (e) {
                toast.error(errorMessage(e, "No ideas right now"));
              }
            })
          }
        >
          <Lightbulb className="h-3.5 w-3.5" />
          Upgrade ideas
        </Button>
        {quote.status !== "ACCEPTED" ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              if (confirm(`Delete the “${quote.optionName}” option? Its prices go with it.`)) run("Option removed", () => removeOptionAction(quote.id));
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove option
          </Button>
        ) : null}
      </div>

      {ideas ? (
        <div className="rounded-[8px] border border-[var(--gold-line)] bg-gold-soft p-3">
          <p className="text-xs font-medium text-ink">Upgrade ideas {ideas.source === "ai" ? "(AI)" : ""}</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-ink-2">
            {ideas.ideas.map((x) => <li key={x}>{x}</li>)}
          </ul>
          <p className="mt-2 text-[11px] font-medium text-bad">Ideas only — no prices. Check supplier rates and availability before adding any to this option.</p>
        </div>
      ) : null}
    </div>
  );
}
