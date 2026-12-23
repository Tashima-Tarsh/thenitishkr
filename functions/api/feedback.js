// Cloudflare Pages Function: POST /api/feedback
const PRODUCTION_ORIGIN = "https://thenitishkr.in";
const MAX_BODY_BYTES = 16 * 1024;
const ALLOWED_TYPES = new Set([
  "factual-error",
  "missing-source",
  "broken-link",
  "broken-image",
  "outdated-information",
  "technical-issue",
  "other",
]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function corsHeaders(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;
  const allowOrigin =
    origin && (origin === PRODUCTION_ORIGIN || origin === requestOrigin)
      ? origin
      : PRODUCTION_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

function jsonResponse(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      ...corsHeaders(request),
    },
  });
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function readJsonBody(request) {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return { error: "Content-Type must be application/json.", status: 415 };
  }
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return { error: "Request body is too large.", status: 413 };
  }
  const reader = request.body?.getReader();
  if (!reader) {
    return { error: "Missing request body.", status: 400 };
  }
  let size = 0;
  const chunks = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return { error: "Request body is too large.", status: 413 };
    }
    chunks.push(value);
  }
  try {
    return { body: JSON.parse(await new Blob(chunks).text()) };
  } catch {
    return { error: "Invalid JSON payload.", status: 400 };
  }
}

function normalizePageUrl(rawPage) {
  if (typeof rawPage !== "string") return null;
  const trimmed = rawPage.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed, PRODUCTION_ORIGIN);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  if (request.method !== "POST") {
    return jsonResponse(request, { error: "Method not allowed." }, 405);
  }

  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;
  if (origin && origin !== PRODUCTION_ORIGIN && origin !== requestOrigin) {
    return jsonResponse(request, { error: "Invalid request origin." }, 403);
  }

  const parsed = await readJsonBody(request);
  if (parsed.error) {
    return jsonResponse(request, { error: parsed.error }, parsed.status);
  }

  const body = parsed.body && typeof parsed.body === "object" ? parsed.body : {};
  const page = normalizePageUrl(body.page);
  const type = typeof body.type === "string" ? body.type.trim() : "";
  const feedback = typeof body.feedback === "string" ? body.feedback.trim() : "";
  const contact = typeof body.contact === "string" ? body.contact.trim() : "";

  if (!page || !ALLOWED_TYPES.has(type) || feedback.length < 10 || feedback.length > 5000) {
    return jsonResponse(
      request,
      {
        error:
          "Please provide a valid page URL, issue type, and description between 10 and 5000 characters.",
      },
      400,
    );
  }

  if (contact && (contact.length > 320 || !EMAIL_PATTERN.test(contact))) {
    return jsonResponse(request, { error: "Please provide a valid email address." }, 400);
  }

  try {
    const clientIp = request.headers.get("CF-Connecting-IP");
    const feedbackData = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      page,
      type,
      content: feedback,
      status: "pending-review",
      contact: contact || null,
      ip_hash: clientIp ? await sha256Hex(clientIp) : null,
      user_agent: (request.headers.get("User-Agent") || "").slice(0, 512) || null,
      verified: false,
    };

    const persisted = Boolean(env && typeof env.FEEDBACK_KV?.put === "function");
    if (persisted) {
      await env.FEEDBACK_KV.put(
        `feedback:${feedbackData.id}`,
        JSON.stringify(feedbackData),
      );
    } else {
      // Do not log contact email or message body when KV persistence is not bound.
      console.log("Feedback received (FEEDBACK_KV not bound):", {
        id: feedbackData.id,
        timestamp: feedbackData.timestamp,
        page: feedbackData.page,
        type: feedbackData.type,
        length: feedbackData.content.length,
      });
    }

    return jsonResponse(
      request,
      {
        success: true,
        persisted,
        feedbackId: feedbackData.id,
        message: persisted
          ? "Thank you for your feedback. Your submission has been received."
          : "Thank you. Your report was validated and logged for review (persistent storage is not yet configured).",
      },
      persisted ? 201 : 202,
    );
  } catch (error) {
    console.error("Error processing feedback:", error?.message || error);
    return jsonResponse(request, { error: "Failed to process feedback." }, 500);
  }
}
