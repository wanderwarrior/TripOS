"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseInput, UserError } from "@/lib/action-error";
import { assertCan, requireAgency } from "@/lib/session";
import { logActivity } from "@/server/helpers/log-activity";
import { phoneKey } from "@/lib/contacts-csv";
import { MAX_VENDOR_IMPORT_ROWS, VENDOR_TYPES, vendorNameKey } from "@/lib/vendors-csv";

const optionalString = (max: number) =>
  z.string().max(max).optional().nullable().transform((v) => {
    if (v === undefined || v === null) return null;
    const t = v.trim();
    return t.length === 0 ? null : t;
  });

const vendorBaseSchema = z.object({
  name: z.string().min(1, "Name is required").max(120),
  type: z.enum(VENDOR_TYPES).default("OTHER"),
  phone: optionalString(40),
  whatsapp: optionalString(40),
  email: optionalString(120),
  address: optionalString(400),
  city: optionalString(80),
  state: optionalString(80),
  country: optionalString(80),
  gstNumber: optionalString(40),
  paymentTerms: optionalString(200),
  notes: optionalString(2000),
  isPreferred: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export type VendorFormInput = z.input<typeof vendorBaseSchema>;

export async function createVendorAction(input: VendorFormInput) {
  const data = parseInput(vendorBaseSchema, input);
  const user = await assertCan("vendor:create");

  const vendor = await prisma.vendor.create({
    data: {
      agencyId: user.activeAgencyId,
      name: data.name.trim(),
      type: data.type,
      phone: data.phone,
      whatsapp: data.whatsapp,
      email: data.email,
      address: data.address,
      city: data.city,
      state: data.state,
      country: data.country,
      gstNumber: data.gstNumber,
      paymentTerms: data.paymentTerms,
      notes: data.notes,
      isPreferred: data.isPreferred,
      isActive: data.isActive,
    },
  });

  await logActivity({
    vendorId: vendor.id,
    type: "CUSTOM",
    title: "Vendor added",
    metadata: { type: vendor.type },
  });

  revalidatePath("/vendors");
  return { id: vendor.id };
}

export async function updateVendorAction(
  vendorId: string,
  input: VendorFormInput
) {
  const data = parseInput(vendorBaseSchema, input);
  const { agencyId } = await requireAgency();
  await assertCan("vendor:update");

  await prisma.vendor.updateMany({
    where: { id: vendorId, agencyId },
    data: {
      name: data.name.trim(),
      type: data.type,
      phone: data.phone,
      whatsapp: data.whatsapp,
      email: data.email,
      address: data.address,
      city: data.city,
      state: data.state,
      country: data.country,
      gstNumber: data.gstNumber,
      paymentTerms: data.paymentTerms,
      notes: data.notes,
      isPreferred: data.isPreferred,
      isActive: data.isActive,
    },
  });

  revalidatePath("/vendors");
  revalidatePath(`/vendors/${vendorId}`);
  return { ok: true as const };
}

export async function togglePreferredVendorAction(
  vendorId: string,
  preferred: boolean
) {
  const { agencyId } = await requireAgency();
  await assertCan("vendor:update");
  await prisma.vendor.updateMany({
    where: { id: vendorId, agencyId },
    data: { isPreferred: preferred },
  });
  revalidatePath("/vendors");
  revalidatePath(`/vendors/${vendorId}`);
  return { ok: true as const };
}

export async function toggleVendorActiveAction(
  vendorId: string,
  active: boolean
) {
  const { agencyId } = await requireAgency();
  await assertCan("vendor:update");
  await prisma.vendor.updateMany({
    where: { id: vendorId, agencyId },
    data: { isActive: active },
  });
  revalidatePath("/vendors");
  revalidatePath(`/vendors/${vendorId}`);
  return { ok: true as const };
}

export async function softDeleteVendorAction(vendorId: string) {
  const { agencyId } = await requireAgency();
  await assertCan("vendor:delete");

  // block delete if there are non-cancelled assignments
  const open = await prisma.vendorAssignment.count({
    where: {
      vendorId,
      vendor: { agencyId },
      status: { not: "CANCELLED" },
    },
  });
  if (open > 0) {
    throw new UserError(
      "This vendor has live assignments. Cancel or reassign them before archiving."
    );
  }

  await prisma.vendor.updateMany({
    where: { id: vendorId, agencyId },
    data: { deletedAt: new Date() },
  });

  revalidatePath("/vendors");
  return { ok: true as const };
}

const noteSchema = z.object({
  vendorId: z.string(),
  body: z.string().min(1).max(4000),
});

export async function addVendorNoteAction(input: z.infer<typeof noteSchema>) {
  const data = parseInput(noteSchema, input);
  const user = await assertCan("vendor:update");
  // Tenancy fence: a vendor id from another agency must not take a note.
  const own = await prisma.vendor.findFirst({
    where: { id: data.vendorId, agencyId: user.activeAgencyId },
    select: { id: true },
  });
  if (!own) throw new UserError("Vendor not found");
  await logActivity({
    vendorId: data.vendorId,
    actorId: user.id,
    type: "NOTE",
    title: "Note added",
    body: data.body.trim(),
  });
  revalidatePath(`/vendors/${data.vendorId}`);
  return { ok: true as const };
}

const importVendorRowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(VENDOR_TYPES),
  phone: z.string().trim().max(40).nullable(),
  whatsapp: z.string().trim().max(40).nullable(),
  email: z.string().trim().email().max(120).nullable(),
  city: z.string().trim().max(80).nullable(),
  state: z.string().trim().max(80).nullable(),
  country: z.string().trim().max(80).nullable(),
  address: z.string().trim().max(400).nullable(),
  gstNumber: z.string().trim().max(40).nullable(),
  paymentTerms: z.string().trim().max(200).nullable(),
  notes: z.string().max(2000).nullable(),
});

/**
 * Bulk-create vendors from a parsed CSV (see lib/vendors-csv). A row is
 * skipped when one of the agency's vendors already has its phone, its email,
 * or the same name in the same city, so re-importing a sheet is safe.
 */
export async function importVendorsAction(input: unknown) {
  const rows = z.array(importVendorRowSchema).max(MAX_VENDOR_IMPORT_ROWS).parse(input);
  const user = await assertCan("vendor:create");
  if (rows.length === 0) return { created: 0, duplicates: 0 };

  const existing = await prisma.vendor.findMany({
    where: { agencyId: user.activeAgencyId, deletedAt: null },
    select: { name: true, city: true, phone: true, email: true },
  });
  const seen = new Set<string>();
  const keysOf = (v: { name: string; city: string | null; phone: string | null; email: string | null }) =>
    [
      phoneKey(v.phone) && `p:${phoneKey(v.phone)}`,
      v.email?.trim() && `e:${v.email.trim().toLowerCase()}`,
      `n:${vendorNameKey(v.name, v.city)}`,
    ].filter(Boolean) as string[];
  existing.forEach((v) => keysOf(v).forEach((k) => seen.add(k)));

  const fresh = rows.filter((r) => {
    const keys = keysOf(r);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });

  if (fresh.length > 0) {
    await prisma.vendor.createMany({
      data: fresh.map((r) => ({
        agencyId: user.activeAgencyId,
        name: r.name,
        type: r.type,
        phone: r.phone || null,
        whatsapp: r.whatsapp || null,
        email: r.email ? r.email.toLowerCase() : null,
        city: r.city || null,
        state: r.state || null,
        country: r.country || null,
        address: r.address || null,
        gstNumber: r.gstNumber || null,
        paymentTerms: r.paymentTerms || null,
        notes: r.notes || null,
      })),
    });
  }

  revalidatePath("/vendors");
  return { created: fresh.length, duplicates: rows.length - fresh.length };
}
