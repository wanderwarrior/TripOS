"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Download,
  FolderOpen,
  Link2,
  Loader2,
  Mail,
  Send,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateShareTokenAction, markQuoteSentAction } from "@/server/actions/quotes";
import {
  emailProposalAction,
  saveProposalToDriveAction,
} from "@/server/actions/google-share";
import { SendProposalDialog } from "@/components/quotes/send-proposal-dialog";
import { errorMessage } from "@/lib/action-error";
import type { ProposalCheck } from "@/lib/proposal-checks";

export function PreviewActions({
  tripId,
  quoteId,
  recipientPhone,
  recipientName,
  recipientEmail,
  canSaveToDrive,
  canEmailViaGmail,
  destination,
  agencyName,
  total,
  perPerson,
  version,
  dateRange,
  validityDays,
  preparedAt,
  validUntil,
  shareToken,
  optionCount,
  quoteStatus = null,
  checks,
}: {
  tripId: string;
  quoteId?: string | null;
  quoteStatus?: string | null;
  recipientPhone?: string | null;
  recipientName?: string | null;
  recipientEmail?: string | null;
  canSaveToDrive?: boolean;
  canEmailViaGmail?: boolean;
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
  optionCount?: number;
  /** Before-you-send checks for the send dialog (see lib/proposal-checks). */
  checks?: ProposalCheck[];
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const markedSent = useRef(quoteStatus !== "DRAFT");
  const [drivePending, startDrive] = useTransition();
  const [gmailPending, startGmail] = useTransition();

  function saveToDrive() {
    if (!quoteId) return;
    startDrive(async () => {
      const res = await saveProposalToDriveAction(quoteId);
      if (res.ok) {
        toast.success("Saved to Google Drive", {
          action: {
            label: "Open",
            onClick: () => window.open(res.link, "_blank", "noopener"),
          },
        });
      } else {
        toast.error(res.error);
      }
    });
  }

  function emailViaGmail() {
    if (!quoteId) return;
    if (!recipientEmail) {
      toast.error("No client email on file — add one to the contact first.");
      return;
    }
    startGmail(async () => {
      const res = await emailProposalAction({ quoteId });
      if (res.ok) toast.success(`Emailed to ${res.to}`);
      else toast.error(res.error);
    });
  }
  // Cache the resolved public token so repeat clicks don't re-hit the server.
  const [resolvedToken, setResolvedToken] = useState<string | null>(
    shareToken ?? null
  );

  async function copyLink() {
    if (busy) return;
    // The /trips/{id}/preview route is auth-gated — copying it sends the
    // recipient to a sign-in page. Share the public /share/{token} URL.
    let token = resolvedToken;
    if (!token) {
      if (!quoteId) {
        toast.error("Save a quote first to create a shareable link.");
        return;
      }
      try {
        setBusy(true);
        const r = await generateShareTokenAction(quoteId);
        token = r.token;
        setResolvedToken(token);
      } catch (e) {
        toast.error(errorMessage(e, "Couldn't create a share link"));
        return;
      } finally {
        setBusy(false);
      }
    }
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/share/${token}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      // A copied link is about to go to the client: record the send.
      if (quoteId && !markedSent.current) {
        markedSent.current = true;
        markQuoteSentAction(quoteId)
          .then(() => router.refresh())
          .catch(() => {
            markedSent.current = false;
          });
      }
    } catch {
      toast.error("Couldn't copy to clipboard");
    }
  }

  // No price saved yet: nothing can be shared, so point at the one next step.
  if (!quoteId) {
    return (
      <Button variant="accent" size="sm" asChild>
        <Link href={`/trips/${tripId}#quote-editor`}>
          <Tag className="h-3.5 w-3.5" />
          Add your price to share
        </Link>
      </Button>
    );
  }

  return (
    // Wraps on a phone, with Send first, instead of scrolling it off-screen.
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button variant="outline" size="sm" onClick={copyLink} disabled={busy}>
        {copied ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Link2 className="h-3.5 w-3.5" />
        )}
        {copied ? "Link copied" : busy ? "Creating…" : "Share link"}
      </Button>
      {quoteId ? (
        <Button variant="outline" size="sm" asChild>
          <a href={`/api/proposals/${quoteId}/pdf`} target="_blank" rel="noopener">
            <Download className="h-3.5 w-3.5" />
            PDF
          </a>
        </Button>
      ) : null}
      {quoteId && canSaveToDrive ? (
        <Button
          variant="outline"
          size="sm"
          onClick={saveToDrive}
          disabled={drivePending}
        >
          {drivePending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FolderOpen className="h-3.5 w-3.5" />
          )}
          Save to Drive
        </Button>
      ) : null}
      {quoteId && canEmailViaGmail ? (
        <Button
          variant="outline"
          size="sm"
          onClick={emailViaGmail}
          disabled={gmailPending}
        >
          {gmailPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Mail className="h-3.5 w-3.5" />
          )}
          Email via Gmail
        </Button>
      ) : null}
      {quoteId ? (
        <SendProposalDialog
          tripId={tripId}
          quoteId={quoteId}
          recipientName={recipientName}
          recipientPhone={recipientPhone}
          recipientEmail={recipientEmail}
          destination={destination}
          agencyName={agencyName}
          total={total}
          perPerson={perPerson}
          version={version}
          dateRange={dateRange}
          validityDays={validityDays}
          preparedAt={preparedAt}
          validUntil={validUntil}
          shareToken={shareToken}
          optionCount={optionCount}
          quoteStatus={quoteStatus}
          checks={checks}
          trigger={
            <Button variant="accent" size="sm" className="order-first sm:order-none">
              <Send className="h-3.5 w-3.5" />
              Send proposal
            </Button>
          }
        />
      ) : null}
    </div>
  );
}
