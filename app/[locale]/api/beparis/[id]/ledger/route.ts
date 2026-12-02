import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "Forbidden: insufficient permissions" },
        { status: 403 }
      );
    }

    const { id } = await params;

    const bepari = await prisma.bepari.findUnique({
      where: { id },
      include: {
        sales: {
          include: {
            fishType: true,
            paikar: true,
            bags: true,
          },
          orderBy: { saleDate: "desc" },
        },
        invoices: {
          include: { items: true },
          orderBy: { issuedAt: "desc" },
        },
        payments: {
          orderBy: { paymentDate: "desc" },
        },
      },
    });

    if (!bepari) {
      return NextResponse.json(
        { error: "Bepari account not found." },
        { status: 404 }
      );
    }

    const completedSales = bepari.sales.filter(
      (sale) => sale.isComplete
    );

    const grossSales = completedSales.reduce(
      (sum, sale) => sum + Number(sale.grossAmount ?? 0),
      0
    );

    const commission = completedSales.reduce(
      (sum, sale) => sum + Number(sale.commissionAmount ?? 0),
      0
    );

    const netSales = grossSales - commission;

    const invoiced = bepari.invoices
      .filter((invoice) => invoice.status === "ISSUED")
      .reduce((sum, invoice) => sum + Number(invoice.netPayable), 0);

    const payments = bepari.payments
      .filter((payment) => payment.status === "PAID")
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    return NextResponse.json({
      bepari,
      summary: {
        openingBalance: Number(bepari.openingBalance),
        grossSales,
        commission,
        netSales,
        invoiced,
        payments,
        outstandingPayable:
          Number(bepari.openingBalance) + netSales - payments,
      },
    });
  } catch (error) {
    console.error("Bepari ledger error:", error);

    return NextResponse.json(
      { error: "Unable to retrieve Bepari ledger." },
      { status: 500 }
    );
  }
}