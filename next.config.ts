import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Disable React StrictMode in development to prevent Leaflet map reinitialization issues
  // StrictMode intentionally double-renders components which conflicts with Leaflet
  reactStrictMode: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },
  // Allow access from local network IPs during development
  allowedDevOrigins: ["192.168.0.20"],
};

export default nextConfig;
