import { describe, expect, it } from "vitest";
import { inflateSync } from "node:zlib";
import { encodePng } from "./png.ts";

const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

describe("encodePng", () => {
  it("png round trip", () => {
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0, 1, 2, 3, 4]);
    const png = encodePng(2, 2, rgba);
    expect([...png.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(String.fromCharCode(...png.slice(12, 16))).toBe("IHDR");
    expect(u32(png, 16)).toBe(2);
    expect(u32(png, 20)).toBe(2);
    expect(png[24]).toBe(8);
    expect(png[25]).toBe(6);
    const idatLen = u32(png, 33);
    expect(String.fromCharCode(...png.slice(37, 41))).toBe("IDAT");
    const raw = inflateSync(png.slice(41, 41 + idatLen));
    expect([...raw]).toEqual([0, ...rgba.slice(0, 8), 0, ...rgba.slice(8)]);
  });

  it("crc of IEND is ae426082", () => {
    const png = encodePng(1, 1, new Uint8Array(4));
    expect(String.fromCharCode(...png.slice(-8, -4))).toBe("IEND");
    expect(u32(png, png.length - 4).toString(16)).toBe("ae426082");
  });

  it("rejects a buffer of the wrong size", () => {
    expect(() => encodePng(2, 2, new Uint8Array(4))).toThrow();
  });
});
