import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Static files are copied onto the API Vercel project (apps/api/public) at deploy time.
  output: "export",
  poweredByHeader: false,
  // The repo is an npm workspace. Pin tracing to it so Next does not walk a lockfile in the home directory.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  images: {
    // The default optimizer needs a Next server. This site is served as static files.
    unoptimized: true,
  },
};

export default nextConfig;
