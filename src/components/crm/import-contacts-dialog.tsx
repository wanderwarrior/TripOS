"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  CONTACTS_CSV_TEMPLATE,
  MAX_IMPORT_ROWS,
  parseContactsCsv,
  type ParsedContacts,
} from "@/lib/contacts-csv";
import { importContactsAction } from "@/server/actions/contacts";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

export function ImportContactsDialog({ trigger }: { trigger?: React.ReactNode }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedContacts | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    setFileName(null);
    setParsed(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setFileName(file.name);
      setParsed({ rows: [], skipped: [], columns: {}, error: "That file is over 2 MB. Split it into smaller sheets." });
      return;
    }
    setFileName(file.name);
    setParsed(parseContactsCsv(await file.text()));
  }

  function doImport() {
    if (!parsed?.rows.length) return;
    startTransition(async () => {
      try {
        const r = await importContactsAction(parsed.rows);
        toast.success(
          `Imported ${r.created} contact${r.created === 1 ? "" : "s"}` +
            (r.duplicates ? ` · ${r.duplicates} already in tripOS, skipped` : "")
        );
        setOpen(false);
        reset();
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't import contacts");
      }
    });
  }

  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(CONTACTS_CSV_TEMPLATE)}`;
  const columnSummary = parsed
    ? Object.entries(parsed.columns)
        .map(([k, v]) => `${v} → ${k === "firstName" ? "first name" : k === "lastName" ? "last name" : k}`)
        .join(" · ")
    : "";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline">
            <Upload className="h-4 w-4" />
            Import CSV
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Import contacts from a spreadsheet</DialogTitle>
          <DialogDescription>
            In Excel or Google Sheets, use File → Download / Save as → CSV. We
            read Name (or First/Last name), Phone, Email, Destination and Notes
            columns. Contacts already in tripOS with the same phone or email
            are skipped.
          </DialogDescription>
        </DialogHeader>

        <label
          htmlFor="contacts-csv"
          className="mt-2 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-line bg-paper-2 px-4 py-8 text-center text-sm text-muted hover:border-ink/30"
        >
          <FileUp className="h-5 w-5 text-gold-deep" />
          {fileName ? (
            <span className="text-ink">{fileName}</span>
          ) : (
            <span>
              <span className="text-ink underline underline-offset-2">Choose a CSV file</span>{" "}
              (up to {MAX_IMPORT_ROWS.toLocaleString("en-IN")} contacts)
            </span>
          )}
          <input
            ref={inputRef}
            id="contacts-csv"
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>

        {parsed?.error ? (
          <p role="alert" className="text-sm text-bad">
            {parsed.error}
          </p>
        ) : null}

        {parsed && !parsed.error ? (
          <div className="space-y-3 text-sm">
            <p className="text-ink">
              <strong>{parsed.rows.length}</strong> contact
              {parsed.rows.length === 1 ? "" : "s"} ready to import
              {parsed.skipped.length ? (
                <span className="text-muted"> · {parsed.skipped.length} row{parsed.skipped.length === 1 ? "" : "s"} skipped</span>
              ) : null}
            </p>
            {columnSummary ? (
              <p className="text-xs text-muted">Columns: {columnSummary}</p>
            ) : null}
            {parsed.rows.length > 0 ? (
              <div className="overflow-x-auto rounded-[8px] border border-line">
                <table className="w-full text-left text-xs">
                  <thead className="bg-paper-2 text-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium">Phone</th>
                      <th className="px-3 py-2 font-medium">Email</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.slice(0, 5).map((r, i) => (
                      <tr key={i} className="border-t border-line">
                        <td className="px-3 py-2 text-ink">{r.name}</td>
                        <td className="px-3 py-2">{r.phone ?? "—"}</td>
                        <td className="px-3 py-2">{r.email ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsed.rows.length > 5 ? (
                  <p className="border-t border-line px-3 py-2 text-xs text-muted">
                    …and {parsed.rows.length - 5} more
                  </p>
                ) : null}
              </div>
            ) : null}
            {parsed.skipped.length ? (
              <details className="text-xs text-muted">
                <summary className="cursor-pointer">Why rows were skipped</summary>
                <ul className="mt-1 space-y-0.5">
                  {parsed.skipped.slice(0, 20).map((s) => (
                    <li key={s.line}>
                      Row {s.line}: {s.reason}
                    </li>
                  ))}
                  {parsed.skipped.length > 20 ? <li>…and {parsed.skipped.length - 20} more</li> : null}
                </ul>
              </details>
            ) : null}
          </div>
        ) : null}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <a
            href={templateHref}
            download="tripos-contacts-template.csv"
            className="text-xs text-muted underline underline-offset-2 hover:text-ink"
          >
            Download a sample CSV
          </a>
          <Button onClick={doImport} disabled={pending || !parsed?.rows.length}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {parsed?.rows.length
              ? `Import ${parsed.rows.length} contact${parsed.rows.length === 1 ? "" : "s"}`
              : "Import contacts"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
