type SecureStorage = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};
type LegacyStorage = Pick<Storage, "getItem" | "removeItem">;
type Manifest = {version: 1; id: string; parts: number};

// Small chunks also fit session metadata containing four-byte Unicode characters.
const CHUNK_LENGTH = 450;
const MAX_PARTS = 256;
export function createChunkedSessionStorage(secure: SecureStorage, legacy: LegacyStorage, newId: () => string) {
  let pending: Promise<unknown> = Promise.resolve();
  function serialized<T>(operation: () => Promise<T>) {
    const result = pending.then(operation, operation);
    pending = result.catch(() => {});
    return result;
  }
  function manifest(raw: string | null): Manifest | null {
    if (!raw) return null;
    const value = JSON.parse(raw) as Manifest;
    if (value.version !== 1 || !/^[a-zA-Z0-9-]+$/.test(value.id) ||
        !Number.isInteger(value.parts) || value.parts < 1 || value.parts > MAX_PARTS) {
      throw new Error("Stored session could not be read. Sign in again.");
    }
    return value;
  }
  const partKey = (key: string, value: Manifest, index: number) => key + "-" + value.id + "-" + index;
  async function discard(key: string, value: Manifest) {
    await Promise.all(Array.from({length: value.parts}, (_, index) =>
      secure.deleteItemAsync(partKey(key, value, index))));
  }
  async function write(key: string, value: string) {
    const old = manifest(await secure.getItemAsync(key));
    const characters = Array.from(value);
    const parts = Math.max(1, Math.ceil(characters.length / CHUNK_LENGTH));
    if (parts > MAX_PARTS) throw new Error("Session is too large to store securely.");
    const next: Manifest = {version: 1, id: newId(), parts};
    try {
      for (let index = 0; index < parts; index++) {
        await secure.setItemAsync(partKey(key, next, index), characters.slice(index * CHUNK_LENGTH, (index + 1) * CHUNK_LENGTH).join(""));
      }
      // Commit only after every part exists. Readers are serialized with writers.
      await secure.setItemAsync(key, JSON.stringify(next));
    } catch (error) {
      await discard(key, next).catch(() => {});
      throw error;
    }
    legacy.removeItem(key);
    if (old) await discard(key, old).catch(() => {});
  }
  return {
    getItem: (key: string) => serialized(async () => {
      const saved = manifest(await secure.getItemAsync(key));
      if (!saved) {
        const old = legacy.getItem(key);
        if (old !== null) await write(key, old);
        return old;
      }
      const parts = await Promise.all(Array.from({length: saved.parts}, (_, index) => secure.getItemAsync(partKey(key, saved, index))));
      if (parts.some(part => part === null)) throw new Error("Stored session is incomplete. Sign in again.");
      return parts.join("");
    }),
    setItem: (key: string, value: string) => serialized(() => write(key, value)),
    removeItem: (key: string) => serialized(async () => {
      let saved: Manifest | null = null;
      try { saved = manifest(await secure.getItemAsync(key)); } catch {}
      legacy.removeItem(key);
      await secure.deleteItemAsync(key);
      if (saved) await discard(key, saved);
    }),
  };
}
