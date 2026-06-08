// Shared trip store. GET returns the current document; PUT/POST replaces it.
// Backed by Upstash Redis (provisioned via Vercel Marketplace, which injects the env vars below).
const { Redis } = require("@upstash/redis");

const url   = process.env.UPSTASH_REDIS_REST_URL   || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const KEY = "trip:raufman-europe-2026";

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (!redis) {
      return res.status(500).json({ error: "Redis not configured — check the Upstash env vars." });
    }

    if (req.method === "GET") {
      const doc = await redis.get(KEY);          // SDK auto-parses stored JSON
      return res.status(200).json(doc || { trip: null, rev: 0 });
    }

    if (req.method === "PUT" || req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const incoming = body.trip;
      const baseRev  = Number(body.rev) || 0;
      if (!incoming || !Array.isArray(incoming.days)) {
        return res.status(400).json({ error: "bad payload" });
      }
      const current = (await redis.get(KEY)) || { rev: 0 };
      const curRev  = Number(current.rev) || 0;
      const newRev  = curRev + 1;
      await redis.set(KEY, { trip: incoming, rev: newRev, updatedAt: Date.now() });
      return res.status(200).json({ rev: newRev, stale: baseRev !== curRev });
    }

    res.setHeader("Allow", "GET, PUT, POST");
    return res.status(405).json({ error: "method not allowed" });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
};
