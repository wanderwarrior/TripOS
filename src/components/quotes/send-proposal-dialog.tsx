"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  Copy,
  Check,
  Download,
  Link2,
  Mail,
  MessageCircle,
  Users,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ShareOnWhatsappButton } from "@/components/whatsapp/share-on-whatsapp-button";
import { WHATSAPP_API_ENABLED } from "@/lib/features";
import { generateShareTokenAction, markQuoteSentAction } from "@/server/actions/quotes";
import { cn, formatINR } from "@/lib/utils";
import { validUntilOf } from "@/lib/proposal-validity";
import type { ProposalCheck } from "@/lib/proposal-checks";

type Channel = "whatsapp" | "email" | "link";

// The "stronger send/share flow" — one focused surface to compose and send a
// proposal. WhatsApp send reuses the existing ShareOnWhatsappButton (Cloud
// API + wa.me fallback); Email opens a mailto; Link-only copies the share URL.
export function SendProposalDialog({
  trigger,
  tripId,
  quoteId,
  recipientName,
  recipientPhone,
  recipientEmail,
  destination,
  agencyName = "Your agency",
  total,
  perPerson,
  version,
  dateRange,
  validityDays = 14,
  preparedAt,
  validUntil: validUntilProp = null,
  shareToken,
  optionCount = 0,
  quoteStatus = null,
  checks,
}: {
  trigger: React.ReactNode;
  tripId: string;
  quoteId: string;
  recipientName?: string | null;
  recipientPhone?: string | null;
  recipientEmail?: string | null;
  destination?: string | null;
  agencyName?: string;
  total?: number | null;
  perPerson?: number | null;
  version?: number | null;
  dateRange?: string | null;
  validityDays?: number;
  preparedAt?: string | null;
  /** When the price holds until (never past the supplier's rates). */
  validUntil?: string | null;
  shareToken?: string | null;
  /** Package options on the link (0/1 = a single proposal). perPerson is then the lowest. */
  optionCount?: number;
  /** A DRAFT is marked sent once the agent shares it, so the trip moves to Quoted and shows up in follow-ups. */
  quoteStatus?: string | null;
  /** What to look at first (see lib/proposal-checks). Warnings only: sending stays open. */
  checks?: ProposalCheck[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [copied, setCopied] = useState(false);
  const markedSent = useRef(quoteStatus !== "DRAFT");

  // wa.me, mailto and a copied link all leave tripOS, so record the send when
  // the agent takes one of them. Best-effort: sharing never waits on it.
  function recordSent() {
    if (markedSent.current) return;
    markedSent.current = true;
    markQuoteSentAction(quoteId)
      .then(() => router.refresh())
      .catch(() => {
        markedSent.current = false;
      });
  }

  const firstName = recipientName?.trim().split(/\s+/)[0] ?? "there";
  const dest = destination ?? "your trip";

  // Written for the client: no internal version numbers, and the price when we have it.
  const [message, setMessage] = useState(
    optionCount > 1
      ? `Hi ${firstName}, your ${dest} trip proposal is ready ✨ ${optionCount} options to compare${
          perPerson ? `, from ${formatINR(perPerson)} per person` : ""
        }.\nTap the link to see what each includes and pick the one you like.`
      : `Hi ${firstName}, your ${version && version > 1 ? "updated " : ""}${dest} trip proposal is ready ✨${
          perPerson ? `\nFrom ${formatINR(perPerson)} per person.` : ""
        }\nTap the link to see the day-by-day plan and price, and reply here if you'd like any changes.`
  );

  // Resolve the PUBLIC share token. The /trips/{id}/preview route is auth-
  // gated, so it must never be the link we hand a customer. Mint the token
  // lazily when the dialog opens (idempotent server-side).
  const [token, setToken] = useState<string | null>(shareToken ?? null);
  useEffect(() => {
    if (open && !token && quoteId) {
      generateShareTokenAction(quoteId)
        .then((r) => setToken(r.token))
        .catch(() => {
          /* surfaced when the user actually tries to copy/send */
        });
    }
  }, [open, token, quoteId]);

  const shareUrl = useMemo(() => {
    if (!token) return "";
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    return `${origin}/share/${token}`;
  }, [token]);

  const until = validUntilOf({ preparedAt, validityDays, validUntil: validUntilProp });
  const validUntil = until?.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) ?? null;
  // The supplier's rates end before the usual validity: say why the date is sooner.
  const supplierCapped = !!(until && preparedAt && until.getTime() < new Date(preparedAt).getTime() + validityDays * 86_400_000 - 60_000);

  function copyLink() {
    if (!shareUrl) return; // token still minting — button is disabled anyway
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true);
      recordSent();
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const mailtoHref = `mailto:${recipientEmail ?? ""}?subject=${encodeURIComponent(
    `Your ${dest} proposal${version ? ` · v${version}` : ""}`
  )}&body=${encodeURIComponent(`${message}\n\n${shareUrl}`)}`;

  const CHANNELS: { id: Channel; label: string; icon: React.ReactNode }[] = [
    { id: "whatsapp", label: "WhatsApp", icon: <MessageCircle className="h-[19px] w-[19px]" /> },
    { id: "email", label: "Email", icon: <Mail className="h-[19px] w-[19px]" /> },
    { id: "link", label: "Link only", icon: <Link2 className="h-[19px] w-[19px]" /> },
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-3xl p-0 overflow-hidden">
        {/* header */}
        <div className="px-6 pt-6 pb-4 border-b border-line">
          <p className="tc-eyebrow gold">Send proposal</p>
          <h3 className="font-display text-2xl text-ink mt-1">
            {dest}
            {recipientName ? ` · ${recipientName}` : ""}
          </h3>
        </div>

        {checks ? (
          <div className={cn("border-b border-line px-6 py-3", checks.length ? "bg-paper-2" : "")} data-testid="send-checks">
            {checks.length ? (
              <>
                <p className="text-[12.5px] font-semibold text-ink">
                  Before you send · {checks.length} {checks.length === 1 ? "thing" : "things"} to check
                </p>
                <ul className="mt-1.5 space-y-1">
                  {checks.map((c, i) => (
                    <li key={i} className="flex gap-2 text-[12.5px] leading-snug text-ink-2">
                      <span
                        aria-hidden
                        className={cn("mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full", c.level === "bad" ? "bg-bad" : "bg-warn")}
                      />
                      <span>{c.text}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-[11.5px] text-muted">
                  You can still send.
                  {checks.some((c) => c.fix === "quote") ? (
                    <>
                      {" "}
                      <a href={`/trips/${tripId}#quote-editor`} onClick={() => setOpen(false)} className="underline underline-offset-2 hover:text-ink">
                        Open the quote
                      </a>
                    </>
                  ) : null}
                  {checks.some((c) => c.fix === "itinerary") ? (
                    <>
                      {checks.some((c) => c.fix === "quote") ? " · " : " "}
                      <a href={`/trips/${tripId}/studio`} className="underline underline-offset-2 hover:text-ink">
                        Edit the itinerary
                      </a>
                    </>
                  ) : null}
                </p>
              </>
            ) : (
              <p className="flex items-center gap-1.5 text-[12.5px] text-ok-ink">
                <Check className="h-3.5 w-3.5" />
                Nothing flagged: prices, margin, inclusions and wording look ready.
              </p>
            )}
          </div>
        ) : null}

        <div className="grid md:grid-cols-2">
          {/* left — compose */}
          <div className="p-6 md:border-r border-line space-y-5">
            <div>
              <p className="tc-stat-label mb-2.5">Channel</p>
              <div className="flex gap-2">
                {CHANNELS.map((c) => {
                  const on = channel === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setChannel(c.id)}
                      className={cn(
                        "flex-1 flex flex-col items-center gap-1.5 rounded-[11px] border px-2 py-3.5 transition-colors",
                        on
                          ? "border-inkwash bg-inkwash text-white [&_svg]:text-gold"
                          : "border-line bg-paper text-ink-2 [&_svg]:text-muted hover:border-[var(--gold-line)]"
                      )}
                    >
                      {c.icon}
                      <span className="text-[11.5px] font-medium">{c.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-ink-2 block mb-1.5">
                Recipient
              </label>
              <div className="flex items-center gap-2 h-10 rounded-[9px] border border-line bg-paper px-3 text-sm text-ink">
                <Users className="h-[15px] w-[15px] text-muted" />
                {recipientName ?? "Traveller"}
                {recipientPhone ? (
                  <span className="text-muted font-mono text-xs">
                    · {recipientPhone}
                  </span>
                ) : recipientEmail && channel === "email" ? (
                  <span className="text-muted text-xs">· {recipientEmail}</span>
                ) : null}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-ink-2 block mb-1.5">
                Message
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                className="w-full rounded-[10px] border border-line bg-paper px-3 py-2.5 text-[13px] leading-relaxed text-ink-2 focus:outline-none focus:border-[var(--gold-line)] focus:ring-2 focus:ring-[var(--gold-line)] resize-none"
              />
            </div>

            {/* wa.me and mailto can't carry a file: offer the PDF to attach by hand. */}
            <div className="flex items-center justify-between gap-3 rounded-[10px] border border-line bg-paper px-3.5 py-3">
              <span>
                <span className="block text-[13px] font-medium text-ink">PDF copy</span>
                <span className="block text-[11px] text-muted mt-0.5">
                  For clients who want a file: download it, then attach it in the chat.
                  {total ? ` · ${formatINR(total)}` : ""}
                </span>
              </span>
              <a
                href={`/api/proposals/${quoteId}/pdf`}
                target="_blank"
                rel="noopener"
                className="tc-btn tc-btn-ghost tc-btn-sm shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </a>
            </div>

            <div>
              <label className="text-[11px] font-medium text-ink-2 block mb-1.5">
                Quote valid until
              </label>
              <div className="flex items-center gap-2 h-10 rounded-[9px] border border-line bg-paper px-3 text-sm text-ink">
                <Clock className="h-[15px] w-[15px] text-muted" />
                {validUntil ? (
                  <span className="tabular-nums">{validUntil}</span>
                ) : (
                  <span><span className="font-mono tabular-nums">{validityDays}</span> days</span>
                )}
                {supplierCapped ? <span className="text-muted text-xs">· the supplier’s rates end then</span> : null}
              </div>
            </div>
          </div>

          {/* right — preview */}
          <div className="p-6 bg-paper-2 space-y-3">
            <p className="tc-stat-label">
              {channel === "whatsapp"
                ? "WhatsApp preview"
                : channel === "email"
                  ? "Email preview"
                  : "Share link"}
            </p>
            {channel === "link" ? (
              <div className="rounded-[12px] border border-line bg-paper p-4">
                <p className="text-sm text-ink-2 leading-relaxed">
                  Anyone with this link can view the live proposal. It updates
                  as you edit.
                </p>
                <div className="mt-3 flex items-center gap-2 rounded-[9px] border border-line bg-paper-2 px-3 py-2">
                  <Link2 className="h-3.5 w-3.5 text-muted shrink-0" />
                  <span className="flex-1 font-mono text-[11.5px] text-ink-2 truncate">
                    {shareUrl}
                  </span>
                  <button
                    type="button"
                    onClick={copyLink}
                    className="tc-btn tc-btn-ghost tc-btn-sm"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-[16px] bg-[#E5DDD3] border border-line p-4">
                <div className="max-w-[92%] rounded-[4px_12px_12px_12px] bg-white p-3 shadow-sm">
                  <p className="text-[12.5px] leading-snug text-[#111] whitespace-pre-line">
                    {message}
                  </p>
                  <div className="mt-2.5 rounded-[9px] border border-[#e2e2e2] overflow-hidden">
                    <div className="relative h-24 bg-inkwash">
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            "radial-gradient(circle at 80% 20%, rgba(200,169,106,.4), transparent), linear-gradient(180deg, rgba(8,16,24,.2), rgba(8,16,24,.85))",
                        }}
                      />
                      <div className="absolute left-3 bottom-2 font-display text-2xl leading-none text-white">
                        {dest}
                      </div>
                    </div>
                    <div className="px-3 py-2.5">
                      <p className="text-[12px] font-semibold text-[#111]">
                        {dest} trip proposal · {agencyName}
                      </p>
                      <p className="text-[10.5px] text-[#667] mt-0.5">
                        {dateRange ? `${dateRange} · ` : ""}
                        {perPerson ? `from ${formatINR(perPerson)} pp` : ""}
                      </p>
                      <p className="text-[9.5px] text-[#8a94a6] mt-1.5 font-mono truncate">
                        {shareUrl.replace(/^https?:\/\//, "")}
                      </p>
                    </div>
                  </div>
                  <div className="text-[9px] text-[#8a94a6] text-right mt-1 font-mono">
                    ✓✓
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* footer */}
        <div className="px-6 py-4 border-t border-line flex flex-wrap items-center justify-between gap-3 bg-paper">
          <span className="text-[11px] text-muted">
            {channel === "whatsapp" && !WHATSAPP_API_ENABLED
              ? "Opens WhatsApp on this device — you press send there"
              : `Sent from ${agencyName}${channel === "whatsapp" ? " · WhatsApp Business" : ""}`}
          </span>
          <div className="flex items-center gap-2.5">
            {channel === "whatsapp" ? (
              <span onClickCapture={() => shareUrl && recordSent()}>
              <ShareOnWhatsappButton
                kind="proposal"
                tripId={tripId}
                quoteId={quoteId}
                recipientPhone={recipientPhone ?? null}
                fallbackMessage={shareUrl ? `${message}\n\n${shareUrl}` : ""}
                label={WHATSAPP_API_ENABLED ? "Send proposal" : "Open in WhatsApp"}
                variant="accent"
              />
              </span>
            ) : channel === "email" ? (
              <a
                href={mailtoHref}
                onClick={() => shareUrl && recordSent()}
                aria-disabled={!shareUrl}
                className={cn(!shareUrl && "pointer-events-none opacity-60")}
              >
                <button className="tc-btn tc-btn-gold" disabled={!shareUrl}>
                  <Mail className="h-[15px] w-[15px]" />
                  {shareUrl ? "Send proposal" : "Preparing link…"}
                </button>
              </a>
            ) : (
              <button
                type="button"
                onClick={copyLink}
                disabled={!shareUrl}
                className="tc-btn tc-btn-gold"
              >
                {copied ? (
                  <Check className="h-[15px] w-[15px]" />
                ) : (
                  <Copy className="h-[15px] w-[15px]" />
                )}
                {copied
                  ? "Link copied"
                  : shareUrl
                    ? "Copy share link"
                    : "Preparing link…"}
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
