// The vertical (9:16) edition's design canvas. Every vertical scene draws in these 540x960
// coordinates; VerticalStage scales the whole layer to the composition size (2x at 1080x1920).
export const VERTICAL_W = 540;
export const VERTICAL_H = 960;

/** Key titles, panels and the CTA live inside this box; full-bleed art may extend past it. */
export const SAFE = {left: 24, right: 516, top: 60, bottom: 800} as const;

/** The trademark line may sit below SAFE; platform UI usually covers the last ~180 design px. */
export const LEGAL_BOTTOM = 900;

export const VERTICAL_OUTPUT = {width: 1080, height: 1920} as const;

/** The common 9:16 output sizes: final and two responsive proofs. */
export const VERTICAL_SIZES = {
  final: VERTICAL_OUTPUT,
  hd720: {width: 720, height: 1280},
  preview: {width: VERTICAL_W, height: VERTICAL_H},
} as const;
