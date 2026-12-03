// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  vite: {
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: "vendor-ui",
                test: /node_modules\/(lucide-react|@radix-ui|sonner|qrcode\.react)\//,
              },
              {
                name: "vendor-router",
                test: /node_modules\/(@tanstack|zod)\//,
              },
            ],
          },
        },
      },
    },
    plugins: [
      VitePWA({
        outDir: ".output/public",
        strategies: "generateSW",
        filename: "sw.js",
        registerType: "autoUpdate",
        injectRegister: null,
        manifest: false,
        devOptions: { enabled: false },
        workbox: {
          globDirectory: ".output/public",
          navigateFallback: null,
          globPatterns: ["**/*.{js,css,png,jpg,svg,ico,webmanifest}"],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                request.mode === "navigate" &&
                !url.pathname.startsWith("/~oauth") &&
                !url.pathname.startsWith("/api/") &&
                !url.pathname.startsWith("/_serverFn"),
              handler: "NetworkFirst",
              options: {
                cacheName: "arena-pages",
                networkTimeoutSeconds: 4,
              },
            },
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /\/[\w-]+-[\w-]{8,}\.(js|css|png|jpg|svg)$/.test(url.pathname),
              handler: "CacheFirst",
              options: { cacheName: "arena-hashed-assets" },
            },
          ],
        },
      }),
    ],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
