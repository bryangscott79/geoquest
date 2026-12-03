import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  // Docker images use the standalone server; Vercel builds its own output.
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  transpilePackages: ["@gw/ui", "@gw/core", "@gw/db", "@gw/adapters", "@gw/services"],
  serverExternalPackages: ["pg-boss", "postgres", "unpdf", "pdf-lib"],
  experimental: { serverActions: { bodySizeLimit: "200mb" } },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};
export default config;
