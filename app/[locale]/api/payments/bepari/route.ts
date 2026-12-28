import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import { requirePermission } from "@/lib/permissions";
// Bangladesh date key (UTC+6)
function bdDateKey(date: Date) {
  return new Date(date.getTime() + 6 * 60 * 60 * 1000)
    .toISOString().slice(0, 10);
}

const METHODS = ["CASH", "CHEQUE", "BANK_TRANSFER", "MOBILE_BANKING"] as const;

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "Forbidden: financial access restricted." },
        { status: 403 }
      );
    }

    const bepariId = request.nextUrl.searchParams.get("bepariId");

    const payments = await prisma.bepariPayment.findMany({
      where: bepariId ? { bepariId } : {},
      include: {
        bepari: { select: { id: true, name: true, phone: true } },
        invoice: { select: { id: true, invoiceNumber: true, netPayable: true } },
        createdBy: { select: { name: true } },
      },
      orderBy: { paymentDate: "desc" },
      take: 200,
    });

    return NextResponse.json({ success: true, payments });
  } catch (error) {
    console.error("Bepari payment GET:", error);
    return NextResponse.json({ error: "Unable to load payments." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission("canRecordBepariPayments");

    if (auth.response) {
      return auth.response;
    }

    if (!auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = auth.user;

    const body = await request.json();
    const bepariId = String(body.bepariId || "").trim();
    const invoiceId = body.invoiceId ? String(body.invoiceId).trim() : null;
    const amount = Number(body.amount);
    const method = String(body.method || "CASH");

    if (!bepariId || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Valid Bepari and payment amount are required." }, { status: 400 });
    }

    if (!METHODS.includes(method as (typeof METHODS)[number])) {
      return NextResponse.json({ error: "Invalid payment method." }, { status: 400 });
    }

    const paymentDate = body.paymentDate ? new Date(body.paymentDate) : new Date();
    if (Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json({ error: "Invalid payment date." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const bdDate = bdDateKey(paymentDate);
      const day = await tx.dailyTukka.findUnique({
        where: { date: new Date(`${bdDate}T00:00:00.000Z`) },
        select: { isClosed: true },
      });

      if (day?.isClosed) throw new Error("DAY_CLOSED");

      const bepari = await tx.bepari.findFirst({
        where: { id: bepariId, isActive: true },
        select: { id: true, name: true },
      });
      if (!bepari) throw new Error("BEPARI_NOT_FOUND");

      let invoiceNumber: string | null = null;

      if (invoiceId) {
        const invoice = await tx.bepariInvoice.findFirst({
          where: { id: invoiceId, bepariId, status: "ISSUED", deletedAt: null },
        });
        if (!invoice) throw new Error("INVOICE_NOT_FOUND");

        const paid = await tx.bepariPayment.aggregate({
          where: { invoiceId, status: "PAID" },
          _sum: { amount: true },
        });

        const outstanding = Number(invoice.netPayable) - Number(paid._sum.amount || 0);
        if (amount > outstanding + 0.001) throw new Error("EXCEEDS_OUTSTANDING");

        invoiceNumber = invoice.invoiceNumber;
      }

      const payment = await tx.bepariPayment.create({
        data: {
          bepariId,
          invoiceId,
          amount: amount.toFixed(2),
          method: method as (typeof METHODS)[number],
          status: "PAID",
          paymentDate,
          reference: body.reference ? String(body.reference).trim() : null,
          notes: body.notes ? String(body.notes).trim() : null,
          createdById: user.id,
        },
      });

      const description = invoiceNumber
        ? `Payment to ${bepari.name} - Invoice ${invoiceNumber}`
        : `Advance payment to ${bepari.name}`;

      if (method === "CASH") {
        await tx.cashbookEntry.create({
          data: {
            entryType: "EXPENSE",
            amount: amount.toFixed(2),
            method: "CASH",
            description,
            reference: payment.id,
            entryDate: paymentDate,
            createdById: user.id,
          },
        });
      } else {
        await tx.bankbookEntry.create({
          data: {
            entryType: "WITHDRAWAL",
            amount: amount.toFixed(2),
            description,
            reference: payment.id,
            entryDate: paymentDate,
            isCleared: method !== "CHEQUE",
            createdById: user.id,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "CREATE",
          entity: "BepariPayment",
          entityId: payment.id,
          description: `Bepari payment recorded: ${amount.toFixed(2)}`,
          newData: { bepariId, invoiceId, amount, method, paymentDate: paymentDate.toISOString() },
        },
      });

      return payment;
    }, {
      isolationLevel: "Serializable",
    });

    return NextResponse.json({ success: true, payment: result }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2034") {
      console.error("Bepari payment POST transaction conflict:", error);
      return NextResponse.json(
        { error: "Payment data changed concurrently. Refresh and try again." },
        { status: 409 }
      );
    }
    const known: Record<string, { status: number; error: string }> = {
      BEPARI_NOT_FOUND: { status: 404, error: "Bepari not found." },
      INVOICE_NOT_FOUND: { status: 404, error: "Invoice not found." },
      EXCEEDS_OUTSTANDING: { status: 400, error: "Payment exceeds invoice outstanding." },
      DAY_CLOSED: { status: 409, error: "This business day is closed. Reopen it before recording payments." },
    };

    const result = known[message];
    console.error("Bepari payment POST:", error);

    return NextResponse.json(
      { error: result?.error || "Unable to record payment." },
      { status: result?.status || 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requirePermission("canEditBepariPayments");
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    const id = String(body.id || "");
    const amount = Number(body.amount);
    const method = String(body.method || "");
    const paymentDate = new Date(body.paymentDate);
    if (!id || !Number.isFinite(amount) || amount <= 0 || !METHODS.includes(method as (typeof METHODS)[number]) || Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json({ error: "Invalid payment details." }, { status: 400 });
    }
    const result = await prisma.$transaction(async (tx) => {
      const old = await tx.bepariPayment.findUnique({ where: { id }, include: { bepari: true, invoice: true } });
      if (!old || old.status !== "PAID") throw new Error("PAYMENT_NOT_FOUND");
      const oldKey = bdDateKey(old.paymentDate);
      const newKey = bdDateKey(paymentDate);
      const days = await tx.dailyTukka.findMany({
        where: { date: { in: [new Date(`${oldKey}T00:00:00.000Z`), new Date(`${newKey}T00:00:00.000Z`)] }, isClosed: true },
        select: { date: true }
      });
      if (days.length) throw new Error("DAY_CLOSED");
      if (old.invoiceId) {
        const invoice = await tx.bepariInvoice.findFirst({ where: { id: old.invoiceId, deletedAt: null } });
        if (!invoice || invoice.status !== "ISSUED") throw new Error("INVOICE_NOT_FOUND");
        const paid = await tx.bepariPayment.aggregate({ where: { invoiceId: old.invoiceId, status: "PAID", id: { not: id } }, _sum: { amount: true } });
        const outstanding = Number(invoice.netPayable) - Number(paid._sum.amount || 0);
        if (amount > outstanding + 0.001) throw new Error("EXCEEDS_OUTSTANDING");
      }
      const description = old.invoice ? `Payment to ${old.bepari.name} - Invoice ${old.invoice.invoiceNumber}` : `Advance payment to ${old.bepari.name}`;
      const cash = await tx.cashbookEntry.findMany({ where: { reference: id, entryType: "EXPENSE", description } });
      const bank = await tx.bankbookEntry.findMany({ where: { reference: id, entryType: "WITHDRAWAL", description } });
      const wasCash = old.method === "CASH";
      if ((wasCash && (cash.length !== 1 || bank.length !== 0)) || (!wasCash && (bank.length !== 1 || cash.length !== 0))) throw new Error("LEDGER_MISMATCH");
      const updated = await tx.bepariPayment.update({ where: { id }, data: { amount: amount.toFixed(2), method: method as (typeof METHODS)[number], paymentDate, reference: body.reference == null ? old.reference : String(body.reference).trim() || null, notes: body.notes == null ? old.notes : String(body.notes).trim() || null } });
      if (wasCash && method === "CASH") {
        await tx.cashbookEntry.update({ where: { id: cash[0].id }, data: { amount: amount.toFixed(2), entryDate: paymentDate } });
      } else if (!wasCash && method !== "CASH") {
        await tx.bankbookEntry.update({ where: { id: bank[0].id }, data: { amount: amount.toFixed(2), entryDate: paymentDate, isCleared: method === "CHEQUE" ? (old.method === "CHEQUE" ? bank[0].isCleared : false) : true } });
      } else {
        if (wasCash) await tx.cashbookEntry.delete({ where: { id: cash[0].id } });
        else await tx.bankbookEntry.delete({ where: { id: bank[0].id } });
        if (method === "CASH") await tx.cashbookEntry.create({ data: { entryType: "EXPENSE", amount: amount.toFixed(2), method: "CASH", description, reference: id, entryDate: paymentDate, createdById: auth.user!.id } });
        else await tx.bankbookEntry.create({ data: { entryType: "WITHDRAWAL", amount: amount.toFixed(2), description, reference: id, entryDate: paymentDate, isCleared: method !== "CHEQUE", createdById: auth.user!.id } });
      }
      await tx.auditLog.create({ data: { userId: auth.user!.id, action: "UPDATE", entity: "BepariPayment", entityId: id, oldData: { amount: String(old.amount), method: old.method, paymentDate: old.paymentDate.toISOString() }, newData: { amount, method, paymentDate: paymentDate.toISOString() }, description: "Bepari payment updated." } });
      return updated;
    }, {
      isolationLevel: "Serializable",
    });
    return NextResponse.json({ success: true, payment: result });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";

    if (typeof e === "object" && e !== null && "code" in e && (e as { code?: string }).code === "P2034") {
      console.error("Bepari payment PATCH transaction conflict:", e);
      return NextResponse.json(
        { error: "Payment data changed concurrently. Refresh and try again." },
        { status: 409 }
      );
    }
    const map: Record<string, [number,string]> = { PAYMENT_NOT_FOUND:[404,"Payment not found."], DAY_CLOSED:[409,"Old or new business day is closed."], INVOICE_NOT_FOUND:[404,"Invoice not found."], EXCEEDS_OUTSTANDING:[400,"Payment exceeds invoice outstanding."], LEDGER_MISMATCH:[409,"Matching ledger entry is missing or ambiguous. No changes made."] };
    const v=map[m] || [500,"Unable to update payment."];
    console.error("Bepari payment PATCH:",e);
    return NextResponse.json({error:v[1]},{status:v[0]});
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requirePermission("canDeleteBepariPayments");
  if (auth.response) return auth.response;
  try {
    const body=await request.json(); const id=String(body.id || "");
    if(!id) return NextResponse.json({error:"Payment ID required."},{status:400});
    await prisma.$transaction(async(tx)=>{
      const old=await tx.bepariPayment.findUnique({where:{id},include:{bepari:true,invoice:true}});
      if(!old) throw new Error("PAYMENT_NOT_FOUND");
      const key=bdDateKey(old.paymentDate);
      const day=await tx.dailyTukka.findUnique({where:{date:new Date(`${key}T00:00:00.000Z`)},select:{isClosed:true}});
      if(day?.isClosed) throw new Error("DAY_CLOSED");
      const description=old.invoice ? `Payment to ${old.bepari.name} - Invoice ${old.invoice.invoiceNumber}` : `Advance payment to ${old.bepari.name}`;
      if(old.method==="CASH"){
        const rows=await tx.cashbookEntry.findMany({where:{reference:id,entryType:"EXPENSE",description}});
        const other=await tx.bankbookEntry.findMany({where:{reference:id,entryType:"WITHDRAWAL",description}});
        if(rows.length!==1 || other.length) throw new Error("LEDGER_MISMATCH");
        await tx.cashbookEntry.delete({where:{id:rows[0].id}});
      } else {
        const rows=await tx.bankbookEntry.findMany({where:{reference:id,entryType:"WITHDRAWAL",description}});
        const other=await tx.cashbookEntry.findMany({where:{reference:id,entryType:"EXPENSE",description}});
        if(rows.length!==1 || other.length) throw new Error("LEDGER_MISMATCH");
        await tx.bankbookEntry.delete({where:{id:rows[0].id}});
      }
      await tx.bepariPayment.delete({where:{id}});
      await tx.auditLog.create({data:{userId:auth.user!.id,action:"DELETE",entity:"BepariPayment",entityId:id,oldData:{amount:String(old.amount),method:old.method,paymentDate:old.paymentDate.toISOString()},description:"Bepari payment deleted."}});
    }, {
      isolationLevel: "Serializable",
    });
    return NextResponse.json({success:true});
  } catch(e) {
    const m=e instanceof Error?e.message:"";
    if (typeof e === "object" && e !== null && "code" in e && (e as { code?: string }).code === "P2034") {
      console.error("Bepari payment DELETE transaction conflict:", e);
      return NextResponse.json(
        { error: "Payment data changed concurrently. Refresh and try again." },
        { status: 409 }
      );
    } const map:Record<string,[number,string]>={PAYMENT_NOT_FOUND:[404,"Payment not found."],DAY_CLOSED:[409,"Business day is closed."],LEDGER_MISMATCH:[409,"Matching ledger entry is missing or ambiguous. No changes made."]};
    const v=map[m]||[500,"Unable to delete payment."]; console.error("Bepari payment DELETE:",e); return NextResponse.json({error:v[1]},{status:v[0]});
  }
}
