# Supplier quote import + package options

Two features on branch `feat/supplier-import-and-options`:

1. **Supplier quote → branded proposal.** An agent uploads a DMC or hotel quote
   (PDF, scanned PDF, photo, or pasted text). TripOS reads it, the agent
   reviews it next to the original, sets a markup, and creates a proposal in
   the agency's own design. Supplier names, contacts, bank details and net
   rates never reach the customer.
2. **Budget / Standard / Premium options.** A single proposal can carry up to
   4 options. They share one itinerary, and each option can override its hotels,
   rooms, meals, flights, transfers, inclusions and pricing. The customer
   compares the options on one link, picks one, and accepts through the existing
   booking and payment flow. A proposal with one option works exactly as before.

## 1. Database migration (manual, founder only)

Everything is additive: new nullable or defaulted columns, one table, one enum
and three indexes. No existing column, row or constraint is changed. The current
production code ignores the new columns, so **run the migration before
deploying**. Running it early does no harm.

File: `prisma/supplier-import-and-options.sql`. It is idempotent and wrapped in
a transaction.

1. In Neon, create a branch from production, for example `pre-supplier-import`.
   This is the backup and the rehearsal.
2. In the SQL editor on that branch, run the whole file. Then check:
   ```sql
   select column_name from information_schema.columns
    where table_name = 'Quote' and column_name in ('groupId','acceptedSnapshot','markupFixed');
   select count(*) from "SupplierImport";   -- 0
   ```
3. Optional: point a local or preview build at the branch's connection string
   and click through an import.
4. Run the same file on the **production** branch.
5. Leave the Neon backup branch for a week, then delete it.

Do not run `prisma db push` against production. The SQL file is the migration.
To confirm afterwards that the schema matches, run
`npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script`
against the Neon branch. It should print an empty migration.

## 2. Environment

No new paid services are required.

| Variable | Needed? | Notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | Optional (already used for AI itineraries) | Lets the importer read PDFs, scans and photos. Without it, text PDFs and pasted text still import through the built-in reader, and scans ask the agent to paste the text. **Use a paid-tier key**: on Gemini's free tier, Google may use the content to improve its products, and supplier quotes contain confidential net rates. |
| `GEMINI_IMPORT_MODEL` | Optional | Defaults to `GEMINI_MODEL`, then to `gemini-2.5-flash`. |
| `SUPPLIER_DOCS_KEY` | Optional | Secret used to encrypt stored originals (AES-256-GCM). If unset, it falls back to `CREDENTIALS_KEY`, then `NEXTAUTH_SECRET` or `AUTH_SECRET`. If you set it, never change it later: files encrypted with the old key become unreadable. |
| R2 (`R2_*`) | Already configured | Originals are stored at `private/supplier-docs/<agencyId>/<random>.bin`, encrypted, with `Cache-Control: private, no-store`. Even if the bucket has a public domain, a leaked URL serves only ciphertext. Without R2, files go to `.data/private` (local dev only, because Vercel's filesystem is read-only). |
| `PRIVATE_FILES_DIR` | Not on Vercel | Local override for the `.data/private` folder. |

Upload limits fit inside Vercel's 4.5 MB request cap: files up to 4 MB and PDFs
up to 40 pages. Large photos are downscaled in the browser before upload.
`/api/supplier-imports` sets `maxDuration = 60`.

## 3. Plan limits (pricing unchanged)

| Plan | Supplier imports per month (IST month) |
| --- | --- |
| Preview (no plan yet) | 2 in total |
| Autopay free trial | 10 |
| Starter, ₹1,499 | 30 |
| Pro, ₹4,999 | 200 |
| Legacy dated trial | 200 |

Only imports that actually call the AI use up the allowance. Pasted text and
text PDFs that the built-in reader handles are refunded. When an agency reaches
its limit, the importer switches to the built-in reader rather than blocking the
agent. Package options are included in every plan. Locked agencies, such as
PAST_DUE ones, get a 402, the same as AI itineraries.

## 4. AI cost per document

Prices are Gemini 2.5 Flash paid tier: $0.30 per million input tokens and $2.50
per million output tokens (thinking counts as output). PDF pages count as about
258 tokens each.

| Document | Input | Output (incl. thinking) | Cost |
| --- | --- | --- | --- |
| 2–5 page DMC PDF | ~2–3k tokens | ~3–8k | ≈ $0.01–0.02 (₹1–2) |
| 15–20 page PDF | ~6–7k | ~6–10k | ≈ $0.02–0.03 (₹2–3) |
| Phone photo (≤2200 px) | ~2–3k | ~3–6k | ≈ $0.01–0.02 (₹1–2) |
| Pasted text / text-PDF fallback | 0 | 0 | ₹0 |

Worst case, every import in the allowance used at ₹2.5 each: Starter about
₹75/month (5% of its price), Pro about ₹500/month (10%). In practice most text
PDFs are cheaper. Actual token use is recorded on each import. **Admin → Flagship
features** shows the last 30 days of tokens and an estimated USD cost.

## 5. Deployment steps

1. Review the draft PR. Run `npm ci && npx tsc --noEmit && npm run lint && npx vitest run && npm run build`.
2. Run the migration on the Neon backup branch, then on production (section 1).
3. Optional: give a Vercel **preview** deployment the Neon branch's
   `DATABASE_URL`, then run one import and one options proposal there.
4. Merge to `main`. Vercel builds and deploys.
5. Smoke-test production with your own agency:
   - Upload a text PDF quote, review it, create the proposal, open the share
     link in a private window, and check that no supplier name or net price
     appears.
   - Use **Offer options** on that quote. Mark one Recommended, open the link,
     switch options, and download the PDF.
   - Accept one option on a test trip, check the booking amount, then delete
     the test trip.
6. Watch **Admin → Flagship features** and the Vercel function logs for
   `supplier-imports` during the first week.

To roll back, revert the merge. The new columns are harmless to the old code,
so leave them in place.

## 6. How it protects confidential data

- **Customer surfaces read only selling prices.** The share page, PDF, preview,
  WhatsApp text and accepted snapshot shown to customers are built from
  `customerPricing()`. Supplier names and payment terms are written to internal
  notes, never to the itinerary.
- **Supplier taxes on top of the net rate** (for example "GST 5% extra") get the
  quote's markup and are merged into the option's main category. The customer
  sees a normal 5% of the selling price, which cannot be divided back into the
  net rate.
- **Text is scrubbed** of the supplier's name, contact person, website, GSTIN
  and quote reference. Sentences with emails, phone numbers, URLs, bank, IFSC
  or account details, or B2B wording such as net rate or commission, are
  dropped entirely. Anything still suspicious is listed as a
  leak warning on the review screen before the agent creates the proposal.
- **Uploads are untrusted.** File types are checked by their bytes, not their
  extension or claimed type. The AI is told that the document is data, not
  instructions. Its JSON output is validated field by field, and nothing it
  returns is executed or trusted as a price without the agent's review.
- **Nothing is invented.** Missing prices block proposal creation until the
  agent enters them. A foreign currency needs an exchange rate. Availability
  and confirmations are never inferred.
- **Originals** are agency-scoped and need `quote:read`. They are served with
  `no-store` and `nosniff`.

## 6b. How a quote is read

Both readers (Gemini, and the no-AI text reader used when there is no key, the
AI call fails or the month's AI reads are used) are followed by one check step
(`src/lib/supplier-import/refine.ts`) that compares the reading with the
document's own text:

- **Destination.** The supplier's letterhead and footer (office address, phone,
  email, often repeated on every page) are never the destination. If the
  destination disagrees with the region the days are in, it is corrected and
  flagged ("The quote's days are in Jammu & Kashmir, so the destination is
  Kashmir, not Rajasthan").
- **Options.** Every "Option N" heading in the text must have been read. One
  the AI missed is added from the text reader's version and flagged; one that
  can't be recovered is reported as missing.
- **Gaps the text states.** Travel dates from a range ("11th December to 15th
  December 2026"), a trip-wide meal plan for hotels that state none, and each
  day's meals from its prose ("After breakfast …", "Dinner and overnight stay").

The text reader also understands summary tables without colons, option blocks
with several hotels to pick "any one" of (kept as one stay, "Hotel A / Hotel
B"), and room types written after a hotel name.

**More options than a proposal holds.** A proposal offers up to 4 options. When
a supplier sends more, the review preselects a spread from the cheapest to the
dearest, and the agent changes it under **Offer to customer**. Customers see an
option's title ("Basic 3 Star"), not the supplier's label ("Option 1").

## 7. Known limitations

- The Gemini extraction path is covered by unit tests with mocked responses. It
  was not run against the live API during development, because no key was used.
- `@google/genai` 0.7 cannot cap thinking tokens, so output cost varies.
  Upgrading the SDK would allow a thinking budget.
- HEIC photos are stored and read by the AI, but only Safari previews them.
  Other browsers get a download link.
- Mobile Safari shows only the first page of a PDF in the side-by-side iframe.
  The "Open original" link shows all of it.
- If an agent sets a 0% markup on an item, the invoice shows that item at cost.
  This is the agent's choice and is unchanged from before.
- The upload rate limit, 10 per minute per agency, is in memory, so it is per
  server instance.
- Deleting an agency removes its import rows, but its encrypted files remain in
  R2. They are unreadable without the key, and a cleanup job can come later.
- Upgrade ideas come from a fixed library when there is no AI key. They never
  carry prices.
- The text reader knows the layouts above. An unusual layout may still need
  more fixing by hand in the review, and the review flags what it couldn't read.
  Day photos for a day trip ("Srinagar to Pahalgam to Srinagar") search for the
  place visited.
- The `/compare` pages don't mention the two features yet. The two feature landing pages have labelled live samples.
