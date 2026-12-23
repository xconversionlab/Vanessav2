import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mintOwnerSession } from "@/lib/auth/owner";
import { isPrivateOwnerMode, isWorkspaceUserAllowed } from "@/lib/auth/mode";

const LEGACY_AUTH_PATHS = ["/unlock", "/login", "/signup", "/callback", "/forgot-password", "/reset-password"];
const PUBLIC_PATHS = new Set(["/", "/pricing", "/login", "/signup", "/forgot-password", "/reset-password", "/auth/callback"]);
const PASSTHROUGH_API_PREFIXES = ["/api/health", "/api/cron/", "/api/webhooks/", "/api/unsubscribe"];

function isLegacyAuthPath(path: string): boolean {
  return LEGACY_AUTH_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

function isPassthroughApiPath(path: string): boolean {
  return PASSTHROUGH_API_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix));
}

function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.has(path) || path.startsWith("/share/");
}

function resolveCookieOptions(request: NextRequest, options: CookieOptions): CookieOptions {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isHttps = request.nextUrl.protocol === "https:" || forwardedProto === "https";
  const isCrossSiteIframe =
    request.headers.get("sec-fetch-dest") === "iframe" ||
    request.headers.get("sec-fetch-site") === "cross-site";

  if (isHttps && isCrossSiteIframe) {
    return {
      ...options,
      sameSite: "none",
      secure: true,
      partitioned: true,
    } as CookieOptions;
  }

  return {
    ...options,
    sameSite: "lax",
    ...(isHttps ? { secure: true } : {}),
  };
}

function hasTrustedMutationOrigin(request: NextRequest): boolean {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") {
    return true;
  }
  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return true;
  }
  try {
    const originHost = new URL(originHeader).host;
    const expectedHosts = new Set<string>();
    const hostHeader = request.headers.get("host");
    const forwardedHost = request.headers.get("x-forwarded-host");
    if (hostHeader) expectedHosts.add(hostHeader);
    if (forwardedHost) {
      for (const candidate of forwardedHost.split(",")) {
        const clean = candidate.trim();
        if (clean) expectedHosts.add(clean);
      }
    }
    if (request.nextUrl.host) expectedHosts.add(request.nextUrl.host);
    return expectedHosts.has(originHost);
  } catch {
    return false;
  }
}

/**
 * Refreshes verified Supabase sessions. Public mode never auto-mints an
 * owner session; the original direct dashboard is explicitly private-only.
 */
export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;

  if (isPassthroughApiPath(path)) {
    return NextResponse.next({ request });
  }

  if (!hasTrustedMutationOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const privateMode = isPrivateOwnerMode();
  if (privateMode && (path === "/" || isLegacyAuthPath(path))) {
    const target = request.nextUrl.clone();
    target.pathname = "/dashboard";
    target.search = "";
    return NextResponse.redirect(target);
  }

  if (!privateMode && isPublicPath(path)) {
    return NextResponse.next({ request });
  }

  const pendingCookies = new Map<string, { value: string; options: CookieOptions }>();
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey) {
    if (privateMode) return response;
    const target = request.nextUrl.clone();
    target.pathname = "/login";
    target.search = "?status=unavailable";
    return NextResponse.redirect(target);
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        for (const { name, value, options } of cookiesToSet) {
          const resolved = resolveCookieOptions(request, options);
          request.cookies.set(name, value);
          pendingCookies.set(name, { value, options: resolved });
        }
        response = NextResponse.next({ request });
        for (const [name, { value, options }] of pendingCookies) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  let user: { id: string; email?: string } | null = null;
  try {
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    if (authUser && isWorkspaceUserAllowed(authUser)) {
      user = authUser;
    }
  } catch {
    user = null;
  }

  if (!user && !privateMode) {
    // POST/server actions still enforce requireAuthenticatedUser themselves.
    // Do not replay a protected POST to the login route.
    if (request.method !== "GET" && request.method !== "HEAD") return response;
    const target = request.nextUrl.clone();
    target.pathname = "/login";
    target.search = path.startsWith("/invites/") ? `?next=${encodeURIComponent(path)}` : "";
    const redirect = NextResponse.redirect(target);
    for (const [name, { value, options }] of pendingCookies) {
      redirect.cookies.set(name, value, options);
    }
    return redirect;
  }

  if (!user && privateMode && serviceRoleKey) {
    try {
      const admin = createAdminClient();
      await mintOwnerSession(admin, supabase);
    } catch (err) {
      console.error("Failed to initialize single-owner workspace session", {
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return response;
}
