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
import { errorMessage } from "@/lib/action-error";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

export type ParsedCsv<Row> = {
  rows: Row[];
  skipped: { line: number; reason: string }[];
  /** Which CSV header fed each field — shown so the agency can sanity-check. */
  columns: Partial<Record<string, string>>;
  error?: string;
};

type Props<Row> = {
  /** Unique id for the file input (label association). */
  inputId: string;
  title: string;
  description: React.ReactNode;
  noun: { one: string; many: string };
  maxRows: number;
  parse: (text: string) => ParsedCsv<Row>;
  onImport: (rows: Row[]) => Promise<{ created: number; duplicates: number }>;
  template: string;
  templateFileName: string;
  preview: { label: string; value: (row: Row) => string | null }[];
  /** Readable name for a parsed field in the column summary. */
  fieldLabel?: (field: string) => string;
  trigger?: React.ReactNode;
};

/**
 * Spreadsheet import: pick a CSV, preview what will be created (and why rows
 * were skipped), then import. Parsing happens in the browser with the same
 * pure function the server trusts, so the preview matches the result.
 */
export function CsvImportDialog<Row>({
  inputId,
  title,
  description,
  noun,
  maxRows,
  parse,
  onImport,
  template,
  templateFileName,
  preview,
  fieldLabel = (f) => f,
  trigger,
}: Props<Row>) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedCsv<Row> | null>(null);
  const [pending, startTransition] = useTransition();
  const plural = (n: number) => (n === 1 ? noun.one : noun.many);

  function reset() {
    setFileName(null);
    setParsed(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    if (file.size > MAX_FILE_BYTES) {
      setParsed({ rows: [], skipped: [], columns: {}, error: "That file is over 2 MB. Split it into smaller sheets." });
      return;
    }
    setParsed(parse(await file.text()));
  }

  function doImport() {
    if (!parsed?.rows.length) return;
    startTransition(async () => {
      try {
        const r = await onImport(parsed.rows);
        toast.success(
          `Imported ${r.created} ${plural(r.created)}` +
            (r.duplicates ? ` · ${r.duplicates} already in tripOS, skipped` : "")
        );
        setOpen(false);
        reset();
        router.refresh();
      } catch (e) {
        toast.error(errorMessage(e, `Couldn't import ${noun.many}`));
      }
    });
  }

  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(template)}`;
  const columnSummary = parsed
    ? Object.entries(parsed.columns)
        .map(([k, v]) => `${v} → ${fieldLabel(k)}`)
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
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <label
          htmlFor={inputId}
          className="mt-2 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-line bg-paper-2 px-4 py-8 text-center text-sm text-muted hover:border-ink/30"
        >
          <FileUp className="h-5 w-5 text-gold-deep" />
          {fileName ? (
            <span className="text-ink">{fileName}</span>
          ) : (
            <span>
              <span className="text-ink underline underline-offset-2">Choose a CSV file</span>{" "}
              (up to {maxRows.toLocaleString("en-IN")} {noun.many})
            </span>
          )}
          <input
            ref={inputRef}
            id={inputId}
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
              <strong>{parsed.rows.length}</strong> {plural(parsed.rows.length)} ready to import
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
                      {preview.map((c) => (
                        <th key={c.label} className="px-3 py-2 font-medium">
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.slice(0, 5).map((r, i) => (
                      <tr key={i} className="border-t border-line">
                        {preview.map((c, j) => (
                          <td key={c.label} className={j === 0 ? "px-3 py-2 text-ink" : "px-3 py-2"}>
                            {c.value(r) ?? "—"}
                          </td>
                        ))}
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
            download={templateFileName}
            className="text-xs text-muted underline underline-offset-2 hover:text-ink"
          >
            Download a sample CSV
          </a>
          <Button onClick={doImport} disabled={pending || !parsed?.rows.length}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {parsed?.rows.length
              ? `Import ${parsed.rows.length} ${plural(parsed.rows.length)}`
              : `Import ${noun.many}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
