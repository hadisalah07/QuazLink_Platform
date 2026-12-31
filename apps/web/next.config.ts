import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  async rewrites() {
    return [
      {
        source: "/preview",
        destination: "/preview.html",
      },
      {
        source: "/Nosty",
        destination: "/Nosty/index.html",
      },
      {
        source: "/Nosty/",
        destination: "/Nosty/index.html",
      },
      {
        source: "/Nosty/memories",
        destination: "/Nosty/index.html",
      },
      {
        source: "/Nosty/memories/",
        destination: "/Nosty/index.html",
      },
    ];
  },
};

export default nextConfig;
