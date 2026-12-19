// Backend API URL (server-side only)
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:5000";

// ───────── cache policies ─────────
// Public assets with stable, non-versioned filenames.
// Revalidate in the background so updated files do not stay stale for a year.
const PUBLIC_ASSET_CACHE =
  "public, max-age=86400, stale-while-revalidate=604800";

// Use this only for files whose names change whenever their contents change.
// Example: HireMe-poster.v1.webp -> HireMe-poster.v2.webp
const VERSIONED_ASSET_CACHE = "public, max-age=31536000, immutable";

// Files placed under public/videos should also use versioned filenames.
const VIDEO_CACHE = VERSIONED_ASSET_CACHE;

// ───────── security headers ─────────
const securityHeaders = [
  // HTTPS shobshomoy. includeSubDomains dile shob subdomain-o HTTPS-only hobe.
  // preload directive browser preload list-e submit korar por-i kaj kore.
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Camera, microphone, and location are not required by this site.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { inlineCss: true },

  // Allow development requests from your mobile device.
  allowedDevOrigins: ["192.168.0.199"],

  // Enable React Compiler.
  reactCompiler: true,

  // Hide the X-Powered-By: Next.js header.
  poweredByHeader: false,

  // Keep canonical URLs without a trailing slash.
  trailingSlash: false,

  // Forward API requests to the Express backend.
  // Filesystem API routes take precedence over this rewrite.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND_URL}/api/:path*`,
      },
    ];
  },

  // Permanent URL redirects (308).
  async redirects() {
    return [
      {
        source: "/templates/category",
        destination: "/templates",
        permanent: true,
      },

      // Add a permanent redirect whenever an indexed URL changes.
      // { source: "/template/:slug", destination: "/templates/:slug", permanent: true },
      // { source: "/templates/:slug/details", destination: "/templates/:slug", permanent: true },
      // { source: "/blog/:year(\\d{4})/:slug", destination: "/blog/:slug", permanent: true },
      // { source: "/old-templates/:path*", destination: "/templates/:path*", permanent: true },
    ];
  },

  // Remote image sources allowed by next/image.
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/hjyotqkt/**",
      },
    ],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },

  async headers() {
    return [
      // Security headers for all routes.
      { source: "/:path*", headers: securityHeaders },

      // Public image/font assets only. The named regex parameter avoids matching /_next/.
      {
        source:
          "/:asset((?!_next/).*\\.(?:jpg|jpeg|png|webp|avif|svg|ico|woff2))",
        headers: [
          { key: "Cache-Control", value: PUBLIC_ASSET_CACHE },
        ],
      },

      // Versioned poster: rename the actual file to this exact name and update the video poster URL.
      {
        source: "/HireMe-poster.v1.webp",
        headers: [
          { key: "Cache-Control", value: VERSIONED_ASSET_CACHE },
        ],
      },

      // Versioned text logo: rename the actual file to this exact name and update its references.
      {
        source: "/textLogo.v1.svg",
        headers: [
          { key: "Cache-Control", value: VERSIONED_ASSET_CACHE },
        ],
      },

      // Preload the homepage video poster at high priority because Lighthouse identified it as LCP.
      // This URL must be identical to the poster attribute on the homepage video.
      {
        source: "/",
        headers: [
          {
            key: "Link",
            value:
              "</HireMe-poster.v1.webp>; rel=preload; as=image; fetchpriority=high; type=image/webp",
          },
        ],
      },

      // The current MP4 is in public/ root, not public/videos/.
      // Keep a short cache because its filename is not versioned.
      {
        source: "/HireMe.mp4",
        headers: [
          { key: "Cache-Control", value: PUBLIC_ASSET_CACHE },
        ],
      },

      // Versioned videos stored under public/videos/.
      {
        source: "/videos/:path*",
        headers: [
          { key: "Cache-Control", value: VIDEO_CACHE },
        ],
      },

      // Private/internal route: prevent indexing and archiving.
      {
        source: "/r/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive, noimageindex",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
