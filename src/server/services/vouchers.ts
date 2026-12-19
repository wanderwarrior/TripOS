import "server-only";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import type { VendorAssignmentCategory } from "@prisma/client";

/** Snapshot stored in Voucher.content — frozen at generation time. */
export type VoucherSnapshot = {
  voucherNumber: string;
  generatedAt: string; // ISO

  agency: {
    name: string;
    phone: string;
    email: string;
    emergencyPhone: string;
    // Mark for the dark voucher header: light variant → primary logo. Absent
    // on vouchers generated before logos were added (filled in at render).
    logoUrl?: string | null;
  };

  traveler: {
    leadName: string | null;
    phone: string | null;
    email: string | null;
    travelers: number;
  };

  trip: {
    id: string;
    destination: string;
    startDate: string | null;
    days: number;
  };

  vendor: {
    name: string;
    type: string;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
  };

  service: {
    category: VendorAssignmentCategory;
    title: string;
    description: string | null;
    startDate: string | null;
    endDate: string | null;
    quantity: number | null;
    confirmationNumber: string | null;
  };
};

// Vouchers generated before agency contacts were wired in carry these
// placeholder values in their frozen snapshot. They are never real contacts,
// so they're swapped for the agency's live details when the voucher renders.
const LEGACY_PLACEHOLDER_PHONE = "+91 80000 00000";
const LEGACY_PLACEHOLDER_EMAIL = "concierge@tripcraft.app";

type VoucherAgency = VoucherSnapshot["agency"];

/** The issuing agency's own contact details, from Settings → Agency. */
export async function agencyVoucherContact(
  agencyId: string
): Promise<VoucherAgency> {
  const agency = await prisma.agency.findUnique({
    where: { id: agencyId },
    select: {
      name: true,
      settings: {
        select: {
          tradeName: true,
          legalName: true,
          phone: true,
          email: true,
          logoUrl: true,
          logoLightUrl: true,
        },
      },
    },
  });
  const s = agency?.settings;
  const phone = s?.phone?.trim() || "";
  return {
    name:
      s?.tradeName?.trim() ||
      s?.legalName?.trim() ||
      agency?.name ||
      "Your travel agency",
    phone,
    email: s?.email?.trim() || "",
    emergencyPhone: phone,
    logoUrl: s?.logoLightUrl?.trim() || s?.logoUrl?.trim() || null,
  };
}

function isLegacyPlaceholder(a: VoucherAgency | undefined): boolean {
  return (
    !a ||
    // Generated before the agency added any contact — show what they have now.
    (!a.phone && !a.email) ||
    a.phone === LEGACY_PLACEHOLDER_PHONE ||
    a.email === LEGACY_PLACEHOLDER_EMAIL
  );
}

/**
 * The voucher snapshot to render. Old snapshots carrying placeholder agency
 * contacts get the agency's live details so travellers never see a fake
 * emergency number; snapshots without a logo pick up the agency's current one.
 */
export async function voucherSnapshotForRender(
  content: unknown,
  agencyId: string
): Promise<VoucherSnapshot> {
  const snap = content as VoucherSnapshot;
  const legacy = isLegacyPlaceholder(snap.agency);
  if (!legacy && snap.agency.logoUrl) return snap;
  const live = await agencyVoucherContact(agencyId);
  return {
    ...snap,
    agency: legacy ? live : { ...snap.agency, logoUrl: live.logoUrl },
  };
}

function newVoucherNumber(prefix: string) {
  // e.g. TC-HOT-2A4B7C
  const id = randomBytes(3).toString("hex").toUpperCase();
  return `TC-${prefix}-${id}`;
}

const PREFIX_BY_CATEGORY: Record<VendorAssignmentCategory, string> = {
  HOTEL: "HOT",
  TRANSFER: "TRF",
  SIGHTSEEING: "SGT",
  ACTIVITY: "ACT",
  GUIDE: "GDE",
  FLIGHT: "FLT",
  TRAIN: "TRN",
  OTHER: "VCH",
};

export async function buildVoucherSnapshot(
  assignmentId: string
): Promise<VoucherSnapshot> {
  const a = await prisma.vendorAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      vendor: true,
      trip: {
        include: {
          contact: {
            select: { name: true, phone: true, email: true },
          },
        },
      },
    },
  });
  if (!a) throw new Error("Assignment not found");
  if (!a.vendor) {
    throw new Error("Assign a vendor before generating a voucher.");
  }
  const vendor = a.vendor;

  return {
    voucherNumber: newVoucherNumber(PREFIX_BY_CATEGORY[a.category]),
    generatedAt: new Date().toISOString(),
    agency: await agencyVoucherContact(a.trip.agencyId),
    traveler: {
      leadName: a.trip.contact?.name ?? null,
      phone: a.trip.contact?.phone ?? null,
      email: a.trip.contact?.email ?? null,
      travelers: a.trip.travelers,
    },
    trip: {
      id: a.trip.id,
      destination: a.trip.destination,
      startDate: a.trip.startDate?.toISOString() ?? null,
      days: a.trip.days,
    },
    vendor: {
      name: vendor.name,
      type: vendor.type,
      phone: vendor.phone,
      whatsapp: vendor.whatsapp,
      email: vendor.email,
      address: vendor.address,
      city: vendor.city,
      state: vendor.state,
      country: vendor.country,
    },
    service: {
      category: a.category,
      title: a.title,
      description: a.description,
      startDate: a.startDate?.toISOString() ?? null,
      endDate: a.endDate?.toISOString() ?? null,
      quantity: a.quantity,
      confirmationNumber: a.confirmationNumber,
    },
  };
}

export function shareTokenFromBytes() {
  return randomBytes(24).toString("base64url");
}

export function publicShareUrl(token: string) {
  const base =
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return `${base}/v/${token}`;
}

export async function getVoucherByToken(token: string) {
  return prisma.voucher.findUnique({
    where: { shareToken: token },
    include: {
      assignment: {
        select: {
          id: true,
          tripId: true,
          status: true,
          customerVisible: true,
          trip: { select: { agencyId: true } },
        },
      },
    },
  });
}

export async function getVoucherById(id: string) {
  return prisma.voucher.findUnique({
    where: { id },
    include: {
      assignment: {
        select: {
          id: true,
          tripId: true,
          status: true,
          customerVisible: true,
          trip: { select: { agencyId: true } },
        },
      },
    },
  });
}
