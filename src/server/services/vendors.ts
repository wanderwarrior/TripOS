import "server-only";
import { Prisma, type VendorType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { vendorOutstanding } from "@/lib/vendor-balance";

export type VendorListFilters = {
  search?: string;
  type?: VendorType | "ALL";
  status?: "all" | "active" | "inactive" | "preferred";
};

export type VendorListItem = {
  id: string;
  name: string;
  type: VendorType;
  city: string | null;
  state: string | null;
  country: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  isPreferred: boolean;
  isActive: boolean;
  createdAt: Date;
  assignmentsCount: number;
  paidTotal: number;
};

export async function listVendors(
  filters: VendorListFilters = {}
): Promise<VendorListItem[]> {
  const { agencyId } = await requireAgency();
  const where: Prisma.VendorWhereInput = { agencyId, deletedAt: null };

  if (filters.type && filters.type !== "ALL") {
    where.type = filters.type;
  }
  if (filters.status === "active") where.isActive = true;
  if (filters.status === "inactive") where.isActive = false;
  if (filters.status === "preferred") where.isPreferred = true;

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q, mode: "insensitive" } },
    ];
  }

  const vendors = await prisma.vendor.findMany({
    where,
    orderBy: [{ isPreferred: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      type: true,
      city: true,
      state: true,
      country: true,
      phone: true,
      whatsapp: true,
      email: true,
      isPreferred: true,
      isActive: true,
      createdAt: true,
      _count: { select: { assignments: true } },
      payments: { select: { amount: true } },
    },
  });

  return vendors.map((v) => ({
    id: v.id,
    name: v.name,
    type: v.type,
    city: v.city,
    state: v.state,
    country: v.country,
    phone: v.phone,
    whatsapp: v.whatsapp,
    email: v.email,
    isPreferred: v.isPreferred,
    isActive: v.isActive,
    createdAt: v.createdAt,
    assignmentsCount: v._count.assignments,
    paidTotal: v.payments.reduce((s, p) => s + p.amount, 0),
  }));
}

export type VendorStats = {
  total: number;
  active: number;
  preferred: number;
  pendingPayments: number;
};

export async function getVendorStats(): Promise<VendorStats> {
  const { agencyId } = await requireAgency();
  const [total, active, preferred, committed, paid] = await Promise.all([
    prisma.vendor.count({ where: { agencyId, deletedAt: null } }),
    prisma.vendor.count({ where: { agencyId, deletedAt: null, isActive: true } }),
    prisma.vendor.count({
      where: { agencyId, deletedAt: null, isPreferred: true },
    }),
    prisma.vendorAssignment.groupBy({
      by: ["vendorId"],
      where: { status: { not: "CANCELLED" }, vendor: { agencyId } },
      _sum: { totalCost: true },
    }),
    prisma.vendorPayment.groupBy({
      by: ["vendorId"],
      where: { vendor: { agencyId } },
      _sum: { amount: true },
    }),
  ]);

  const pendingPayments = vendorOutstanding(
    committed.map((r) => ({ vendorId: r.vendorId, amount: r._sum.totalCost ?? 0 })),
    paid.map((r) => ({ vendorId: r.vendorId, amount: r._sum.amount ?? 0 })),
  ).total;

  return { total, active, preferred, pendingPayments };
}

export async function getVendorById(id: string) {
  const { agencyId } = await requireAgency();
  return prisma.vendor.findFirst({
    where: { id, agencyId, deletedAt: null },
    include: {
      assignments: {
        orderBy: { createdAt: "desc" },
        include: {
          trip: {
            select: {
              id: true,
              destination: true,
              startDate: true,
              days: true,
              status: true,
            },
          },
        },
      },
      payments: { orderBy: { paymentDate: "desc" } },
      activities: {
        orderBy: { createdAt: "desc" },
        take: 30,
      },
    },
  });
}

export type VendorDetail = NonNullable<
  Awaited<ReturnType<typeof getVendorById>>
>;
