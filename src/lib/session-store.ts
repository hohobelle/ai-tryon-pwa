type SessionBlob = { createdAt: number; expiresAt: number; payload: { personImage?: string; clothImage?: string; clothMask?: string; resultImage?: string; }; };
const ttlMinutes = 30;
const store = new Map<string, SessionBlob>();
export function upsertSession(sessionId: string, patch: SessionBlob["payload"]): void {
  const now = Date.now();
  const existing = store.get(sessionId);
  const base: SessionBlob = existing ?? { createdAt: now, expiresAt: now + ttlMinutes * 60_000, payload: {} };
  base.payload = { ...base.payload, ...patch };
  base.expiresAt = Date.now() + ttlMinutes * 60_000;
  store.set(sessionId, base);
}
export function deleteSession(sessionId: string): boolean { return store.delete(sessionId); }
export function cleanupExpiredSessions(): number {
  const now = Date.now();
  let cleaned = 0;
  for (const [id, blob] of store.entries()) {
    if (blob.expiresAt <= now) { store.delete(id); cleaned += 1; }
  }
  return cleaned;
}
