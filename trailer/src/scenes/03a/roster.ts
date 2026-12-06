// Scene 03a roster: the models in the left carousel, and three robot sub-agents for each in the right one. Pure data.
import type {RobotId} from "../../../../src/office/characters/identity";

export const MODELS = [
  {id: "claude", name: "Claude"},
  {id: "codex", name: "Codex"},
  {id: "gemini", name: "Gemini"},
  {id: "deepseek", name: "DeepSeek"},
  {id: "robot", name: "+ more"},
] as const;

export type CrewMember = {robot: RobotId; task: string};

/** Each robot once. Task names follow the app's robot rules (ROBOT_RULES in src/office/characters/identity.ts). */
export const CREWS: Record<(typeof MODELS)[number]["id"], readonly CrewMember[]> = {
  claude: [{robot: "astronaut", task: "Explore"}, {robot: "wizard", task: "Plan"}, {robot: "orange", task: "General"}],
  codex: [{robot: "hard-hat", task: "Build"}, {robot: "goggles", task: "Test"}, {robot: "terminal", task: "Shell"}],
  gemini: [{robot: "antenna", task: "Research"}, {robot: "glasses", task: "Review"}, {robot: "bow-tie", task: "Docs"}],
  deepseek: [{robot: "cat", task: "Debug"}, {robot: "sprout", task: "Setup"}, {robot: "headphones", task: "Monitor"}],
  robot: [],
};

/** The right carousel: every crew in model order. */
export const ROBOT_ROW: readonly CrewMember[] = MODELS.flatMap(({id}) => CREWS[id]);

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** How many cards a carousel has scrolled at `frame`: one per step cue, each eased over `move` frames. */
export function scrolled(steps: readonly number[], frame: number, move = 6): number {
  return steps.reduce((sum, at) => sum + easeOut(Math.min(1, Math.max(0, (frame - at) / move))), 0);
}
