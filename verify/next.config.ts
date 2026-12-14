import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

/**
 * Node server build — works directly in AI Studio and Google Cloud Run.
 * Produces a self-contained Node.js server in .next/standalone.
 * Run with: node .next/standalone/server.js
 * Deploy:   gcloud run deploy mad-gambit --source .
 */
const nextConfig = (phase: string): NextConfig => {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    reactStrictMode: true,
    // Don't advertise the framework: `X-Powered-By: Next.js` is the first thing
    // a fingerprinting scanner reads.
    poweredByHeader: false,
    // Source maps never ship to the browser (explicit, so a later edit can't
    // quietly publish the source tree).
    productionBrowserSourceMaps: false,
    output: "standalone",
    // The MADHAT'r reads his knowledge base from disk at runtime; make sure the
    // markdown ships with the concierge route's serverless bundle.
    outputFileTracingIncludes: {
      "/api/concierge/chat": ["./content/madhatr/**"],
    },
    distDir: isDev ? ".next-dev" : ".next",
    typescript: { ignoreBuildErrors: false },
    // ONE hub. The earlier 7-tab theme at /mpp2.23 (and /gambit before it) was merged into /preview, which now carries
    // every tab, so the old paths are permanent redirects. Config redirects preserve the query string, so a deep link
    // like /gambit?tab=saga or /mpp2.23?tab=casino lands on /preview?tab=saga|casino. Source matching is
    // case-sensitive, so the uppercase bookmark gets its own entry.
    async redirects() {
      return [
        { source: "/mpp2.23", destination: "/preview", permanent: true },
        { source: "/MPP2.23", destination: "/preview", permanent: true },
        { source: "/gambit", destination: "/preview", permanent: true },
      ];
    },
    async headers() {
      return [
        // Everything except /embed keeps the full set, including frame-ancestors 'none' and X-Frame-Options DENY.
        { source: "/:path((?!embed/).*)", headers: SECURITY_HEADERS },
        // /embed/* may be framed by the landing site only (MADHAT'r concierge widget on getmadg.com).
        { source: "/embed/:path*", headers: EMBED_HEADERS },
      ];
    },
  };
};

/**
 * Content-Security-Policy, deliberately split into ENFORCED and REPORT-ONLY.
 *
 * The enforced policy carries only directives that cannot break a working page:
 * they restrict capabilities this app never uses. frame-ancestors kills
 * clickjacking (and unlike X-Frame-Options it understands multiple origins),
 * base-uri stops an injected <base> from re-pointing every relative URL,
 * object-src blocks legacy plugin embeds, and form-action stops a form from
 * POSTing credentials off-origin.
 *
 * script-src and style-src are the two that actually stop XSS — and the two
 * that white-screen an app when they are wrong. Next.js injects inline
 * bootstrap scripts, Tailwind injects inline styles, and wallet extensions
 * inject their own providers; getting that set wrong is indistinguishable from
 * an outage. There is no browser in this sandbox to verify against (no
 * node_modules, npm registry 403), so shipping them enforced would be guessing
 * with production as the test.
 *
 * They therefore ship as Report-Only first. The browser evaluates the full
 * policy and reports what WOULD have broken, while breaking nothing. Once the
 * reports are quiet, move the directives into the enforced list — that promotion
 * is a two-line change and is the intended follow-up.
 *
 * "Once the reports are quiet" needs somewhere for reports to GO. For a long
 * while there was nowhere: neither policy named a `report-uri`, a `report-to`,
 * or a `Reporting-Endpoints` header, so browsers evaluated the Report-Only
 * policy, found the violations, and discarded them. The follow-up above was
 * therefore not merely un-done but un-doable — its precondition was
 * unmeasurable. Both policies now report to /api/v1/csp-report, and
 * `GET /api/v1/csp-report` (CRON_SECRET) answers the promotion question
 * directly with `quiet: true|false`.
 *
 * connect-src is the one directive worth reviewing before promotion: the app
 * talks to Neon (server-side only, so not listed), Vercel Speed Insights, and
 * an Arbitrum RPC from the client via viem. If RELAYER_RPC_URL is pointed at a
 * dedicated provider (Alchemy/Infura), that host must be added here or wallet
 * reads will fail once enforced.
 */
// NOTE: `default-src` is deliberately ABSENT here, and that is the whole point.
//
// A previous revision of this file listed `default-src 'self'` in the enforced
// policy alongside a comment claiming the enforced set "cannot break a working
// page". That was wrong, and badly so. `default-src` is the FALLBACK for every
// fetch directive that is not otherwise specified — script-src, style-src,
// img-src, font-src and connect-src all inherit from it. Since none of those
// were listed in the enforced policy, `default-src 'self'` silently became:
//
//   script-src 'self'   → Next's inline hydration/flight bootstrap BLOCKED
//   style-src  'self'   → Tailwind's injected inline styles BLOCKED
//   img-src    'self'   → data: and blob: images BLOCKED
//   connect-src 'self'  → every off-origin fetch BLOCKED
//
// i.e. a blank, unhydrated page. Report-Only is a SEPARATE policy: the
// 'unsafe-inline' allowances below do not relax the enforced one.
//
// So the enforced list contains only directives that gate capabilities this app
// genuinely never uses, and no fallback directive that could reach the ones it
// does. Anything governing normal page resources belongs in Report-Only until
// its violation reports are quiet.
/**
 * Where violation reports go, named twice on purpose.
 *
 * `report-uri` is deprecated but is what Firefox and Safari actually implement;
 * `report-to` is the replacement and is what Chrome prefers. A browser that
 * understands `report-to` ignores `report-uri`, so listing both is not double
 * delivery — it is the only way to be heard by all three engines.
 *
 * The path is relative, deliberately. Both the Reporting API and report-uri
 * resolve it against the document, which keeps reports same-origin on preview
 * deployments as well as production. An absolute production URL would make
 * every preview's reports cross-origin, which adds a CORS preflight the
 * reporting fetch does not perform — i.e. it would silently break exactly the
 * environment where new violations are most likely to appear first.
 */
const CSP_REPORT_PATH = "/api/v1/csp-report";
const CSP_REPORTING = [`report-uri ${CSP_REPORT_PATH}`, "report-to csp-endpoint"];

// The enforced set reports too. These four directives should never fire in
// normal use, so anything they do catch — a framing attempt, an injected
// <base>, a form re-pointed off-origin — is worth seeing rather than silently
// blocking. Cost is zero: nothing is expected to arrive.
const CSP_ENFORCED = [
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  ...CSP_REPORTING,
].join("; ");

const CSP_REPORT_ONLY = [
  "default-src 'self'",
  // 'unsafe-inline' is required by Next's inline bootstrap until a nonce is
  // threaded through proxy.ts; tightening that is a separate change.
  "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://vitals.vercel-insights.com https://arb1.arbitrum.io",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  ...CSP_REPORTING,
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP_ENFORCED },
  { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
  // Defines the `csp-endpoint` group that `report-to` above refers to. Without
  // this header `report-to` names a group that does not exist and the modern
  // browsers silently drop every report — which is precisely the failure this
  // whole change exists to fix, so the two must stay together.
  { key: "Reporting-Endpoints", value: `csp-endpoint="${CSP_REPORT_PATH}"` },
  // Stops MIME sniffing turning an uploaded blob into executable script.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Referrer leaks wallet addresses when they appear in a path; send origin
  // only cross-site, keep the full path for same-origin analytics.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Deny hardware this app never requests, so an injected iframe cannot ask.
  // display-capture=() also stops any script on these pages from recording the
  // screen via getDisplayMedia. (USB/HID are left alone: hardware wallets.)
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), display-capture=(), browsing-topics=()" },
  // Belt-and-braces alongside frame-ancestors for older browsers.
  { key: "X-Frame-Options", value: "DENY" },
  // Private beta — no indexing, caching, snippets or image indexing, on every
  // response including API JSON and images (meta tags cannot cover those).
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex, notranslate" },
  // Other sites cannot hot-link or embed this app's images, fonts or scripts.
  // Server-side fetchers (link unfurls) are unaffected; only browsers enforce it.
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

/** Landing-site origins allowed to frame /embed/* (the MADHAT'r concierge). */
const EMBED_ANCESTORS = "https://getmadg.com https://www.getmadg.com https://madg.fun https://www.madg.fun";
const EMBED_HEADERS = SECURITY_HEADERS
  .filter((h) => h.key !== "X-Frame-Options" && h.key !== "Cross-Origin-Resource-Policy")
  .map((h) =>
    h.key === "Content-Security-Policy" || h.key === "Content-Security-Policy-Report-Only"
      ? { ...h, value: h.value.replace("frame-ancestors 'none'", `frame-ancestors ${EMBED_ANCESTORS}`) }
      : h,
  );

export default nextConfig;
