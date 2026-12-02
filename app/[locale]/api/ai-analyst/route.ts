import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const webhookUrl = process.env.TKB_AI_WEBHOOK_URL;

    if (!webhookUrl) {
      return NextResponse.json(
        { error: "TKB AI webhook URL is not configured." },
        { status: 503 }
      );
    }

    const webhookSecret = process.env.TKB_AI_WEBHOOK_SECRET;

    if (!webhookSecret) {
      return NextResponse.json(
        { error: "TKB AI webhook authentication is not configured." },
        { status: 503 }
      );
    }
    const body = await request.json();
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!message || message.length > 3000) {
      return NextResponse.json(
        { error: "Message must contain 1-3000 characters." },
        { status: 400 }
      );
    }

    const analytics = body.analytics;

    if (!analytics?.summary || !analytics?.period) {
      return NextResponse.json(
        { error: "Business analytics data is required." },
        { status: 400 }
      );
    }

    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item: { role?: string; content?: string }) =>
              ["user", "assistant"].includes(item.role || "") &&
              typeof item.content === "string"
          )
          .slice(-8)
          .map(
            (item: { role: string; content: string }) =>
              `${item.role.toUpperCase()}: ${item.content.slice(0, 1500)}`
          )
      : [];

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
        conversationId: body.conversationId || "tkb-ai-session",
        context: {
          businessName: "M/S Tapan Kumar Barua",
          businessType: "Fish trading and Arat business",
          market: "Asadganj, Chattogram, Bangladesh",
          language: body.language || "auto",
          timezone: "Asia/Dhaka",
          dateRange: analytics.period,
          analyticsContext: analytics
        }
      }),
      signal: AbortSignal.timeout(90000),
      cache: "no-store"
    });

    const raw = await response.text();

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
    console.error("TKB AI Analyst proxy error:", error);

    const details =
      error instanceof Error ? error.message : String(error);

    return NextResponse.json(
      {
        error: "Unable to process your request.",
        ...(process.env.NODE_ENV === "development" ? { details } : {})
      },
      { status: 500 }
    );
  }
}