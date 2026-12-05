import process from "node:process";

const netlifyProduction =
  process.env.NETLIFY === "true" &&
  process.env.CONTEXT === "production" &&
  !process.env.NETLIFY_PREVIEW_SERVER;

export default {
  agentRules: false,
  // Next.js Proxy runs at the edge, where Functions' URL and SITE_ID are unavailable.
  env: {
    MYDIARY_NETLIFY_PRODUCTION_BUILD: netlifyProduction ? "1" : "0",
    MYDIARY_NETLIFY_BUILD_SITE_URL: netlifyProduction
      ? process.env.URL || ""
      : "",
    MYDIARY_NETLIFY_BUILD_SITE_ID: netlifyProduction
      ? process.env.SITE_ID || ""
      : "",
  },
  async headers() {
    return [
      {
        source: "/reset-password/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/diary.html",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'",
          },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/mydiary-offline.html",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'",
          },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/diary-sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
};
