import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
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
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "Forbidden: financial access restricted." },
        { status: 403 }
      );
    }

    const paikarId = request.nextUrl.searchParams.get("paikarId");

    const payments = await prisma.paikarPayment.findMany({
      where: paikarId ? { paikarId } : {},
      include: {
        paikar: { select: { id: true, name: true, shopName: true } },
        allocations: {
          include: {
            sale: {
              select: {
                id: true,
                saleDate: true,
                grossAmount: true,
                totalKg: true,
                fishType: { select: { name: true } },
              },
            },
          },
        },
        createdBy: { select: { name: true } },
      },
      orderBy: { paymentDate: "desc" },
      take: 200,
    });

    return NextResponse.json({ success: true, payments });
  } catch (error) {
    console.error("Paikar payment GET:", error);
    return NextResponse.json(
      { error: "Unable to load Paikar payments." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission("canRecordPaikarPayments");

    if (auth.response) {
      return auth.response;
    }

    if (!auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = auth.user;

    const body = await request.json();
    const paikarId = String(body.paikarId || "").trim();
    const amount = Number(body.amount);
    const method = String(body.method || "CASH");

    if (!paikarId || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Valid Paikar and payment amount are required." },
        { status: 400 }
      );
    }

    if (!METHODS.includes(method as (typeof METHODS)[number])) {
      return NextResponse.json(
        { error: "Invalid payment method." },
        { status: 400 }
      );
    }

    const paymentDate = body.paymentDate
      ? new Date(body.paymentDate)
      : new Date();

    if (Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json(
        { error: "Invalid payment date." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const bdDate = bdDateKey(paymentDate);
      const day = await tx.dailyTukka.findUnique({
        where: { date: new Date(`${bdDate}T00:00:00.000Z`) },
        select: { isClosed: true },
      });

      if (day?.isClosed) throw new Error("DAY_CLOSED");

      const paikar = await tx.paikar.findFirst({
        where: { id: paikarId, isActive: true },
        select: { id: true, name: true },
      });

      if (!paikar) throw new Error("PAIKAR_NOT_FOUND");

      const receiptNumber =
        `TKB-PAY-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomUUID().slice(0, 6).toUpperCase()}`;

      const payment = await tx.paikarPayment.create({
        data: {
          paikarId,
          amount: amount.toFixed(2),
          method: method as (typeof METHODS)[number],
          status: "PAID",
          paymentDate,
          receiptNumber,
          reference: body.reference ? String(body.reference).trim() : null,
          notes: body.notes ? String(body.notes).trim() : null,
          createdById: user.id,
        },
        include: {
          paikar: { select: { id: true, name: true, shopName: true } },
        },
      });

      const description = `Payment received from ${paikar.name} - ${receiptNumber}`;

      if (method === "CASH") {
        await tx.cashbookEntry.create({
          data: {
            entryType: "INCOME",
            amount: amount.toFixed(2),
            method: "CASH",
            description,
            reference: receiptNumber,
            entryDate: paymentDate,
            createdById: user.id,
          },
        });
      } else {
        await tx.bankbookEntry.create({
          data: {
            entryType: "DEPOSIT",
            amount: amount.toFixed(2),
            description,
            reference: receiptNumber,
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
          entity: "PaikarPayment",
          entityId: payment.id,
          description: `Paikar payment of ${amount.toFixed(2)} recorded for ${paikar.name}`,
          newData: {
            paikarId,
            amount,
            method,
            receiptNumber,
            paymentDate: paymentDate.toISOString(),
          },
        },
      });

      return payment;
    }, {
      isolationLevel: "Serializable",
    });

    return NextResponse.json(
      { success: true, payment: result },
      { status: 201 }
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error &&
        (error as { code?: string }).code === "P2034") {
      console.error("Paikar payment POST transaction conflict:", error);
      return NextResponse.json(
        { error: "Payment data changed concurrently. Refresh and try again." },
        { status: 409 }
      );
    }
    const message = error instanceof Error ? error.message : "";

    console.error("Paikar payment POST:", error);

    return NextResponse.json(
      {
        error:
          message === "DAY_CLOSED" ? "This business day is closed. Reopen it before recording payments." : message === "PAIKAR_NOT_FOUND"
            ? "Paikar not found."
            : "Unable to record Paikar payment.",
      },
      { status: message === "DAY_CLOSED" ? 409 : message === "PAIKAR_NOT_FOUND" ? 404 : 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requirePermission("canEditPaikarPayments");
  if (auth.response) return auth.response;
  try {
    const body=await request.json(); const id=String(body.id||""); const amount=Number(body.amount);
    const method=String(body.method||""); const paymentDate=new Date(body.paymentDate);
    if(!id || !Number.isFinite(amount) || amount<=0 || !METHODS.includes(method as (typeof METHODS)[number]) || Number.isNaN(paymentDate.getTime())) return NextResponse.json({error:"Invalid payment details."},{status:400});
    const result=await prisma.$transaction(async(tx)=>{
      const old=await tx.paikarPayment.findUnique({where:{id},include:{paikar:true,allocations:true}});
      if(!old) throw new Error("PAYMENT_NOT_FOUND");
      if(old.allocations.length && amount !== Number(old.amount)) throw new Error("ALLOCATED_AMOUNT_LOCKED");
      const oldKey=bdDateKey(old.paymentDate), newKey=bdDateKey(paymentDate);
      const days=await tx.dailyTukka.findMany({where:{date:{in:[new Date(`${oldKey}T00:00:00.000Z`),new Date(`${newKey}T00:00:00.000Z`)]},isClosed:true},select:{date:true}});
      if(days.length) throw new Error("DAY_CLOSED");
      const receipt=old.receiptNumber; if(!receipt) throw new Error("MISSING_RECEIPT");
      const description=`Payment received from ${old.paikar.name} - ${receipt}`;
      const cash=await tx.cashbookEntry.findMany({where:{reference:receipt,entryType:"INCOME",description}});
      const bank=await tx.bankbookEntry.findMany({where:{reference:receipt,entryType:"DEPOSIT",description}});
      const wasCash=old.method==="CASH";
      if((wasCash&&(cash.length!==1||bank.length!==0))||(!wasCash&&(bank.length!==1||cash.length!==0))) throw new Error("LEDGER_MISMATCH");
      const updated=await tx.paikarPayment.update({where:{id},data:{amount:amount.toFixed(2),method:method as (typeof METHODS)[number],paymentDate,reference:body.reference==null?old.reference:String(body.reference).trim()||null,notes:body.notes==null?old.notes:String(body.notes).trim()||null}});
      if(wasCash&&method==="CASH") await tx.cashbookEntry.update({where:{id:cash[0].id},data:{amount:amount.toFixed(2),entryDate:paymentDate}});
      else if(!wasCash&&method!=="CASH") await tx.bankbookEntry.update({where:{id:bank[0].id},data:{amount:amount.toFixed(2),entryDate:paymentDate,isCleared:method==="CHEQUE"?(old.method==="CHEQUE"?bank[0].isCleared:false):true}});
      else {
        if(wasCash) await tx.cashbookEntry.delete({where:{id:cash[0].id}}); else await tx.bankbookEntry.delete({where:{id:bank[0].id}});
        if(method==="CASH") await tx.cashbookEntry.create({data:{entryType:"INCOME",amount:amount.toFixed(2),method:"CASH",description,reference:receipt,entryDate:paymentDate,createdById:auth.user!.id}});
        else await tx.bankbookEntry.create({data:{entryType:"DEPOSIT",amount:amount.toFixed(2),description,reference:receipt,entryDate:paymentDate,isCleared:method!=="CHEQUE",createdById:auth.user!.id}});
      }
      await tx.auditLog.create({data:{userId:auth.user!.id,action:"UPDATE",entity:"PaikarPayment",entityId:id,oldData:{amount:String(old.amount),method:old.method,paymentDate:old.paymentDate.toISOString()},newData:{amount,method,paymentDate:paymentDate.toISOString()},description:"Paikar payment updated."}});
      return updated;
    }, {
      isolationLevel: "Serializable",
    });
    return NextResponse.json({success:true,payment:result});
  }catch(e){
    const m=e instanceof Error?e.message:"";
    if (typeof e === "object" && e !== null && "code" in e &&
        (e as { code?: string }).code === "P2034") {
      console.error("Paikar payment PATCH transaction conflict:", e);
      return NextResponse.json(
        { error: "Payment data changed concurrently. Refresh and try again." },
        { status: 409 }
      );
    } const map:Record<string,[number,string]>={PAYMENT_NOT_FOUND:[404,"Payment not found."],ALLOCATED_AMOUNT_LOCKED:[409,"Allocated payment amount cannot be changed."],DAY_CLOSED:[409,"Old or new business day is closed."],MISSING_RECEIPT:[409,"Receipt number missing."],LEDGER_MISMATCH:[409,"Matching ledger entry is missing or ambiguous. No changes made."]};
    const v=map[m]||[500,"Unable to update Paikar payment."]; console.error("Paikar payment PATCH:",e); return NextResponse.json({error:v[1]},{status:v[0]});
  }
}

export async function DELETE(request: NextRequest) {
  const auth=await requirePermission("canDeletePaikarPayments"); if(auth.response) return auth.response;
  try{
    const body=await request.json(); const id=String(body.id||""); if(!id) return NextResponse.json({error:"Payment ID required."},{status:400});
    await prisma.$transaction(async(tx)=>{
      const old=await tx.paikarPayment.findUnique({where:{id},include:{paikar:true,allocations:true}});
      if(!old) throw new Error("PAYMENT_NOT_FOUND");
      if(old.allocations.length) throw new Error("HAS_ALLOCATIONS");
      const key=bdDateKey(old.paymentDate); const day=await tx.dailyTukka.findUnique({where:{date:new Date(`${key}T00:00:00.000Z`)},select:{isClosed:true}});
      if(day?.isClosed) throw new Error("DAY_CLOSED");
      const receipt=old.receiptNumber; if(!receipt) throw new Error("MISSING_RECEIPT");
      const cashRows = await tx.cashbookEntry.findMany({
        where: { reference: receipt, entryType: "INCOME" }
      });

      const bankRows = await tx.bankbookEntry.findMany({
        where: { reference: receipt, entryType: "DEPOSIT" }
      });

      if (old.method === "CASH") {
        if (cashRows.length !== 1 || bankRows.length !== 0) {
          throw new Error("LEDGER_MISMATCH");
        }

        const ledger = cashRows[0];

        if (
          ledger.method !== "CASH" ||
          ledger.amount.toString() !== old.amount.toString() ||
          bdDateKey(ledger.entryDate) !== key
        ) {
          throw new Error("LEDGER_MISMATCH");
        }

        await tx.cashbookEntry.delete({ where: { id: ledger.id } });
      } else {
        if (bankRows.length !== 1 || cashRows.length !== 0) {
          throw new Error("LEDGER_MISMATCH");
        }

        const ledger = bankRows[0];

        if (
          ledger.amount.toString() !== old.amount.toString() ||
          bdDateKey(ledger.entryDate) !== key
        ) {
          throw new Error("LEDGER_MISMATCH");
        }

        await tx.bankbookEntry.delete({ where: { id: ledger.id } });
      }
      await tx.paikarPayment.delete({where:{id}});
      await tx.auditLog.create({data:{userId:auth.user!.id,action:"DELETE",entity:"PaikarPayment",entityId:id,oldData:{amount:String(old.amount),method:old.method,paymentDate:old.paymentDate.toISOString(),receiptNumber:receipt},description:"Paikar payment deleted."}});
    }, {
      isolationLevel: "Serializable",
    });
    return NextResponse.json({success:true});
  }catch(e){
    const m=e instanceof Error?e.message:"";
    if (typeof e === "object" && e !== null && "code" in e &&
        (e as { code?: string }).code === "P2034") {
      console.error("Paikar payment DELETE transaction conflict:", e);
      return NextResponse.json(
        { error: "Payment data changed concurrently. Refresh and try again." },
        { status: 409 }
      );
    } const map:Record<string,[number,string]>={PAYMENT_NOT_FOUND:[404,"Payment not found."],HAS_ALLOCATIONS:[409,"Payment has sale allocations and cannot be deleted."],DAY_CLOSED:[409,"Business day is closed."],MISSING_RECEIPT:[409,"Receipt number missing."],LEDGER_MISMATCH:[409,"Matching ledger entry is missing or ambiguous. No changes made."]};
    const v=map[m]||[500,"Unable to delete Paikar payment."]; console.error("Paikar payment DELETE:",e); return NextResponse.json({error:v[1]},{status:v[0]});
  }
}
