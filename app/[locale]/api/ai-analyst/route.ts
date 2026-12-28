import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 256 * 1024;

async function readLimitedRequestJson(request: Request): Promise<unknown> {
  const contentLength = Number(request.headers.get("content-length"));

  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    throw new Error("REQUEST_BODY_TOO_LARGE");
  }

  if (!request.body) {
    throw new Error("INVALID_REQUEST_BODY");
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let jsonText = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new Error("REQUEST_BODY_TOO_LARGE");
      }

      jsonText += decoder.decode(value, { stream: true });
    }

    jsonText += decoder.decode();
    return JSON.parse(jsonText);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "REQUEST_BODY_TOO_LARGE"
    ) {
      throw error;
    }

    throw new Error("INVALID_REQUEST_BODY");
  } finally {
    reader.releaseLock();
  }
}
const MAX_WEBHOOK_RESPONSE_BYTES = 1024 * 1024;

async function readLimitedWebhookResponse(response: Response): Promise<string> {
  const contentLength = Number(response.headers.get("content-length"));

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_WEBHOOK_RESPONSE_BYTES
  ) {
    throw new Error("UPSTREAM_RESPONSE_TOO_LARGE");
  }

  if (!response.body) {
    return "";
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let result = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > MAX_WEBHOOK_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error("UPSTREAM_RESPONSE_TOO_LARGE");
      }

      result += decoder.decode(value, { stream: true });
    }

    result += decoder.decode();
    return result;
  } finally {
    reader.releaseLock();
  }
}
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "AI Analyst access is restricted." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const webhookUrl = process.env.TKB_AI_WEBHOOK_URL;

    if (!webhookUrl) {
      return NextResponse.json(
        { error: "TKB AI webhook URL is not configured." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    let parsedWebhookUrl: URL;

    try {
      parsedWebhookUrl = new URL(webhookUrl);
    } catch {
      return NextResponse.json(
        { error: "Invalid AI webhook configuration." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (
      parsedWebhookUrl.protocol !== "https:" ||
      parsedWebhookUrl.hostname.toLowerCase() !== "19087.run.itnut.net" ||
      (parsedWebhookUrl.port !== "" && parsedWebhookUrl.port !== "443") ||
      parsedWebhookUrl.username !== "" ||
      parsedWebhookUrl.password !== "" ||
      parsedWebhookUrl.hash !== ""
    ) {
      return NextResponse.json(
        { error: "The configured AI webhook endpoint is not allowed." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const webhookSecret = process.env.TKB_AI_WEBHOOK_SECRET;

    if (!webhookSecret) {
      return NextResponse.json(
        { error: "TKB AI webhook authentication is not configured." },
        { status: 503 }
      );
    }
    const bodyValue = await readLimitedRequestJson(request);

    if (
      typeof bodyValue !== "object" ||
      bodyValue === null ||
      Array.isArray(bodyValue)
    ) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = bodyValue as Record<string, unknown>;
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!message || message.length > 3000) {
      return NextResponse.json(
        { error: "Message must contain 1-3000 characters." },
        { status: 400 }
      );
    }

    const isObject = (value: unknown): value is Record<string, unknown> =>
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value);

    const isNumber = (value: unknown): value is number =>
      typeof value === "number" && Number.isFinite(value);

    const analyticsValue = body.analytics;

    if (!isObject(analyticsValue)) {
      return NextResponse.json(
        { error: "Invalid business analytics data." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const analytics = analyticsValue;
    const period = analytics.period;
    const summary = analytics.summary;
    const charts = analytics.charts;
    const balances = analytics.balances;
    const expenseDetails = analytics.expenseDetails;

    const validPeriod =
      isObject(period) &&
      typeof period.from === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(period.from) &&
      typeof period.to === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(period.to) &&
      period.from <= period.to;

    const summaryFields = [
      "totalSales",
      "totalCommission",
      "totalKg",
      "operatingExpenses",
      "commissionAfterOperatingExpenses",
      "completedSalesCount",
    ];

    const validSummary =
      isObject(summary) &&
      summaryFields.every((key) => isNumber(summary[key])) &&
      Number.isInteger(summary.completedSalesCount) &&
      (summary.completedSalesCount as number) >= 0;

    const validCharts =
      isObject(charts) &&
      Array.isArray(charts.dailyTrend) &&
      charts.dailyTrend.every(
        (item: unknown) =>
          isObject(item) &&
          typeof item.date === "string" &&
          isNumber(item.sales) &&
          isNumber(item.commission) &&
          isNumber(item.kg)
      ) &&
      Array.isArray(charts.fishPerformance) &&
      charts.fishPerformance.every(
        (item: unknown) =>
          isObject(item) &&
          typeof item.fishType === "string" &&
          isNumber(item.sales) &&
          isNumber(item.commission) &&
          isNumber(item.kg)
      ) &&
      Array.isArray(charts.topPaikars) &&
      charts.topPaikars.every(
        (item: unknown) =>
          isObject(item) &&
          typeof item.name === "string" &&
          isNumber(item.sales) &&
          isNumber(item.kg) &&
          isNumber(item.commission)
      ) &&
      Array.isArray(charts.topBeparis) &&
      charts.topBeparis.every(
        (item: unknown) =>
          isObject(item) &&
          typeof item.name === "string" &&
          isNumber(item.sales) &&
          isNumber(item.kg)
      );

    const validBalances =
      isObject(balances) &&
      Array.isArray(balances.paikarOutstanding) &&
      balances.paikarOutstanding.every(
        (item: unknown) =>
          isObject(item) &&
          typeof item.name === "string" &&
          isNumber(item.outstanding)
      ) &&
      Array.isArray(balances.bepariOutstanding) &&
      balances.bepariOutstanding.every(
        (item: unknown) =>
          isObject(item) &&
          typeof item.name === "string" &&
          isNumber(item.outstanding)
      );

    const validExpenses =
      isObject(expenseDetails) &&
      isNumber(expenseDetails.total) &&
      isNumber(expenseDetails.count) &&
      Number.isInteger(expenseDetails.count) &&
      expenseDetails.count >= 0;

    if (
      !validPeriod ||
      !validSummary ||
      !validCharts ||
      !validBalances ||
      !validExpenses
    ) {
      return NextResponse.json(
        { error: "Business analytics data has an invalid structure." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is Record<string, unknown> =>
              typeof item === "object" &&
              item !== null &&
              !Array.isArray(item) &&
              (item.role === "user" || item.role === "assistant") &&
              typeof item.content === "string"
          )
          .slice(-8)
          .map(
            (item) =>
              `${(item.role as string).toUpperCase()}: ${(item.content as string).slice(0, 1500)}`
          )
      : [];

    const conversationId =
      typeof body.conversationId === "string" &&
      body.conversationId.length <= 100
        ? body.conversationId
        : "tkb-ai-session";

    const language =
      typeof body.language === "string" &&
      body.language.length <= 30
        ? body.language
        : "auto";

    const analystInput = [
      "CURRENT USER QUESTION:",
      message,
      "",
      "LIVE TKB BUSINESS ANALYTICS (JSON):",
      JSON.stringify(analytics),
      "",
      "RECENT CONVERSATION HISTORY:",
      history.length ? history.join("\n\n") : "No previous conversation.",
      "",
      "IMPORTANT: Use the supplied analytics as the factual source. Do not invent figures."
    ].join("\n");

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-tkb-api-key": webhookSecret
      },
      body: JSON.stringify({
        message: analystInput,
        conversationId,
        context: {
          businessName: "M/S Tapan Kumar Barua",
          businessType: "Fish trading and Arat business",
          market: "Asadganj, Chattogram, Bangladesh",
          language,
          timezone: "Asia/Dhaka",
          dateRange: analytics.period,
          analyticsContext: analytics
        }
      }),
      redirect: "error",
      signal: AbortSignal.timeout(90000),
      cache: "no-store"
    });

    const raw = await readLimitedWebhookResponse(response);

    if (!response.ok) {
      console.error("TKB n8n webhook error:", response.status, raw.slice(0, 1000));
      return NextResponse.json(
        { error: `AI workflow returned HTTP ${response.status}.` },
        { status: 502 }
      );
    }

    let result: unknown;

    try {
      result = JSON.parse(raw);
    } catch {
      result = { answer: raw };
    }

    const resultObject =
      typeof result === "object" && result !== null && !Array.isArray(result)
        ? (result as Record<string, unknown>)
        : {};

    const answerValue =
      resultObject.answer ??
      resultObject.output ??
      resultObject.text ??
      resultObject.response;

    const answer =
      typeof answerValue === "string"
        ? answerValue
        : answerValue != null
          ? (JSON.stringify(answerValue, null, 2) ?? "")
          : "";

    if (!answer.trim()) {
      console.error("Empty TKB n8n response:", raw.slice(0, 1000));
      return NextResponse.json(
        { error: "The AI workflow returned an empty response." },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, answer });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : String(error);

    const isTimeout =
      error instanceof Error && error.name === "TimeoutError";

    const isOversized =
      errorMessage === "UPSTREAM_RESPONSE_TOO_LARGE";

    const isInvalidRequest =
      errorMessage === "INVALID_REQUEST_BODY";

    const isRequestTooLarge =
      errorMessage === "REQUEST_BODY_TOO_LARGE";

    if (
      isTimeout ||
      isOversized ||
      isInvalidRequest ||
      isRequestTooLarge
    ) {
      console.warn("TKB AI Analyst request rejected or timed out:", {
        timeout: isTimeout,
        oversizedResponse: isOversized,
        oversizedRequest: isRequestTooLarge,
        invalidRequest: isInvalidRequest,
      });
    } else {
      console.error("TKB AI Analyst proxy error:", error);
    }

    const status = isRequestTooLarge
      ? 413
      : isInvalidRequest
        ? 400
        : isTimeout
          ? 504
          : isOversized
            ? 502
            : 500;

    const message = isRequestTooLarge
      ? "Request body exceeds the 256 KB limit."
      : isInvalidRequest
        ? "Invalid JSON request body."
        : isTimeout
          ? "The AI workflow request timed out."
          : isOversized
            ? "The AI workflow response exceeded the allowed size."
            : "Unable to process your request.";

    return NextResponse.json(
      { error: message },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }
}