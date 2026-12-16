import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["pdfjs-dist", "pdf-lib", "bcryptjs", "@prisma/client", "nodemailer", "cheerio"],
  experimental: {
    cpus: 2,
    webpackMemoryOptimizations: true,
    middlewareClientMaxBodySize: "16mb",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive, nosnippet",
          },
        ],
      },
    ];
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
