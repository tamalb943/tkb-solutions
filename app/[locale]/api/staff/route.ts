import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const permissionFields = [
  "canPerformDailyClosing",
  "canAddBankDeposit",
  "canAddBankWithdrawal",
  "canEditBankbook",
  "canDeleteBankbook",
  "canClearBankCheques",
  "canAddBeparis",
  "canEditBeparis",
  "canDeleteBeparis",
  "canAddPaikars",
  "canAddSales",
  "canEditSales",
  "canDeleteSales",
  "canCreateInvoices",
  "canRecordPaikarPayments",
  "canRecordBepariPayments",
  "canEditBepariPayments",
  "canDeleteBepariPayments",
  "canEditPaikarPayments",
  "canDeletePaikarPayments",
  "canAddCashIncome",
  "canAddCashExpense",
  "canEditCashbook",
  "canDeleteCashbook",
] as const;

export async function GET() {
  try {
    const admin = await getCurrentUserProfile();

    if (!admin || admin.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const staff = await prisma.userProfile.findMany({
      where: {
        role: { in: ["MANAGEMENT", "SALES", "STAFF"] },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        canPerformDailyClosing: true,
        canAddBankDeposit: true,
        canAddBankWithdrawal: true,
        canEditBankbook: true,
        canDeleteBankbook: true,
        canClearBankCheques: true,
        canAddBeparis: true,
        canEditBeparis: true,
        canDeleteBeparis: true,
        canAddPaikars: true,
        canAddSales: true,
        canEditSales: true,
        canDeleteSales: true,
        canCreateInvoices: true,
        canRecordPaikarPayments: true,
        canRecordBepariPayments: true,
        canEditBepariPayments: true,
        canDeleteBepariPayments: true,
        canEditPaikarPayments: true,
        canDeletePaikarPayments: true,
        canAddCashIncome: true,
        canAddCashExpense: true,
        canEditCashbook: true,
        canDeleteCashbook: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, data: staff });
  } catch (error) {
    console.error("Staff GET error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load staff." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let authUserId: string | null = null;

  try {
    const admin = await getCurrentUserProfile();

    if (!admin || admin.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = body.role;

    if (!name || !email || !password) {
      return NextResponse.json(
        { success: false, error: "Name, email and password are required." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, error: "Invalid email address." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    if (role !== "MANAGEMENT" && role !== "SALES") {
      return NextResponse.json(
        { success: false, error: "Invalid staff role." },
        { status: 400 }
      );
    }

    const existing = await prisma.userProfile.findUnique({
      where: { email },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const supabaseAdmin = createSupabaseAdminClient();

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    });

    if (error || !data.user) {
      return NextResponse.json(
        { success: false, error: "Unable to create authentication account." },
        { status: 400 }
      );
    }

    authUserId = data.user.id;

    try {
      const profile = await prisma.$transaction(async (tx) => {
        const created = await tx.userProfile.create({
          data: {
            id: authUserId!,
            name,
            email,
            role,
            isActive: true,
          },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
            createdAt: true,
          },
        });

        await tx.auditLog.create({
          data: {
            userId: admin.id,
            action: "CREATE",
            entity: "UserProfile",
            entityId: created.id,
            description: `Created ${role} account for ${name}.`,
            newData: {
              name,
              email,
              role,
            },
          },
        });

        return created;
      });

      return NextResponse.json(
        { success: true, data: profile },
        { status: 201 }
      );
    } catch (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(authUserId);
      authUserId = null;
      throw profileError;
    }
  } catch (error) {
    console.error("Staff POST error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to create staff account." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getCurrentUserProfile();

    if (!admin || admin.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { id, action } = body;

    if (typeof id !== "string" || !id) {
      return NextResponse.json(
        { success: false, error: "Invalid staff ID." },
        { status: 400 }
      );
    }

    const staff = await prisma.userProfile.findUnique({
      where: { id },
    });

    if (!staff || !["MANAGEMENT", "SALES", "STAFF"].includes(staff.role)) {
      return NextResponse.json(
        { success: false, error: "Staff account not found." },
        { status: 404 }
      );
    }

    const supabaseAdmin = createSupabaseAdminClient();

    if (action === "set-active") {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json(
          { success: false, error: "Invalid account status." },
          { status: 400 }
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.userProfile.update({
          where: { id },
          data: { isActive: body.isActive },
        });

        await tx.auditLog.create({
          data: {
            userId: admin.id,
            action: "UPDATE",
            entity: "UserProfile",
            entityId: id,
            oldData: { isActive: staff.isActive },
            newData: { isActive: body.isActive },
            description: `${body.isActive ? "Activated" : "Deactivated"} staff account: ${staff.name}.`,
          },
        });
      });

      return NextResponse.json({ success: true });
    }

    if (action === "update-email") {
      const email = String(body.email || "").trim().toLowerCase();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { success: false, error: "Invalid email address." },
          { status: 400 }
        );
      }

      const existing = await prisma.userProfile.findUnique({
        where: { email },
      });

      if (existing && existing.id !== id) {
        return NextResponse.json(
          { success: false, error: "This email is already in use." },
          { status: 409 }
        );
      }

      const { error: authError } =
        await supabaseAdmin.auth.admin.updateUserById(id, {
          email,
          email_confirm: true,
        });

      if (authError) {
        console.error("Supabase staff email update failed:", authError);
        return NextResponse.json(
          { success: false, error: "Unable to update staff email." },
          { status: 400 }
        );
      }

      try {
        await prisma.$transaction(async (tx) => {
          await tx.userProfile.update({
            where: { id },
            data: { email },
          });

          await tx.auditLog.create({
            data: {
              userId: admin.id,
              action: "UPDATE",
              entity: "UserProfile",
              entityId: id,
              oldData: { email: staff.email },
              newData: { email },
              description: `Email updated for staff account: ${staff.name}.`,
            },
          });
        });
      } catch (dbError) {
        const { error: rollbackError } =
          await supabaseAdmin.auth.admin.updateUserById(id, {
            email: staff.email,
            email_confirm: true,
          });

        if (rollbackError) {
          console.error("Email rollback failed:", rollbackError);
        }

        throw dbError;
      }

      return NextResponse.json({ success: true });
    }

    if (action === "reset-password") {
      const password = String(body.password || "");

      if (password.length < 8) {
        return NextResponse.json(
          { success: false, error: "Password must be at least 8 characters." },
          { status: 400 }
        );
      }

      const { error } = await supabaseAdmin.auth.admin.updateUserById(id, {
        password,
      });

      if (error) {
        console.error("Supabase staff password reset failed:", error);
        return NextResponse.json(
          { success: false, error: "Unable to reset staff password." },
          { status: 400 }
        );
      }

      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "UPDATE",
          entity: "UserProfile",
          entityId: id,
          description: `Password reset for staff account: ${staff.name}.`,
        },
      });

      return NextResponse.json({ success: true });
    }

    if (action === "update-role") {
      const role = body.role;

      if (role !== "MANAGEMENT" && role !== "SALES") {
        return NextResponse.json(
          { success: false, error: "Invalid staff role." },
          { status: 400 }
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.userProfile.update({
          where: { id },
          data: {
            role,
            ...(role === "SALES"
              ? {
                  canPerformDailyClosing: false,
                  canAddBankDeposit: false,
                  canAddBankWithdrawal: false,
                  canEditBankbook: false,
                  canDeleteBankbook: false,
                  canClearBankCheques: false,
                  canAddBeparis: false,
                  canEditBeparis: false,
                  canDeleteBeparis: false,
                  canAddPaikars: false,
                  canAddSales: false,
                  canEditSales: false,
                  canDeleteSales: false,
                  canCreateInvoices: false,
                  canRecordPaikarPayments: false,
                  canRecordBepariPayments: false,
                  canDeletePaikarPayments: false,
                  canEditPaikarPayments: false,
                  canDeleteBepariPayments: false,
                  canEditBepariPayments: false,
                  canAddCashIncome: false,
                  canAddCashExpense: false,
                  canEditCashbook: false,
                  canDeleteCashbook: false,
                }
              : {}),
          },
        });

        await tx.auditLog.create({
          data: {
            userId: admin.id,
            action: "UPDATE",
            entity: "UserProfile",
            entityId: id,
            oldData: { role: staff.role },
            newData: { role },
            description: `Role changed for ${staff.name}: ${staff.role} to ${role}.`,
          },
        });
      });

      return NextResponse.json({ success: true });
    }

    if (action === "update-permissions") {
      if (staff.role !== "MANAGEMENT") {
        return NextResponse.json(
          { success: false, error: "Only Management staff can receive these permissions." },
          { status: 400 }
        );
      }

      const changes: Record<string, boolean> = {};

      for (const field of permissionFields) {
        if (field in body) {
          if (typeof body[field] !== "boolean") {
            return NextResponse.json(
              { success: false, error: `Invalid ${field} permission.` },
              { status: 400 }
            );
          }

          changes[field] = body[field];
        }
      }

      if (Object.keys(changes).length === 0) {
        return NextResponse.json(
          { success: false, error: "No permission changes supplied." },
          { status: 400 }
        );
      }

      const oldData: Record<string, boolean> = {};
      const newData: Record<string, boolean> = {};

      for (const field of permissionFields) {
        if (field in changes) {
          oldData[field] = staff[field];
          newData[field] = changes[field];
        }
      }

      await prisma.$transaction(async (tx) => {
        await tx.userProfile.update({
          where: { id },
          data: changes,
        });

        await tx.auditLog.create({
          data: {
            userId: admin.id,
            action: "UPDATE",
            entity: "UserProfile",
            entityId: id,
            oldData,
            newData,
            description: `Permissions updated for management staff ${staff.name}.`,
          },
        });
      });

      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, error: "Invalid staff action." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Staff PATCH error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to update staff account." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await getCurrentUserProfile();

    if (!admin || admin.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const id = body.id;

    if (typeof id !== "string" || !id) {
      return NextResponse.json(
        { success: false, error: "Invalid staff ID." },
        { status: 400 }
      );
    }

    if (id === admin.id) {
      return NextResponse.json(
        { success: false, error: "You cannot delete your own account." },
        { status: 400 }
      );
    }

    const staff = await prisma.userProfile.findUnique({ where: { id } });

    if (!staff || !["MANAGEMENT", "SALES", "STAFF"].includes(staff.role)) {
      return NextResponse.json(
        { success: false, error: "Staff account not found." },
        { status: 404 }
      );
    }

    // Delete the database profile first. If it is referenced by historical
    // records, the transaction fails and the Supabase Auth account is untouched.
    await prisma.$transaction(async (tx) => {
      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "DELETE",
          entity: "UserProfile",
          entityId: id,
          oldData: {
            name: staff.name,
            email: staff.email,
            role: staff.role,
            isActive: staff.isActive,
          },
          description: `Deleted staff account: ${staff.name} (${staff.email}).`,
        },
      });

      await tx.userProfile.delete({ where: { id } });
    });

    // If Auth deletion fails, the orphaned Auth account has no application
    // profile and therefore cannot access protected application routes.
    const supabaseAdmin = createSupabaseAdminClient();
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(id);

    if (authError) {
      console.error("Supabase Auth cleanup failed after profile deletion:", authError);
      return NextResponse.json(
        {
          success: false,
          partial: true,
          error: "Database profile deleted, but Supabase Auth cleanup failed. Manual Auth cleanup is required.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Staff DELETE error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          "Unable to delete staff account. The account may be linked to existing records. Check database relations and try again.",
      },
      { status: 500 }
    );
  }
}
