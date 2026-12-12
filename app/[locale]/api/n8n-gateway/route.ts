import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

const jsonError = (message: string, status: number) =>
  NextResponse.json({ success: false, error: message }, { status });

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return jsonError("Unauthorized.", 401);
    }

    if (user.role !== "ADMIN") {
      return jsonError("Administrator access required.", 403);
    }

    const baseUrl = process.env.N8N_API_BASE_URL?.trim().replace(/\/+$/, "");
    const apiKey = process.env.N8N_API_KEY;

    if (!baseUrl || !apiKey) {
      return jsonError("n8n API configuration is missing.", 503);
    }

    const parsedUrl = new URL(baseUrl);

    if (parsedUrl.protocol !== "https:") {
      return jsonError("The n8n API must use HTTPS.", 503);
    }

    const resource = request.nextUrl.searchParams.get("resource");
    const limitValue = Number(request.nextUrl.searchParams.get("limit") || "20");
    const limit = Number.isInteger(limitValue)
      ? Math.min(Math.max(limitValue, 1), 50)
      : 20;

    let endpoint: string;

    if (resource === "workflows") {
      endpoint = `${baseUrl}/workflows?limit=${limit}`;
    } else if (resource === "executions") {
      const params = new URLSearchParams({ limit: String(limit) });
      const workflowId = request.nextUrl.searchParams.get("workflowId");

      if (workflowId) {
        if (!/^[a-zA-Z0-9_-]{1,128}$/.test(workflowId)) {
          return jsonError("Invalid workflow ID.", 400);
        }
        params.set("workflowId", workflowId);
      }

      endpoint = `${baseUrl}/executions?${params.toString()}`;
    } else {
      return jsonError(
        "Invalid resource. Use workflows or executions.",
        400
      );
    }

    const upstream = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-N8N-API-KEY": apiKey,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });

    if (!upstream.ok) {
      console.error("n8n gateway upstream error:", upstream.status);
      return jsonError(
        upstream.status === 401 || upstream.status === 403
          ? "n8n API authentication or permission failed."
          : "Unable to retrieve information from n8n.",
        upstream.status === 429 ? 429 : 502
      );
    }

    const result = await upstream.json();
    const records = Array.isArray(result?.data) ? result.data : [];

    if (resource === "workflows") {
      const workflows = records.map((item: Record<string, unknown>) => ({
        id: item.id,
        name: item.name,
        active: item.active,
        updatedAt: item.updatedAt,
        createdAt: item.createdAt,
        tags: Array.isArray(item.tags)
          ? item.tags.map((tag: Record<string, unknown>) => ({
              id: tag.id,
              name: tag.name,
            }))
          : [],
      }));

      return NextResponse.json(
        { success: true, resource, count: workflows.length, data: workflows },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const executions = records.map((item: Record<string, unknown>) => ({
      id: item.id,
      workflowId: item.workflowId,
      status: item.status,
      mode: item.mode,
      startedAt: item.startedAt,
      stoppedAt: item.stoppedAt,
      finished: item.finished,
    }));

    return NextResponse.json(
      { success: true, resource, count: executions.length, data: executions },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("TKB n8n gateway error:", error);

    return jsonError(
      error instanceof Error && error.name === "TimeoutError"
        ? "n8n API request timed out."
        : "Unable to process the n8n gateway request.",
      502
    );
  }
}