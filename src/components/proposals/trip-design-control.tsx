"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutTemplate } from "lucide-react";
import { toast } from "sonner";
import { setTripTemplateAction } from "@/server/actions/itineraries";
import { TEMPLATES, type TemplateId } from "@/lib/templates";
import { Swatches, TemplatePicker, type GalleryData } from "@/components/proposals/template-gallery";
import { errorMessage } from "@/lib/action-error";

/** "Design: Journey" button that opens the picker for one trip. */
export function TripDesignControl({
  tripId,
  data,
  value,
  canEdit,
  onPreviewPage = false,
}: {
  tripId: string;
  data: GalleryData;
  value: TemplateId;
  canEdit: boolean;
  onPreviewPage?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const name = TEMPLATES[value].name;

  async function choose(id: TemplateId) {
    try {
      await setTripTemplateAction(tripId, id);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't change the design"));
      throw e;
    }
    toast.success(`${TEMPLATES[id].name} is now this trip's design`, {
      description: "The client link and PDF use it too.",
      action: onPreviewPage ? undefined : { label: "Preview", onClick: () => router.push(`/trips/${tripId}/preview`) },
    });
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="design-button"
        className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-paper px-3.5 text-sm text-ink shadow-soft transition hover:border-[var(--gold-line)]"
      >
        <LayoutTemplate className="h-4 w-4 text-gold-deep" />
        <span className="hidden sm:inline text-muted">Design</span>
        <span className="font-medium">{name}</span>
        <Swatches template={value} />
      </button>
      <TemplatePicker
        data={data}
        value={value}
        open={open}
        onOpenChange={setOpen}
        onChoose={canEdit ? choose : undefined}
      />
    </>
  );
}
