import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

const accountInclude = {
  bepari: { select: { id: true, name: true } },
  paikar: { select: { id: true, name: true } },
};

function responseError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

function validateFields(body: Record<string, unknown>) {
  const accountName = String(body.accountName || "").trim();
  const accountNumber = String(body.accountNumber || "").trim();
  const bankName = String(body.bankName || "").trim();
  const branchName = String(body.branchName || "").trim();

  if (!accountName || !accountNumber || !bankName || !branchName) {
    return { error: "All bank account fields are required." };
  }

  if (
    accountName.length > 150 ||
    accountNumber.length > 100 ||
    bankName.length > 150 ||
    branchName.length > 150
  ) {
    return { error: "One or more fields exceed the maximum length." };
  }

  return { accountName, accountNumber, bankName, branchName };
}

async function validateOwner(ownerType: unknown, ownerId: unknown) {
  if (
    (ownerType !== "BEPARI" && ownerType !== "PAIKAR") ||
    typeof ownerId !== "string" ||
    !ownerId.trim()
  ) {
    return null;
  }

  if (ownerType === "BEPARI") {
    const owner = await prisma.bepari.findFirst({
      where: { id: ownerId, isActive: true },
      select: { id: true, name: true },
    });
    return owner ? { bepariId: owner.id, paikarId: null, name: owner.name } : null;
  }

  const owner = await prisma.paikar.findFirst({
    where: { id: ownerId, isActive: true },
    select: { id: true, name: true },
  });

  return owner ? { bepariId: null, paikarId: owner.id, name: owner.name } : null;
}

export async function GET() {
  try {
    const user = await getCurrentUserProfile();

    if (!user) return responseError("Unauthorized.", 401);
    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return responseError("Access denied.", 403);
    }

    const [accounts, beparis, paikars] = await Promise.all([
      prisma.bankAccount.findMany({
        include: accountInclude,
        orderBy: [{ bankName: "asc" }, { accountName: "asc" }],
      }),
      prisma.bepari.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.paikar.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      success: true,
      userRole: user.role,
      data: accounts.map((account) => ({
        ...account,
        accountNumber:
          user.role === "ADMIN"
            ? account.accountNumber
            : `••••${account.accountNumber.slice(-4)}`,
      })),
      owners: { beparis, paikars },
    });
  } catch (error) {
    console.error("Bank accounts GET error:", error);
    return responseError("Unable to load bank accounts.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) return responseError("Unauthorized.", 401);
    if (user.role !== "ADMIN") return responseError("Admin access required.", 403);

    const body = await request.json();
    const fields = validateFields(body);

    if ("error" in fields) return responseError(fields.error!, 400);

    const owner = await validateOwner(body.ownerType, body.ownerId);
    if (!owner) return responseError("Please select a valid active owner.", 400);

    const created = await prisma.$transaction(async (tx) => {
      const account = await tx.bankAccount.create({
        data: {
          ...fields,
          bepariId: owner.bepariId,
          paikarId: owner.paikarId,
        },
        include: accountInclude,
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "CREATE",
          entity: "BankAccount",
          entityId: account.id,
          description: `Bank account created for ${owner.name}.`,
          newData: {
            accountName: account.accountName,
            accountNumberLast4: account.accountNumber.slice(-4),
            bankName: account.bankName,
            branchName: account.branchName,
            ownerType: body.ownerType,
            ownerId: body.ownerId,
          },
        },
      });

      return account;
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error("Bank accounts POST error:", error);
    return responseError("Unable to create bank account.", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) return responseError("Unauthorized.", 401);
    if (user.role !== "ADMIN") return responseError("Admin access required.", 403);

    const body = await request.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";

    if (!id) return responseError("Bank account ID is required.", 400);

    const fields = validateFields(body);
    if ("error" in fields) return responseError(fields.error!, 400);

    const owner = await validateOwner(body.ownerType, body.ownerId);
    if (!owner) return responseError("Please select a valid active owner.", 400);

    const existing = await prisma.bankAccount.findUnique({ where: { id } });
    if (!existing) return responseError("Bank account not found.", 404);

    const updated = await prisma.$transaction(async (tx) => {
      const account = await tx.bankAccount.update({
        where: { id },
        data: {
          ...fields,
          bepariId: owner.bepariId,
          paikarId: owner.paikarId,
        },
        include: accountInclude,
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entity: "BankAccount",
          entityId: id,
          description: `Bank account updated for ${owner.name}.`,
          oldData: {
            accountName: existing.accountName,
            accountNumberLast4: existing.accountNumber.slice(-4),
            bankName: existing.bankName,
            branchName: existing.branchName,
          },
          newData: {
            accountName: account.accountName,
            accountNumberLast4: account.accountNumber.slice(-4),
            bankName: account.bankName,
            branchName: account.branchName,
            ownerType: body.ownerType,
            ownerId: body.ownerId,
          },
        },
      });

      return account;
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Bank accounts PATCH error:", error);
    return responseError("Unable to update bank account.", 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) return responseError("Unauthorized.", 401);
    if (user.role !== "ADMIN") return responseError("Admin access required.", 403);

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) return responseError("Bank account ID is required.", 400);

    const existing = await prisma.bankAccount.findUnique({
      where: { id },
      include: accountInclude,
    });

    if (!existing) return responseError("Bank account not found.", 404);

    await prisma.$transaction(async (tx) => {
      await tx.bankAccount.delete({ where: { id } });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "DELETE",
          entity: "BankAccount",
          entityId: id,
          description: `Bank account deleted: ${existing.accountName}.`,
          oldData: {
            accountName: existing.accountName,
            accountNumberLast4: existing.accountNumber.slice(-4),
            bankName: existing.bankName,
            branchName: existing.branchName,
            ownerName: existing.bepari?.name || existing.paikar?.name,
          },
        },
      });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Bank accounts DELETE error:", error);
    return responseError("Unable to delete bank account.", 500);
  }
}