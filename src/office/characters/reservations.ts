import type { AreaId, Facing, OfficeMap, SpotRole } from "../tiled";

export type Spot = { tx: number; ty: number; anim: string; facing: Facing; overflow: boolean; role?: SpotRole };

/**
 * One agent per interaction point; when an area's points are taken, free walkable tiles of the area (overflow, never
 * a seat). Each agent's last spot per area (and per role, so the Library keeps a look spot apart from a reading seat)
 * is remembered, so it gets its desk back after a meeting if it is still free.
 */
export class Reservations {
  private readonly map: OfficeMap;
  private readonly held = new Map<string, { area: AreaId; role: SpotRole | undefined; spot: Spot }>();
  private readonly last = new Map<string, Map<string, Spot>>();

  constructor(map: OfficeMap) {
    this.map = map;
  }

  private taken(tx: number, ty: number): boolean {
    for (const { spot } of this.held.values()) if (spot.tx === tx && spot.ty === ty) return true;
    return false;
  }

  /** A spot in `area`, optionally only one with this role ("look" at a shelf, "read" at a seat); null when the area has no such point. */
  claim(agentKey: string, area: AreaId, role?: SpotRole): Spot | null {
    const mine = this.held.get(agentKey);
    if (mine?.area === area && mine.role === role) return mine.spot;
    const memory = `${area}:${role ?? ""}`;
    this.release(agentKey);
    const before = this.last.get(agentKey)?.get(memory);
    const spot = before && !before.overflow && !this.taken(before.tx, before.ty) ? before : this.pick(area, role);
    if (!spot) return null;
    this.held.set(agentKey, { area, role, spot });
    if (!this.last.has(agentKey)) this.last.set(agentKey, new Map());
    this.last.get(agentKey)!.set(memory, spot);
    return spot;
  }

  release(agentKey: string): void {
    this.held.delete(agentKey);
  }

  /** The agent left the office: free its spot and forget where it sat. */
  forget(agentKey: string): void {
    this.held.delete(agentKey);
    this.last.delete(agentKey);
  }

  private pick(area: AreaId, role?: SpotRole): Spot | null {
    const points = this.map.interactions.filter((p) => p.area === area && (!role || p.role === role));
    if (points.length === 0) {
      // A map whose area has no point of this role: any free tile, or nothing when a seat was asked for.
      const any = this.map.interactions.filter((p) => p.area === area);
      return this.overflow(area, any[0] ?? { anim: "idle", facing: "sw" }, role, any);
    }
    const free = points.find((p) => !this.taken(p.tx, p.ty));
    if (free) return { tx: free.tx, ty: free.ty, anim: free.anim, facing: free.facing, overflow: false, role: free.role };
    // A crowded area still works: the nearest free tile of the area, else the nearest free standing tile anywhere.
    return this.overflow(area, points[0], role) ?? this.stand(area, points[0], role);
  }

  /** The free non-seat tile of the whole map nearest to the area's centre; null when there is none. */
  private stand(area: AreaId, first: { anim: string }, role: SpotRole | undefined): Spot | null {
    const r = this.map.areas.get(area);
    if (!r) return null;
    const cx = r.tx + r.w / 2;
    const cy = r.ty + r.h / 2;
    let best: Spot | null = null;
    let bestD = Infinity;
    for (let y = 0; y < this.map.height; y++)
      for (let x = 0; x < this.map.width; x++) {
        if (this.map.isBlocked(x, y) || this.taken(x, y) || this.map.isSeat(x, y)) continue;
        const d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
        if (d < bestD) [best, bestD] = [{ tx: x, ty: y, anim: first.anim, facing: "sw", overflow: true, role }, d];
      }
    return best;
  }

  /** The free tile of the area nearest to its centre; seats only for a reading role (a seat must be sat on, never stood next to). */
  private overflow(area: AreaId, first: { anim: string; facing: Facing }, role: SpotRole | undefined, points = this.map.interactions.filter((p) => p.area === area)): Spot | null {
    const r = this.map.areas.get(area);
    if (!r) return null;
    const isPoint = (x: number, y: number) => points.some((p) => p.tx === x && p.ty === y);
    const cx = r.tx + r.w / 2;
    const cy = r.ty + r.h / 2;
    let best: Spot | undefined;
    let bestD = Infinity;
    for (let y = r.ty; y < r.ty + r.h; y++)
      for (let x = r.tx; x < r.tx + r.w; x++) {
        if (this.map.isBlocked(x, y) || this.taken(x, y) || isPoint(x, y)) continue;
        if (role === "read" ? !this.map.isSeat(x, y) : this.map.isSeat(x, y)) continue;
        const seat = role === "read" ? this.map.seatAt(x, y) : undefined;
        const seatFacing = seat ? this.map.tiles.get(seat.gid)?.facing : null;
        const d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
        if (d < bestD) [best, bestD] = [{ tx: x, ty: y, anim: first.anim, facing: role === "read" ? (seatFacing ?? "sw") : "sw", overflow: true, role }, d];
      }
    return best ?? null;
  }
}
