import "server-only";
import { Redis } from "@upstash/redis";
import fs from "node:fs";
import path from "node:path";

/**
 * Tiny key-value store. Uses Upstash Redis when its env vars are present
 * (Vercel's Upstash integration sets KV_REST_API_URL / KV_REST_API_TOKEN),
 * otherwise a JSON file in .data/ for local development.
 */
interface KV {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  keys(prefix: string): Promise<string[]>;
}

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PREFIX = "ph2:";

function redisKV(): KV {
  const r = new Redis({ url: url!, token: token! });
  return {
    async get<T>(key: string) {
      return ((await r.get(PREFIX + key)) as T) ?? null;
    },
    async set(key, value) {
      await r.set(PREFIX + key, value);
    },
    async del(key) {
      await r.del(PREFIX + key);
    },
    async keys(prefix) {
      const out: string[] = [];
      let cursor: string | number = 0;
      do {
        const [next, batch]: [string | number, string[]] = await r.scan(cursor, { match: PREFIX + prefix + "*", count: 500 });
        cursor = next;
        out.push(...batch.map((k) => k.slice(PREFIX.length)));
      } while (String(cursor) !== "0");
      return out;
    },
  };
}

function fileKV(): KV {
  const file = process.env.PARLAY_DATA_FILE || path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "db.json");
  const read = (): Record<string, unknown> => {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      return {};
    }
  };
  const write = (db: Record<string, unknown>) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(db, null, 1));
  };
  return {
    async get<T>(key: string) {
      const v = read()[key];
      return v === undefined ? null : (structuredClone(v) as T);
    },
    async set(key, value) {
      const db = read();
      db[key] = structuredClone(value);
      write(db);
    },
    async del(key) {
      const db = read();
      delete db[key];
      write(db);
    },
    async keys(prefix) {
      return Object.keys(read()).filter((k) => k.startsWith(prefix));
    },
  };
}

export const kv: KV = url && token ? redisKV() : fileKV();
export const usingRedis = Boolean(url && token);
