import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "pdfkit"],
  outputFileTracingIncludes: {
    "/api/reservations/*/pdf": [
      "./assets/fonts/NotoSansJP-Regular.otf",
      "./src/app/apple-icon.png",
    ],
    "/api/tickets/*/pdf": [
      "./assets/fonts/NotoSansJP-Regular.otf",
      "./src/app/apple-icon.png",
    ],
    "/api/admin/reservations/*/pdf": [
      "./assets/fonts/NotoSansJP-Regular.otf",
      "./src/app/apple-icon.png",
    ],
  },
  outputFileTracingExcludes: {
    "/*": [
      "./.data/**/*",
      "./tests/**/*",
      "./.env*",
      "./node_modules/@electric-sql/pglite/**/*",
      "./.next/node_modules/@electric-sql/pglite*",
    ],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        source: "/reservas/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};
export default config;
