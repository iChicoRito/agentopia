import { describe, expect, it } from "vitest";
import { clearSceneCache, paintScene, paintSceneMatched, setScenePainter } from "./kit/agentopia-logo.js";

function hash(buf: Uint32Array): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < buf.length; i++) h = Math.imul(h ^ buf[i], 16777619) >>> 0;
  return h;
}

describe("app patch: scene painters", () => {
  it("overrides a painter, repaints matched too, and restores the kit's own with null", () => {
    const scene = hash(paintScene("golden", 24, 16));
    const matched = hash(paintSceneMatched("golden", 24, 16));

    setScenePainter("golden", (K) => K.fill("#ff0000"));
    expect(paintScene("golden", 24, 16)[0]).toBe(0xff0000ff);
    expect(hash(paintSceneMatched("golden", 24, 16))).not.toBe(matched);

    setScenePainter("golden", null);
    expect(hash(paintScene("golden", 24, 16))).toBe(scene);
    expect(hash(paintSceneMatched("golden", 24, 16))).toBe(matched);
  });

  it("clearSceneCache drops the theme's cached scene so the painter runs again", () => {
    let calls = 0;
    setScenePainter("golden", (K) => {
      calls++;
      K.fill("#123456");
    });
    paintScene("golden", 20, 12);
    expect(calls).toBe(1);
    paintScene("golden", 20, 12);
    expect(calls).toBe(1);

    clearSceneCache(["golden"]);
    paintScene("golden", 20, 12);
    expect(calls).toBe(2);
    setScenePainter("golden", null);
  });
});
