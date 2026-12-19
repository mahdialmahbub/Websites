// Crawl the site and detect broken internal links, images, icons, and Open Graph images.
//
// Usage:
//   npm run build && npm start
//   SITE_URL=http://localhost:3000 node scripts/check-links.mjs
//
// Broken URLs (4xx/5xx) cause the script to exit with code 1.
// Redirects are reported as warnings.

import { parse } from "node-html-parser";

const BASE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const ORIGIN = new URL(BASE).origin;
const CONCURRENCY = Number(process.env.CHECK_CONCURRENCY) || 5;
const MAX_PAGES = Number(process.env.MAX_PAGES) || 2000;
const TIMEOUT_MS = 15_000;

const PRIVATE_PATHS = [
  "/builder",
  "/my-resume",
  "/profile",
  "/login",
  "/sign-up",
  "/email-verify",
  "/forgot-password",
  "/password-reset-otp",
  "/reset-password",
];

const isPrivate = (pathname) =>
  PRIVATE_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

const get = (url) =>
  fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": "check-links/1.0" },
  });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const decode = (text) =>
  text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');

// Normalize page URLs by removing hashes and trailing slashes.
// Only pagination parameters (page > 1) are preserved for public pages.
function pageKey(url) {
  let pathname = url.pathname.replace(/\/+$/, "") || "/";
  const page = Number.parseInt(url.searchParams.get("page") ?? "", 10);
  if (page > 1 && !isPrivate(pathname)) pathname += `?page=${page}`;
  return pathname;
}

// Preserve query parameters for assets such as Next.js optimized images.
const assetKey = (url) => `${url.pathname}${url.search}`;

const pagesSeen = new Set();
const assetsSeen = new Set();
const queue = [];
const broken = [];
const warnings = [];
let active = 0;

// Resolve URLs and return only internal links.
function resolveInternal(value, pageKeyValue) {
  if (!value) return null;
  const raw = decode(value.trim());
  if (!raw || raw.startsWith("#") || /^(mailto:|tel:|javascript:|data:|blob:)/i.test(raw)) return null;
  try {
    const url = new URL(raw, new URL(pageKeyValue, BASE));
    return url.origin === ORIGIN ? url : null;
  } catch {
    return null;
  }
}

function addPage(url, from) {
  if (url.pathname.startsWith("/api/")) return;
  const key = pageKey(url);
  if (pagesSeen.has(key) || pagesSeen.size >= MAX_PAGES) return;
  pagesSeen.add(key);
  queue.push({ type: "page", key, from });
}

function addAsset(url, from) {
  const key = assetKey(url);
  if (assetsSeen.has(key)) return;
  assetsSeen.add(key);
  queue.push({ type: "asset", key, from });
}

async function checkAsset({ key, from }) {
  try {
    const res = await get(`${BASE}${key}`);
    await res.body?.cancel();
    if (res.status >= 400) broken.push({ url: key, status: res.status, foundOn: from });
  } catch (error) {
    broken.push({ url: key, status: error.name === "TimeoutError" ? "timeout" : error.message, foundOn: from });
  }
}

async function checkPage({ key, from }) {
  const { pathname } = new URL(key, BASE);
  try {
    const res = await get(`${BASE}${key}`);

    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      const location = res.headers.get("location");

      if (!isPrivate(pathname)) {
        warnings.push(`${key} redirects (${res.status}) -> ${location}   [linked from ${from}]`);
      }

      const target = location && resolveInternal(location, key);
      if (target) addPage(target, key);
      return;
    }

    if (res.status >= 400) {
      await res.body?.cancel();
      broken.push({ url: key, status: res.status, foundOn: from });
      return;
    }

    if (!res.headers.get("content-type")?.includes("text/html")) {
      await res.body?.cancel();
      return;
    }

    const root = parse(await res.text());
    if (isPrivate(pathname)) return;

    for (const a of root.querySelectorAll("a[href]")) {
      const url = resolveInternal(a.getAttribute("href"), key);
      if (url) addPage(url, key);
    }

    // Collect images, icons, manifests, and social sharing images.
    const assetValues = [
      ...root.querySelectorAll("img[src]").map((node) => node.getAttribute("src")),
      ...root.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]').map((node) => node.getAttribute("href")),
      ...root.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]').map((node) => node.getAttribute("content")),
    ];

    for (const value of assetValues) {
      const url = resolveInternal(value, key);
      if (url) addAsset(url, key);
    }
  } catch (error) {
    broken.push({ url: key, status: error.name === "TimeoutError" ? "timeout" : error.message, foundOn: from });
  }
}

// Process queued pages and assets until all crawling tasks are complete.
async function worker() {
  for (;;) {
    const job = queue.shift();

    if (!job) {
      if (active === 0) return;
      await sleep(20);
      continue;
    }

    active++;

    try {
      await (job.type === "page" ? checkPage(job) : checkAsset(job));
    } finally {
      active--;
    }
  }
}

// Add sitemap URLs to the crawl queue.
async function seedFromSitemap() {
  try {
    const res = await get(`${BASE}/sitemap.xml`);
    if (res.status !== 200) return;

    const xml = await res.text();

    for (const [, loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const { pathname, search } = new URL(decode(loc.trim()));
      addPage(new URL(`${pathname}${search}`, BASE), "sitemap.xml");
    }
  } catch {
    // Continue crawling from the homepage if the sitemap is unavailable.
  }
}

async function main() {
  try {
    const res = await get(BASE);
    await res.body?.cancel();
  } catch (error) {
    console.error(`Unable to connect to the site (${BASE}): ${error.message}`);
    console.error("Start the site using `npm run build && npm start`, or set SITE_URL.");
    process.exit(1);
  }

  addPage(new URL("/", BASE), "start");
  await seedFromSitemap();

  console.log(`Crawling ${BASE} ...`);
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  if (pagesSeen.size >= MAX_PAGES) {
    warnings.push(`MAX_PAGES (${MAX_PAGES}) reached. Some pages may not have been checked.`);
  }

  if (warnings.length) {
    console.warn(`\nWARN (${warnings.length}):\n${warnings.join("\n")}`);
  }

  if (broken.length) {
    console.error(`\nFAIL: ${broken.length} broken URL(s)`);
    console.table(broken);
    process.exit(1);
  }

  console.log(`\n✓ ${pagesSeen.size} pages + ${assetsSeen.size} assets checked. No broken links found.`);
}

main();