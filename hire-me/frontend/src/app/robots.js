import { absoluteUrl } from "@/lib/site";

// Crawling is allowed only in production. The entire site is blocked on staging and preview environments.
// NEXT_PUBLIC_* variables are embedded at build time, so they must be set BEFORE running `npm run build`.
const IS_PROD = process.env.NEXT_PUBLIC_ENV === "production";

// Private pages are excluded from search engine crawling.
// Shared resume pages (/r/...) are intentionally NOT blocked here:
// they include a "noindex" tag, which search engine crawlers can only follow if they are allowed to access the page.
const PRIVATE_PATHS = [
  "/api/",
  "/builder",
  "/my-resume",
  "/create-resume",
  "/profile",
  "/login",
  "/sign-up",
  "/email-verify",
  "/forgot-password",
  "/password-reset-otp",
  "/reset-password",
];

export default function robots() {
  // Block the entire site from crawling in staging and preview environments.
  // This return statement must remain inside the function.
  if (!IS_PROD) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: PRIVATE_PATHS,
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}