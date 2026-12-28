import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { isAppNavigation } from "../../lib/pwaNavigation";

const read = (file: string) => readFileSync(file, "utf8");
const site = "https://ga.alfindigital.com";
const paths = Array.from(read("src/App.tsx").matchAll(/<Route path="(\/[^"]*)"/g), m => m[1]);
const urls = paths.map(path => site + path).sort();

it("keeps the offline fallback for app navigation only", () => {
  const matches = (pathname: string, mode = "navigate", sameOrigin = true) =>
    isAppNavigation({ request: { mode }, url: { pathname }, sameOrigin });
  for (const path of [...paths, "/index.html"]) expect(matches(path)).toBe(true);
  for (const path of ["/~oauth", "/~oauth/callback", "/~oauth-return", "/api", "/api/test", "/robots.txt",
    "/sitemap.xml", "/llms.txt", "/og-image.jpg", "/assets/app.js"]) {
    expect(matches(path)).toBe(false);
  }
  expect(matches("/", "cors")).toBe(false);
  expect(matches("/", "navigate", false)).toBe(false);
});

it("publishes one canonical link and uses the public domain for shared images", () => {
  const html = read("index.html");
  const head = new DOMParser().parseFromString(html, "text/html").head;
  expect(html).not.toContain("gakit.lovable.app");
  expect(head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
  expect(head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(site + "/");
  expect(head.querySelector('meta[property="og:url"]')?.getAttribute("content")).toBe(site + "/");
  for (const selector of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
    expect(head.querySelector(selector)?.getAttribute("content")).toBe(site + "/og-image.jpg");
  }
  expect(head.querySelector('meta[property="og:image:type"]')?.getAttribute("content")).toBe("image/jpeg");
  expect(head.querySelector('meta[property="og:image:height"]')?.getAttribute("content")).toBe("640");
  expect(head.querySelector('meta[property="og:image:width"]')?.getAttribute("content")).toBe("1200");
  expect(readFileSync("public/og-image.jpg").subarray(0, 3).toString("hex")).toBe("ffd8ff");
});

it("points robots to a valid sitemap containing every public route once", () => {
  expect(read("public/robots.txt")).toContain("Sitemap: " + site + "/sitemap.xml");
  const sitemap = new DOMParser().parseFromString(read("public/sitemap.xml"), "application/xml");
  expect(sitemap.querySelector("parsererror")).toBeNull();
  expect(sitemap.documentElement.namespaceURI).toBe("http://www.sitemaps.org/schemas/sitemap/0.9");
  const entries = Array.from(sitemap.querySelectorAll("url > loc"), el => el.textContent).sort();
  expect(urls).toHaveLength(14);
  expect(entries).toEqual(urls);
});

it("lists the same public routes in llms.txt without query strings", () => {
  const links = Array.from(read("public/llms.txt").matchAll(/\]\((https:[^)]+)\)/g), m => m[1]);
  expect(links.sort()).toEqual(urls);
});
