import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropEdits, editsToRestore, keepEdits, keptEdits, settleEdits } from "./unsaved-edits";

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}

describe("edits kept on this device", () => {
  let store: ReturnType<typeof fakeStorage>;
  beforeEach(() => {
    store = fakeStorage();
    vi.stubGlobal("window", { localStorage: store });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the latest edits with the server version they were made on", () => {
    keepEdits("import:1", { title: "Kerala" }, "v1");
    keepEdits("import:1", { title: "Kerala 4N" }, "v1");
    expect(keptEdits("import:1")).toMatchObject({ base: "v1", value: { title: "Kerala 4N" } });
    expect(store.keys()).toEqual(["tripos:unsaved:import:1"]);
    dropEdits("import:1");
    expect(keptEdits("import:1")).toBeNull();
  });

  it("brings them back only over the version they were made on", () => {
    keepEdits("studio:t1", { days: 5 }, "v1");
    const kept = keptEdits<{ days: number }>("studio:t1");
    expect(editsToRestore(kept, "v1", { days: 4 })).toEqual({ days: 5 });
    // Same as the server's: nothing to restore.
    expect(editsToRestore(kept, "v1", { days: 5 })).toBeNull();
    // Someone saved since: never forced over newer work.
    expect(editsToRestore(kept, "v2", { days: 4 })).toBeNull();
    expect(editsToRestore(null, "v1", { days: 4 })).toBeNull();
  });

  it("drops old or broken copies", () => {
    keepEdits("import:1", { a: 1 }, "v1");
    const fifteenDays = Date.now() + 15 * 24 * 60 * 60 * 1000;
    expect(keptEdits("import:1", fifteenDays)).toBeNull();
    expect(store.keys()).toEqual([]);
    store.setItem("tripos:unsaved:import:2", "{not json");
    expect(keptEdits("import:2")).toBeNull();
    store.setItem("tripos:unsaved:import:3", JSON.stringify({ at: Date.now(), value: 1 }));
    expect(keptEdits("import:3")).toBeNull();
  });

  it("after a save, forgets what was saved and moves newer edits onto the new version", () => {
    keepEdits("import:1", { title: "A" }, "v1");
    settleEdits("import:1", { title: "A" }, "v2");
    expect(keptEdits("import:1")).toBeNull();

    // Typed more while the save was in flight.
    keepEdits("import:1", { title: "AB" }, "v1");
    settleEdits("import:1", { title: "A" }, "v2");
    expect(keptEdits("import:1")).toMatchObject({ base: "v2", value: { title: "AB" } });
  });

  it("does nothing on the server or when storage is blocked", () => {
    vi.unstubAllGlobals();
    expect(() => keepEdits("k", 1, "v")).not.toThrow();
    expect(keptEdits("k")).toBeNull();
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new Error("SecurityError");
      },
    });
    expect(() => keepEdits("k", 1, "v")).not.toThrow();
    expect(keptEdits("k")).toBeNull();
    expect(() => dropEdits("k")).not.toThrow();
  });
});
