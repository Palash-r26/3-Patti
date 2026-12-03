const WARM_OFFLINE_ROUTES = ["/", "/offline-table", "/rules", "/settings", "/install", "/offline"];

export async function registerArenaWorker() {
  if (!("serviceWorker" in navigator)) return;
  const host = window.location.hostname.toLowerCase();
  const first = host.split(".")[0] ?? "";
  const lovableDomain = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"].some((s) =>
    host.endsWith(s),
  );
  const preview =
    lovableDomain &&
    (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(first) || /^project--.+-dev$/.test(first));
  const blocked =
    !import.meta.env.PROD ||
    window.self !== window.top ||
    preview ||
    ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"].some(
      (d) => host === d || host.endsWith(`.${d}`),
    ) ||
    new URLSearchParams(window.location.search).get("sw") === "off";
  if (blocked) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations
        .filter((r) =>
          [r.active?.scriptURL, r.waiting?.scriptURL, r.installing?.scriptURL].some(
            (u) => u && new URL(u).pathname === "/sw.js",
          ),
        )
        .map((r) => r.unregister()),
    );
    return;
  }
  const registration = await navigator.serviceWorker.register("/sw.js");
  void registration.update();
  navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), {
    once: true,
  });
  try {
    await navigator.serviceWorker.ready;
    const cache = await caches.open("arena-pages");
    const routes = Array.from(new Set([...WARM_OFFLINE_ROUTES, location.pathname]));
    await Promise.allSettled(
      routes.map(async (route) => {
        if (!(await cache.match(route))) {
          await cache.add(route);
        }
      }),
    );
  } catch {
    /* Offline first visits have no navigations to seed. */
  }
}
