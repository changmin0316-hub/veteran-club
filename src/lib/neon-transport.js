import { Agent } from "node:https";
import fetch from "node-fetch/lib/index.js";
import { neon, neonConfig } from "@neondatabase/serverless";

// Next 서버 번들 사이에서 소켓만 공유한다. 요청 헤더와 응답은 저장하지 않는다.
export function menuSql() {
  const url = process.env.DATABASE_URL;
  if (!url || !new URL(url).hostname.endsWith(".neon.tech")) return null;
  const agent = globalThis.__vcMenuAgent ??= new Agent({
    // 유휴 소켓만 더 오래 유지한다. 준비 쿼리 수와 개별 요청 제한은 그대로다.
    keepAlive: true, maxFreeSockets: 4, timeout: 240000,
  });
  neonConfig.fetchFunction = (endpoint, options) =>
    fetch(endpoint, { ...options, agent, redirect: "error", timeout: 10000 });
  return neon(url, { fetchOptions: { cache: "no-store" } });
}

export async function prepareMenuConnections() {
  if (globalThis.__vcMenuPrepared) return;
  const sql = menuSql();
  if (!sql) return;
  globalThis.__vcMenuPrepared = true;
  await Promise.all(Array.from({ length: 4 }, () => sql`SELECT 1`));
}
