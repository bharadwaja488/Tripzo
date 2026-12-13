export default {
  ...(process.env.EXPORT_UI ? { output: "export", trailingSlash: true } : {}),
  devIndicators: false,
  experimental: { cpus: 2 },
  env: {
    NEXT_PUBLIC_PLACES:
      !process.env.EXPORT_UI && process.env.GOOGLE_PLACES_API_KEY
        ? "on"
        : "off",
  },
};
