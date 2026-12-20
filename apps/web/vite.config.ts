import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

function loadBuildId(): string {
  const idFile = path.resolve(import.meta.dirname, ".build-id");
  if (existsSync(idFile)) return readFileSync(idFile, "utf8").trim();
  return "dev-local";
}

function loadBuildBuiltAt(): string {
  const atFile = path.resolve(import.meta.dirname, ".build-built-at");
  if (existsSync(atFile)) return readFileSync(atFile, "utf8").trim();
  return new Date(0).toISOString();
}

function apiProxyConfigure(proxy: {
  on: (
    event: "error",
    handler: (
      err: Error,
      req: unknown,
      res: { headersSent?: boolean; writeHead?: (code: number, headers: Record<string, string>) => void; end: (body: string) => void },
    ) => void,
  ) => void;
}) {
  proxy.on("error", (_err, _req, res) => {
    if (res && !res.headersSent && typeof res.writeHead === "function") {
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          statusCode: 503,
          message:
            `Local API is not reachable. From the repo root run npm run dev and wait for API listening on port ${process.env.API_PORT ?? process.env.VITE_DEV_API_PORT ?? "3010"}.`,
          error: "ApiUnavailable",
        }),
      );
    }
  });
}

const apiPort = process.env.API_PORT ?? process.env.VITE_DEV_API_PORT ?? "3010";
const webPort = Number(process.env.WEB_PORT ?? 5174);

const apiDevProxy = {
  "/api": {
    target: process.env.API_PROXY_TARGET ?? `http://127.0.0.1:${apiPort}`,
    changeOrigin: true,
    // KNED: forward the original Host (x-forwarded-host) so nurse.localhost selects the Nurse edition on sign-in surfaces.
    xfwd: true,
    // Org full-backup downloads can be large; do not cut the proxy mid-stream.
    timeout: 0,
    proxyTimeout: 0,
    configure: apiProxyConfigure,
  },
} as const;

// Health Twin 3D (E51) is a private package that this public repository never contains. scripts/build-web.sh installs it
// for the AWS build; every other build (CI, pull requests, forks, local) has no package and gets the empty stub.
const healthTwinDir = path.resolve(import.meta.dirname, "node_modules/@kiorly/health-twin");
const healthTwin = process.env.VITE_HEALTH_TWIN === "1" && existsSync(path.join(healthTwinDir, "package.json"));
const healthTwinPlugins = healthTwin ? [(await import(pathToFileURL(path.join(healthTwinDir, "vite-plugin.mjs")).href)).default()] : [];

export default defineConfig({
  define: {
    "import.meta.env.VITE_BUILD_ID": JSON.stringify(loadBuildId()),
    "import.meta.env.VITE_HEALTH_TWIN": JSON.stringify(healthTwin ? "1" : ""),
    "import.meta.env.VITE_BUILD_BUILT_AT": JSON.stringify(loadBuildBuiltAt()),
    "import.meta.env.VITE_DEV_API_PORT": JSON.stringify(String(apiPort)),
  },
  plugins: [
    ...healthTwinPlugins,
    // Kiorly Pay threat 5: the document's Content-Security-Policy, with the hash of each inline script, written into the built index.html (scripts/csp.mjs).
    // Not in dev (Vite's dev server injects its own inline code). Runs after every other HTML transform so the hashes match what ships.
    { name: "kx-csp", apply: "build", enforce: "post", transformIndexHtml: { order: "post", handler: async (html: string) => (await import("./scripts/csp.mjs")).withCsp(html, process.env) } },
    // The render-blocking stylesheet first, ahead of the ~35 module preloads Vite emits, so first paint is not queued behind JavaScript
    // (on HTTP/1.1 and on congested links the browser would otherwise fetch several preloads before the CSS). UX pass, 3 Dec 2026.
    {
      name: "kx-stylesheet-first",
      apply: "build",
      transformIndexHtml: {
        order: "post",
        handler(html: string) {
          const css = html.match(/<link rel="stylesheet"[^>]*>/g) ?? [];
          if (!css.length) return html;
          let out = html;
          for (const tag of css) out = out.replace(tag, "");
          const firstPreload = out.indexOf('<link rel="modulepreload"');
          return firstPreload < 0 ? html : out.slice(0, firstPreload) + css.join("\n    ") + "\n    " + out.slice(firstPreload);
        },
      },
    },
    react(),
    VitePWA({
      // deferred: the service-worker registration must never block HTML parsing (it did: no first paint until registerSW.js arrived)
      injectRegister: "script-defer",
      registerType: "autoUpdate",
      includeAssets: ["logo.svg", "favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Kiorly Clinic",
        short_name: "Kiorly",
        description: "Kiorly clinic management — اليوم / Today",
        lang: "en",
        theme_color: "#3730A3",
        background_color: "#F8FAFC",
        display: "standalone",
        orientation: "portrait-primary",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/pwa/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "/pwa/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        // Never let the SW own API navigations / large backup downloads.
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/api/v1/admin/org-backup/") ||
              /\/api\/v1\/admin\/data-explorer\/export\/jobs\/[^/]+\/download/.test(url.pathname),
            handler: "NetworkOnly",
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/api/v1/dashboards/today") ||
              url.pathname.startsWith("/api/v1/appointments") ||
              url.pathname.startsWith("/api/v1/patients"),
            handler: "NetworkFirst",
            options: {
              cacheName: "kiorly-today-offline",
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 64, maxAgeSeconds: 60 * 60 * 12 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // Rolldown code-splitting groups (UX pass, 3 Dec 2026). The old manualChunks compat pulled each group's dependencies in RECURSIVELY,
        // so recharts dragged React's CommonJS core and clsx into vendor-charts and every page had to download the charts chunk at start-up.
        // Groups are now explicit, non-recursive and ordered by priority: charts load only on the pages that draw charts.
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: "vendor-react", test: /[\\/]node_modules[\\/](react|react-dom|react-is|scheduler|use-sync-external-store|react-router|react-router-dom)[\\/]/, priority: 50 },
            { name: "vendor-query", test: /[\\/]node_modules[\\/]@tanstack[\\/]/, priority: 40 },
            { name: "vendor-i18n", test: /[\\/]node_modules[\\/](i18next|react-i18next)[\\/]/, priority: 40 },
            { name: "vendor-radix", test: /[\\/]node_modules[\\/]@radix-ui[\\/]/, priority: 40 },
            { name: "vendor-icons", test: /[\\/]node_modules[\\/]lucide-react[\\/]/, priority: 40 },
            { name: "vendor-charts", test: /[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|internmap|decimal\.js-light|@reduxjs|react-redux|redux|redux-thunk|reselect|immer|es-toolkit|eventemitter3|tiny-invariant)[\\/]/, priority: 30 },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      "virtual:health-twin-page": path.resolve(
        import.meta.dirname,
        healthTwin ? "./src/features/health-twin/health-twin-page.tsx" : "./src/health-twin-stub.ts",
      ),
    },
  },
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    open: "/login",
    proxy: apiDevProxy,
  },
  preview: {
    host: "127.0.0.1",
    // Playwright CI keeps the historical preview port unless WEB_PORT is set.
    port: Number(process.env.WEB_PORT ?? 5174),
    strictPort: true,
    proxy: apiDevProxy,
  },
});
