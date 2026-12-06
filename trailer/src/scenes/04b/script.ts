// Scene 04 Part B data. The ten approved offices, small to large, with the desks a camera frames and the cast each
// seats (the main cut's montage became the Integrations page in prompt-24; the list stays for the office tests).

export type MontageOffice = {
  office: string;
  /** The working desks the camera glides over, in tiles. */
  focus: [number, number];
  leads: number;
  helpers: number;
};

/** The ten offices in montage order: a garage, a cafe, a studio, a maker space, a retreat, a library, a test lab,
 * a night operations floor, a headquarters and the open bullpen. */
export const MONTAGE_OFFICES: readonly MontageOffice[] = [
  {office: "Garage Startup", focus: [4, 2], leads: 4, helpers: 3},
  {office: "Corner Cafe", focus: [5, 2], leads: 4, helpers: 3},
  {office: "Design Studio", focus: [5, 2], leads: 4, helpers: 3},
  {office: "Maker Workshop", focus: [6, 1], leads: 4, helpers: 3},
  {office: "Zen Retreat", focus: [2, 2], leads: 4, helpers: 3},
  {office: "Research Library", focus: [6, 1], leads: 4, helpers: 3},
  {office: "QA Test Lab", focus: [2, 2], leads: 4, helpers: 4},
  {office: "Server Ops", focus: [7, 2], leads: 4, helpers: 4},
  {office: "Corporate HQ", focus: [3, 2], leads: 6, helpers: 6},
  {office: "Open Bullpen", focus: [5, 3], leads: 8, helpers: 8},
];

/** The Integrations page (main cut): beat numbers in the scene (0 = its first beat) for each step; .5 is a half beat. */
export const INTEGRATION_BEATS = {window: 1, cards: [2, 3, 4, 5], follow: [6, 6.5, 7, 7.5], scroll: [9, 10], more: 10} as const;
