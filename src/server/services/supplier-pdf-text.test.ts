import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai", () => ({ genai: null }));

import { pdfText } from "./supplier-extract";

/** A one-page PDF with the given text (and, optionally, an encryption dictionary). */
function makePdf(text: string, encrypted = false): Buffer {
  const content = `BT /F1 11 Tf 50 750 Td (${text}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  const enc = encrypted
    ? ` /Encrypt << /Filter /Standard /V 1 /R 2 /O <${"11".repeat(32)}> /U <${"22".repeat(32)}> /P -4 >> /ID [<${"33".repeat(16)}><${"33".repeat(16)}>]`
    : "";
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R${enc} >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

describe("reading a supplier PDF", () => {
  it("reads the text of a normal PDF", async () => {
    const r = await pdfText(makePdf("Bali 5 nights Seminyak Beach Resort"));
    expect(r.pages).toBe(1);
    expect(r.text).toContain("Seminyak");
    expect(r.unreadable).toBeUndefined();
  });
  it("says a password-protected PDF is locked", async () => {
    expect((await pdfText(makePdf("secret", true))).unreadable).toBe("locked");
  });
  it("says a damaged PDF is damaged", async () => {
    expect((await pdfText(Buffer.from("%PDF-1.4\n%garbage\n"))).unreadable).toBe("damaged");
  });
});
