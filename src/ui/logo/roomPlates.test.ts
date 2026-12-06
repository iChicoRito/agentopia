import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import hqRaw from "../../assets/office/scenes/hq.tmj?raw";
import libraryRaw from "../../assets/office/scenes/library.tmj?raw";
import loungeRaw from "../../assets/office/scenes/lounge.tmj?raw";
import { DEFAULT_TSJ } from "../../office/layout";
import { mapBounds, tileToScreen } from "../../office/iso";
import { assetOfGid, tileMeta } from "../../sandbox/catalog";
import { fromTmj, toTmj } from "../../sandbox/format";
import { drawList } from "../../sandbox/picture";
import { docToOffice, officeToDoc } from "../../sandbox/resolve";
import type { OfficeDoc } from "../../sandbox/types";
import type { SceneKit } from "./kit/agentopia-logo.js";
import { makeRoomPainter, plateScale, type RoomPlate } from "./roomPlates";

const kit = vi.hoisted(() => ({ setScenePainter: vi.fn(), clearSceneCache: vi.fn() }));
vi.mock("./kit/agentopia-logo.js", () => kit);
const image = vi.hoisted(() => ({ pictureOf: vi.fn() }));
vi.mock("../../sandbox/pictureImage", () => image);

type Fake = { W: number; H: number; buf: Uint32Array; calls: string[]; vg: () => void; calm: () => void };
const fakeKit = (W: number, H: number): Fake => ({
  W,
  H,
  buf: new Uint32Array(W * H),
  calls: [],
  vg() {
    this.calls.push("vg");
  },
  calm() {
    this.calls.push("calm");
  },
});
const plate = (over: Partial<RoomPlate> = {}): RoomPlate => ({
  pixels: new Uint32Array(4 * 3),
  width: 4,
  height: 3,
  cornerX: 2,
  cornerY: 1,
  ...over,
});
const RED = 0xff1e140a; // a=255, b=30, g=20, r=10
const DIM_RED = 0xff181008; // RED at 80%: b=24, g=16, r=8, opaque

describe("makeRoomPainter", () => {
  it("copies the plate at scale 1 with the back corner at the scene centre", () => {
    const K = fakeKit(120, 90) as unknown as SceneKit & Fake;
    const p = plate();
    p.pixels[p.cornerY * p.width + p.cornerX] = RED;
    makeRoomPainter(p, "#000000")(K);
    expect(K.buf[Math.round(90 / 2) * 120 + Math.round(120 / 2)]).toBe(DIM_RED);
  });

  it("copies whole 2x2 blocks at scale 2", () => {
    const K = fakeKit(120, 200) as unknown as SceneKit & Fake;
    const p = plate();
    p.pixels[p.cornerY * p.width + p.cornerX] = RED;
    makeRoomPainter(p, "#000000")(K);
    const x = Math.round(120 / 2), y = Math.round(200 / 2);
    expect([K.buf[y * 120 + x], K.buf[y * 120 + x + 1], K.buf[(y + 1) * 120 + x], K.buf[(y + 1) * 120 + x + 1]]).toEqual([DIM_RED, DIM_RED, DIM_RED, DIM_RED]);
  });

  it("applies the ruled scale table", () => {
    expect([40, 72, 79, 90, 122, 160, 180].map(plateScale)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect([200, 400].map(plateScale)).toEqual([2, 2]);
  });

  it("skips plate pixels with alpha below 128", () => {
    const K = fakeKit(60, 40) as unknown as SceneKit & Fake;
    const p = plate();
    p.pixels[p.cornerY * p.width + p.cornerX] = 0x7f000000;
    makeRoomPainter(p, "#000000")(K);
    expect(K.buf[Math.round(40 / 2) * 60 + Math.round(60 / 2)]).toBe(0);
    p.pixels[p.cornerY * p.width + p.cornerX] = 0x80000000;
    const K2 = fakeKit(60, 40) as unknown as SceneKit & Fake;
    makeRoomPainter(p, "#000000")(K2);
    expect(K2.buf[Math.round(40 / 2) * 60 + Math.round(60 / 2)]).toBe(0xff000000);
  });

  it("a plate pixel with alpha 128-254 is written fully opaque", () => {
    const K = fakeKit(60, 40) as unknown as SceneKit & Fake;
    const p = plate();
    p.pixels[p.cornerY * p.width + p.cornerX] = 0xc81e140a; // alpha 200, rgb 10,20,30
    makeRoomPainter(p, "#000000")(K);
    expect(K.buf[Math.round(40 / 2) * 60 + Math.round(60 / 2)]).toBe(0xff181008);
  });

  it("leaves every scene pixel fully opaque", () => {
    for (const [W, H] of [[60, 40], [320, 180], [400, 400]] as const) {
      const K = fakeKit(W, H) as unknown as SceneKit & Fake;
      K.vg = () => {
        K.calls.push("vg");
        K.buf.fill(0xff000000);
      };
      const p = plate();
      p.pixels.fill(0x80ffffff);
      p.pixels[0] = 0x00ffffff;
      p.pixels[1] = 0xc81e140a;
      makeRoomPainter(p, "#000000")(K);
      expect(K.buf.every((v) => (v >>> 24) === 255)).toBe(true);
    }
  });

  it("keeps the packed 0xAABBGGRR pixel order", () => {
    const K = fakeKit(60, 40) as unknown as SceneKit & Fake;
    const p = plate();
    p.pixels[p.cornerY * p.width + p.cornerX] = RED;
    makeRoomPainter(p, "#000000")(K);
    expect(K.buf[Math.round(40 / 2) * 60 + Math.round(60 / 2)]).toBe(DIM_RED);
  });

  it("shows the plate at 80% brightness, rounded per channel", () => {
    const K = fakeKit(60, 40) as unknown as SceneKit & Fake;
    const p = plate();
    p.pixels[p.cornerY * p.width + p.cornerX] = 0xc81d150b; // a=200, b=29, g=21, r=11
    makeRoomPainter(p, "#000000")(K);
    expect(K.buf[Math.round(40 / 2) * 60 + Math.round(60 / 2)]).toBe(0xff171109); // 23,17,9 opaque
  });

  it("draws the backdrop, then the plate, then calm", () => {
    const K = fakeKit(120, 90) as unknown as SceneKit & Fake;
    const p = plate();
    p.pixels[p.cornerY * p.width + p.cornerX] = RED;
    makeRoomPainter(p, "#000000")(K);
    expect(K.calls).toEqual(["vg", "calm"]);
    expect(K.buf[45 * 120 + 60]).toBe(DIM_RED);
  });

  it("clips plate pixels outside the scene", () => {
    const K = fakeKit(16, 9) as unknown as SceneKit & Fake;
    const p = plate({ cornerX: -100, cornerY: -100 });
    p.pixels.fill(RED);
    expect(() => makeRoomPainter(p, "#000000")(K)).not.toThrow();
    expect(K.buf.every((v) => v === 0)).toBe(true);
  });
});

describe("loadRoomPlates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is a no-op without a DOM, resolves whenRoomPlates and stays idempotent", async () => {
    const mod = await import("./roomPlates");
    const first = mod.loadRoomPlates();
    const second = mod.loadRoomPlates();
    expect(first).toBe(second);
    await first;
    await mod.whenRoomPlates;
    expect(kit.setScenePainter).not.toHaveBeenCalled();
    expect(kit.clearSceneCache).not.toHaveBeenCalled();
  });

  it("installs the three room painters and clears their caches", async () => {
    vi.stubGlobal("document", {});
    const data = new Uint8ClampedArray(320 * 232 * 4);
    image.pictureOf.mockResolvedValue({
      width: 320,
      height: 232,
      getContext: () => ({ getImageData: () => ({ data }) }),
    });
    const mod = await import("./roomPlates");
    await mod.loadRoomPlates();
    expect(kit.setScenePainter).toHaveBeenCalledTimes(3);
    expect(kit.setScenePainter.mock.calls.map((c) => c[0])).toEqual(["hq", "library", "lounge"]);
    expect(kit.clearSceneCache).toHaveBeenCalledWith(["hq", "library", "lounge"]);
  });
});

describe("the authored rooms", () => {
  const rooms: [string, string][] = [["hq", hqRaw], ["library", libraryRaw], ["lounge", loungeRaw]];
  const sizes: [number, number][] = [[60, 40], [90, 160], [128, 72], [160, 90], [217, 122], [236, 81], [250, 79], [320, 180], [400, 400]];
  /** R1-R3, with the composite Sofa named by its panel id. */
  const EXPECTED: Record<string, string[]> = {
    hq: ["device_rack", "plant_tall", "waiting_bench", "water_cooler", "whiteboard", "workstation_dark", "workstation_oak", "workstation_slate", "workstation_white"],
    library: ["bookshelf", "drum_stool", "plant_tall", "reading_desk", "round_cafe_table", "standing_lamp"],
    lounge: ["freestanding_clock", "mat", "monstera_planter", "snake_plant", "sofa_pair", "standing_lamp"],
  };
  const VISIBLE: Record<string, string[]> = {
    hq: ["workstation_white", "water_cooler"],
    library: ["bookshelf", "standing_lamp"],
    lounge: ["sofa_pair", "freestanding_clock"],
  };
  const assetName = (gid: number): string | undefined => {
    const id = assetOfGid(gid);
    return id === "sofa_far" || id === "sofa_near" ? "sofa_pair" : id;
  };
  const TILE_PROPS = new Map(
    (DEFAULT_TSJ as { tiles: { id: number; properties: { name: string; value: unknown }[] }[] }).tiles.map((t) => [
      t.id + 1,
      Object.fromEntries(t.properties.map((p) => [p.name, p.value])),
    ]),
  );

  for (const [name, raw] of rooms) {
    it(`${name} parses, round-trips and keeps furniture out of the calm ellipse`, () => {
      const parsed = fromTmj(raw);
      expect("errors" in parsed).toBe(false);
      const doc = (parsed as { doc: OfficeDoc }).doc;
      expect(doc.width).toBe(10);
      expect(doc.height).toBe(10);
      const back = docToOffice(doc, name);
      if ("errors" in back) throw new Error(back.errors.join(" / "));
      expect(fromTmj(toTmj(officeToDoc(back.office)))).not.toHaveProperty("errors");

      const authored = [...new Set(doc.furniture.map((f) => assetName(f.gid)).filter((id): id is string => id !== undefined))].sort();
      expect(authored).toEqual(EXPECTED[name]);
      if (name === "hq") {
        const desks = doc.furniture.filter((f) => assetName(f.gid)?.startsWith("workstation") === true);
        expect(desks).toHaveLength(4);
        for (const desk of desks) expect(typeof TILE_PROPS.get(desk.gid)?.screens).toBe("string");
      }

      const pic = drawList(doc);
      expect(pic.bounds).toEqual(mapBounds(10, 10));
      const corner = { x: tileToScreen(0, 0).x - pic.bounds.x, y: tileToScreen(0, 0).y - pic.bounds.y };
      expect(corner).toEqual({ x: 160, y: 64 });

      const structure = new Set([...doc.floor, ...doc.walls].filter(Boolean));
      const objects = pic.draws.filter((d) => {
        const meta = tileMeta(d.gid);
        return meta !== undefined && meta.layer !== "ground" && !structure.has(d.gid);
      });
      for (const [W, H] of sizes) {
        const s = plateScale(H);
        const rx = (0.47 * W) / s;
        const ry = (0.38 * H) / s;
        const hits: number[] = [];
        for (const d of objects) {
          const x0 = d.x - corner.x;
          const y0 = d.y - corner.y;
          const nx = Math.min(Math.max(0, x0), x0 + d.w);
          const ny = Math.min(Math.max(0, y0), y0 + d.h);
          if ((nx / rx) ** 2 + (ny / ry) ** 2 < 1) hits.push(d.gid);
        }
        expect({ W, H, hits }).toEqual({ W, H, hits: [] });
      }
      const shown = objects.filter((d) => d.x < 320 && d.x + d.w > 0 && d.y < 154 && d.y + d.h > -26);
      expect(shown.length).toBeGreaterThan(0);
      const visible = new Set(shown.map((d) => assetName(d.gid)).filter((id): id is string => id !== undefined));
      for (const id of VISIBLE[name]) expect(visible.has(id)).toBe(true);
    });
  }
});
