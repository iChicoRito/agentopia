import { TILE } from "./iso.ts";
import { C } from "./palette.ts";

type Surface = (x: number, y: number) => number;
type Shade = 0 | 1 | 2;
type FloorMaterial = { ramp: (typeof C)[keyof typeof C]; sample: Surface };

const material = (ink: keyof typeof C, shade: (x: number, y: number) => Shade): FloorMaterial => {
  const ramp = C[ink];
  const colors = [ramp.light, ramp.base, ramp.shadow];
  return { ramp, sample: (x, y) => colors[shade(x, y)] };
};
const stagger = (x: number, y: number, course: number, length: number) =>
  (x + (Math.floor(y / course) % 2) * length / 2) % length;

/** Samples a repeating 16×16 material before it is projected onto the floor diamond. */
export const expansionFloors = {
  chevron_oak: material("floorWood", (x, y) => {
    const seam = (y + Math.min(x, 15 - x)) % 4;
    return x === 0 || x === 8 || seam === 0 ? 2 : seam === 1 ? 0 : 1;
  }),
  end_grain_wood: material("deskWood", (x, y) => {
    const ring = Math.max(Math.abs(x % 8 - 3), Math.abs(y % 8 - 4));
    return x % 8 === 0 || y % 8 === 0 ? 2 : ring === 2 ? 0 : 1;
  }),
  whitewashed_pine: material("paper", (x, y) => {
    const board = Math.floor(x / 4);
    return x % 4 === 0 || (y + 5 * board) % 16 === 0 ? 2 : (board + x) % 4 < 2 ? 0 : 1;
  }),
  walnut_inlay: {
    ramp: C.floorWood,
    sample: (x, y) => {
      const distance = Math.abs(x - 7) + Math.abs(y - 9);
      if (distance === 5) return C.deskWood.light;
      if (distance < 5) return x < 7 && y > 9 ? C.deskWood.base : C.floorWood.base;
      return x === 0 || y === 0 ? C.floorWood.outline : C.floorWood.shadow;
    },
  },
  bamboo_strips: material("cream", (x, y) => {
    const node = (y + Math.floor(x / 2) * 3) % 8;
    return node === 0 ? 2 : x % 2 === 0 || node === 1 ? 0 : 1;
  }),
  irregular_flagstone: material("blueTile", (x, y) => {
    const column = y < 5 || y > 11 ? 6 : 10;
    if (y === 0 || x === 0 || x === column || y === 5 && x < 10 || y === 12 && x >= 6) return 2;
    return x < column && y > 5 || x >= column && y < 5 ? 0 : 1;
  }),
  honed_limestone: material("cream", (x, y) => {
    const local = stagger(x, y, 8, 16);
    return y % 8 === 0 || local === 0 ? 2 : local === 1 || local === 5 && y % 8 === 5 ? 1 : 0;
  }),
  brushed_concrete: material("metal", (x, y) => {
    if (x === 0 || y === 0) return 2;
    return (y === 4 || y === 10 || y === 13) && x > y % 4 && x < 13 ? 0 : 1;
  }),
  basalt_pavers: material("device", (x, y) => {
    const local = stagger(x, y, 8, 8);
    if (local === 0 || y % 8 === 0) return 2;
    return local < 2 || y % 8 === 1 ? 0 : 1;
  }),
  saltillo_tile: {
    ramp: C.pot,
    sample: (x, y) => {
      const localX = x % 8;
      const localY = y % 8;
      if (localX === 0 || localY === 0) return C.cream.shadow;
      if (localX === 1 || localY === 1) return C.pot.light;
      return (x < 8) === (y < 8) ? C.pot.base : C.pot.shadow;
    },
  },
  hex_ceramic: {
    ramp: C.blueWall,
    sample: (x, y) => {
      const slope = Math.max(0, 2 - Math.min(y % 8, 7 - y % 8));
      const local = stagger(x, y, 8, 8);
      if (local === slope || local === 7 - slope || y % 8 === 0 && local >= 2 && local <= 5) return C.metal.shadow;
      return local > slope && local < 7 - slope ? C.paper.light : C.blueWall.light;
    },
  },
  scallop_tile: material("fabric", (x, y) => {
    const local = stagger(x, y, 4, 8);
    const rim = Math.floor(Math.abs(local - 3.5) / 1.5);
    return y % 4 === rim ? 0 : y % 4 === rim + 1 ? 2 : 1;
  }),
  octagon_and_dot: {
    ramp: C.paper,
    sample: (x, y) => {
      const corner = Math.min(x % 8, 8 - x % 8) + Math.min(y % 8, 8 - y % 8);
      if (corner < 2) return C.chair.shadow;
      if (corner === 2 || x % 8 === 0 || y % 8 === 0) return C.metal.shadow;
      return C.paper.light;
    },
  },
  glazed_mosaic: {
    ramp: C.fabric,
    sample: (x, y) => {
      if (x % 4 === 0 || y % 4 === 0) return C.paper.shadow;
      const inks = [C.fabric.base, C.blueWall.base, C.fabric.shadow, C.screen.light];
      return inks[(Math.floor(x / 4) + 2 * Math.floor(y / 4)) % inks.length];
    },
  },
  marble_veins: {
    ramp: C.paper,
    sample: (x, y) => {
      const vein = (x + 2 * y + Math.floor(y / 4) + (y > 8 ? 2 : 0)) % 16;
      return vein === 0 ? C.blueTile.base : vein === 1 || vein === 15 ? C.paper.shadow : C.paper.light;
    },
  },
  pinstripe_carpet: material("chair", (x, y) => {
    const stripe = x % 8;
    return stripe === 0 ? 2 : stripe === 2 || stripe === 5 && y % 6 < 2 ? 0 : 1;
  }),
  loop_pile_carpet: material("carpet", (x, y) => {
    const fleck = (7 * x + 5 * y + 3 * x * y) % 23;
    return fleck < 2 ? 2 : fleck < 5 ? 0 : 1;
  }),
  patchwork_carpet: {
    ramp: C.carpet,
    sample: (x, y) => {
      const inks = [C.carpet.base, C.fabric.shadow, C.blueTile.shadow, C.carpet.light];
      return x % 8 === 0 || y % 8 === 0 ? C.carpet.shadow : inks[Math.floor(x / 8) + 2 * Math.floor(y / 8)];
    },
  },
  woven_sisal: material("cream", (x, y) => {
    if (y % 4 === 0) return x % 8 < 5 ? 2 : 1;
    return y % 4 === 1 && x % 8 < 5 || (x + 3 * y) % 11 === 0 ? 0 : 1;
  }),
  tatami_panels: {
    ramp: C.cream,
    sample: (x, y) => {
      if (x === 0 || x === 8) return C.carpet.outline;
      if (x === 1 || x === 9) return C.carpet.base;
      return (y + Math.floor(x / 4)) % 3 === 0 ? C.cream.light : C.cream.base;
    },
  },
  esd_vinyl: {
    ramp: C.blueTile,
    sample: (x, y) => {
      if (x === 0 || y === 0) return C.blueTile.shadow;
      if (x === 3 && y > 7 || y === 8 && x > 2 && x < 10) return C.blueWall.base;
      return x === 10 && y === 8 ? C.screen.light : C.blueTile.base;
    },
  },
  studded_rubber: material("device", (x, y) => {
    const stud = stagger(x, y, 4, 4);
    if (stud === 1 && y % 4 === 1) return 0;
    return (stud === 1 || stud === 2) && y % 4 === 2 ? 2 : 1;
  }),
  raised_access_panels: {
    ramp: C.metal,
    sample: (x, y) => {
      if (x === 0 || y === 0 || x === 15 || y === 15) return C.device.shadow;
      if (x === 1 || y === 1) return C.metal.light;
      if ((x === 3 || x === 12) && (y === 3 || y === 12) || y === 11 && x > 5 && x < 10) return C.metal.outline;
      return C.metal.base;
    },
  },
  steel_mesh_grating: material("metal", (x, y) => {
    if (x === 0 || y === 0 || (x + 2 * y) % 8 === 0) return 0;
    return (x - 2 * y + 32) % 8 === 0 ? 1 : 2;
  }),
  hazard_stripe_tile: {
    ramp: C.device,
    sample: (x, y) => {
      if (y < 4) return (x + y) % 8 < 4 ? C.spark.shadow : C.device.outline;
      return x === 0 || y === 15 ? C.device.shadow : C.device.base;
    },
  },
} satisfies Record<string, FloorMaterial>;

/** Turn the material in tile space so the slab edges still face the camera. */
export function floorPattern(sample: Surface, turn: number): Surface {
  const far = TILE - 1;
  return (x, y) => {
    const column = Math.floor(x);
    const row = Math.floor(y);
    switch (turn) {
      case 1: return sample(far - row, column);
      case 2: return sample(far - column, far - row);
      case 3: return sample(row, far - column);
      default: return sample(column, row);
    }
  };
}
