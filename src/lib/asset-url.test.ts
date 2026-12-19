import { afterEach, describe, expect, it, vi } from "vitest";
import { pdfImageSrc, sniffPdfImage, toAbsoluteUrl } from "./asset-url";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const WEBP = new TextEncoder().encode("RIFF\x00\x00\x00\x00WEBPVP8 ");
const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");

describe("toAbsoluteUrl", () => {
  it("leaves absolute and data URLs alone and promotes relative paths", () => {
    expect(toAbsoluteUrl("https://cdn.example/a.png")).toBe("https://cdn.example/a.png");
    expect(toAbsoluteUrl("data:image/png;base64,AA")).toBe("data:image/png;base64,AA");
    expect(toAbsoluteUrl("/uploads/a.png")).toMatch(/^https?:\/\/[^/]+\/uploads\/a\.png$/);
    expect(toAbsoluteUrl(null)).toBeNull();
  });
});

describe("sniffPdfImage", () => {
  it("recognises PNG and JPEG by their bytes only", () => {
    expect(sniffPdfImage(PNG)).toBe("png");
    expect(sniffPdfImage(JPEG)).toBe("jpeg");
    expect(sniffPdfImage(WEBP)).toBeNull();
    expect(sniffPdfImage(new Uint8Array())).toBeNull();
  });
});

describe("pdfImageSrc", () => {
  afterEach(() => vi.unstubAllGlobals());
  const respond = (body: Uint8Array | null, init: { status?: number; length?: number } = {}) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body, {
      status: init.status ?? 200,
      headers: init.length ? { "content-length": String(init.length) } : {},
    })));

  it("asks the server for PNG/JPEG first", async () => {
    respond(PNG);
    await pdfImageSrc("https://cdn.example/logo");
    const init = (fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0][1];
    expect(new Headers(init.headers).get("accept")).toMatch(/^image\/png,image\/jpeg/);
  });

  it("returns a PNG/JPEG data URL from fetched bytes, whatever the extension", async () => {
    respond(PNG);
    expect(await pdfImageSrc("https://cdn.example/logo")).toBe(`data:image/png;base64,${b64(PNG)}`);
    respond(JPEG);
    expect(await pdfImageSrc("https://cdn.example/logo.webp")).toBe(`data:image/jpeg;base64,${b64(JPEG)}`);
  });

  it("returns null for other formats, errors, oversized files and failures", async () => {
    respond(WEBP);
    expect(await pdfImageSrc("https://cdn.example/logo.png")).toBeNull();
    respond(null, { status: 404 });
    expect(await pdfImageSrc("https://cdn.example/missing.png")).toBeNull();
    respond(PNG, { length: 50 * 1024 * 1024 });
    expect(await pdfImageSrc("https://cdn.example/huge.png")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("timeout"); }));
    expect(await pdfImageSrc("https://cdn.example/slow.png")).toBeNull();
    expect(await pdfImageSrc(null)).toBeNull();
  });

  it("checks data: URLs without fetching", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await pdfImageSrc(`data:image/png;base64,${b64(PNG)}`)).toBe(`data:image/png;base64,${b64(PNG)}`);
    expect(await pdfImageSrc(`data:image/webp;base64,${b64(WEBP)}`)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});
