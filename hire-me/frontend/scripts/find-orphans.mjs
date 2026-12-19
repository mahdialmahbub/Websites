// Find orphan pages that exist in the sitemap but cannot be reached through internal links.
//
// Usage:
//   npm run build && npm start
//   NEXT_PUBLIC_SITE_URL=http://localhost:3000 node scripts/find-orphans.mjs
//
// Orphan pages cause the script to exit with code 1.
// Pages more than MAX_DEPTH clicks away are reported as warnings.

import { parse } from "node-html-parser";

const BASE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const ORIGIN = new URL(BASE).origin;
const CONCURRENCY = Number(process.env.CHECK_CONCURRENCY) || 5;
const MAX_PAGES = Number(process.env.MAX_PAGES) || 2000;
const MAX_DEPTH = Number(process.env.MAX_DEPTH) || 4;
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
    headers: { "user-agent": "find-orphans/1.0" },
  });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const decode = (text) =>
  text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');

// Normalize URLs by removing trailing slashes and preserving pagination parameters.
function keyOf(url) {
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const page = Number.parseInt(url.searchParams.get("page") ?? "", 10);
  return page > 1 ? `${pathname}?page=${page}` : pathname;
}

function internalUrl(value, fromKey) {
  if (!value) return null;
  const raw = decode(value.trim());
  if (!raw || raw.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(raw)) return null;

  try {
    const url = new URL(raw, new URL(fromKey, BASE));
    return url.origin === ORIGIN ? url : null;
  } catch {
    return null;
  }
}

// 1. Load URLs from the sitemap
async function loadSitemapKeys() {
  const res = await get(`${BASE}/sitemap.xml`);

  if (res.status !== 200) {
    console.error(`sitemap.xml returned ${res.status} (${BASE}/sitemap.xml)`);
    process.exit(1);
  }

  const xml = await res.text();

  return new Set(
    [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
      keyOf(new URL(decode(m[1].trim()))),
    ),
  );
}

// 2. Crawl internal links starting from the homepage
const reachable = new Map();
const queue = [];
const errors = [];
let active = 0;

function enqueue(url, depth) {
  if (url.pathname.startsWith("/api/")) return;

  const key = keyOf(url);

  if (reachable.has(key) || reachable.size >= MAX_PAGES) return;

  reachable.set(key, depth);
  queue.push({ key, depth });
}

async function crawl({ key, depth }) {
  try {
    const res = await get(`${BASE}${key}`);

    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();

      const target = internalUrl(res.headers.get("location"), key);
      if (target) enqueue(target, depth);

      return;
    }

    if (res.status >= 400) {
      await res.body?.cancel();
      errors.push(`${key} returned ${res.status}`);
      return;
    }

    if (!res.headers.get("content-type")?.includes("text/html")) {
      await res.body?.cancel();
      return;
    }

    const html = await res.text();

    if (isPrivate(new URL(key, BASE).pathname)) return;

    for (const a of parse(html).querySelectorAll("a[href]")) {
      const url = internalUrl(a.getAttribute("href"), key);
      if (url) enqueue(url, depth + 1);
    }
  } catch (error) {
    errors.push(`${key} ${error.name === "TimeoutError" ? "timeout" : error.message}`);
  }
}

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
      await crawl(job);
    } finally {
      active--;
    }
  }
}

async function main() {
  let sitemapKeys;

  try {
    sitemapKeys = await loadSitemapKeys();
  } catch (error) {
    console.error(`Unable to connect to the site (${BASE}): ${error.message}`);
    console.error("Start the site using `npm run build && npm start`, or set NEXT_PUBLIC_SITE_URL.");
    process.exit(1);
  }

  enqueue(new URL("/", BASE), 0);

  console.log(`Crawling ${BASE} (${sitemapKeys.size} sitemap URLs) ...`);

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // 3. Identify orphan pages and other sitemap inconsistencies
  const orphans = [...sitemapKeys]
    .filter((key) => !reachable.has(key))
    .sort();

  const deep = [...sitemapKeys]
    .filter((key) => (reachable.get(key) ?? 0) > MAX_DEPTH)
    .sort((a, b) => reachable.get(b) - reachable.get(a));

  const notInSitemap = [...reachable.keys()]
    .filter(
      (key) =>
        !sitemapKeys.has(key) &&
        !key.includes("?page=") &&
        !isPrivate(new URL(key, BASE).pathname),
    )
    .sort();

  if (errors.length) {
    console.warn(`\nCrawl errors (${errors.length}):\n${errors.join("\n")}`);
  }

  if (deep.length) {
    console.warn(`\nWARN: ${deep.length} pages are more than ${MAX_DEPTH} clicks away from the homepage:`);

    deep.slice(0, 20).forEach((key) =>
      console.warn(`  [${reachable.get(key)} clicks]`, key),
    );

    if (deep.length > 20) {
      console.warn(`  ... and ${deep.length - 20} more`);
    }
  }

  if (notInSitemap.length) {
    console.warn(`\nINFO: ${notInSitemap.length} reachable pages are missing from the sitemap:`);

    notInSitemap.slice(0, 20).forEach((key) => console.warn("  ", key));
  }

  if (orphans.length) {
    console.error(`\nFAIL: ${orphans.length} orphan pages found`);

    orphans.forEach((key) => console.error("  ", key));

    process.exit(1);
  }

  console.log(
    `\n✓ ${sitemapKeys.size} sitemap URLs checked. No orphan pages found (${reachable.size} pages crawled).`,
  );
}

main();