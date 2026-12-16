import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  experimental: {
    serverActions: {
      bodySizeLimit: "5mb", // supports pasted QUO transcripts + future file uploads
    },
  },
  async headers() {
    const isDev = process.env.NODE_ENV !== "production";
    const csp = isDev
      ? "frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com https://*.googleusercontent.com https://*.scf.usercontent.goog http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'self'"
      : "frame-ancestors 'none'; object-src 'none'; base-uri 'self'";

    const headers = [
      ...(isDev ? [] : [{ key: "X-Frame-Options", value: "DENY" }]),
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ];

    return [{ source: "/:path*", headers }];
  },
  images: {
    remotePatterns: [],
  },
};

export default nextConfig;
