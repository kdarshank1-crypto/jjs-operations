import type { NextConfig } from "next";

const config: NextConfig = {
  distDir: process.env.NODE_ENV === "development" ? (process.env.JJS_DEMO_TEST === "true" ? ".next-test" : ".next-dev") : ".next",
  devIndicators: false,
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
    ] }];
  },
};
export default config;
