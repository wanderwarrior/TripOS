"use client";

import { CsvImportDialog } from "@/components/ui/csv-import-dialog";
import {
  CONTACTS_CSV_TEMPLATE,
  MAX_IMPORT_ROWS,
  parseContactsCsv,
  type ImportContactRow,
} from "@/lib/contacts-csv";
import { importContactsAction } from "@/server/actions/contacts";

export function ImportContactsDialog({ trigger }: { trigger?: React.ReactNode }) {
  return (
    <CsvImportDialog<ImportContactRow>
      inputId="contacts-csv"
      title="Import contacts from a spreadsheet"
      description="In Excel or Google Sheets, use File → Download / Save as → CSV. We read Name (or First/Last name), Phone, Email, Destination and Notes columns. Contacts already in tripOS with the same phone or email are skipped."
      noun={{ one: "contact", many: "contacts" }}
      maxRows={MAX_IMPORT_ROWS}
      parse={parseContactsCsv}
      onImport={importContactsAction}
      template={CONTACTS_CSV_TEMPLATE}
      templateFileName="tripos-contacts-template.csv"
      preview={[
        { label: "Name", value: (r) => r.name },
        { label: "Phone", value: (r) => r.phone },
        { label: "Email", value: (r) => r.email },
      ]}
      fieldLabel={(f) => (f === "firstName" ? "first name" : f === "lastName" ? "last name" : f)}
      trigger={trigger}
    />
  );
}
