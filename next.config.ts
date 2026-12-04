import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pdfkit", "swissqrbill", "xlsx"],
};

export default nextConfig;
