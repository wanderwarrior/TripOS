import { describe, expect, it } from "vitest";
import { META_SDK_URL, installMetaBaseCode, metaPixelInitialised, type MetaFbq } from "./meta-pixel";

function fakeDocument() {
  const inserted: { src: string; async: boolean }[] = [];
  const firstScript = { parentNode: { insertBefore: (el: { src: string; async: boolean }) => inserted.push(el) } };
  const doc = {
    createElement: () => ({ src: "", async: false }),
    getElementsByTagName: () => [firstScript],
    head: { appendChild: (el: { src: string; async: boolean }) => inserted.push(el) },
  };
  return { doc: doc as unknown as Document, inserted };
}

describe("installMetaBaseCode", () => {
  it("defines fbq as Meta's base code does, registered as _fbq", () => {
    const win: { fbq?: MetaFbq; _fbq?: MetaFbq } = {};
    const { doc, inserted } = fakeDocument();
    expect(installMetaBaseCode(win, doc)).toBe(true);
    expect(win.fbq).toBeTypeOf("function");
    expect(win._fbq).toBe(win.fbq); // without this Meta warns of conflicting versions
    expect(win.fbq!.version).toBe("2.0");
    expect(win.fbq!.loaded).toBe(true);
    expect(win.fbq!.push).toBe(win.fbq);
    expect(inserted).toEqual([{ src: META_SDK_URL, async: true }]);
  });

  it("queues calls until fbevents.js takes over, then forwards them", () => {
    const win: { fbq?: MetaFbq; _fbq?: MetaFbq } = {};
    installMetaBaseCode(win, fakeDocument().doc);
    win.fbq!("init", "1390551186382545");
    win.fbq!("track", "PageView");
    expect(win.fbq!.queue.map((a) => Array.from(a as ArrayLike<unknown>))).toEqual([
      ["init", "1390551186382545"],
      ["track", "PageView"],
    ]);
    const forwarded: unknown[][] = [];
    win.fbq!.callMethod = (...args) => void forwarded.push(args);
    win.fbq!("track", "Lead", {}, { eventID: "e1" });
    expect(forwarded).toEqual([["track", "Lead", {}, { eventID: "e1" }]]);
  });

  it("does nothing when fbq already exists, so the library never loads twice", () => {
    const win: { fbq?: MetaFbq; _fbq?: MetaFbq } = {};
    const { doc, inserted } = fakeDocument();
    installMetaBaseCode(win, doc);
    const first = win.fbq;
    expect(installMetaBaseCode(win, doc)).toBe(false);
    expect(win.fbq).toBe(first);
    expect(inserted).toHaveLength(1);
  });
});

describe("metaPixelInitialised", () => {
  it("reads fbevents.js state once it has loaded", () => {
    const fbq = Object.assign(() => {}, { getState: () => ({ pixels: [{ id: "1390551186382545" }] }) }) as unknown as MetaFbq;
    expect(metaPixelInitialised(fbq, "1390551186382545")).toBe(true);
    expect(metaPixelInitialised(fbq, "42")).toBe(false);
    expect(metaPixelInitialised(undefined, "1390551186382545")).toBe(false);
  });
});
