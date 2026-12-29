import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import {
  getCommissionFallback,
  isLalIchaFishType,
} from "@/lib/commission";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUserProfile();

    if (!user || user.role !== "ADMIN" || !user.isActive) {
      return NextResponse.json(
        { error: "Active Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    const decision = body.decision;
    const reviewNote =
      typeof body.reviewNote === "string"
        ? body.reviewNote.trim()
        : "";

    if (decision !== "APPROVED" && decision !== "REJECTED") {
      return NextResponse.json(
        { error: "Invalid review decision." },
        { status: 400 }
      );
    }

    if (decision === "REJECTED" && reviewNote.length < 3) {
      return NextResponse.json(
        { error: "A rejection reason of at least 3 characters is required." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // Atomically claim the pending request to prevent duplicate reviews.
      const claimed = await tx.changeRequest.updateMany({
        where: {
          id,
          entity: "Sale",
          status: "PENDING",
        },
        data: {
          status: decision,
          reviewedById: user.id,
          reviewNote: reviewNote || null,
          reviewedAt: new Date(),
        },
      });

      if (claimed.count !== 1) {
        throw new Error("REQUEST_NOT_PENDING");
      }

      const changeRequest = await tx.changeRequest.findUnique({
        where: { id },
      });

      if (!changeRequest) {
        throw new Error("REQUEST_NOT_FOUND");
      }

      if (decision === "REJECTED") {
        return {
          decision,
          requestId: id,
          saleUpdated: false,
        };
      }

      if (changeRequest.action !== "UPDATE") {
        throw new Error("UNSUPPORTED_ACTION");
      }

      const sale = await tx.sale.findUnique({
        where: { id: changeRequest.entityId },
        include: {
          fishType: true,
          paikar: true,
          bepari: true,
          dailyTukka: true,
          bags: {
            orderBy: { bagNumber: "asc" },
          },
          invoiceItems: {
            include: {
              invoice: {
                select: { status: true },
              },
            },
          },
          paymentAllocations: {
            select: { id: true },
          },
        },
      });

      if (!sale) {
        throw new Error("SALE_NOT_FOUND");
      }

      if (
        sale.invoiceItems.some(
          (item) => item.invoice.status !== "VOID"
        )
      ) {
        throw new Error("SALE_HAS_ACTIVE_INVOICE");
      }

      if (sale.paymentAllocations.length > 0) {
        throw new Error("SALE_HAS_PAYMENT_ALLOCATIONS");
      }

      const proposed =
        changeRequest.proposedData as unknown as Record<string, unknown>;

      const paikarId =
        typeof proposed.paikarId === "string"
          ? proposed.paikarId
          : sale.paikarId;

      const bepariId =
        typeof proposed.bepariId === "string"
          ? proposed.bepariId
          : sale.bepariId;

      const fishTypeId =
        typeof proposed.fishTypeId === "string"
          ? proposed.fishTypeId
          : sale.fishTypeId;

      if (!Array.isArray(proposed.bags)) {
        throw new Error("INVALID_PROPOSED_BAGS");
      }

      // Existing requests store bags as numbers.
      // Preserve indicators from existing bag positions.
      const bagEntries = proposed.bags.map((value, index) => ({
        weight: Number(value),
        indicator: sale.bags[index]?.indicator || "B",
      }));

      if (
        bagEntries.length === 0 ||
        bagEntries.some(
          (bag) => !Number.isFinite(bag.weight) || bag.weight <= 0
        )
      ) {
        throw new Error("INVALID_PROPOSED_BAGS");
      }

      const rate = Number(proposed.ratePerKg);
      const totalBostaWeight = Number(
        proposed.totalBostaWeight ?? sale.totalBostaWeight
      );
      const totalBostaPrice = Number(
        proposed.totalBostaPrice ?? sale.totalBostaPrice
      );
      const motBostarShongkha = Number(
        proposed.motBostarShongkha ?? sale.motBostarShongkha ?? 0
      );

      if (!Number.isFinite(rate) || rate <= 0) {
        throw new Error("INVALID_RATE");
      }

      if (
        !Number.isFinite(totalBostaWeight) ||
        totalBostaWeight < 0 ||
        !Number.isFinite(totalBostaPrice) ||
        totalBostaPrice < 0 ||
        !Number.isInteger(motBostarShongkha) ||
        motBostarShongkha < 0
      ) {
        throw new Error("INVALID_BOSTA_VALUES");
      }

      const [paikar, bepari, fishType] = await Promise.all([
        tx.paikar.findFirst({
          where: { id: paikarId, isActive: true },
        }),
        tx.bepari.findFirst({
          where: { id: bepariId, isActive: true },
        }),
        tx.fishType.findFirst({
          where: {
            id: fishTypeId,
            OR: [
              { isActive: true },
              { id: sale.fishTypeId },
            ],
          },
        }),
      ]);

      if (!paikar || !bepari || !fishType) {
        throw new Error("CUSTOMER_OR_FISH_NOT_FOUND");
      }

      const totalKg = bagEntries.reduce(
        (sum, bag) => sum + bag.weight,
        0
      );

      if (totalBostaWeight >= totalKg) {
        throw new Error("INVALID_BOSTA_WEIGHT");
      }

      const finalWeight = Number(
        (totalKg - totalBostaWeight).toFixed(3)
      );

      const isLalIcha = isLalIchaFishType(fishType.name);

      const commissionTier = await tx.commissionTier.findFirst({
        where: {
          fishTypeId: isLalIcha ? fishTypeId : null,
          minPrice: { lte: rate },
          OR: [
            { maxPrice: { gte: rate } },
            { maxPrice: null },
          ],
        },
        orderBy: { minPrice: "desc" },
      });

      const commissionPerKg = commissionTier
        ? Number(commissionTier.commissionPerKg)
        : getCommissionFallback(
            fishType.name,
            rate,
            sale.createdAt
          );

      if (commissionPerKg === null) {
        throw new Error("COMMISSION_NOT_CONFIGURED");
      }

      const grossAmount = Number(
        (finalWeight * rate).toFixed(2)
      );

      const finalTotalAmount = Number(
        (grossAmount + totalBostaPrice).toFixed(2)
      );

      const commissionAmount = Number(
        (finalWeight * commissionPerKg).toFixed(2)
      );

      const netPayable = Number(
        (finalTotalAmount - commissionAmount).toFixed(2)
      );

      if (netPayable < 0) {
        throw new Error("NEGATIVE_NET_PAYABLE");
      }

      const oldData = {
        paikarId: sale.paikarId,
        bepariId: sale.bepariId,
        fishTypeId: sale.fishTypeId,
        bags: sale.bags.map((bag) => ({
          bagNumber: bag.bagNumber,
          weightKg: Number(bag.weightKg),
          indicator: bag.indicator,
        })),
        totalKg: Number(sale.totalKg),
        totalBostaWeight: Number(sale.totalBostaWeight),
        totalBostaPrice: Number(sale.totalBostaPrice),
        motBostarShongkha: sale.motBostarShongkha,
        finalWeight: Number(sale.finalWeight),
        ratePerKg:
          sale.ratePerKg === null
            ? null
            : Number(sale.ratePerKg),
        grossAmount:
          sale.grossAmount === null
            ? null
            : Number(sale.grossAmount),
        finalTotalAmount:
          sale.finalTotalAmount === null
            ? null
            : Number(sale.finalTotalAmount),
        commissionAmount:
          sale.commissionAmount === null
            ? null
            : Number(sale.commissionAmount),
        netPayable:
          sale.netPayable === null
            ? null
            : Number(sale.netPayable),
      };

      const newData = {
        paikarId,
        bepariId,
        fishTypeId,
        bags: bagEntries.map((bag, index) => ({
          bagNumber: index + 1,
          weightKg: bag.weight,
          indicator: bag.indicator,
        })),
        totalKg,
        totalBostaWeight,
        totalBostaPrice,
        motBostarShongkha,
        finalWeight,
        ratePerKg: rate,
        grossAmount,
        finalTotalAmount,
        commissionPerKg,
        commissionAmount,
        netPayable,
      };

      const updatedSale = await tx.sale.update({
        where: { id: sale.id },
        data: {
          paikarId,
          bepariId,
          fishTypeId,
          totalKg,
          totalBostaWeight,
          totalBostaPrice,
          motBostarShongkha,
          finalWeight,
          ratePerKg: rate,
          grossAmount,
          finalTotalAmount,
          commissionPerKg,
          commissionAmount,
          netPayable,
          isComplete: true,
          bags: {
            deleteMany: {},
            create: bagEntries.map((bag, index) => ({
              bagNumber: index + 1,
              weightKg: bag.weight,
              indicator: bag.indicator,
            })),
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entity: "Sale",
          entityId: sale.id,
          description: `Historical sale ${sale.id} updated through Admin approval of change request ${id}`,
          oldData,
          newData,
        },
      });

      return {
        decision,
        requestId: id,
        saleUpdated: true,
        saleId: updatedSale.id,
      };
    });

    return NextResponse.json({
      message:
        decision === "APPROVED"
          ? "Change request approved and sale updated successfully."
          : "Change request rejected successfully.",
      result,
    });
  } catch (error) {
    const code =
      error instanceof Error ? error.message : "";

    const errors: Record<string, { message: string; status: number }> = {
      REQUEST_NOT_PENDING: {
        message: "This request has already been reviewed or does not exist.",
        status: 409,
      },
      REQUEST_NOT_FOUND: {
        message: "Change request not found.",
        status: 404,
      },
      UNSUPPORTED_ACTION: {
        message: "This change request action is not supported.",
        status: 400,
      },
      SALE_NOT_FOUND: {
        message: "The original sale no longer exists.",
        status: 404,
      },
      SALE_HAS_ACTIVE_INVOICE: {
        message: "This sale is linked to an active invoice and cannot be edited.",
        status: 409,
      },
      SALE_HAS_PAYMENT_ALLOCATIONS: {
        message: "This sale has allocated payments and cannot be edited.",
        status: 409,
      },
      INVALID_PROPOSED_BAGS: {
        message: "The proposed bag weights are invalid.",
        status: 400,
      },
      INVALID_RATE: {
        message: "A valid sale rate is required.",
        status: 400,
      },
      INVALID_BOSTA_VALUES: {
        message: "Bosta weight and price must be valid non-negative numbers.",
        status: 400,
      },
      CUSTOMER_OR_FISH_NOT_FOUND: {
        message: "Customer, supplier or fish type not found.",
        status: 404,
      },
      INVALID_BOSTA_WEIGHT: {
        message: "Bosta weight must be less than total measured weight.",
        status: 400,
      },
      COMMISSION_NOT_CONFIGURED: {
        message: "No commission rate is configured for this sale price.",
        status: 400,
      },
      NEGATIVE_NET_PAYABLE: {
        message: "Commission cannot exceed the final sale amount.",
        status: 400,
      },
    };

    const knownError = errors[code];

    if (knownError) {
      return NextResponse.json(
        { error: knownError.message },
        { status: knownError.status }
      );
    }

    console.error("Change request review error:", error);

    return NextResponse.json(
      { error: "Unable to review this change request." },
      { status: 500 }
    );
  }
}
