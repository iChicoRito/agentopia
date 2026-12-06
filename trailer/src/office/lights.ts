// Room lights for a trailer office shot: every room comes on a few frames apart, so the office switches on
// as the shot starts (OfficeStage's RoomLights averages the cues into one staged brighten).
import type {LightCue} from "./types.ts";

export function officeLights(areas: readonly {id: string}[], at = 0, step = 2, ramp = 8): LightCue[] {
  return areas.map((area, i) => ({area: area.id, at: at + i * step, ramp}));
}
