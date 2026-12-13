import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["pdfjs-dist", "pdf-lib", "bcryptjs", "@prisma/client"],
  experimental: {
    cpus: 2,
    webpackMemoryOptimizations: true,
  },
  async redirects() {
    return [
      {
        source: "/",
        destination: "/index.php/jipeuradeun",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
