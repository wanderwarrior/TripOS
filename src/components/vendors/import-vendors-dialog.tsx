"use client";

import { CsvImportDialog } from "@/components/ui/csv-import-dialog";
import {
  MAX_VENDOR_IMPORT_ROWS,
  VENDORS_CSV_TEMPLATE,
  VENDOR_TYPE_LABEL,
  parseVendorsCsv,
  type ImportVendorRow,
} from "@/lib/vendors-csv";
import { importVendorsAction } from "@/server/actions/vendors";

const FIELD_LABEL: Record<string, string> = {
  gstNumber: "GSTIN",
  paymentTerms: "payment terms",
  whatsapp: "WhatsApp",
};

export function ImportVendorsDialog({ trigger }: { trigger?: React.ReactNode }) {
  return (
    <CsvImportDialog<ImportVendorRow>
      inputId="vendors-csv"
      title="Import vendors from a spreadsheet"
      description="In Excel or Google Sheets, use File → Download / Save as → CSV. We read Name, Type, Phone, WhatsApp, Email, City, State, Country, Address, GSTIN, Payment terms and Notes columns. If there's no Type column, we guess it from the name (Resort → Hotel, Cabs → Transport). Vendors already in tripOS with the same phone, email, or name and city are skipped."
      noun={{ one: "vendor", many: "vendors" }}
      maxRows={MAX_VENDOR_IMPORT_ROWS}
      parse={parseVendorsCsv}
      onImport={importVendorsAction}
      template={VENDORS_CSV_TEMPLATE}
      templateFileName="tripos-vendors-template.csv"
      preview={[
        { label: "Name", value: (r) => r.name },
        { label: "Type", value: (r) => VENDOR_TYPE_LABEL[r.type] },
        { label: "Phone", value: (r) => r.phone },
        { label: "City", value: (r) => r.city },
      ]}
      fieldLabel={(f) => FIELD_LABEL[f] ?? f}
      trigger={trigger}
    />
  );
}
