import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import type { Database } from "@/types/database";

/**
 * Server-side Supabase client for use inside Server Components and Server
 * Actions. Reads/writes the auth session via Next.js cookies so RLS policies
 * (Section 3.2, "auth.uid() = user_id") are enforced on every query made
 * with this client. This is the ONLY client Server Actions should use for
 * user-scoped reads and writes — never the admin client (see admin.ts).
 */
export async function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY) are not configured."
    );
  }

  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const forwardedProto = headerStore.get("x-forwarded-proto");
  const isHttps = forwardedProto === "https" || process.env.VANESSA_APP_URL?.startsWith("https://");
  const isIframe =
    headerStore.get("sec-fetch-dest") === "iframe" ||
    headerStore.get("sec-fetch-site") === "cross-site";

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[]
      ) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            const cookieOpts =
              isHttps && isIframe
                ? ({
                    ...options,
                    sameSite: "none",
                    secure: true,
                    partitioned: true,
                  } as CookieOptions)
                : {
                    ...options,
                    sameSite: options.sameSite ?? "lax",
                    ...(isHttps ? { secure: true } : {}),
                  };
            cookieStore.set(name, value, cookieOpts);
          }
        } catch {
          // Called from a Server Component render (not an Action/Route Handler).
          // Safe to ignore: middleware.ts refreshes the session on every request.
        }
      },
    },
  });
}
