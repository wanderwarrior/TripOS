"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Check,
  Expand,
  ImageIcon,
  Info,
  Loader2,
  Palette,
  Sparkles,
  Stamp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  saveProposalBrandingAction,
  type ProposalBrandingInput,
} from "@/server/actions/proposal-branding";
import {
  TRIP_STYLES,
  COVER_STYLES,
  PROPOSAL_PALETTES,
  DEFAULT_ACCENT,
  DEFAULT_SURFACE,
  DEFAULT_TINT,
} from "@/lib/proposal-branding";
import { TEMPLATES, TEMPLATE_ORDER, isLegacyTemplate, type TemplateId } from "@/lib/templates";
import { SAMPLE_AGENCY, SAMPLE_ITINERARY, SAMPLE_PRICING, SAMPLE_RECIPIENT, SAMPLE_TRIP } from "@/lib/sample-proposal";
import { Swatches, TemplatePicker, TemplateThumb, type GalleryData } from "@/components/proposals/template-gallery";
import { errorMessage } from "@/lib/action-error";

type Theme = TemplateId;
type Cover = (typeof COVER_STYLES)[number];

const COVER_INFO: Record<Cover, { name: string; tagline: string }> = {
  photo: { name: "Cover photo", tagline: "Use the itinerary's hero image." },
  gradient: { name: "Gradient", tagline: "Solid colour wash with depth." },
  solid: { name: "Solid", tagline: "Flat brand colour, no imagery." },
};

export type ProposalBrandingFormProps = {
  initial: {
    theme: Theme;
    accentColor: string | null;
    surfaceColor: string | null;
    tintColor: string | null;
    coverStyle: Cover;
    showAtAGlance: boolean;
    showInclusions: boolean;
    showTerms: boolean;
    tagline: string | null;
    showContactStrip: boolean;
    showRegisteredFooter: boolean;
    signatureNote: string | null;
    repeatLogo: boolean;
  };
  agencyName: string;
  logoUrl: string | null;
  logoLightUrl: string | null;
  logoDarkUrl: string | null;
  canEdit: boolean;
};

export function ProposalBrandingForm({
  initial,
  agencyName,
  logoUrl,
  logoLightUrl,
  logoDarkUrl,
  canEdit,
}: ProposalBrandingFormProps) {
  const [form, setForm] = useState<ProposalBrandingFormProps["initial"]>(initial);
  const [isPending, startTransition] = useTransition();
  const [pickerOpen, setPickerOpen] = useState(false);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function submit() {
    startTransition(async () => {
      try {
        await saveProposalBrandingAction(form as ProposalBrandingInput);
        toast.success("Proposal branding saved");
      } catch (e) {
        toast.error(errorMessage(e, "Couldn't save"));
      }
    });
  }

  const accent = form.accentColor || DEFAULT_ACCENT;
  const surface = form.surfaceColor || DEFAULT_SURFACE;
  const tint = form.tintColor || DEFAULT_TINT;
  // A preset is "active" when all three colours match it exactly.
  const activePresetId = PROPOSAL_PALETTES.find(
    (p) =>
      p.surface.toLowerCase() === surface.toLowerCase() &&
      p.accent.toLowerCase() === accent.toLowerCase() &&
      p.tint.toLowerCase() === tint.toLowerCase()
  )?.id;

  const def = TEMPLATES[form.theme];
  const legacy = isLegacyTemplate(form.theme);
  // The sample trip drawn with this agency's name, logo and current choices,
  // so every thumbnail reflects unsaved edits.
  const sample = useMemo<GalleryData>(
    () => ({
      trip: SAMPLE_TRIP,
      itinerary: SAMPLE_ITINERARY,
      pricing: SAMPLE_PRICING,
      recipientName: SAMPLE_RECIPIENT,
      agency: {
        ...SAMPLE_AGENCY,
        name: agencyName || SAMPLE_AGENCY.name,
        logoUrl,
        logoLight: logoLightUrl || logoUrl,
        logoDark: logoDarkUrl || logoUrl,
      },
      branding: {
        accentColor: accent,
        surfaceColor: surface,
        tintColor: tint,
        coverStyle: form.coverStyle,
        showAtAGlance: form.showAtAGlance,
        showInclusions: form.showInclusions,
        showTerms: form.showTerms,
        tagline: form.tagline,
        showContactStrip: form.showContactStrip,
        showRegisteredFooter: form.showRegisteredFooter,
        signatureNote: form.signatureNote,
        repeatLogo: form.repeatLogo,
      },
      meta: { version: 1, preparedAt: "2027-01-20T00:00:00.000Z", validityDays: 14 },
    }),
    [form, accent, surface, tint, agencyName, logoUrl, logoLightUrl, logoDarkUrl]
  );

  function applyPreset(p: (typeof PROPOSAL_PALETTES)[number]) {
    setForm((f) => ({
      ...f,
      surfaceColor: p.surface,
      accentColor: p.accent,
      tintColor: p.tint,
    }));
  }

  return (
    <div className="space-y-8">
      {/* Live preview ---------------------------------------------------- */}
      <section className="grid gap-5 rounded-2xl border border-line bg-paper p-4 shadow-soft sm:p-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center">
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="group relative block overflow-hidden rounded-xl border border-line text-left"
          aria-label={`Open a full preview of ${def.name}`}
        >
          <TemplateThumb data={sample} template={form.theme} />
          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-[#0c1620]/80 px-3 py-1.5 text-xs font-medium text-white opacity-0 backdrop-blur transition group-hover:opacity-100 group-focus-visible:opacity-100">
            <Expand className="h-3.5 w-3.5" /> Full preview
          </span>
        </button>
        <div>
          <p className="text-[10px] uppercase tracking-[0.22em] text-gold-deep">Default design · sample trip</p>
          <h2 className="mt-2 font-display text-3xl text-ink">{def.name}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{def.tagline}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {def.bestFor.map((b) => (
              <span key={b} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">{b}</span>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            New proposals start in this design. Any trip can switch to another
            design from its own page, and the client link and PDF follow it.
          </p>
          <Button type="button" variant="outline" className="mt-4" onClick={() => setPickerOpen(true)}>
            <Expand className="h-4 w-4" /> Compare all designs
          </Button>
        </div>
      </section>

      <TemplatePicker
        data={sample}
        value={form.theme}
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onChoose={canEdit ? (id) => update("theme", id) : undefined}
        chooseLabel={(name) => `Select ${name}`}
        title="Proposal designs"
        subtitle="A sample Bali honeymoon with your agency name and logo. Select one, then save."
      />

      {/* Template picker -------------------------------------------------- */}
      <section className="space-y-3">
        <SectionHeading
          icon={<Sparkles className="h-3.5 w-3.5" />}
          title="Design"
          hint="Eight layouts. Five have their own artwork and colours; three use your brand colours."
        />
        <div role="radiogroup" aria-label="Proposal design" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {TEMPLATE_ORDER.map((t) => {
            const info = TEMPLATES[t];
            const active = form.theme === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={!canEdit}
                onClick={() => update("theme", t)}
                className={`relative rounded-xl border p-2 text-left transition-all ${
                  active
                    ? "border-gold bg-paper shadow-[0_0_0_3px_rgb(var(--c-gold)/0.2)]"
                    : "border-line bg-paper hover:-translate-y-0.5 hover:border-[var(--gold-line)] hover:shadow-soft"
                } disabled:opacity-60`}
              >
                <TemplateThumb data={sample} template={t} className="rounded-lg" />
                <div className="mt-2 flex items-center justify-between gap-2 px-1">
                  <span className="font-medium text-ink">{info.name}</span>
                  {info.usesAgencyColours ? (
                    <span className="text-[10px] uppercase tracking-wider text-gold-deep">Your colours</span>
                  ) : (
                    <Swatches template={t} />
                  )}
                </div>
                <p className="mt-0.5 px-1 text-xs leading-snug text-muted line-clamp-2">{info.tagline}</p>
                {active && (
                  <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-gold text-[#0c1620] shadow-soft">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {!legacy && (
        <div className="flex items-start gap-3 rounded-xl border border-line bg-paper-2/60 p-4 text-sm text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-deep" />
          <p>
            <span className="font-medium text-ink">{def.name}</span> has its own
            colours and artwork, so the colour and cover options below only
            apply when you use Signature, Editorial or Minimal. Your logo,
            tagline and section choices apply to every design.
          </p>
        </div>
      )}

      <section className="space-y-4">
        <SectionHeading icon={<Palette className="h-3.5 w-3.5"/>} title="Brand colour presets" hint="One-click colour and cover combinations. Choosing one switches to Signature, Editorial or Minimal."/>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {TRIP_STYLES.map(({id,name,...design}) => <button type="button" key={id} disabled={!canEdit}
            onClick={()=>setForm(previous=>({...previous,...design}))}
            aria-pressed={form.surfaceColor===design.surfaceColor && form.theme===design.theme}
            className="p-4 rounded-xl text-left aria-pressed:ring-2 ring-offset-2 ring-gold"
            style={{color:design.accentColor, background:design.surfaceColor}}>{name}</button>)}
        </div>
      </section>

      {/* Palette -------------------------------------------------------- */}
      <section className="space-y-4">
        <SectionHeading
          icon={<Palette className="h-3.5 w-3.5" />}
          title="Colour palette"
          hint="Pick a ready-made combination, or fine-tune each colour below."
        />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {PROPOSAL_PALETTES.map((p) => {
            const active = activePresetId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                disabled={!canEdit}
                onClick={() => applyPreset(p)}
                className={`group rounded-[10px] border p-2.5 text-left transition-all ${
                  active
                    ? "border-[var(--gold-line)] ring-2 ring-[rgba(200,169,106,0.22)] shadow-soft"
                    : "border-line hover:border-[var(--gold-line)]"
                } disabled:opacity-60`}
              >
                <div
                  className="flex h-10 items-center justify-end gap-1 rounded-[7px] px-2"
                  style={{ backgroundColor: p.surface }}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-white/20"
                    style={{ backgroundColor: p.accent }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-white/20"
                    style={{ backgroundColor: p.tint }}
                  />
                </div>
                <p className="mt-2 text-xs font-medium text-ink">{p.name}</p>
              </button>
            );
          })}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <ColorField
            label="Dark surface"
            hint="Cover, price block & closing"
            value={form.surfaceColor}
            fallback={DEFAULT_SURFACE}
            onChange={(v) => update("surfaceColor", v)}
            canEdit={canEdit}
          />
          <ColorField
            label="Accent"
            hint="Eyebrows, rules & prices"
            value={form.accentColor}
            fallback={DEFAULT_ACCENT}
            onChange={(v) => update("accentColor", v)}
            canEdit={canEdit}
          />
          <ColorField
            label="Light tint"
            hint="Content page background"
            value={form.tintColor}
            fallback={DEFAULT_TINT}
            onChange={(v) => update("tintColor", v)}
            canEdit={canEdit}
          />
        </div>
      </section>

      {/* Cover ---------------------------------------------------------- */}
      <section className="space-y-3">
        <SectionHeading
          icon={<ImageIcon className="h-3.5 w-3.5" />}
          title="Cover treatment"
          hint="How the top of the proposal renders."
        />
        <div className="grid gap-2 sm:grid-cols-3">
          {COVER_STYLES.map((c) => {
              const info = COVER_INFO[c];
              const active = form.coverStyle === c;
              return (
                <button
                  key={c}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => update("coverStyle", c)}
                  className={`flex items-start justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? "border-[var(--gold-line)] bg-paper-2"
                      : "border-line bg-paper hover:border-[var(--gold-line)]"
                  } disabled:opacity-60`}
                >
                  <span>
                    <span className="block text-sm text-ink font-medium">
                      {info.name}
                    </span>
                    <span className="block text-xs text-muted">
                      {info.tagline}
                    </span>
                  </span>
                  {active && <Check className="h-4 w-4 text-gold-deep shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>
      </section>

      {/* Sections ------------------------------------------------------- */}
      <section className="space-y-3">
        <SectionHeading
          icon={<Stamp className="h-3.5 w-3.5" />}
          title="Sections"
          hint="Hide what isn't useful for your style of selling."
        />
        <div className="grid gap-2 sm:grid-cols-3">
          <ToggleRow
            label="Trip at a glance"
            description="Per-day summary table near the top"
            checked={form.showAtAGlance}
            onChange={(v) => update("showAtAGlance", v)}
            disabled={!canEdit}
          />
          <ToggleRow
            label="What's included / excluded"
            description="Trip-level inclusions summary"
            checked={form.showInclusions}
            onChange={(v) => update("showInclusions", v)}
            disabled={!canEdit}
          />
          <ToggleRow
            label="Booking terms"
            description="From your invoice terms field"
            checked={form.showTerms}
            onChange={(v) => update("showTerms", v)}
            disabled={!canEdit}
          />
          <ToggleRow
            label="Contact strip on cover"
            description="Phone · email · website on the cover"
            checked={form.showContactStrip}
            onChange={(v) => update("showContactStrip", v)}
            disabled={!canEdit}
          />
          <ToggleRow
            label="Registered footer"
            description="Address + GSTIN on the closing page"
            checked={form.showRegisteredFooter}
            onChange={(v) => update("showRegisteredFooter", v)}
            disabled={!canEdit}
          />
        </div>
        <div className="rounded-[10px] border border-line bg-paper-2 px-3.5 py-2.5">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.repeatLogo}
              onChange={(e) => update("repeatLogo", e.target.checked)}
              disabled={!canEdit}
              className="h-4 w-4 mt-0.5 rounded border-line accent-[var(--gold-line)]"
            />
            <span>
              <span className="block text-sm text-ink font-medium">
                Stamp the agency logo on every section
              </span>
              <span className="block text-xs text-muted">
                Keeps your brand visible throughout the document — especially
                on the printed / PDF version.
              </span>
            </span>
          </label>
        </div>
      </section>

      {/* Tagline ------------------------------------------------------- */}
      <section className="space-y-2">
        <Label htmlFor="prop-tagline">Brand tagline</Label>
        <Input
          id="prop-tagline"
          value={form.tagline ?? ""}
          onChange={(e) => update("tagline", e.target.value || null)}
          placeholder="Crafted travel"
          maxLength={80}
          disabled={!canEdit}
        />
        <p className="text-xs text-muted">
          Shown under your logo on the cover. Leave blank for the default
          “Crafted travel”.
        </p>
      </section>

      {/* Signature ----------------------------------------------------- */}
      <section className="space-y-2">
        <Label htmlFor="prop-signoff">Closing sign-off</Label>
        <Textarea
          id="prop-signoff"
          rows={3}
          value={form.signatureNote ?? ""}
          onChange={(e) => update("signatureNote", e.target.value || null)}
          placeholder="With warm regards,\nThe Wanderwarrior team"
          disabled={!canEdit}
        />
        <p className="text-xs text-muted">
          Shown above your contact block at the end of every proposal.
        </p>
      </section>

      {canEdit && (
        <div className="flex items-center justify-end gap-2 pt-4 border-t border-line">
          <Button onClick={submit} disabled={isPending}>
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Save proposal settings
          </Button>
        </div>
      )}
    </div>
  );
}

// --- helpers -------------------------------------------------------------

function SectionHeading({
  icon,
  title,
  hint,
}: {
  icon: React.ReactNode;
  title: string;
  hint?: string;
}) {
  return (
    <div>
      <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.22em] text-gold-deep">
        {icon}
        {title}
      </p>
      {hint && (
        <p className="mt-0.5 text-xs text-muted">{hint}</p>
      )}
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-start gap-2.5 rounded-[10px] border border-line bg-paper px-3.5 py-2.5 cursor-pointer ${
        disabled ? "opacity-60 cursor-not-allowed" : "hover:border-[var(--gold-line)]"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className="h-4 w-4 mt-0.5 rounded border-line accent-[var(--gold-line)]"
      />
      <span>
        <span className="block text-sm text-navy font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">
          {description}
        </span>
      </span>
    </label>
  );
}

// A single colour swatch + hex input + reset, used three times in the palette.
function ColorField({
  label,
  hint,
  value,
  fallback,
  onChange,
  canEdit,
}: {
  label: string;
  hint: string;
  value: string | null;
  fallback: string;
  onChange: (v: string | null) => void;
  canEdit: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div>
        <p className="text-xs font-medium text-ink">{label}</p>
        <p className="text-[11px] text-muted">{hint}</p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value || fallback}
          onChange={(e) => onChange(e.target.value)}
          disabled={!canEdit}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-[10px] border border-line bg-paper p-1 disabled:opacity-60"
          aria-label={label}
        />
        <Input
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
          placeholder={fallback}
          disabled={!canEdit}
          className="font-mono text-xs uppercase tabular-nums"
          maxLength={9}
        />
        <Button
          variant="ghost"
          size="sm"
          type="button"
          disabled={!canEdit || value === null}
          onClick={() => onChange(null)}
        >
          Reset
        </Button>
      </div>
    </div>
  );
}

