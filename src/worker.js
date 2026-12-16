// Weather & family dashboard: Cloudflare Worker.
// The page itself is in public/ (served as static assets); this handles /api/*.
// Settings > Variables and Secrets:
//   DASH_KEY    passcode each computer enters once to see calendars
//   CAL_FAMILY  iPhone/iCloud shared calendar link (webcal://... or https://...)
//   CAL_WORK    work calendar ICS link
// Settings > Bindings: a KV namespace bound as TODOS keeps the shared to-do list.

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/calendar") {
      if (!env.DASH_KEY || req.headers.get("x-dash-key") !== env.DASH_KEY)
        return new Response("Passcode required", { status: 401 });
      const id = url.searchParams.get("id") || "";
      const src = /^[a-z0-9_]+$/i.test(id) ? env["CAL_" + id.toUpperCase()] : null;
      if (!src) return new Response("Calendar not set up", { status: 404 });
      const r = await fetch(src.trim().replace(/^webcal:/i, "https:"), {
        headers: { "User-Agent": "Mozilla/5.0 dashboard" },
        cf: { cacheTtl: 300, cacheEverything: true }
      });
      return new Response(await r.text(), {
        status: r.ok ? 200 : 502,
        headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store" }
      });
    }
    if (url.pathname === "/api/todos") {
      if (!env.DASH_KEY || req.headers.get("x-dash-key") !== env.DASH_KEY)
        return new Response("Passcode required", { status: 401 });
      if (!env.TODOS) return new Response("To-do storage not set up", { status: 404 });
      // Each person has their own list, found by name + PIN (hashed, so neither is stored).
      const name = decodeURIComponent(req.headers.get("x-todo-name") || "").trim().toLowerCase();
      const pin = (req.headers.get("x-todo-pin") || "").trim();
      if (!name || !/^\d{4,12}$/.test(pin)) return new Response("Name and PIN required", { status: 400 });
      const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(name + ":" + pin)))].map(x => x.toString(16).padStart(2, "0")).join("");
      const key = "todos:u:" + hash;
      let list = JSON.parse((await env.TODOS.get(key)) || "[]");
      const legacy = () => env.TODOS.get("todos").then(v => JSON.parse(v || "[]"));
      const json = async v => new Response(JSON.stringify({ items: v, legacy: (await legacy()).length }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
      if (req.method === "GET") return json(list);
      if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
      // body: { op: "add" | "update" | "delete" | "clearDone" | "importLegacy", item?, id?, changes? }
      const b = await req.json().catch(() => ({}));
      const clean = s => String(s || "").slice(0, 500);
      if (b.op === "add" && b.item && b.item.text) {
        list.push({ id: clean(b.item.id) || crypto.randomUUID(), text: clean(b.item.text), date: clean(b.item.date), time: clean(b.item.time), done: false, created: Date.now() });
      } else if (b.op === "update") {
        list = list.map(x => x.id === b.id ? { ...x, ...Object.fromEntries(Object.entries(b.changes || {}).filter(([k]) => ["text", "date", "time", "done"].includes(k)).map(([k, v]) => [k, k === "done" ? !!v : clean(v)])) } : x);
      } else if (b.op === "delete") list = list.filter(x => x.id !== b.id);
      else if (b.op === "clearDone") list = list.filter(x => !x.done);
      else if (b.op === "importLegacy") { list = list.concat(await legacy()); await env.TODOS.delete("todos"); }
      else return new Response("Bad request", { status: 400 });
      if (list.length > 1000) list = list.slice(-1000);
      await env.TODOS.put(key, JSON.stringify(list));
      return json(list);
    }
    if (url.pathname === "/api/zip") {
      const z = url.searchParams.get("z") || "";
      if (!/^\d{5}$/.test(z)) return new Response("Bad ZIP", { status: 400 });
      const r = await fetch("https://api.zippopotam.us/us/" + z, { cf: { cacheTtl: 86400 } });
      return new Response(await r.text(), { status: r.status, headers: { "content-type": "application/json" } });
    }
    return env.ASSETS.fetch(req);
  }
};
