import { NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";

export type PermissionKey =
  | "canPerformDailyClosing"
  | "canAddBankDeposit"
  | "canAddBankWithdrawal"
  | "canEditBankbook"
  | "canDeleteBankbook"
  | "canClearBankCheques"
  | "canAddBeparis"
  | "canEditBeparis"
  | "canDeleteBeparis"
  | "canAddPaikars"
  | "canManageGoods"
  | "canAddSales"
  | "canEditSales"
  | "canDeleteSales"
  | "canCreateInvoices"
  | "canRecordPaikarPayments"
  | "canRecordBepariPayments"
  | "canEditBepariPayments"
  | "canDeleteBepariPayments"
  | "canEditPaikarPayments"
  | "canDeletePaikarPayments"
  | "canAddCashIncome"
  | "canAddCashExpense"
  | "canEditCashbook"
  | "canDeleteCashbook";

export async function requirePermission(
  permission?: PermissionKey,
  options: { allowSales?: boolean } = {}
) {
  const user = await getCurrentUserProfile();

  if (!user) {
    return {
      user: null,
      response: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }

  if (user.role === "ADMIN") {
    return { user, response: null };
  }

  if (options.allowSales && user.role === "SALES") {
    return { user, response: null };
  }

  if (
    user.role === "MANAGEMENT" &&
    permission &&
    user[permission] === true
  ) {
    return { user, response: null };
  }

  return {
    user,
    response: NextResponse.json(
      { error: "Forbidden: insufficient permissions" },
      { status: 403 }
    ),
  };
}
