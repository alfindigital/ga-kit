type NavigationRequest = {
  request: { mode: string };
  url: { pathname: string };
  sameOrigin: boolean;
};

export const offlinePage = "index.html?offline=1";

// Workbox serializes the matcher into sw.js, so keep its checks self-contained.
export function isAppNavigation({ request, url, sameOrigin }: NavigationRequest) {
  if (!sameOrigin || request.mode !== "navigate") return false;
  if (url.pathname.startsWith("/~oauth") || /^\/api(?:\/|$)/.test(url.pathname)) return false;
  return url.pathname === "/index.html" || !url.pathname.includes(".");
}
