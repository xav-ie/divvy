import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * public/sw.js run against a fake service worker scope: its listeners are
 * captured, and `fetch` and `caches` are stubs, so each test fires one event
 * and looks at what the worker did.
 */
type Listener = (event: unknown) => void;
const listeners = new Map<string, Listener>();
const stored = new Map<string, Map<string, Response>>();
let network: (request: Request) => Promise<Response>;
const shown: { title: string; options: NotificationOptions }[] = [];
const opened: string[] = [];

const fakeCaches = {
  async open(name: string) {
    const cache = stored.get(name) ?? new Map<string, Response>();
    stored.set(name, cache);
    return {
      async addAll(requests: Request[]) {
        for (const r of requests) {
          const res = await network(r);
          if (!res.ok) throw new TypeError(`${r.url} answered ${res.status}`);
          cache.set(new URL(r.url).pathname, res);
        }
      },
    };
  },
  async match(url: string, opts: { cacheName: string }) {
    return stored.get(opts.cacheName)?.get(url)?.clone();
  },
  async keys() {
    return [...stored.keys()];
  },
  async delete(name: string) {
    return stored.delete(name);
  },
};

beforeAll(async () => {
  vi.stubGlobal("self", {
    addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
    skipWaiting: async () => {},
    location: { href: "https://divvy.test/sw.js" },
    registration: {
      showNotification: async (title: string, options: NotificationOptions) =>
        void shown.push({ title, options }),
    },
    clients: {
      claim: async () => {},
      matchAll: async () => [],
      openWindow: async (url: string) => void opened.push(url),
    },
  });
  vi.stubGlobal("caches", fakeCaches);
  vi.stubGlobal("fetch", (r: Request | string, init?: RequestInit) =>
    network(typeof r === "string" ? new Request(r, init) : r),
  );
  // Relative URLs resolve against the worker's origin, and the cache mode
  // (which workerd doesn't support) is only recorded.
  const RealRequest = Request;
  vi.stubGlobal(
    "Request",
    class extends RealRequest {
      readonly cacheMode: RequestCache | undefined;
      constructor(input: string, { cache, ...init }: RequestInit = {}) {
        super(new URL(input, "https://divvy.test"), init);
        this.cacheMode = cache;
      }
      override get cache() {
        return this.cacheMode!;
      }
    },
  );
  // @ts-expect-error a classic worker script, not a module: importing runs it.
  await import("../../public/sw.js");
});
afterAll(() => vi.unstubAllGlobals());

/** Fire an extendable event and wait for what it handed to `waitUntil`. */
async function extendable(type: string, event: object = {}) {
  let done: Promise<unknown> = Promise.resolve();
  listeners.get(type)!({
    ...event,
    waitUntil: (p: Promise<unknown>) => (done = p),
  });
  await done;
}

/** Fire a fetch event: the response the worker answered with, or undefined if it let the browser handle it. */
async function fetchEvent(
  url: string,
  mode: RequestMode | "navigate",
): Promise<Response | undefined> {
  let answer: Promise<Response> | undefined;
  const request = { url, mode, method: "GET" } as unknown as Request;
  listeners.get("fetch")!({
    request,
    respondWith: (r: Promise<Response>) => (answer = r),
  });
  return answer && (await answer);
}

const offline = () => Promise.reject(new TypeError("Failed to fetch"));

describe("service worker offline fallback", () => {
  it("precaches the offline page and its icon at install", async () => {
    const asked: string[] = [];
    network = async (r) => {
      asked.push(`${new URL(r.url).pathname} ${r.cache}`);
      return new Response(`body of ${new URL(r.url).pathname}`);
    };
    stored.set("divvy-offline-0", new Map());
    await extendable("install");
    expect(asked).toEqual(["/offline reload", "/icons/icon-192.png reload"]);
    await extendable("activate");
    // Older divvy caches go once the new worker takes over.
    expect([...stored.keys()]).toEqual(["divvy-offline-2"]);
  });

  it("fails the install when the offline page can't be fetched", async () => {
    network = async () => new Response("Sign in", { status: 401 });
    await expect(extendable("install")).rejects.toThrow(/401/);
  });

  it("serves the offline page only when a page load gets no response", async () => {
    network = offline;
    const res = await fetchEvent("https://divvy.test/groups/1", "navigate");
    expect(await res?.text()).toBe("body of /offline");
  });

  it("passes every network response through, redirects and errors included", async () => {
    for (const sent of [
      new Response("fresh balances"),
      new Response(null, {
        status: 302,
        headers: { location: "https://team.cloudflareaccess.com/login" },
      }),
      new Response("oops", { status: 500 }),
    ]) {
      network = async () => sent;
      expect(await fetchEvent("https://divvy.test/", "navigate")).toBe(sent);
    }
  });

  it("leaves every other request to the browser", async () => {
    network = offline;
    for (const mode of ["cors", "same-origin", "no-cors"] as const)
      expect(
        await fetchEvent("https://divvy.test/api/balances", mode),
      ).toBeUndefined();
  });
});

describe("service worker pushes", () => {
  const reports: string[] = [];
  const push = (payload: object) =>
    extendable("push", { data: { json: () => payload } });
  const tap = () =>
    extendable("notificationclick", {
      notification: { close() {}, data: shown.at(-1)!.options.data },
    });

  it("reports a push about an expense as delivered, and its tap as opened", async () => {
    network = async (r) => {
      reports.push(`${r.method} ${new URL(r.url).pathname} ${await r.text()}`);
      return new Response(null, { status: 204 });
    };
    await push({
      title: "Ana added Groceries",
      url: "/expenses/7",
      expenseId: 7,
    });
    expect(shown.at(-1)).toMatchObject({
      title: "Ana added Groceries",
      options: { data: { url: "/expenses/7", expenseId: 7 } },
    });
    await tap();
    expect(opened).toEqual(["https://divvy.test/expenses/7"]);
    expect(reports).toEqual([
      'POST /api/expenses/7/seen {"event":"delivered"}',
      'POST /api/expenses/7/seen {"event":"opened"}',
    ]);
  });

  it("reports nothing for pushes that aren't about an expense", async () => {
    reports.length = 0;
    await push({ title: "Ben recorded a payment", url: "/groups/1" });
    await tap();
    expect(reports).toEqual([]);
  });

  it("still shows the notification and opens it when a report fails", async () => {
    network = offline;
    await push({ title: "Ana added Rent", url: "/expenses/8", expenseId: 8 });
    expect(shown.at(-1)!.title).toBe("Ana added Rent");
    await tap();
    expect(opened.at(-1)).toBe("https://divvy.test/expenses/8");
  });
});
