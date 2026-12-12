const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
export default {
  output: "export",
  basePath,
  trailingSlash: true,
  devIndicators: false,
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
};
