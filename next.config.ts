import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["pdfjs-dist", "pdf-lib", "bcryptjs", "@prisma/client"],
  experimental: {
    cpus: 2,
    webpackMemoryOptimizations: true,
    middlewareClientMaxBodySize: "16mb",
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
