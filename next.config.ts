import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["playwright-core", "@sparticuz/chromium"],
  outputFileTracingIncludes: {
    "/api/matching/sync": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
};

export default nextConfig;
