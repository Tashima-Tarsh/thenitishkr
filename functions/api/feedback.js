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

async function readFeedbackBody(request) {
  const contentType = request.headers.get("content-type") || "";
  const mime = contentType.split(";")[0].trim().toLowerCase();
  if (!["application/json", "application/x-www-form-urlencoded"].includes(mime)) {
    return { error: "Unsupported feedback content type.", status: 415 };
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
    const value = await new Blob(chunks).text();
    return { body: mime === "application/json" ? JSON.parse(value) : Object.fromEntries(new URLSearchParams(value)) };
  } catch {
    return { error: "Invalid JSON payload.", status: 400 };
  }
}

function normalizePageUrl(rawPage, requestOrigin) {
  if (typeof rawPage !== "string") return null;
  const trimmed = rawPage.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed, PRODUCTION_ORIGIN);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
        ![PRODUCTION_ORIGIN, "https://www.thenitishkr.in", requestOrigin].includes(parsed.origin)) return null;
    const canonical = new URL(PRODUCTION_ORIGIN);
    canonical.pathname = parsed.pathname;
    return canonical.toString();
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
  if (!origin || (origin !== PRODUCTION_ORIGIN && origin !== requestOrigin)) {
    return jsonResponse(request, { error: "Invalid request origin." }, 403);
  }

  const parsed = await readFeedbackBody(request);
  if (parsed.error) {
    return jsonResponse(request, { error: parsed.error }, parsed.status);
  }

  const body = parsed.body && typeof parsed.body === "object" ? parsed.body : {};
  const page = normalizePageUrl(body.page, requestOrigin);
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

  if (!env || typeof env.FEEDBACK_KV?.put !== "function") {
    return jsonResponse(request, { error: "Feedback storage is temporarily unavailable. Your report was not saved; please try again later." }, 503);
  }

  try {
    // Cloudflare's optional rate-limiting binding keeps abuse accounting outside feedback records.
    const clientIp = request.headers.get("CF-Connecting-IP");
    if (env.FEEDBACK_RATE_LIMITER && clientIp) {
      const result = await env.FEEDBACK_RATE_LIMITER.limit({ key: clientIp });
      if (!result.success) {
        return jsonResponse(request, { error: "Too many reports. Please try again later." }, 429);
      }
    }
    const feedbackData = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      page,
      type,
      content: feedback,
      status: "pending-review",
      contact: contact || null,
      verified: false,
    };
    // Retain pending reports for 180 days, never store IP addresses or user agents.
    await env.FEEDBACK_KV.put(
      `feedback:${feedbackData.id}`,
      JSON.stringify(feedbackData),
      { expirationTtl: 180 * 24 * 60 * 60 },
    );
    return jsonResponse(request, {
      success: true,
      persisted: true,
      feedbackId: feedbackData.id,
      message: "Thank you for your feedback. Your submission has been received.",
    }, 201);
  } catch {
    // Never log feedback content, contact details or backend errors that could include them.
    console.error("Feedback storage or rate-limit operation failed.");
    return jsonResponse(request, { error: "Failed to save feedback. Your report was not saved; please try again." }, 503);
  }
}
