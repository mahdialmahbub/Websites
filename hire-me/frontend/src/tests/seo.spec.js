// Playwright SEO regression tests.
//
// Run:
//   npx playwright test
//   PREVIEW_URL=https://hire-me-theta-beryl.vercel.app npx playwright test
//
// Category and template URLs are selected dynamically from the sitemap
// to avoid breaking tests when their slugs change.

import { test, expect } from "@playwright/test";

const BASE = (process.env.PREVIEW_URL ?? "http://localhost:3000").replace(
  /\/+$/,
  "",
);
const IS_LOCAL = /localhost|127\.0\.0\.1/.test(BASE);
const MIN_SITEMAP_URLS = Number(process.env.MIN_SITEMAP_URLS) || 5;
const TITLE_MIN = 10;
const TITLE_MAX = 75;
const DESCRIPTION_MIN = 50;
const DESCRIPTION_MAX = 160;

const PRIVATE_PATHS = [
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

// Helper functions
const attrs = (page, selector, attribute) =>
  page
    .locator(selector)
    .evaluateAll(
      (nodes, name) => nodes.map((node) => node.getAttribute(name) ?? ""),
      attribute,
    );

async function sitemapPaths(request) {
  const res = await request.get(`${BASE}/sitemap.xml`);
  expect(res.status()).toBe(200);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => new URL(match[1].replace(/&amp;/g, "&")).pathname,
  );
}

// 1. Page-level SEO checks
const pages = [
  { name: "home", path: "/" },
  { name: "templates listing", path: "/templates" },
  { name: "category", find: /^\/templates\/category\/[^/]+$/ },
  { name: "template", find: /^\/templates\/[^/]+$/ },
];

for (const t of pages) {
  test(`${t.name}: SEO basics`, async ({ page, request }) => {
    const path =
      t.path ??
      (await sitemapPaths(request)).find((candidate) => t.find.test(candidate));
    test.skip(!path, `sitemap e ${t.name} er kono URL nei`);

    const res = await page.goto(BASE + path);
    expect(res?.status()).toBe(200);

    const title = await page.title();
    expect(title.length).toBeGreaterThan(TITLE_MIN);
    expect(title.length).toBeLessThan(TITLE_MAX);

    const [description = ""] = await attrs(
      page,
      'meta[name="description"]',
      "content",
    );
    expect(description.length).toBeGreaterThan(DESCRIPTION_MIN);
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);

    // Canonical URL must reference the current page.
    const [canonical] = await attrs(page, 'link[rel="canonical"]', "href");
    expect(canonical, "canonical missing").toBeTruthy();
    const canonicalUrl = new URL(canonical);
    expect(canonicalUrl.pathname.replace(/\/+$/, "") || "/").toBe(path);
    if (!IS_LOCAL) expect(canonicalUrl.origin).toBe(new URL(BASE).origin);

    await expect(page.locator("h1")).toHaveCount(1);

    // Public pages must not contain noindex directives.
    const robots = [
      ...(await attrs(page, 'meta[name="robots"]', "content")),
      ...(await attrs(page, 'meta[name="googlebot"]', "content")),
    ].join(" ");
    expect(robots).not.toContain("noindex");

    // Open Graph image must use an absolute URL.
    const [ogImage] = await attrs(page, 'meta[property="og:image"]', "content");
    expect(ogImage, "og:image missing").toMatch(/^https?:\/\//);

    // All images must have alt attributes.
    await expect(page.locator("img:not([alt])")).toHaveCount(0);

    // JSON-LD structured data must contain valid Schema.org JSON.
    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((nodes) => nodes.map((node) => node.textContent ?? ""));
    expect(blocks.length).toBeGreaterThan(0);

    for (const block of blocks) {
      expect(() => JSON.parse(block)).not.toThrow();
      const data = JSON.parse(block);
      expect(data["@context"]).toBe("https://schema.org");
    }
  });
}

// 2. 404 status checks
const notFoundPaths = [
  ["unknown page", "/__definitely-not-a-page__"],
  ["unknown template", "/templates/definitely-not-a-template"],
  ["invalid template slug", "/templates/Not_A_Valid_Slug"],
  ["unknown category", "/templates/category/definitely-not-a-category"],
  ["page number past the end", "/templates?page=1000"],
];

for (const [name, path] of notFoundPaths) {
  test(`404 status: ${name}`, async ({ request }) => {
    const res = await request.get(BASE + path);
    expect(res.status()).toBe(404);
  });
}

// 3. Sitemap validation
test("sitemap valid ar jothesto boro", async ({ request }) => {
  const paths = await sitemapPaths(request);

  expect(paths.length).toBeGreaterThanOrEqual(MIN_SITEMAP_URLS);

  // Sitemap URLs must be unique.
  expect(new Set(paths).size).toBe(paths.length);

  // Private pages must not appear in the sitemap.
  const leaked = paths.filter((p) =>
    PRIVATE_PATHS.some(
      (privatePath) => p === privatePath || p.startsWith(`${privatePath}/`),
    ),
  );
  expect(leaked, `private page in sitemap: ${leaked.join(", ")}`).toEqual([]);
});

// 4. robots.txt validation
test("robots.txt thik ache", async ({ request }) => {
  const res = await request.get(`${BASE}/robots.txt`);
  expect(res.status()).toBe(200);
  const text = await res.text();

  expect(text).toMatch(/^sitemap:\s*https?:\/\/\S+\/sitemap\.xml/im);

  // Validate the default user-agent group.
  const group =
    text.split(/\n\s*\n/).find((block) => /user-agent:\s*\*/i.test(block)) ??
    "";

  expect(group).not.toMatch(/^\s*disallow:\s*\/\s*$/im);
  expect(group).toMatch(/disallow:\s*\/api\//i);
  expect(group).toMatch(/disallow:\s*\/builder/i);
});
