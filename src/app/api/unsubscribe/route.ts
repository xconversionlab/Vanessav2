import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyUnsubscribeToken } from "@/lib/email/unsubscribe";

async function recordSuppression(token: string) {
  const payload = verifyUnsubscribeToken(token);
  if (!payload) {
    return { ok: false as const, status: 400, message: "This unsubscribe link is invalid or has expired." };
  }

  const admin = createAdminClient();
  const normalizedEmail = payload.toEmail.trim().toLowerCase();

  await admin.from("email_suppressions").upsert(
    {
      workspace_id: payload.workspaceId,
      user_id: payload.userId,
      email: normalizedEmail,
      reason: "unsubscribed",
      source_email_id: payload.emailId,
    },
    { onConflict: "user_id,email", ignoreDuplicates: false }
  ).then(async (res) => {
    // Fallback explicit insert/update if functional index differs
    if (res.error) {
      await admin.from("email_suppressions").insert({
        workspace_id: payload.workspaceId,
        user_id: payload.userId,
        email: normalizedEmail,
        reason: "unsubscribed",
        source_email_id: payload.emailId,
      });
    }
  });

  await admin
    .from("emails")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("id", payload.emailId);

  await admin.from("email_events").insert({
    user_id: payload.userId,
    email_id: payload.emailId,
    event_type: "unsubscribed",
    provider: "resend",
    raw_payload: { email: normalizedEmail, via: "unsubscribe_link" },
  });

  return { ok: true as const, email: normalizedEmail };
}

function renderHtml(title: string, body: string, isError = false) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title} — Vanessa</title>
</head>
<body style="margin:0;background:#F8F6F2;color:#20202C;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;">
  <main style="max-width:460px;width:100%;background:#FFFFFF;border:1px solid #E4DDD4;border-radius:18px;padding:32px;box-shadow:0 8px 24px rgba(32,32,44,0.06);">
    <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${isError ? "#DC4545" : "#6338E8"};">Vanessa Email Preferences</p>
    <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#20202C;">${title}</h1>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#575366;">${body}</p>
  </main>
</body>
</html>`;
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const result = await recordSuppression(token);
  if (!result.ok) {
    return new NextResponse(
      renderHtml("Unsubscribe Link Unavailable", result.message, true),
      {
        status: result.status,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      }
    );
  }
  return new NextResponse(
    renderHtml(
      "You are unsubscribed",
      `We removed ${result.email.replace(/[<>&"]/g, "")} from future outreach from this workspace.`
    ),
    {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    }
  );
}

export async function POST(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const result = await recordSuppression(token);
  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: result.status });
  }
  return NextResponse.json({ unsubscribed: true });
}
