// One trailer office as the app shows it: its background pattern, its furniture, and a working cast moved by the
// app's own movement code (sim.ts), seen through a scene's camera.
import {AbsoluteFill} from "remotion";
import {OfficeStage} from "./OfficeStage.tsx";
import {frameOf, simulate, type AgentScript, type Simulation} from "./sim.ts";
import {PatternBackdrop} from "./PatternBackdrop.tsx";
import type {Camera, LightCue, OfficeAssets} from "./types.ts";

// Every frame renders the component again; the simulation runs once per office, cast and length.
const sims = new Map<string, Simulation>();

export function officeSim(assets: OfficeAssets, office: string, scripts: readonly AgentScript[], length: number): Simulation {
  const entry = assets.offices[office];
  if (!entry) throw new Error(`No trailer office named ${office}`);
  const key = `${office}|${length}|${JSON.stringify(scripts)}`;
  let sim = sims.get(key);
  if (!sim) sims.set(key, (sim = simulate(entry.app, scripts, length)));
  return sim;
}

export function OfficeShot({assets, office, scripts, length, frame, camera, lights, width, height}: {
  assets: OfficeAssets;
  office: string;
  scripts: readonly AgentScript[];
  /** Frames the cast is simulated for (the scene's length). */
  length: number;
  /** The scene frame. */
  frame: number;
  camera: Camera;
  /** Room lights for an office that switches on (OfficeStage's RoomLights). */
  lights?: readonly LightCue[];
  /** The design canvas; default 960x540. The vertical cut passes its own viewport size. */
  width?: number;
  height?: number;
}) {
  const entry = assets.offices[office];
  const {poses, doors} = frameOf(officeSim(assets, office, scripts, length), frame);
  return (
    <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
      <PatternBackdrop background={entry.app.background} frame={frame} />
      <OfficeStage assets={assets} map={entry.map} frame={frame} camera={camera} agents={poses} openDoors={doors}
        lights={lights ? [...lights] : undefined} width={width} height={height} />
    </AbsoluteFill>
  );
}
