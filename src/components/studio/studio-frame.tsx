"use client";

import { useEffect, useState } from "react";
import { PreviewRenderer } from "@/components/preview-renderer";
import type { GalleryData } from "@/components/proposals/template-gallery";
import type { ItineraryContent } from "@/lib/ai";
import { isTemplateId, type TemplateId } from "@/lib/templates";

export type StudioMessage =
  | { type: "studio:update"; itinerary: ItineraryContent; template: TemplateId }
  | { type: "studio:focus"; day: number };

/** Renders the proposal and follows the studio's live edits. */
export function StudioFrame({ data, template }: { data: GalleryData; template: TemplateId }) {
  const [itinerary, setItinerary] = useState(data.itinerary);
  const [design, setDesign] = useState(template);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      // Only the studio on our own site may drive the preview.
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const msg = e.data as StudioMessage;
      if (msg?.type === "studio:update" && msg.itinerary?.days) {
        setItinerary(msg.itinerary);
        if (isTemplateId(msg.template)) setDesign(msg.template);
      } else if (msg?.type === "studio:focus" && Number.isInteger(msg.day)) {
        document
          .querySelector(`[data-day="${msg.day}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    window.addEventListener("message", onMessage);
    window.parent?.postMessage({ type: "studio:ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <PreviewRenderer
      template={design}
      trip={data.trip}
      itinerary={itinerary}
      pricing={data.pricing}
      segments={data.segments ?? []}
      agency={data.agency}
      branding={data.branding}
      recipientName={data.recipientName}
      meta={data.meta}
    />
  );
}
