import { describe, expect, it } from "vitest";
import { characterGrid, characterMeta, CFRAME, type Facing } from "./characters.ts";
import { CODEX } from "./character-codex.ts";
import { HALF_THEMES } from "./furniture.ts";
import { Grid } from "./grid.ts";
import { TILE, toScreen, type Origin } from "./iso.ts";
import { FRAME, mascotGrid } from "./mascot.ts";
import { AGENT_RAMPS, C, PALETTE } from "./palette.ts";
import { LEG_ROWS, referenceRobotFrame } from "./reference-robots.ts";
import { SEAT_Z, stage } from "./stage.ts";
import { DESK_TILES, officeTiles, PROMPT05_PROPS } from "./tiles.ts";

describe("office tiles", () => {
  const tiles = officeTiles();

  const SEATED_AGENTS = ["claude", "codex", "orange"] as const;
  type SeatedAgent = (typeof SEATED_AGENTS)[number];
  type SeatResult = { top1: number; top2: number; head4: number; bodyCovered: number; covered: number };

  const mirrorGrid = (g: Grid) => {
    const m = new Grid(g.width, g.height);
    m.blit(g, 0, 0, true);
    return m;
  };

  // The sprite stage() seats on a chair, with stage()'s pivot and leg rows.
  const seatedSprite = (who: SeatedAgent, facing: Facing) => {
    if (who === "claude") {
      const back = facing === "nw" || facing === "ne";
      const g = mascotGrid(AGENT_RAMPS[0], back ? { eyes: "none", prop: undefined } : {});
      const east = facing === "se" || facing === "ne";
      return { sprite: east ? mirrorGrid(g) : g, pivot: { x: east ? FRAME.w - 1 - FRAME.ax : FRAME.ax, y: FRAME.ay }, legRows: 2 };
    }
    if (who === "codex") return { sprite: characterGrid(CODEX, facing), pivot: { x: CFRAME.ax, y: CFRAME.ay }, legRows: characterMeta(CODEX).legRows };
    return { sprite: referenceRobotFrame("orange", facing), pivot: { x: CFRAME.ax, y: CFRAME.ay }, legRows: LEG_ROWS };
  };

  // How much of a seated agent a seat's front tile covers, at stage()'s 1x1 placement (ox = H*16+8 = 24, oy = 64).
  const seatCoverage = (seat: (typeof tiles)[number], who: SeatedAgent): SeatResult => {
    const facing = String(seat.props!.facing) as Facing;
    const front = typeof seat.props!.front === "string" ? tiles.find((t) => t.name === seat.props!.front) : undefined;
    const fx = 24 - Number(seat.props!.ax);
    const fy = 64 + 16 - Number(seat.props!.ay);
    const { sprite, pivot, legRows } = seatedSprite(who, facing);
    const sx = 24 - pivot.x;
    const sy = 64 + 8 - pivot.y - (SEAT_Z - legRows);
    const rows = new Map<number, { total: number; covered: number }>();
    for (let y = 0; y < sprite.height; y++)
      for (let x = 0; x < sprite.width; x++) {
        if (sprite.get(x, y) === -1) continue;
        const r = rows.get(y) ?? { total: 0, covered: 0 };
        r.total++;
        if (front && front.grid.get(sx + x - fx, sy + y - fy) !== -1) r.covered++;
        rows.set(y, r);
      }
    const ys = [...rows.keys()].sort((a, b) => a - b);
    const head = new Set(ys.slice(0, 4));
    let bodyCovered = 0;
    for (const [y, r] of rows) if (!head.has(y)) bodyCovered += r.covered;
    const visible = (rs: number[]) => {
      let total = 0;
      let covered = 0;
      for (const y of rs) {
        const r = rows.get(y)!;
        total += r.total;
        covered += r.covered;
      }
      return total ? (total - covered) / total : 1;
    };
    return {
      top1: visible(ys.slice(0, 1)),
      top2: visible(ys.slice(0, 2)),
      head4: visible(ys.slice(0, 4)),
      bodyCovered,
      covered: ys.reduce((n, y) => n + rows.get(y)!.covered, 0),
    };
  };

  it("every tile is on palette and has a footprint", () => {
    for (const t of tiles) {
      // One check per tile, not per pixel: the tileset holds over 500 tiles.
      expect(t.grid.px.every((c) => c === -1 || (c >= 0 && c < PALETTE.length)), t.name).toBe(true);
      const [w, h] = t.footprint;
      expect(w >= 1 && w <= 2 && h >= 1 && h <= 2, t.name).toBe(true);
      // The anchor (front corner of the footprint, may lie outside a wall image) is a whole pixel.
      expect(Number.isInteger(Number(t.props!.ax)) && Number.isInteger(Number(t.props!.ay)), t.name).toBe(true);
    }
  });

  it("tile names are unique", () => {
    expect(new Set(tiles.map((t) => t.name)).size).toBe(tiles.length);
  });

  it("every directional asset has NE, SE, SW and NW tiles", () => {
    const assets = new Map<string, Set<string>>();
    for (const t of tiles) {
      if (t.name.startsWith("floor_") || t.props?.layer === "front" && t.name.endsWith("_front")) continue;
      const { asset, facing } = t.props!;
      expect(typeof asset, t.name).toBe("string");
      expect(typeof facing, t.name).toBe("string");
      const facings = assets.get(String(asset)) ?? new Set();
      expect(facings.has(String(facing)), t.name).toBe(false);
      facings.add(String(facing));
      assets.set(String(asset), facings);
    }
    // Half wall end pieces exist only on the sw and se edges, where resolve.ts uses them. Every corner joint mask
    // (joinx, joiny, joinxy) exists for every facing, because a corner can join any arm in any direction.
    const only = (asset: string): string[] | null => {
      if (/_end_[ncj][nvs]$/.test(asset)) return ["se", "sw"];
      return null;
    };
    for (const [asset, facings] of assets) expect([...facings].sort(), asset).toEqual(only(asset) ?? ["ne", "nw", "se", "sw"]);
  });

  it("rotates footprints and shows the back of a TV in NE and NW", () => {
    const tv = (name: string) => tiles.find((t) => t.name === name)!;
    for (const [name, footprint, screenVisible] of [
      ["tv", [2, 1], true], ["tv_se", [1, 2], true], ["tv_ne", [2, 1], false], ["tv_nw", [1, 2], false],
    ] as const) {
      expect(tv(name).footprint).toEqual(footprint);
      expect(tv(name).grid.px.includes(C.screen.light), name).toBe(screenVisible);
    }
  });

  it("turns partition edges with the art", () => {
    for (const [name, edge] of [
      ["half_wall_x_cream", "ne"], ["half_wall_y_cream", "nw"], ["half_wall_cream_ne", "sw"], ["half_wall_cream_nw", "se"],
      ["wall_corner_glazed_brick_sw", "ne,nw"], ["wall_corner_glazed_brick_se", "nw,sw"],
      ["wall_corner_glazed_brick_ne", "sw,se"], ["wall_corner_glazed_brick_nw", "se,ne"],
    ]) {
      expect(tiles.find((t) => t.name === name)?.props?.edges).toBe(edge);
    }
  });

  it("anchors a two-tile board to its front corner in all four facings", () => {
    for (const asset of ["whiteboard", "diagram_board"]) {
      for (const [facing, ax, ay] of [["sw", 19, 55], ["se", 13, 55], ["ne", 29, 50], ["nw", 3, 50]] as const) {
        const board = tiles.find((t) => t.props?.asset === asset && t.props.facing === facing);
        expect(board?.props).toMatchObject({ ax: String(ax), ay: String(ay) });
      }
    }
  });

  it("rotates the sofa's open side and layers north-facing backrests over sitters", () => {
    for (const [facing, back, farArm, nearArm] of [["ne", "sw", "nw", "se"], ["nw", "se", "ne", "sw"]] as const) {
      for (const [end, arm] of [["far", farArm], ["near", nearArm]] as const) {
        const name = `sofa_${facing}_${end}`;
        const seat = tiles.find((t) => t.name === name);
        expect(seat?.props).toMatchObject({ seat: true, edges: `${back},${arm}`, front: `${name}_front` });
      }
    }
  });

  it("the first 43 tiles keep their names and order (saved layouts store tiles by position)", () => {
    const m5 = "floor_wood floor_wood_l floor_wood_r floor_wood_lr floor_blue floor_blue_l floor_blue_r floor_blue_lr floor_carpet floor_carpet_l floor_carpet_r floor_carpet_lr wall_x_blue wall_x_blue_win wall_y_blue wall_y_blue_win wall_corner_blue wall_x_cream wall_x_cream_win wall_y_cream wall_y_cream_win wall_corner_cream workstation test_bench review_desk reading_desk rack whiteboard diagram_board drafting_table bookshelf meeting_table sofa coffee_table coffee_machine water_cooler plant plant_tall mat chair_ne chair_nw chair_sw chair_se";
    expect(tiles.slice(0, 43).map((t) => t.name)).toEqual(m5.split(" "));
  });

  it("the 14 tiles added for the 40x26 office are appended after workstation_dark, in this order", () => {
    const added = "tv game_console lava_lamp bean_bag arcade sign_x_flask sign_x_magnifier sign_x_compass sign_y_flask sign_y_magnifier sign_y_compass sign_stand_flask sign_stand_magnifier sign_stand_cup";
    const start = tiles.findIndex((t) => t.name === "workstation_dark") + 1;
    expect(start, "workstation_dark is the last tile before the append").toBeGreaterThan(0);
    // The next 14 gids, in order: a later append after them is fine, an insert before them is not.
    expect(tiles.slice(start, start + 14).map((t) => t.name)).toEqual(added.split(" "));
  });

  it("seats: sofas block their back and arm edges and chairs block none; every seat that has a front part names it", () => {
    const byName = new Map(tiles.map((t) => [t.name, t]));
    for (const t of tiles) {
      const p = t.props ?? {};
      if (p.seat && /^sofa_/.test(t.name)) expect(String(p.edges ?? "").split(",").length, t.name).toBeGreaterThanOrEqual(2);
      // Chairs and armchairs block no edges (a seat must be entered from the side it leaves open).
      if (p.seat && /^(chair_|task_chair_|armchair_)/.test(t.name)) expect(p.edges, t.name).toBeUndefined();
      if (typeof p.front === "string") {
        const f = byName.get(p.front);
        expect(f, `${t.name} -> ${p.front}`).toBeDefined();
        expect(f!.footprint).toEqual(t.footprint);
        expect(f!.props?.layer).toBe("front");
      }
    }
    expect(byName.get("mat")!.props?.layer).toBe("ground");
    // A bean bag is sat on from any side and has no backrest to draw over the sitter.
    const bag = byName.get("bean_bag")!;
    expect(bag.props?.seat).toBe(true);
    expect(bag.props?.edges).toBeUndefined();
    expect(bag.props?.front).toBeUndefined();
    // The high-back chair's backrest stands between the sitter and the viewer in NE and NW: redrawn in the front layer.
    for (const f of ["ne", "nw"] as const) {
      const base = byName.get(`chair_${f}`)!;
      const front = byName.get(`chair_${f}_front`)!;
      expect(base.props?.front, f).toBe(`chair_${f}_front`);
      expect(front.props, f).toMatchObject({ layer: "front", ax: base.props?.ax, ay: base.props?.ay });
      // Every front pixel is the base tile's own pixel at the same position, so an empty chair cannot show a seam.
      expect([front.grid.width, front.grid.height], f).toEqual([base.grid.width, base.grid.height]);
      let opaque = 0;
      for (let i = 0; i < front.grid.px.length; i++)
        if (front.grid.px[i] !== -1) {
          opaque++;
          expect(front.grid.px[i], `${f} pixel ${i}`).toBe(base.grid.px[i]);
        }
      expect(opaque, f).toBeGreaterThan(0);
    }
    for (const f of ["sw", "se"] as const) expect(byName.get(`chair_${f}`)?.props?.front, f).toBeUndefined();
    // Appended after the chair fronts: every earlier gid keeps its position for saved offices. The wall joint variants
    // of prompt-16 follow-up 2 are the newest tiles, so they sit at the end.
    for (const t of tiles.slice(-4)) expect(t.name).toMatch(/^half_wall_corner_.*_join[xy]+_(sw|se|ne|nw)$/);
    expect(tiles.map((t) => t.name)).toEqual(expect.arrayContaining(["chair_ne_front", "chair_nw_front", "mesh_office_chair_sw_front", "mesh_office_chair_se_front"]));
  });

  it("copy-style seat fronts are exact pixel subsets of their base, anchor-aligned", () => {
    const fronts = tiles.filter((t) => t.props?.layer === "front" && typeof t.props?.seatOwner === "string");
    expect(fronts.length).toBeGreaterThan(0);
    for (const front of fronts) {
      const base = tiles.find((t) => t.props?.front === front.name);
      expect(base, front.name).toBeDefined();
      const [fax, fay] = [Number(front.props!.ax), Number(front.props!.ay)];
      const [bax, bay] = [Number(base!.props!.ax), Number(base!.props!.ay)];
      let opaque = 0;
      for (let j = 0; j < front.grid.height; j++)
        for (let i = 0; i < front.grid.width; i++) {
          const c = front.grid.get(i, j);
          if (c === -1) continue;
          opaque++;
          expect(base!.grid.get(i - fax + bax, j - fay + bay), `${front.name} pixel ${i},${j}`).toBe(c);
        }
      expect(opaque, front.name).toBeGreaterThan(0);
    }
  });

  it("the high-back chair's ne/nw fronts cover the whole backrest", () => {
    const SCRATCH = 192;
    for (const facing of ["ne", "nw"] as const) {
      const base = tiles.find((t) => t.name === `chair_${facing}`)!;
      const front = tiles.find((t) => t.name === `chair_${facing}_front`)!;
      const ax = Number(base.props!.ax);
      const ay = Number(base.props!.ay);
      // The same scratch origin, crop offset and backrest box chairFrontTile uses.
      const o: Origin = { ox: SCRATCH / 2, oy: SCRATCH * 0.75 - TILE };
      const x0 = SCRATCH / 2 - ax;
      const y0 = SCRATCH * 0.75 - ay;
      const b = facing === "ne" ? { x: 4, y: 11, w: 8, d: 2 } : { x: 11, y: 4, w: 2, d: 8 };
      const z = [7, 16] as const;
      const at = (x: number, y: number, h: number): [number, number] => {
        const [sx, sy] = toScreen(o, x, y, h);
        return [sx - x0, sy - y0];
      };
      const mask = new Grid(base.grid.width, base.grid.height);
      mask.poly([at(b.x, b.y + b.d, z[0]), at(b.x + b.w, b.y + b.d, z[0]), at(b.x + b.w, b.y + b.d, z[1]), at(b.x, b.y + b.d, z[1])], 1);
      mask.poly([at(b.x + b.w, b.y, z[0]), at(b.x + b.w, b.y + b.d, z[0]), at(b.x + b.w, b.y + b.d, z[1]), at(b.x + b.w, b.y, z[1])], 1);
      mask.poly([at(b.x, b.y, z[1]), at(b.x + b.w, b.y, z[1]), at(b.x + b.w, b.y + b.d, z[1]), at(b.x, b.y + b.d, z[1])], 1);
      let marked = 0;
      for (let j = 0; j < mask.height; j++)
        for (let i = 0; i < mask.width; i++) {
          if (mask.get(i, j) === -1) continue;
          marked++;
          expect(base.grid.get(i, j), `${facing} base pixel ${i},${j}`).not.toBe(-1);
          expect(front.grid.get(i, j), `${facing} front pixel ${i},${j}`).toBe(base.grid.get(i, j));
        }
      expect(marked, facing).toBeGreaterThan(0);
    }
  });

  it("split seat fronts add geometry the base omits (or differ from it)", () => {
    const split = tiles.filter((t) => t.props?.layer === "front" && t.props.seatOwner === undefined && /^(task_chair_|sofa_|armchair_)/.test(t.name));
    expect(split.length).toBeGreaterThan(0);
    for (const front of split) {
      const base = tiles.find((t) => t.props?.front === front.name)!;
      expect(base, front.name).toBeDefined();
      const [fax, fay] = [Number(front.props!.ax), Number(front.props!.ay)];
      const [bax, bay] = [Number(base.props!.ax), Number(base.props!.ay)];
      let opaque = 0;
      let differs = 0;
      let outside = 0;
      for (let j = 0; j < front.grid.height; j++)
        for (let i = 0; i < front.grid.width; i++) {
          const c = front.grid.get(i, j);
          if (c === -1) continue;
          opaque++;
          const bc = base.grid.get(i - fax + bax, j - fay + bay);
          if (bc !== c) differs++;
          if (bc === -1) outside++;
        }
      expect(opaque, front.name).toBeGreaterThan(0);
      // Not an exact subset: the front shows geometry (or an edge) the base does not.
      expect(differs, front.name).toBeGreaterThan(0);
      if (front.name === "armchair_ne_front" || front.name === "armchair_nw_front") expect(outside, front.name).toBeGreaterThan(0);
      if (front.name === "armchair_sw_front" || front.name === "armchair_se_front") expect(differs, front.name).toBeGreaterThan(0);
    }
  });

  it("every seated agent keeps its head above the seat front, at stage()'s placement", () => {
    const floorGid = tiles.findIndex((t) => t.name === "floor_wood") + 1;
    const capped = /^(wingback_chair|swivel_pod_chair|banquette_seat)_(ne|nw)$/;
    for (const seat of tiles.filter((t) => t.props?.seat === true)) {
      const facing = String(seat.props!.facing) as Facing;
      const map = { width: 1, height: 1, floor: [floorGid], walls: [0], furniture: [{ gid: tiles.indexOf(seat) + 1, tx: 0, ty: 0, w: 1, h: 1 }] };
      const results = SEATED_AGENTS.map((who) => {
        stage(tiles, map, [{ who: who === "codex" ? CODEX : who, x: 0.5, y: 0.5, facing }]);
        return seatCoverage(seat, who);
      });
      // The topmost opaque row always shows at least one visible pixel.
      for (const r of results) expect(r.top1, `${seat.name} top row visible`).toBeGreaterThan(0);
      // Each ne/nw seat front covers some of the sitter's body for at least one agent.
      if (typeof seat.props!.front === "string" && (facing === "ne" || facing === "nw"))
        expect(Math.max(...results.map((r) => r.bodyCovered)), `${seat.name} front over body`).toBeGreaterThan(0);
      // The three capped designs leave at least half of the whole top row visible in NE and NW.
      if (capped.test(seat.name)) for (const r of results) expect(r.top1, `${seat.name} top row half visible`).toBeGreaterThanOrEqual(0.5);
    }
  }, 30_000);

  it("appends the prompt-05 tiles after every earlier gid (gid 249 onwards)", () => {
    // Saved layouts store tiles by position: the 248 tiles before this group keep their gids.
    expect(tiles[244].name).toBe("door_x_cream");
    expect(tiles.findIndex((t) => t.name === "floor_walk")).toBe(248);
    const added = tiles.slice(248).map((t) => t.name);
    const first = "floor_walk floor_walk_l floor_walk_r floor_walk_lr floor_walk_lane floor_walk_lane_l floor_walk_lane_r floor_walk_lane_lr floor_walk_lane_mid floor_walk_lane_mid_l floor_walk_lane_mid_r floor_walk_lane_mid_lr floor_slate floor_slate_l floor_slate_r floor_slate_lr floor_lab floor_lab_l floor_lab_r floor_lab_lr wall_x_research wall_x_research_win wall_x_research_edge wall_y_research wall_y_research_win wall_y_research_edge wall_corner_research";
    expect(added.slice(0, 27)).toEqual(first.split(" "));
    for (const p of PROMPT05_PROPS) for (const f of ["", "_se", "_ne", "_nw"]) expect(added, `${p}${f}`).toContain(`${p}${f}`);
  });

  it("draws each prompt-05 prop in four distinct facings that block their tile", () => {
    for (const p of PROMPT05_PROPS) {
      const views = ["", "_se", "_ne", "_nw"].map((f) => tiles.find((t) => t.name === `${p}${f}`)!);
      for (const v of views) expect(v.props?.blocks, v.name).toBe(true);
      const looks = views.map((v) => `${v.grid.width}x${v.grid.height}:${Array.from(v.grid.px).join(",")}`);
      expect(new Set(looks).size, p).toBe(4);
    }
  });

  it("gives each themed half wall a joined twin with its edges, and makes the new back walls solid", () => {
    for (const t of tiles) {
      const join = /^(half_wall_[xy]_[a-z]+|front_wall_[xy]_cream)_join$/.exec(t.name);
      if (join) {
        const closed = tiles.find((u) => u.name === join[1])!;
        expect(t.props?.edges, t.name).toBe(closed.props?.edges);
        expect(t.props?.layer, t.name).toBe(closed.props?.layer);
        expect(t.footprint, t.name).toEqual(closed.footprint);
      }
    }
    for (const t of tiles.slice(248)) {
      if (t.name.startsWith("wall_") && !t.props?.door && !t.props?.wallFitting) expect(t.props?.blocks, t.name).toBe(true);
    }
  });

  it("appends the department desk styles after the prompt-05 group, each with the dark workstation's screens", () => {
    const first = tiles.findIndex((t) => t.name === "workstation_oak");
    expect(tiles.slice(first, first + 5).map((t) => t.name)).toEqual(DESK_TILES);
    expect(first, "after every prompt-05 tile").toBe(tiles.findIndex((t) => t.name === "waiting_bench_nw") + 1);
    const dark = tiles.find((t) => t.name === "workstation_dark")!;
    const darkSe = tiles.find((t) => t.name === "workstation_dark_se")!;
    const looks = new Set<string>();
    for (const desk of DESK_TILES) {
      const views = ["", "_se", "_ne", "_nw"].map((f) => tiles.find((t) => t.name === `${desk}${f}`)!);
      // The monitors stand where the dark workstation's do, so the live screens land on them the same way.
      expect(views[0].props?.screens, desk).toBe(dark.props?.screens);
      expect(views[1].props?.screens, `${desk}_se`).toBe(darkSe.props?.screens);
      for (const v of views.slice(2)) expect(v.props?.screens, v.name).toBeUndefined();
      for (const v of views) expect(v.props?.blocks, v.name).toBe(true);
      expect(new Set(views.map((v) => Array.from(v.grid.px).join(","))).size, desk).toBe(4);
      looks.add(Array.from(views[0].grid.px).join(","));
    }
    expect(looks.size, "every style looks different").toBe(DESK_TILES.length);
  });

  it("appends the doors after the desk styles; every shut door names its open twin in the same facing", () => {
    expect(tiles.findIndex((t) => t.name === "room_door_x_research"), "after every desk tile").toBe(tiles.findIndex((t) => t.name === "workstation_review_nw") + 1);
    const byName = new Map(tiles.map((t) => [t.name, t]));
    const shut = tiles.filter((t) => typeof t.props?.open === "string");
    expect(shut).toHaveLength((HALF_THEMES.length + 50) * 4 + 4); // Department, expansion and entrance doors in four facings.
    for (const t of shut) {
      const open = byName.get(String(t.props!.open));
      expect(open, t.name).toBeDefined();
      for (const k of ["facing", "door", "layer"]) expect(open!.props?.[k], `${t.name} ${k}`).toBe(t.props?.[k]);
      expect(open!.footprint, t.name).toEqual(t.footprint);
      expect(Array.from(open!.grid.px).join(","), `${t.name} must look open`).not.toBe(Array.from(t.grid.px).join(","));
      // A door never stops anyone: it opens for them.
      for (const v of [t, open!]) {
        expect(v.props?.blocks, v.name).toBe(false);
        expect(v.props?.edges, v.name).toBeUndefined();
      }
    }
    // The side the door's wall is on turns with the art, like a half wall's blocked edge.
    for (const [n, side] of [["room_door_x_qa", "ne"], ["room_door_y_qa", "nw"], ["room_door_qa_ne", "sw"], ["room_door_qa_nw", "se"], ["entrance_door", "ne"],
      ["wall_door_glazed_brick_sw", "ne"], ["wall_door_glazed_brick_se", "nw"], ["wall_door_glazed_brick_ne", "sw"], ["wall_door_glazed_brick_nw", "se"]]) {
      expect(byName.get(n)?.props?.door, n).toBe(side);
    }
  });

  it("the dark workstation names each monitor's screen offset", () => {
    const ws = tiles.find((t) => t.name === "workstation_dark")!;
    const offsets = String(ws.props!.screens).split(";").map((o) => o.split(",").map(Number));
    expect(offsets).toHaveLength(2);
    // The second monitor is 14 units further along x: 14 px right, 7 px down on screen.
    expect([offsets[1][0] - offsets[0][0], offsets[1][1] - offsets[0][1]]).toEqual([14, 7]);
    const rotated = tiles.find((t) => t.name === "workstation_dark_se")!;
    const turned = String(rotated.props!.screens).split(";").map((o) => o.split(",").map(Number));
    expect(turned).toHaveLength(2);
    expect([turned[1][0] - turned[0][0], turned[1][1] - turned[0][1]]).toEqual([-14, 7]);
    for (const [x, y] of turned) {
      const artX = x + Number(rotated.props!.ax);
      const artY = y + Number(rotated.props!.ay);
      expect(rotated.grid.get(artX + 4, artY + 5)).toBe(C.void.base);
    }
    for (const facing of ["ne", "nw"]) {
      expect(tiles.find((t) => t.name === `workstation_dark_${facing}`)?.props?.screens).toBeUndefined();
    }
  });
});
