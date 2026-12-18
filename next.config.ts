import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Uploads are streamed to disk by a route handler; keep the body untouched.
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  // In the Base44 sandbox the preview is served from a proxied host, so the
  // dev server must accept that origin for HMR/dev assets. Only applied when
  // the platform sets BASE44_PREVIEW_MODE=1; otherwise Next's defaults apply.
  allowedDevOrigins:
    process.env.BASE44_PREVIEW_MODE === "1" && process.env.BASE44_PUBLIC_HOST_SUFFIX
      ? [`3000-${process.env.BASE44_PUBLIC_HOST_SUFFIX}`]
      : [],
};

export default nextConfig;
