"use client";
import type { Lang } from "@/content/types";

export type Profile = { id: string; name: string; lang: Lang; age: string; district: string; secret?: string };
export type Result = { score: number; total: number };
type Progress = Record<string, Result>;
type Pending = { lesson?: string; answers?: number[] }[];

const P = "aldanba.profile";
const R = "aldanba.progress";
const Q = "aldanba.pending";
export const SYNC_EVENT = "aldanba-sync";

function read<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
/** false when storage is blocked (private mode, full disk): the UI then says the result was not saved. */
function write(k: string, v: unknown): boolean {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}

export const getProfile = () => read<Profile | null>(P, null);
export const getProgress = () => read<Progress>(R, {});
export const isPending = (lesson: string) => read<Pending>(Q, []).some((i) => i.lesson === lesson);
const changed = () => window.dispatchEvent(new Event(SYNC_EVENT));

export function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // Older browsers: still cryptographically random (the value doubles as part of the profile secret).
  const b = (globalThis.crypto as Crypto).getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function saveProfile(p: Profile) {
  write(P, { ...p, secret: uuid() + uuid() });
  queue({});
}

export function setLang(lang: Lang) {
  const p = getProfile();
  if (p) write(P, { ...p, lang });
}

/** Saves locally and queues the chosen answers for the server, which computes the official score. */
export function saveResult(lesson: string, score: number, total: number, answers: number[]): boolean {
  const prog = getProgress();
  const prev = prog[lesson];
  if (!prev || score >= prev.score) prog[lesson] = { score, total };
  if (!write(R, prog)) return false;
  return queue({ lesson, answers });
}

function queue(item: Pending[number]): boolean {
  if (!write(Q, [...read<Pending>(Q, []), item])) return false;
  changed();
  void flush();
  return true;
}

let flushing = false;
/** Sends queued events; network/server failures stay queued for the next try. */
export async function flush() {
  let p = getProfile();
  if (!p || flushing) return;
  if (!p.secret) {
    // Profile from before secrets existed: keep the same id; the server lets it claim the profile once.
    p = { ...p, secret: uuid() + uuid() };
    if (!write(P, p)) return;
  }
  flushing = true;
  try {
    let items = read<Pending>(Q, []);
    while (items.length) {
      const item = items[0];
      // Results queued by the previous app version carry no answers and cannot be verified: drop them.
      if (item.lesson && !item.answers) {
        items = items.slice(1);
        write(Q, items);
        continue;
      }
      const res = await fetch("/api/track", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // name is intentionally NOT sent (personal data stays on the device)
        body: JSON.stringify({ id: p.id, secret: p.secret, lang: p.lang, age: p.age, district: p.district, ...item }),
        keepalive: true,
      });
      if (res.status >= 500 || res.status === 429) break; // server busy: retry later
      // 2xx done; 400/403 can never succeed, so they are dropped instead of blocking the queue
      items = read<Pending>(Q, []).slice(1);
      write(Q, items);
      changed();
    }
  } catch {
    /* offline: retry later */
  } finally {
    flushing = false;
  }
}
