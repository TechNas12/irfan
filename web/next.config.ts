import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emits .next/standalone (minimal server.js + traced node_modules) for the Docker image.
  output: "standalone",
  allowedDevOrigins: ['192.168.1.105', '127.0.0.1'],
};

export default nextConfig;
