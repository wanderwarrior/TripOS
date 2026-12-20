"use client";

import { Compass, FileUp, Wand2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { TripWizard } from "@/components/trip-wizard";
import { TripBriefForm } from "@/components/trip-brief-form";
import { ImportUploader } from "@/components/imports/import-uploader";

type PrefillFromContact = {
  contactId: string;
  leadName: string;
  destination?: string | null;
  startDate?: string | null;
  days?: number | null;
  travelers?: number | null;
  budget?: number | null;
  notes?: string | null;
};

/**
 * Two paths into a new trip. Tabs are persistent across the lifetime of the
 * page so an agent can flip between modes without losing typed input in the
 * non-active tab.
 */
export function NewTripTabs({
  prefill,
  supplierImport,
  initialTab = "wizard",
}: {
  prefill?: PrefillFromContact;
  /** Third path: start from a supplier's quote. Null hides the tab. */
  supplierImport?: { aiEnabled: boolean; aiLeft: number | null } | null;
  initialTab?: "wizard" | "brief" | "supplier";
}) {
  return (
    <Tabs defaultValue={initialTab} className="mx-auto max-w-2xl">
      <TabsList className="mx-auto mb-8 flex w-fit">
        <TabsTrigger value="wizard" className="gap-1.5">
          <Compass className="h-3.5 w-3.5" />
          Quick wizard
        </TabsTrigger>
        <TabsTrigger value="brief" className="gap-1.5">
          <Wand2 className="h-3.5 w-3.5" />
          Detailed brief
        </TabsTrigger>
        {supplierImport ? (
          <TabsTrigger value="supplier" className="gap-1.5">
            <FileUp className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">From supplier quote</span>
            <span className="sm:hidden">Supplier PDF</span>
          </TabsTrigger>
        ) : null}
      </TabsList>

      <TabsContent forceMount className="data-[state=inactive]:hidden" value="wizard">
        <TripWizard prefill={prefill} />
      </TabsContent>

      <TabsContent forceMount className="data-[state=inactive]:hidden" value="brief">
        <TripBriefForm
          contactId={prefill?.contactId ?? null}
          contactName={prefill?.leadName ?? null}
        />
      </TabsContent>

      {supplierImport ? (
        <TabsContent forceMount className="data-[state=inactive]:hidden" value="supplier">
          <p className="mx-auto mb-5 max-w-lg text-center text-sm text-muted">
            Got a DMC’s quote? Upload it and we’ll turn it into your own branded proposal — you check every field and set your markup first.
          </p>
          <ImportUploader
            contactId={prefill?.contactId ?? null}
            aiEnabled={supplierImport.aiEnabled}
            aiLeft={supplierImport.aiLeft}
          />
        </TabsContent>
      ) : null}
    </Tabs>
  );
}
