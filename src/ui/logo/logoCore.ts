// TypeScript port of src/ui/logo/kit/agentopia-logo.js (plain-canvas renderer, logo kit).
// Drawing, animation and particle code is copied from it; the THEME_LABELS/LOGO_THEMES/
// resolveLogoTheme/logoSize/edgeFade helpers and the letterless particle-field mode are new.
// Scenes and the matched variant come from the vendored kit, not from a second port.
import { paintScene, paintSceneMatched, sceneFrame, sceneRamp, THEME_GROUPS } from "./kit/agentopia-logo.js";

export { paintScene, paintSceneMatched, sceneFrame, sceneRamp, THEME_GROUPS };

export interface LogoData {
  w: number;
  h: number;
  rows: string[];
  letters: string[];
  roles: number[];
  swatch: number[];
  /** The single "A" glyph (its foot, hidden behind the g in the word, is completed). */
  solo: { w: number; h: number; rows: string[] };
  /** Palette indices the logo and button use. */
  ui: { outline: number; hi: number; primary: number; extr: number; second: number };
  themes: Record<string, string[]>;
}

interface LogoGlyph {
  w: number;
  h: number;
  letters: number[][];
  fillCells: number[];
  topCells: number[];
}

interface EmitPreset {
  type: string;
  rate: number;
  colors: string[];
}

export interface FxPreset {
  /** Glitch themes: an RGB split behind the letters and torn horizontal slices. */
  glitch?: boolean;
  burst: string[];
  emit: EmitPreset[];
}

interface EmitRuntime extends EmitPreset {
  cols: number[];
  acc: number;
}

interface FxRuntime {
  glitch: boolean;
  burst: number[];
  emit: EmitRuntime[];
}

interface Particle {
  type: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  c: number;
  c2?: number;
  c3?: number;
  front: boolean;
  ph: number;
  sw: number;
  big?: boolean;
  [key: string]: any;
}

/** Where particles sit relative to the wordmark. */
export type ParticleLayer = "back" | "both" | "front";

/** Whether a particle draws behind the letters, given its own side and the layer setting. */
export function isBehindLayer(front: boolean, layer: ParticleLayer): boolean {
  return layer === "back" || (layer !== "front" && !front);
}

export interface LogoState {
  /** true: the theme's pixel-art scene behind the logo; "matched": that scene in the gradient's colours; false: none. */
  scene: boolean | "matched";
  /** true: the moving version of the scene, scrolling in parallax layers; default false. */
  sceneMotion: boolean;
  /** Moving scene pace: 1 = normal, negative = right to left; default 1. */
  sceneSpeed: number;
  /** false: scene and particles only. */
  showLogo: boolean;
  bounce: boolean;
  shine: boolean;
  particles: boolean;
  amp: number;
  speed: number;
  density: number;
  /** Particle speed multiplier, separate from the letter speed; default 1. */
  pspeed: number;
  /** Sideways drift in logo pixels per second (negative blows left); default 0. Particles wrap at the field edges. */
  wind: number;
  /** Default "both": each particle picks its side. "back"/"front" puts every particle on one side of the letters. */
  layer: ParticleLayer;
  /** Particles per click burst when burst() gets no count; default 24. */
  burstSize: number;
  /** Read by callers (the core handles no pointer events); default true. */
  clickBurst: boolean;
  /** Emitter types to hide, e.g. "glint" or "ember"; default empty. */
  off: Set<string>;
  /** Moves the wordmark up by this many logo pixels, to make room for a button; default 0. */
  offsetY: number;
}

export interface LogoOptions {
  canvas?: HTMLCanvasElement;
  theme?: string | string[];
  /** true: the theme's scene behind the logo; "matched": the scene in the gradient's colours. */
  scene?: boolean | "matched";
  sceneMotion?: boolean;
  sceneSpeed?: number;
  /** The scene theme id when `theme` is a literal palette (defaults to "golden"). */
  sceneTheme?: string;
  /** false: scene and particles only. */
  showLogo?: boolean;
  bounce?: boolean;
  shine?: boolean;
  particles?: boolean;
  amplitude?: number;
  speed?: number;
  density?: number;
  pspeed?: number;
  wind?: number;
  layer?: ParticleLayer;
  burstSize?: number;
  clickBurst?: boolean;
  off?: Iterable<string>;
  offsetY?: number;
  marginX?: number;
  marginY?: number;
  fx?: FxPreset;
  /** Glyph mode: the whole word (default) or just the "A". */
  mode?: "A" | "word";
  /** Initial canvas width in pixels; defaults to the logo art plus its margins. */
  width?: number;
  /** Initial canvas height in pixels; defaults to the logo art plus its margins. */
  height?: number;
  /** Draw the wordmark, its bounce and shine (default true); false makes a particle field. */
  letters?: boolean;
  /** Particle cap; defaults to 400 (native field cap 2500). */
  maxParticles?: number;
}

export interface LogoCore {
  readonly canvas: HTMLCanvasElement;
  draw: (t?: number) => void;
  setTheme: (name: string | string[]) => void;
  burst: (x: number, y: number, n?: number) => void;
  /** Unique emitter types of the current theme, in FX order. */
  readonly emitters: string[];
  /** Drop live particles of one emitter type now. */
  removeType: (type: string) => void;
  /** Drop all live particles now. */
  clear: () => void;
  /** Read-only view of live particles (type, field position, layer side), for callers and tests. */
  readonly particles: ReadonlyArray<{ type: string; x: number; y: number; front: boolean }>;
  /** Resize the field in pixels; the glyph stays centred. */
  resize: (fw: number, fh: number) => void;
  /** Switch between the whole word and the single "A" without changing the field size. */
  setMode: (m: "A" | "word") => void;
  readonly mode: "A" | "word";
  readonly glyphWidth: number;
  readonly glyphHeight: number;
  state: LogoState;
  readonly width: number;
  readonly height: number;
  readonly marginX: number;
  readonly marginY: number;
}

export const LOGO: LogoData = {"w":206,"h":51,"rows":[".........................................................................................................................................................................030000000............................","..............................................................................................................000330000.................................................00444444430...........................","...............000000000033.................................................................................036iiiiiii00................................................34bbfrwwwb00..........................","..............00444444444403................................................................................05iiiiiiii53................................................b4b44bwwwww0..........................",".............004fhhhwhhhhhf0................................................................................0i888Aqqqqq0................................................fff44bwwwww...........................","............004brwwhhhhhhhh0................................................................................3AA555qqqqq0................................................rff44wwwwww...........................","............064rr444hhhhhhh0................................................................................0AA555qqqqq0................................................rfwwhwwwwww...........................","............06bwb444hhhhhhh03...............................................................................0AA8iqqqqqq0................................................22hwwwwwww2...........................","...........04bfwr44fhhhhhhhh3............................................................................3033AAqqqqqqqq030000........................00030000............2hwwwwww22...........................","...........0bfwrrhhhhhhhhhhh0.......................................3333033300......00030003...0000000...iiiiAgqqqqqqqgiiiii3.......................0iiiiiii0............0222222200...........................","..........03bwhwwhhhhhhhhhhh33...........3333000000..000000........364444444400...000iiiiiii.000iiiiii3000Aggqqqqqqqqggggggg0.....0iiiiiiiii3......3iiiiiiii00iiiiii0......0000000.......0030000000000........","..........0bbwhhhhhhhhhhhhhhh0..........00444444440036444440....0000444444444400..0iiAAgggq000iiiii8iii000ggqqqqqqqqgggggggg3...033iiiiiiiiii0....0ii8Aggggq3iiiiiiii30...00000000.....03444444444444600......","..........0bwhhhhhhhhhhhhhhhhh3........364bbbbbbbb4004frwwrb...30644bf99999994400.0i8888ggq00iii8Aggggi000gggqqqgggggggggggg0.330ii8Agggggggii30..0iA855ggqgi8ggggggii00.0055555550...0044bbbbbbbbbbbbb0......",".........30bhhhhhhhm22hhhhhhhhh......004bbbbbhhhhwr0bbffhhhh3.004bfrrr9999999994000AA555qqqq5iAi55ggggq000gggggggggggggggggg300iii855Agggggggii00.0AAi55Aqqg8gggggggg8i003555555ii0003444bbbfhhhhhhhhwrrr0....","........00brhhhhhhhm2ohhhhhhhhh......344rrbbbhhhhhh44fffhhhh006bbfrrr999999999ssi33Ag555qqqgiAA555gggggA30ggggggggggggAAAggg33iiAAi558gggggggg8i000AAi55ggqggggqgggggg8i305888qqqge3004brrbbbhhhhhhhhhhrr00...","........3bbhhhhhhhho22hhhhhhhhh0....004rrrfbfhhhhhwrfffwhhhh004brrrr99999999sssse00gggggqqgggggggggggggg088AAgggggggggAAAAAA00iA88855AAAAggggAA8000AAgggggqqgggggggggggg00gg55iqqqq004rrrrbbfhhhhhhhhhhhhh00..","........0ffhhhhhhh2200hhhhhhhhh00..004fwhhwwhhhhhhrrrrhhhhh004br999999zooosseeeee00ggggqqqgggAyyAAgggggA0211zAAggAyycc111111iiAA55AAAAAAyyyAAAAAy00gggggggggggggggggggggA0gg55iqqqq33rrhhhhhhhhhhhhhhhhhhhhh..",".......00wwhhhhhhh22003hhhhhhhhh0003brrhwfrwhhhhhwwwhhhhhhh0bb999999922oooseeeeee00ggggggggAyyyyyyyggAyy00111yyycccccc111113AAAAAAAAyyyyycccyAAAy00AggggggggA111AAAAggggg0ggqqqqqqq00rhhhhhhhm222hhhhhhhhhhh..",".......0bwhhhhhwwho30033hhhhhhhh0000brrffrwwhho22whhhhhhhh0099999999922333eeeeeeqqg0ggggyycccyccyccyyccc00330ccccccccc033000AAAAAyyyy111ccccccccc00AgggggAyyA1111yyyyAAAA00qqqqqqqq33omhhhhhh22222zhhhhhwrff..",".......3bhhhwrfrr2200000hhhhhhhh3000ffffrhhhh22222hhhhhhhhh0999999s2223000eeeeqgggg0ggggccccc11ccccccccc88000ccccccccc303300AyAyycyy11111cccccccc03AAggAAycc111111yyyccyy00ggggggAg00222wwww222222ohhhwfffff..","......00rrrrffwwh2300000hhhhhhwff033frhhhhhhh22332hhhhhhhw00999ssss0000300qqqgggggg3yyccccccy111cccccccccc033ccccccccc0033iiyycccccc12011cccccccccc0yyyccccc030011ccccccc00ggggyyyy0032222223300003wwfffffff..","......0brrrrrrhhh0000000hhrfffffff00hhhhhhh2220003hhhhhww0009sssssss30038iggggggggg3cccccccc1..11ccccccccc000ccccccccc3333yyccccccy1203311ccccccccc0cccccccc000030cccccccc33AAycccc000030003300000bfffffffrw0.",".....03frhhhhhhhw300033bffffffffff00hhhhhhh2230000hhhhh9900rssssssg88888AAggggAAAAA3cccccccc....0ccccccccc003ccccccccc3333cccccccc11303001ccccccccc3cccccccc000030cccccccc33yyccccc000000006444444bffffrwhhh00","....0bfrwhhhhhhwwfbbbbbbffffffffff30hhhhwff3000000hhh999900ssssssqAAyyAAAAAAAAAAz113ccccccc3....3ccccccccc033ccccccccc0333cccccccc333333330cccccccc3cccccccc003308cccccccc33ccccccc00333444bbrrrffffffhhhhhhh0","....0ffhhhhwrrfffffffffffffffhhhhh00hwrfffff000000999999900seeeqyyyyyyyAAAAge111120cccccccc0....3ccccccccd030ccccccxxx3333ccccccdd333333300cccccccc3cccccccc803388cccccdxx33ccccccc0004bbfffrrrrfffwhhhhhhhhh0","....0frhhwrrffffffffffffffffhhhhhh00ffffffffb0000b999999900gAAyyyyccyy1111111210333cccccccc3....3cccccccxu033ccccdxxxx3333cccccddd333333330cccccccd3ccccccccc888ccccccxxxu33ccccccc034bbffrrrwwwwhhhhhhhhwwrw0","...03frhwfffffffffffffhhhhhhhhhhhhh33ffffrwwwbbbbb999999930yyycccccc111111120300000cccccccc3....3ccccccxuu033ccccxxxxx3333ccccddddd3333308cccccxuua3cccccccccccccccccxxuuu33ccccccc00bffffrwwwwwwhhhhhhhwwrrr0","...0bffffffffwhhhhhhhhhhhhhhhhhhhhh00frwwwwwwfbbb99999sss00ccccccccc003333330888333cccccccu3....3cccdxuuua333dxxxxxxxx3333ccddddddcc333308cccccuuaa3ccccccccccccccccxuuuuu33cccccc00rffrhwhhhhm222ohhhhrrrrrr0","...0fffffffffhhhhhhhhhhhhhhhhhhhhwr00fwwwwww99999999sssse00ccccccccc333333008888830cccccxuu3....3cxxxuuuaa333xxxxxxxxx000033ddddddddd0008cccccaaaaa3ccccxxxxxcccccdxuuuuun30ccccc30bbrhhhhhhh222222hhrrrrrrrr0","...0fffrrrwhhhhhhhhhhhrrrhhhhhhrrrrr33ffwwr99999999ssseAA308cccccccc88003388ccccc00cccdxuua3....3uxxuuaavv333uxxxxxxxd88ii00xddddddc8888cccccdaaaaa3ddxxxxxxxxxxxxxuuuull30ccccdd30rrhhhhhhh2223000rrrrrrrrr33","..00frwwhhhhhhhhrrrrrrkkkhhwwwrrrrrrr0kzff999999rfssseAAA000ccddcccccc8888cccccdx33xxxxuaaa3....3uuuaavvvv333aauxxxxxdddxu33xxxddddcccccccccdaaaaaa3xxxxxxxxxxxxxxuuupp773cccccxx00rrhhhhwwh3300000rrrrrrrr00.",".0ffhhhhhhhhhhwmkkkkkkkkkrrrrrrrrrrrr3kkkkrffffrkkeggAAAyy33ddxxxdccccccccccccxxu33auaaaavv3....3vvvvvvvvv333vvvauxxxxxuaa33uuuuxddccccccccxaaaaa333xxxxxxxddxxxxuullj7733ccddxuu33wwhwwrrr00000000rrrrrwhww0.",".0frhhhhhhhhhwwkkkkkkk777rrrrrrrrrrrr03kkkffffffkkgAAAyyyyy3pluxxxxdccccccccduuuu33aaaavvvv3....3vvvvvvvvp333vvvvauxxxuvvv33luaaaudcccccccxaaaaap33lxxxxxxxj7llllll7777733xxxxuua33wrrrrrrrr00000bbrrrrrrwrw0.",".0rwhhhhhhwrrrrk77nnnn777frrrrrrfb44b333kkkkkkkkk0AAAyyyyyy377uluuuuuuccccuuuuula33vvvvvvvp3....3vvvvvvvv7033lvvvvvvvvvvvv337vlaaauuaaaaaaaaaapn733xxxxxxxx777777777777333uuuaaav33rrrrrrrrffb0bbfrrrrrrrrrr0.",".0rwhhhhhwrrrrz77nnnnn330t6666666777703333kkkkkk33yyyyyyycd3777auuuuuuuuuuuuuuaj33paaaaavv73....3ppppppp773337nvvvvvvvvvvp3377paaaaaaaaaaaaavvv7730uxxxxddx77777777nn73337aaaaavv33rrrrrrrrffbbbbrrrrrrrrrrr0.","00rwwwwrrrrrrm77n333333337ntttttt77773iii033033300yyyyyccdx07777lluuuuuuuuuulln733nplplppj73....3ppppppp7733377ppvvvvvvvvp33777lllaaavvvvvpppn77730uxxddddx33nnnnnnnn33377aaaaavv30rrrrrrrrrffrrrrrrrrrrrrrr0.","0frrrrrrrrrrrm7nn3......3n7777777nn038888003333008yyyyccddx3k77n77lllllllllp777n337777777773....3777777777333777nppppppp773377777nlllllllln777733lxxxdxuvvv30nnnnnn333.377plllllp33bffrrrrrrrrrrrrrrrrrrrfbb0.","0frrrrrrrrrfb77nn3......3nnnnnnnnn3088ccci330033iccccccxx77333nn77777777777777nn3377777777n3....3nnnnnnn7n333777777777777n33k7n777jjjjjjjj777n733xxxxxaavvj333333333...377njjjjjj33777ffrrrrrrrrrrrrrrrrf7770.","0bbbbbbbbbb677nnn3......3nnnnnnnn3388ccccc888888ccccccxxu773337nnn7777777777nnn7337nnnnnnn33....3nnnnnnn333.337777777777nn3333nnn777777777nnnn333xxxxavvvvj3...........377777777733777tbffbbbbbbbbbbbbbbt7770.","06666666666677nn3.......3nnnnnnn3388cccccccccccccccccuuuu77...33nnnnnnnnnnnnnnn3333nnnnnnn3.....0nnnnnnn3....03nnnnnnnnnnn3..37nnnnnnnnnnnnnn3333xuavvvvjjj3...........37nnnnnnnn33nn777bb6666666666666677nn0.","077777777777nnnn3.......3nnnnnnn33ddddcccccccccccccxuuuua77....333nnnnnnnnnn3333..333333333.....333333333.....33nnnnnnnn333...333nnnnnnnnnn333333vvvvvjjjjj3...........330nnnnnnn33nnnnn7777777777777777nnnn0.","03nnnnnnnnnnnnn3........3333333333ddxxxxxdcccccccxuuuuuj773......333333333333...................................333333333.......33nnnnnnnn3...33vjjjjjjjjjj3.............0nnnnnnn3337nnnnnnnnnnnnnnnnnnnnn000.",".0nnnnnnnnnnnnn3.................3llxuuxxxxxxxxxuuuuulp7733......................................................................3333333333...3jjjjjjjjjvpv3.............333333333..3nnnnnnnnnnnnnnnnnnnnn0...","..33nnnnnnnnn33..................3njpxxuuuuuuuuuuuuupn77n3....................................................................................0jjjjjjjjjjnn3........................3333nnnnnnnnnnnnnnn0000...","...03333333333...................3777lluuuuuuuuuuuplj77770....................................................................................3ppppppppp7773...........................33333330000000000......",".................................3nn777lllllllllll7777nn33....................................................................................377ppppppp7nn3..................................................",".................................3nnnn7777777777777nnnnn3.....................................................................................3nn7777777nnn3..................................................",".................................33nnnn77777777777nnnn33......................................................................................3nnnnnnnnnnn33..................................................","...................................3nnnnnnnnnnnnnnnnn73.......................................................................................333nnnnnnn333...................................................","...................................3333nnnnnnnnnnn3333..........................................................................................3nnnnnnn3.....................................................","......................................3333333333333.............................................................................................333333333....................................................."],"letters":[".........................................................................................................................................................................777777777............................","..............................................................................................................444444444.................................................77777777777...........................","...............000000000000.................................................................................444444444444................................................777777777777..........................","..............00000000000000................................................................................444444444444................................................777777777777..........................",".............000000000000000................................................................................444444444444................................................77777777777...........................","............0000000000000000................................................................................444444444444................................................77777777777...........................","............0000000000000000................................................................................444444444444................................................77777777777...........................","............00000000000000000...............................................................................444444444444................................................77777777777...........................","...........000000000000000000............................................................................44444444444444444444........................66666666............7777777777...........................","...........000000000000000000.......................................2222222222......33333333...3333333...44444444444444444444.......................666666666............7777777777...........................","..........00000000000000000000...........1111111111..111111........222222222222...3333333333.33333333333444444444444444444444.....55555555555......666666666666666666......7777777.......8888888888888........","..........00000000000000000000..........11111111111111111111....2222222222222222..3333333333333333333333344444444444444444444...55555555555555....666666666666666666666...77777777.....88888888888888888......","..........000000000000000000000........111111111111111111111...222222222222222222.3333333333333333333333344444444444444444444.555555555555555555..6666666666666666666666.7777777777...888888888888888888......",".........0000000000000000000000......111111111111111111111111.22222222222222222222333333333333333333333334444444444444444444455555555555555555555.66666666666666666666666777777777778888888888888888888888....","........00000000000000000000000......1111111111111111111111112222222222222222222223333333333333333333333344444444444444444444555555555555555555555666666666666666666666667777777777788888888888888888888888...","........000000000000000000000000....111111111111111111111111122222222222222222222233333333333333333333333444444444444444444445555555555555555555556666666666666666666666677777777777888888888888888888888888..","........0000000000000000000000000..1111111111111111111111111222222222222222222222233333333333333333333333444444444444444444455555555555555555555556666666666666666666666667777777777888888888888888888888888..",".......00000000000000000000000000011111111111111111111111111222222222222222222222223333333333333333333333444444444444444444555555555555555555555556666666666666666666666667777777777888888888888888888888888..",".......00000000000000000000000000011111111111111111111111112222222222222222222222223333333333333333333333334444444444444555555555555555555555555556666666666666666666666667777777777888888888888888888888888..",".......00000000000000000000000000011111111111111111111111111222222222222222222222222333333333333333333333333444444444444555555555555555555555555555666666666666666666666667777777777888888888888888888888888..","......000000000000000000000000000001111111111111111111111112222222222222222222222222333333333333333333333333444444444444555555555555555555555555555666666666666666666666667777777777788888888888888888888888..","......000000000000000000000000000001111111111111111111111112222222222222222222222222333333333..33333333333334444444444445555555555555555555555555555666666666666666666666667777777777888888888888888888888888.",".....000000000000000000000000000000111111111111111111111112222222222222222222222222233333333....33333333333344444444444455555555555555555555555555556666666666666666666666677777777778888888888888888888888888","....0000000000000000000000000000000111111111111111111111112222222222222222222222222333333333....33333333333344444444444455555555555555555555555555556666666666666666666666677777777778888888888888888888888888","....0000000000000000000000000000000111111111111111111111112222222222222222222222223333333333....33333333333344444444444455555555555555555555555555556666666666666666666666677777777788888888888888888888888888","....0000000000000000000000000000000111111111111111111111112222222222222222222222233333333333....33333333333344444444444455555555555555555555555555556666666666666666666666677777777788888888888888888888888888","...00000000000000000000000000000000011111111111111111111112222222222222222222222233333333333....33333333333344444444444455555555555555555555555555556666666666666666666666677777777788888888888888888888888888","...00000000000000000000000000000000011111111111111111111112222222222222222222222223333333333....33333333333344444444444445555555555555555555555555556666666666666666666666677777777888888888888888888888888888","...00000000000000000000000000000000011111111111111111111112222222222222222222222223333333333....33333333333344444444444444555555555555555555555555556666666666666666666666677777778888888888888888888888888888","...00000000000000000000000000000000001111111111111111111112222222222222222222222223333333333....33333333333344444444444444455555555555555555555555556666666666666666666666777777778888888888888888888888888888","..000000000000000000000000000000000000111111111111111111112222222222222222222222223333333333....3333333333334444444444444445555555555555555555555555666666666666666666666677777777888888888888888888888888888.",".0000000000000000000000000000000000000111111111111111111111222222222222222222222223333333333....3333333333334444444444444445555555555555555555555556666666666666666666666777777777888888888888888888888888888.",".0000000000000000000000000000000000000111111111111111111111122222222222222222222223333333333....3333333333334444444444444445555555555555555555555566666666666666666666666777777777888888888888888888888888888.",".0000000000000000000000000000000000000111111111111111111111122222222222222222222223333333333....3333333333334444444444444445555555555555555555555566666666666666666666666777777777888888888888888888888888888.",".0000000000000000000000000000000000000111111111111111111111122222222222222222222233333333333....3333333333334444444444444445555555555555555555555566666666666666666666667777777777888888888888888888888888888.","00000000000000000000000000000000000000111111111111111111111122222222222222222222233333333333....3333333333334444444444444445555555555555555555555566666666666666666666677777777777888888888888888888888888888.","000000000000000000......00000000000001111111111111111111111122222222222222222222233333333333....3333333333334444444444444445555555555555555555555666666666666666666666.77777777777888888888888888888888888888.","000000000000000000......00000000000111111111111111111111111122222222222222222222233333333333....33333333333344444444444444455555555555555555555566666666666666666666...77777777777888888888888888888888888888.","000000000000000000......00000000001111111111111111111111111122222222222222222222233333333333....33333333333.444444444444444555555555555555555555666666666666...........77777777777888888888888888888888888888.","00000000000000000.......00000000011111111111111111111111111...22222222222222222223333333333.....333333333....44444444444444..5555555555555555556666666666666...........77777777777888888888888888888888888888.","00000000000000000.......00000000011111111111111111111111111....22222222222222222..333333333.....333333333.....4444444444444...555555555555555556666666666666...........77777777777888888888888888888888888888.","0000000000000000........00000000011111111111111111111111111......222222222222...................................444444444.......55555555555...66666666666666.............777777777888888888888888888888888888.",".000000000000000.................11111111111111111111111111......................................................................5555555555...66666666666666.............777777777..88888888888888888888888...","..0000000000000..................1111111111111111111111111....................................................................................66666666666666........................88888888888888888888888...","...00000000000...................1111111111111111111111111....................................................................................66666666666666...........................88888888888888888......",".................................1111111111111111111111111....................................................................................66666666666666..................................................",".................................111111111111111111111111.....................................................................................66666666666666..................................................",".................................11111111111111111111111......................................................................................66666666666666..................................................","...................................11111111111111111111.......................................................................................6666666666666...................................................","...................................1111111111111111111..........................................................................................666666666.....................................................","......................................1111111111111.............................................................................................666666666....................................................."],"roles":[1,1,1,1,3,3,3,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],"swatch":[12,17,23,30],"solo":{"w":38,"h":43,"rows":["...............000000000033...........","..............00444444444403..........",".............004fhhhwhhhhhf0..........","............004brwwhhhhhhhh0..........","............064rr444hhhhhhh0..........","............06bwb444hhhhhhh03.........","...........04bfwr44fhhhhhhhh3.........","...........0bfwrrhhhhhhhhhhh0.........","..........03bwhwwhhhhhhhhhhh33........","..........0bbwhhhhhhhhhhhhhhh0........","..........0bwhhhhhhhhhhhhhhhhh3.......",".........30bhhhhhhhm22hhhhhhhhh.......","........00brhhhhhhhm2ohhhhhhhhh.......","........3bbhhhhhhhho22hhhhhhhhh0......","........0ffhhhhhhh2200hhhhhhhhh00.....",".......00wwhhhhhhh22003hhhhhhhhh00....",".......0bwhhhhhwwho30033hhhhhhhh00....",".......3bhhhwrfrr2200000hhhhhhhh30....","......00rrrrffwwh2300000hhhhhhwff03...","......0brrrrrrhhh0000000hhrfffffff0...",".....03frhhhhhhhw300033bffffffffff0...","....0bfrwhhhhhhwwfbbbbbbffffffffff3...","....0ffhhhhwrrfffffffffffffffhhhhh0...","....0frhhwrrffffffffffffffffhhhhhh0...","...03frhwfffffffffffffhhhhhhhhhhhhh3..","...0bffffffffwhhhhhhhhhhhhhhhhhhhhh0..","...0fffffffffhhhhhhhhhhhhhhhhhhhhwr0..","...0fffrrrwhhhhhhhhhhhrrrhhhhhhrrrrr3.","..00frwwhhhhhhhhrrrrrrkkkhhwwwrrrrrrr0",".0ffhhhhhhhhhhwmkkkkkkkkkrrrrrrrrrrrr3",".0frhhhhhhhhhwwkkkkkkk777rrrrrrrrrrrr0",".0rwhhhhhhwrrrrk77nnnn777frrrrrrfb44b3",".0rwhhhhhwrrrrz77nnnnn330t666666677770","00rwwwwrrrrrrm77n333333337ntttttt77773","0frrrrrrrrrrrm7nn3......3n777777777773","0frrrrrrrrrfb77nn3......3nnnnnnnnnnnn3","0bbbbbbbbbb677nnn3......3nnnnnnnnnnnn3","06666666666677nn3.......3nnnnnnnnnnnn3","077777777777nnnn3.......3nnnnnnnnnnn3.","03nnnnnnnnnnnnn3........333333333333..",".0nnnnnnnnnnnnn3......................","..33nnnnnnnnn33.......................","...03333333333........................"]},"ui":{"outline":3,"hi":4,"primary":17,"extr":23,"second":12},"themes":{"golden":["2c1302","4d4d2c","48332b","2f1506","f9fae5","fffee1","f4f3de","a83f0a","ffe37c","ffc12f","f88113","ffd34f","fed24c","fab435","f2cf4e","ffd046","fcdf65","feb42a","ffe58e","e77625","8e3508","ffb04b","df8d00","bb4c15","8a3100","ff9d3f","f4da5d","ffca3f","f9c533","d07d44","fa961e","f37d20","ffbc31","faa226","fed853","aa5500","ffe065"],"summer":["1e072b","1e5b51","2f3464","26062f","e0faf8","f9fce4","e0efee","c71d5e","f1f691","2ee3c5","faa654","abf5ee","f8e92b","facf38","81e16c","63f4e7","b5e83b","00d7da","f5f8bf","f28a70","9a2667","fbd380","43a9bd","de2c62","353f72","f9c585","a0e43c","3eeee1","50e2a0","c68eab","fcb546","fb9a63","06dfda","fbbf39","e6ec2e","506578","cded46"],"winter":["0e1f49","295a76","234072","14214b","f8feff","fffff9","f3f7f8","345bd1","e3ffff","73dbff","c4c6f6","a8f0ff","eff9ff","e1e6f9","99dffa","8cebff","bceaff","6ad1ff","dfffff","9fa9f9","0050c8","d6e9ff","53aae0","5367dd","00538e","cbdeff","afe4fa","7de4ff","80dbfb","1794ff","d1d2f6","b5bafa","6bd7ff","d8d9f6","e3f8ff","3973a4","cef3ff"],"halloween":["0d091b","244342","212b3f","120c1d","f8f2c4","fff5c0","f3eabd","3e0c7a","e9db5f","ad74ef","f86a13","d67cff","fab524","fb9717","93cc90","c27bff","7cfb56","a455fc","eede75","c95154","060872","ff9539","8717de","521985","2c008a","ff8535","79f161","b673ff","aa8fd0","4c4cb5","fb7d0d","e55f3d","a962fe","fa8606","e4cd34","5b00a1","b0ef52"],"galaxy":["070521","1e414a","1a2946","0d0923","f8feff","fffff9","f3f7f8","121071","e98cff","6581ff","f955a7","9794ff","f989e0","fb76c9","8c70f9","7e91ff","b26cfd","547cff","e98fff","b745a3","000c69","ff7cd9","3859de","2f1a7c","00068a","ff70c9","a36bf9","708dff","737dfa","0047ac","fb62b4","dc4ea8","5e81ff","fb69bb","ea84ec","0024a0","cb78fd"],"christmas":["1b0710","374337","322a34","1e0a13","f8feff","fffff9","f3f7f8","940a2b","d0ea96","ef694d","faac32","ff7166","f6e179","fccd61","8dae56","ff715f","41cf65","f8464b","d4eda8","e08443","7a0026","ffd06e","db0030","a51f34","7d0000","ffc45b","4ac65e","ff6958","d5834b","ba5a5e","fdb944","f19a3f","fb564f","fbc04c","d0e176","a10000","84db70"],"sakura":["37172e","5a5457","533954","3b1830","f8feff","fffff9","f3f7f8","cb3b79","edfefc","f6b4c9","fbbbd5","ffc4e8","faeff2","fbdbe7","c3d8ad","ffc1e0","b6f1a9","faa2cc","ecffff","f59dc3","af3172","ffdffc","e077ad","de4a84","900060","ffd4f6","b1e9a2","ffbad9","e8bfbc","ef83b3","fdc7dc","fcaecd","fdabcf","fbcfde","ecf3df","b13974","cff6c2"],"ocean":["021932","14525d","143959","081b35","f8feff","fffff9","f3f7f8","003598","7affff","1dddfb","4aa0f7","7bf2ff","99feef","85daf1","00e3cf","51edff","31efc4","1fd3fe","75ffff","3083e4","002c90","6bd3ff","00acdf","1f40a4","00548d","44bdff","03e8bf","3fe7ff","1bdee9","006bd6","6ab7f5","4693ef","1dd9ff","78c5f0","83fde5","0074a2","55f8d6"],"autumn":["271006","484a2f","43302e","2b120a","f8f5db","fff8d7","f4edd4","6f260f","ffeaa0","ff9e33","e24623","ffac4f","fde599","f8b170","f2b82d","ffaa49","fbcf3e","fd8e34","ffedb4","c24629","571d0a","fc9c6e","de6412","803217","860000","f5734e","f3c72f","ffa341","f9a62b","926041","ee7540","d54a29","ff9637","f28e51","ffe285","a82400","ffd961"],"neon":["000319","18403f","17283c","06061b","f8feff","fffff9","f3f7f8","1e0a74","e95cff","4ae6ff","f71985","8bffff","f94ef5","fc38c8","9286f8","62feff","b04dfd","00eeff","e85fff","bb258e","00086c","ff46ca","00cce0","37167f","00718e","ff40ab","a359f8","4cfaff","6cccfb","1f45af","fc229d","dc228a","2ff1ff","fb29ad","e951f8","0093a3","ca52ff"],"desert":["29130e","4a4d34","453333","2c1412","f8fae7","fffee3","f3f3e0","9c2b45","fff4cc","ffbb54","f9724d","ffcc6d","fdeebe","ffc396","f3c966","ffc967","fcd97c","feae4f","fff6dc","e26458","82213f","ffb797","e08630","ae394e","8b2800","ff9676","f4d371","ffc260","fbbe53","bf6d7b","fe9469","f06e55","ffb554","fda779","ffebae","ac4d00","ffe394"],"candy":["471938","6d5a63","653e5f","4b1b3a","f8feff","fffff9","f3f7f8","f24894","e7ffd9","f5a7d4","c59ef9","ffb5f1","fbf3aa","eed3c3","b4d4c9","ffb3e9","9ef1cb","fa93d3","e9ffeb","e48fe2","d43d8c","e5cef0","e066b3","ff579f","8e0065","d1bbff","9ae8c6","fface2","e3b5cc","ff93d0","d8b2e2","da99ef","fb9dd7","e3bfd2","e5f5b4","b01d79","bcf6c9"],"jungle":["062312","085c37","184436","0a2514","ebfed6","f4ffd2","e6f6cf","00522e","d0fc7f","3bcb5a","3d9844","76e175","d6f367","a3d259","76d842","55db70","a2e73d","2bc05d","d7ff94","2b894a","004329","86cb6d","139a41","175f37","004300","57b463","92e137","48d56a","4dce4e","008762","6baf4a","3a944a","33c75f","83bc4e","cbf35d","006304","b6f051"],"volcano":["190403","33412e","30292c","1c0807","f9f1bf","fff4bb","f4e9b8","40140f","ffda77","ff661e","f87012","ff703d","ffde65","feb849","f59414","ff7235","fcb022","fe5021","ffdd89","bc5924","2a0a06","ffaf54","db0002","4f1f17","7f0000","ff923f","f5a715","ff6a2d","fb7512","5c483f","fd8f26","dd651e","ff5b24","fb9f31","ffd456","a10000","ffc13d"],"aurora":["080e2e","1f4759","192f55","0c1131","f8feff","fffff9","f3f7f8","0f2486","b3fffc","39f9c8","9862f7","86ffe5","c3ffee","bcc7f1","57f6b1","60ffdf","7bfeb1","32f0c9","b0ffff","7456dc","001d7e","b1b3ff","25c9aa","312e91","006d5e","9f8bff","69f9ab","51ffd7","42f8be","005ac2","aa8bf5","885eec","3af7cd","b3a3f1","b3ffdf","048f71","93ffc9"],"valentine":["370a1a","5d4941","552d3f","3b0b1d","f8feff","fffff9","f3f7f8","7f0536","ffc9f3","ff5779","e20665","ff6091","ffd2e0","f99db3","f37895","ff6389","fc91b1","fd3f71","ffccff","c82461","650030","fa88b1","dc0054","90193f","800016","f2578f","f587a5","ff5d82","f9627c","a2536a","ee5882","d81b63","ff4c76","f37694","ffc3d4","a40024","ffa7c2"],"lunar":["280505","4a422f","43282d","2b0709","f9f7dd","fffbd9","f4f0d6","6f000f","fff1ab","ee5435","f88113","ff5a4d","feeea1","ffc876","eda43c","ff5b46","fbd24d","e72f32","fff5bd","d16026","570008","ffbe73","c4001a","801218","690000","ffa14d","f2c640","fc533f","eb6e30","954b3f","fe9d3e","e77422","ec3f37","feae53","ffe98e","8b0000","ffde6d"],"easter":["382957","576786","504c82","3c2b5a","f8feff","fffff9","f3f7f8","7c63d2","eaffd7","c3b9fa","fcafd1","f0caff","faf2a9","fddab4","a6d8d3","dbc7ff","a8efc8","c2aaff","ebffe8","d99fe3","5158c9","ffdada","ac81df","9070de","64238d","ffc9e5","a0e7c6","d3c0ff","bbc2eb","88a0ff","ffc0c6","eeaadd","c7b2ff","fcc9bb","e7f5b4","8548a3","c3f5c5"],"newyear":["07061c","1f4244","1d2a40","0e0a1e","f8feff","fffff9","f3f7f8","1b2454","fffadb","e1e3e7","d3aa54","fff8ff","fef4cd","f0d9a2","eadba4","f7f4ff","fde08b","d9dbef","fffdec","9d8168","001a4d","edd7a2","c1b4d1","2f2e5f","7c5981","e2c681","f2dc8a","eaeefa","e1e1ce","09568c","e1be73","bb9860","dee1f1","e6c783","fff2bd","9a7b96","ffeaa3"],"forest":["051d18","0e553f","183d3d","0b1e1b","e2fefe","edfffa","ddf6f7","064235","aeffc4","28e0ae","399264","76f8cc","c3fdae","97d693","48d990","53f2c4","69e08a","1ed8b1","afffd8","2c7f60","00342f","75cc9c","0db294","1e4f3e","00594a","49b188","5bdb85","44ecbe","34dea1","007669","60ad76","388b63","25deb5","78be7f","aff9a7","007a5c","89ec9a"],"matrix":["000600","19412c","1b2a2a","060a03","e2fee9","ecffe6","ddf7e2","00320f","b9ffe4","00ff70","0cbf43","78ff8a","ccffd5","9be7a3","4dfa86","49ff84","7afe9c","00fe6c","b9fff8","00953e","002609","79e89c","00d74a","043f17","007900","3fd874","68fa93","38ff7c","17ff72","006440","5fcf69","0dac42","00ff71","7ad87d","baffc7","009d00","96ffb2"],"ice":["052949","1a6576","194b72","0d2b4b","f8feff","fffff9","f3f7f8","1d72d2","f1ffff","c0f8ff","9dcbf6","e4ffff","fdfeff","dbeaf9","c9f1f8","d6ffff","e2f8fd","bbeeff","edffff","7eb5f9","0066c9","c6eeff","a5c8e0","457fde","656c8f","a8e3ff","d8f3f7","cbffff","c2f5fb","00acff","b9d7f7","93c3fa","bdf6ff","c9ddf5","f6ffff","838ea4","edfdff"],"slime":["041801","154f2b","1c372a","0b1a05","f1fecf","faffcc","ecf7c9","00620e","f1ff97","84ff30","3bd044","b2ff50","f2ff88","bced70","acfa2d","9dff4a","cffe3b","79fe32","f2ffa5","2db240","00520c","9bf27d","63d700","206f18","1b7a00","61e66a","c3fb31","90ff42","8eff24","009848","79dc55","3bc343","81ff37","97e25e","ebff78","399d00","dfff5c"],"vaporwave":["170938","364465","2d2a60","1b0a3b","f8feff","fffff9","f3f7f8","3a2393","e2fdea","f597e1","ab71f7","ffa3fe","faeeab","e7c0c3","a6cfee","ffa1f6","7eeffc","fa80de","e2fffd","8a60e3","001c8b","d9b5f1","e04dbb","502e9f","8d006c","bc95ff","7de5f5","ff9aee","e1a8e0","405dd1","c992e2","9e6bee","fd8ae3","d7a4d2","e3f2c3","b00081","adf3ed"],"coral":["051d29","125652","163d4f","0b1f2b","f8feff","fffff9","f3f7f8","006284","daedb1","f19496","f79255","ffa1af","f9df6e","fcc25c","8fc3b4","ff9fa9","42dfcd","f97f8f","ddf0c5","bf8d75","00557d","ffc075","df506f","226f8f","88002b","ffad70","49d5c5","ff99a0","d8a499","009ac0","fba556","df9268","fb8993","fab156","dae38b","ab003b","92e4bc"],"starry":["010419","194140","18293d","07081b","f8feff","fffff9","f3f7f8","041554","e5f3ff","788dff","969fe0","a49bff","edf1ff","cfd3f3","a0b2f9","8d99ff","c5d0fe","687cff","e4f7ff","6c74ba","000a4d","bccfff","4957df","221f5f","00008b","a2bbff","b8c6f8","7f92ff","8498fb","00478d","b1b3e7","858cd0","6d85ff","bec0ea","e4eaff","1f21a2","d3ddff"],"rainy":["071a25","16524e","193a4b","0c1c28","e9faff","f3fefb","e4f3f8","194364","bef0ff","79b4cc","5a82a9","a7c6e8","d1ebed","aac5d3","73c0c7","91c2e0","86d0cf","77a8c9","bbf3ff","45769f","00375d","8dbadf","6383a9","304f6f","27305c","68a1ce","7ac9c9","85bdd9","75b7c5","00779e","7c9cba","567ea5","79b0ce","92acc1","bfe7e7","454e70","9fdcde"],"sunflower":["271604","464f2d","42362c","2b1708","f8fae1","fffede","f3f3da","5f330f","dae78c","eed024","e2970e","ffe448","f8e47d","f4c75a","96c42b","ffe041","79c83d","f8c726","dfeb9e","bb7c25","47280a","f6c562","dfa100","6f3f17","8c4700","f0b147","76c333","ffda36","d3cd1d","7e6942","eaab31","d18c1e","f8cd2b","efb542","d8df6e","ab6900","a1d455"],"chocolate":["180700","32432b","2f2a2a","1b0a04","f8f5e5","fff9e2","f3eedf","311409","f5d3b7","955c31","b1622b","b86a47","f4dcba","e0b287","b37f3b","a86842","d69b4c","8a4c2c","f9d6c9","8a4e2d","1e0600","d9a480","6d2714","3f1e14","3a0000","c68359","c99142","9f623b","9b662f","4a453a","c6804e","a05a2e","8f5430","d09565","efce9e","410000","e3b070"],"tropical":["171004","2f492e","2e302c","1a1308","f8fae1","fffede","f3f3da","128136","dff26d","f2ae23","f84165","ffbe44","f6e149","feae53","9fd026","ffbb3b","78e738","f99d22","e3f482","c27561","007132","ff9c75","de7300","308f3f","870500","ff7179","77e031","ffb433","dab815","00ba6e","fc735e","e16464","fba525","fc8d58","dbe745","a73800","a5eb44"],"gameboy":["0f380f","0f380f","0f380f","0f380f","9bbc0f","9bbc0f","9bbc0f","306230","9bbc0f","8bac0f","306230","9bbc0f","9bbc0f","8bac0f","8bac0f","9bbc0f","9bbc0f","8bac0f","9bbc0f","306230","306230","8bac0f","306230","306230","306230","8bac0f","8bac0f","9bbc0f","8bac0f","306230","8bac0f","306230","8bac0f","8bac0f","9bbc0f","306230","9bbc0f"],"pirate":["0f0902","28432e","262b2c","140d07","f8fae1","fffede","f3f3da","4f230f","cbc2ba","eac147","c35c24","ffd95d","f6de86","ebb35d","7e7f90","ffd553","336cb7","f8c42e","cdc5cd","a1522b","381909","e6a362","dfa100","5f2e18","8c4700","d7804c","3c6bab","ffd14c","cbad5a","6d5840","d37f3a","b4592a","f7c73a","dd9547","cfc098","ab6900","7e8cb3"],"noir":["070707","353535","282828","0b0b0b","fcfcfc","fefefe","f6f6f6","313131","e2e2e2","cecece","848484","ededed","ececec","c7c7c7","adadad","e3e3e3","a8a8a8","cecece","e5e5e5","6f6f6f","212121","bbbbbb","aeaeae","3e3e3e","5c5c5c","a0a0a0","a3a3a3","dddddd","c3c3c3","585858","9e9e9e","7c7c7c","d2d2d2","aeaeae","dbdbdb","7b7b7b","bfbfbf"],"rainbow":["170829","314452","2c2b4f","1a0c2b","f8feff","fffff9","f3f7f8","a220d0","d4ec68","548eee","f88113","8b9cff","f7e02f","fcbe1b","4cbb8b","6e99ff","3cda59","437dfc","d9f07e","ef6c75","7e18c8","ffb73e","1e56de","b631dd","00068a","ff9f38","2ed160","5f93ff","5b9bcd","bb71ff","fb9b0f","f9794d","4b85fc","fca810","d2e23f","0022a1","87e257"],"tokyo":["060616","1f413d","1d2a3a","0c0a19","f8feff","fffff9","f3f7f8","171564","ceeaff","f26bb7","ad43f6","ff71d0","f7dff6","e5aaf3","94b2dd","ff70c7","3dd7fd","fa47ac","cceeff","803ece","000f5c","d598ff","dd008b","2f1f6f","840041","bf6fff","48cdf2","ff69c0","db82bd","0a499e","c86ef4","9a42e4","fb55b2","d487f2","d5e0f8","a80055","89dfff"],"egypt":["0e0c00","26452b","252d2a","130f03","f8fae1","fffede","f3f3da","7e5219","fff0af","676fcb","e2a844","897bed","feeda9","f5d387","c9a77a","7079e5","fbd24d","395dd6","fff4c3","c79443","644615","f6d38b","0038b8","8f5f22","00006f","f0c270","ecc650","6173e1","8a7db0","9d8a4f","ebb95f","d89f44","4665d7","efc26e","ffe994","00067d","ffde6f"],"abyss":["000712","154239","172a36","030a15","f8feff","fffff9","f3f7f8","001344","8dffff","00e4fd","2472f8","76f9ff","abfff2","91caf3","00eed7","47f4ff","2efed1","00d9ff","89ffff","1058c2","00023d","6db9ff","00b2df","121d4e","00598d","3195ff","00f7cc","30edff","00e6ee","00437b","6493f6","2267dd","00dfff","7aa9f1","93ffeb","007aa3","62ffe0"],"sunrise":["28192c","465456","403a53","2c1a2e","f8feff","fffff9","f3f7f8","5c4394","ffeeec","ffa88f","c497e1","ffb9aa","ffeedb","e9cedd","f1b895","ffb6a2","fbc8a2","fd9b8d","fff1fd","a483d4","34398c","decafa","df726e","6f4f9f","8c002a","cfb5fc","f3c29a","ffb09b","f9ad8c","687cd1","d4ade0","b98fdb","ffa290","dcbadb","ffe7ce","ad353a","ffd7b7"],"fire":["180302","32402d","2f282b","1b0606","f8fedf","ffffdc","f3f6d8","7e1206","fff5aa","ff771b","f8810e","ff823c","fef3a9","ffcb7a","f4af1c","ff8133","fcd230","fc601c","fff7bb","d76621","650600","ffc074","db2600","8f210f","800000","ffa34c","f4c71f","ff7a2c","fb8910","a55639","fe9f3f","ea761b","ff6a21","ffb155","ffed8e","a20000","ffe05e"],"storm":["00081e","144347","142b43","060b21","f8feff","fffff9","f3f7f8","002484","ebffff","54abff","8761f6","87bcff","fcfdff","d8c4fa","94cdfa","69b8ff","c4e8ff","349cff","e9ffff","6054dc","001d7c","bfb0ff","0076df","202f90","00278c","9988ff","b5dff9","58b1ff","67b4fd","0059c0","ac88f8","785cea","3aa4ff","c1a0f7","edfaff","0043a2","d7f2ff"],"stone":["130f0e","2a4835","293033","171212","e9ece5","f3efe2","e5e4de","3f3934","b1beb1","869387","ab7254","b0a6a3","c4beab","bea28d","709263","9da39d","799a5c","878a8b","b2c2c4","8c6855","252d2e","bd9f92","72676f","4e443d","33162a","b68d7a","6e9558","959d97","7e9279","4e6d68","b4866a","9d6f56","8a908d","b79075","afb797","4d333b","8fa876"],"blackhole":["000100","183c2b","192528","020202","f7efd8","fff3d5","f2e8d2","100025","ffc38c","a959e6","c240f6","cb66ff","ffcc85","f0a0b0","df746f","b667ff","fb8c2c","8e4cfb","ffc59d","8337b2","000029","e990e3","691bdf","1d102e","00008a","d46cff","f18335","ab62ff","be61c0","0a3558","da6ada","a63ed6","9655fb","e580c5","ffbe71","3c00a1","ffa24c"],"strawberry":["28080f","4a4435","442a33","2b0a12","f8feff","fffff9","f3f7f8","9c0326","daf5ce","f4694d","fa7183","ff6f65","f7efd8","fec3bc","a6b245","ff6f60","79d84f","fa454c","dcf9e0","e45c6d","820021","ffb7c2","dc0032","af1c2e","7e0000","ff96a9","7dcc44","ff6859","e08246","c45b58","ff9399","f2697a","fd534f","fea7a4","dbecb5","a20002","a4e47c"],"lemonade":["282105","445c2d","42422d","2b2309","f8feff","fffff9","f3f7f8","db9714","defff1","f3eb61","fb92b7","fffe77","f9fad0","fed5c5","a7e89f","fffc71","88efc7","f9e252","deffff","fc9f92","be8911","ffccdb","e0ba2b","eda521","8f6000","ffb1d5","86eabb","fff669","dde96d","ffd45a","fdacbc","fe9ca7","fbe95a","fcbdbf","e0face","ae8200","acf7d1"],"rosegold":["271414","464d39","423437","2b1516","f8feff","fffff9","f3f7f8","7e4245","ffedf9","eaac99","d38184","ffbeb3","ffede5","f0c7c2","e4b9a7","ffbbab","f3c8b9","e6a194","fff1ff","be767b","64373f","ebbdc5","ca7975","8f4f4f","7b1830","e1a1ac","eac1ae","f8b6a5","e5b098","9b7c7b","e09c9b","cc7d81","eaa99a","e6ada7","fde6dc","9b4040","f9d7cc"],"emerald":["001306","0b4a30","15322e","02150a","f8fae1","fffede","f3f3da","6e520d","d8f2c1","4ec36a","0f8444","7bd984","b0eec2","78c796","bdc84e","60d37f","f9d24d","25b96b","daf5d2","517e40","55460a","54bc92","009350","7f5f17","003d0e","25a16e","e9cc44","4fcc78","74c45c","8c8946","429e63","3e8343","37bf6f","5bae76","cceaa7","005d1c","eede75"],"holo":["17132e","314b59","2c3255","1b1431","f8feff","fffff9","f3f7f8","6982d2","e2ffff","f4c4e9","c4a8f7","ffd4ff","fafcef","e8dbef","b7e6dc","ffd0fe","a6fee0","f9b3e9","ddffff","aaa6fa","3175c9","ded7ff","e188c8","7e8fde","932179","ccc4ff","a1f6d9","ffcaf9","e4cee2","69beff","d5bcf3","baa9fa","fcbbee","dec8f0","e5ffed","b44b8e","c2ffea"],"glitch":["000100","183c2b","192528","020202","f8feff","fffff9","f3f7f8","4907a9","ffcdff","6de5fd","f93cdd","9cffff","ecf4fc","f3c2f0","d482de","7bfcff","fc39da","32edff","ffd0ff","c639d9","0006a1","fcabff","00cae0","6018b5","006f8f","ff79fd","ee45d5","6af8ff","98ccef","5653e8","fa7ce4","e23dde","4defff","f89ae6","f6cdf5","0091a4","ff7fe8"],"blueprint":["02235f","285f8f","1e448b","0d2562","f8feff","fffff9","f3f7f8","0057c2","f0ffff","f5ffff","a7c8f7","fffcff","fcfdff","e0e9fa","cdeafa","fbffff","cde6ff","f9feff","ecffff","7fa9f4","004cba","cbecff","e3d7e0","2463ce","9c788f","b1dfff","c6e4fa","f7ffff","e8fbfb","008fff","c0d5f7","97bbf8","f9ffff","cddcf5","effaff","bb9ba4","def0ff"],"arcade":["000100","183c2b","192528","020202","f8feff","fffff9","f3f7f8","0314a1","e2c9ab","f45759","f88113","ff616a","f9db3f","fcbe1b","9a76bd","ff6364","468cf9","fb3e45","e5cdbd","ca5f65","001299","ffb73e","db0024","341fad","7e0000","ff9f38","5083ec","ff5b5a","df6271","0051e0","fb9b0f","e57146","fd4b4d","fca810","e1c67f","a10000","9ca2d4"],"corporate":["02122d","154a57","133153","06142f","f8feff","fffff9","f3f7f8","002465","e3f8ff","5699ff","28c6b8","8ea9ff","f9fbfe","c3eae3","7eb1f7","6ea6ff","a6c8fe","458cff","e2fbff","2994a9","001b5d","93ecef","2266de","1e2e70","00188b","52e0dd","96bff7","5fa0ff","659ef9","00569f","78d5c8","35afb3","4d93ff","9bddd1","e6f0ff","0033a1","c2daff"],"loft":["280d03","49472d","432d2c","2b0f07","f8f9f0","fffded","f3f2ea","6f2716","d5f8ea","f5a06a","e35635","ffae81","f7eecf","f8ba96","9fc696","ffac79","6ddfb7","fb8d60","d7fbfd","c25138","561d12","fca88e","df6241","7f331e","880000","f48065","6fd6ac","ffa573","deac72","916048","f08059","d65536","fd9766","f49771","d7eeca","a91e0d","9de9c5"],"nightshift":["02091e","184346","172c43","090c20","f8feff","fffff9","f3f7f8","4b3384","fff6df","ffc24a","f98226","ffd464","fdf2d4","ffca97","f1cb70","ffcf5a","fcd88c","fdb642","fff9f1","cc6e5f","1f2a7c","ffbf8c","df8e1c","5e3f8f","8b3200","ffa35e","f5d280","ffc954","fac44e","566bc0","ff9f54","e67a49","ffbc47","ffb06f","ffeec3","ab5600","ffe3a5"],"cowork":["211206","3e4b2f","3a322e","24140b","f8f9f0","fffded","f3f2ea","5f3b23","fff6f4","dcaf72","86c053","ffc08b","fef4e3","d5e1b1","dbc18e","f1bd84","ecd4aa","d6a26b","fff9ff","849a50","46301f","bfe4ad","ba7b4d","6f472c","6c220b","9cd784","e3cd9e","e9b77d","d9b475","7a7157","a7cd78","89af54","daa970","bbd48e","fceed6","8b4419","f5e0bf"],"command":["000e1b","114743","142f40","05101e","f8feff","fffff9","f3f7f8","003465","d0ffff","43f0ff","f99136","8affff","e4fcfe","f9d5b6","6becf9","63ffff","97f4ff","2fe8ff","cbffff","b8785b","00295e","ffcba5","16c2df","1d3f70","00678e","ffb06e","86eff8","52fbff","4feffb","00679f","fdac69","da874d","39efff","fcbb86","d4fcff","0089a3","b0faff"],"servers":["010d0f","194636","1b2e33","081012","f8feff","fffff9","f3f7f8","2d3f4a","f4ffff","bcd0d3","38f674","e7e4ef","fdfdfd","c8fbcc","c5d9dd","d1dee5","dce8ee","b5c4cf","f1ffff","4abc76","003243","a3ffc9","a09dad","3d4b54","5e4561","66ffa5","d1e2e4","c9d8df","bed2d1","2a7380","85f997","49db77","bbcbd3","a4f9aa","f4fbfb","7a6674","e8f2f8"],"circuit":["00200d","005833","0a4031","012210","f8feff","fffff9","f3f7f8","005225","fffdda","ffd34b","3ed062","ffe765","fef6cc","c5e8a7","f1d76f","ffe35d","fce38b","fdc943","fffeea","2dac5b","004421","9eefab","e0a11b","17602e","8d4700","64e68c","f4dd7f","ffdd56","f9d44e","008859","7edb7f","37c060","ffd049","9ee08d","fff3bc","ad6900","ffeca3"],"robots":["0d151b","224d42","22343f","13171d","f8feff","fffff9","f3f7f8","2e4354","ffeabf","ff9924","96a0b1","ffa842","ffedc2","d7d1be","f2ae36","ffa739","fcbf4d","fd8b20","ffeed1","76889d","00374e","c4cdd3","dc6200","3f4f5f","850000","a6bbce","f5b83d","ffa132","f99f20","28788c","b2b3b5","8896a8","ff9427","c2bfb7","ffe4a6","a62200","ffd074"],"diorama":["25204e","435c7c","3c4278","2a2151","f8feff","fffff9","f3f7f8","5a52b2","fff2fb","cebbf8","98cff7","f9cdff","fff3eb","dde6f0","e3bec4","e3caff","fcc9b2","c5b1ff","fff5ff","8baced","2648a9","c6ecff","ac8ae0","6f5ebe","642e8d","a6e5ff","f2c3b0","d9c4ff","d4bbe4","608cf1","b7d8f3","97c0f4","cbb7ff","c9ddef","ffebe0","8551a3","ffd9c8"],"retro90s":["000100","183c2b","192528","020202","f8feff","fffff9","f3f7f8","001584","f7ffff","cbd5d0","f93d45","f5e8eb","fdfdfd","ffc0b8","d3dddb","e0e4e5","e8ebed","c5c9cc","f4feff","bf376c","00127c","ffa7a7","aea2ab","201f90","6a495e","ff7475","dde5e3","d7dede","cbd6cf","004cc1","ff786e","e03d5b","cad0d1","ff978b","f8fbfa","876a72","f0f4f7"],"kanban":["271806","45522f","41382e","2a1a0b","f8feff","fffff9","f3f7f8","bc6226","ffdff7","ffdc64","5cb8f6","fff47a","fff5df","cee1e7","f3a39b","fff074","fa8ec0","fbdc55","ffe3ff","a8a5b9","a15622","aae1ff","e0b92d","ce6f30","8f5e00","71d2ff","f58db4","ffeb6b","facc71","e19f5f","93c8f2","8eb1d9","ffe15b","aed0e9","ffddd8","ae8000","ffaecf"],"skycampus":["00234e","1e5e7c","184478","0a2551","f8feff","fffff9","f3f7f8","0062c2","e9ffff","6edaff","f9c846","a3efff","fafdff","ffe8bd","96dff9","88ebff","bcebfe","65d0ff","e5ffff","ccab8b","0056b9","ffebb0","4eaadf","326ece","00528d","ffdf7e","aee5f8","79e5ff","7bdbfa","009bff","ffd578","e7bc6e","67d8ff","ffdb93","ecfbff","3472a3","d1f5ff"],"hq":["080c23","1d464c","1b2d48","0d0f25","f8feff","fffff9","f3f7f8","253e8a","fcfeff","f0e7ba","ebb73c","fffad3","fefefe","fce2b9","ece9c9","fff7ce","fcf3dd","eddeb5","fafeff","bb9371","003482","fee2ac","d4b694","3e4a95","8a5a4b","f9d176","f2eed2","fef1c7","ede7b9","0574c6","f5c86f","d7a75a","f1e4ba","f7d28d","fffef6","a87c5c","fffbeb"],"library":["0d180d","205034","223832","121a10","f8feff","fffff9","f3f7f8","3e6242","f0ffff","bbdeb0","e19859","e7f3cb","f5fdef","f2d9b8","c4e1be","d2efc3","d9ecd1","b7d4ab","edffff","b2905f","19543c","f6d0b1","a0ad8b","4f6f4c","5f5543","efb789","d0e6c6","c6e8bc","bbdeb0","429979","ebb17d","cd965d","b9dbb1","efc093","effce8","7a7554","e6f5df"],"lounge":["001513","104c39","173436","061715","f8feff","fffff9","f3f7f8","10625d","d7ffff","6bd4c1","ebbf4b","9de8db","ebfdf7","f2e5bb","82dacc","82e3d5","a1e7dd","66c9bd","d8ffff","b0a864","005457","f7e6af","54a39c","2d6f68","1d4c51","f7d780","95e0d3","75dece","6ed5c0","009996","f1cd78","d0b659","6bd0c1","f1d793","dafbf3","396c64","bbf2ea"]}};

const ALPH = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const THEMES = Object.keys(LOGO.themes);

// Particle presets per theme. type: see drawParticle(). rate = particles per second.
export const FX: Record<string, FxPreset> = {"golden":{"burst":["ffe066","ffb424","fff6c8"],"emit":[{"type":"ember","rate":24,"colors":["fff3a0","ffc93a","ff8a1e"]},{"type":"sparkle","rate":5,"colors":["ffe066","ffffff"]},{"type":"glint","rate":2.5,"colors":["fffbe6"]}]},"summer":{"burst":["3ff0ff","ffe066","ff5f8f"],"emit":[{"type":"bubble","rate":5,"colors":["9ff4ff","dffcff"]},{"type":"sparkle","rate":3,"colors":["ffe066","ffffff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"winter":{"burst":["ffffff","bfeaff","7fd0ff"],"emit":[{"type":"snow","rate":22,"colors":["ffffff","e6f6ff","bfe4ff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"halloween":{"burst":["b04cff","7dff5a","ffb020"],"emit":[{"type":"bat","rate":0.9,"colors":["7a52a8"]},{"type":"ember","rate":8,"colors":["d8a0ff","a64dff","7dff5a"]},{"type":"star","rate":6,"colors":["fff1a8","c58bff"]}]},"galaxy":{"burst":["ffffff","ff8be0","7ff0ff"],"emit":[{"type":"star","rate":10,"colors":["ffffff","9ff0ff","ffd1f4","fff1a8"]},{"type":"sparkle","rate":3,"colors":["9ff0ff","ff8be0"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"christmas":{"burst":["ffe066","ff3b47","3fd166"],"emit":[{"type":"snow","rate":14,"colors":["ffffff","eef7ff"]},{"type":"sparkle","rate":3,"colors":["ffe066","fff6c8"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"sakura":{"burst":["ffb7d5","ffffff","ffd0e4"],"emit":[{"type":"petal","rate":9,"colors":["ffb7d5","ffd0e4","ff8fbf"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"ocean":{"burst":["bff6ff","36f0c4","ffffff"],"emit":[{"type":"bubble","rate":9,"colors":["9ff4ff","dffcff","6fe0ff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"autumn":{"burst":["ff8c2e","ffcf3a","e8392a"],"emit":[{"type":"leaf","rate":7,"colors":["e8392a","ff7418","ffb020","c8641e"]},{"type":"glint","rate":2.5,"colors":["fff6dc"]}]},"neon":{"burst":["00f4ff","ff2bd6","fff23a"],"emit":[{"type":"spark","rate":10,"colors":["00f4ff","ff2bd6","b44dff","fff23a"]},{"type":"sparkle","rate":3,"colors":["00f4ff","ff4df2"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"desert":{"burst":["ffcf3a","ff7b54","fff0c2"],"emit":[{"type":"dust","rate":10,"colors":["ffe2b0","f5c98a","ffd9a8"]},{"type":"sparkle","rate":2.5,"colors":["ffe066","ffffff"]},{"type":"glint","rate":2.5,"colors":["fffbe8"]}]},"candy":{"burst":["ff5fa8","9ff2cc","c8a6ff","fff3a8"],"emit":[{"type":"confetti","rate":12,"colors":["ff5fa8","7dd8ff","9ff2cc","fff3a8","c8a6ff"]},{"type":"sparkle","rate":2.5,"colors":["ffffff","ff8fd0"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"jungle":{"burst":["a6e83a","fff36a","2fbf5a"],"emit":[{"type":"firefly","rate":3,"colors":["f4ff6a","c8ff3a"]},{"type":"leaf","rate":5,"colors":["2fbf5a","6fd83a","1f8a3a","a6e83a"]},{"type":"glint","rate":2.5,"colors":["f2ffd6"]}]},"volcano":{"burst":["ffe066","ff7a1a","ff3a1a"],"emit":[{"type":"ember","rate":32,"colors":["ffe066","ff8a1e","ff3a1a"]},{"type":"snow","rate":6,"colors":["5a5050","7a6e6a","3e3636"]},{"type":"glint","rate":2,"colors":["fff2c0"]}]},"aurora":{"burst":["3ff0c8","9b6bff","ffffff"],"emit":[{"type":"aurora","rate":18,"colors":["3ff0c8","7dffb0","9b6bff","5ad8ff"]},{"type":"star","rate":5,"colors":["ffffff","c8fff0"]},{"type":"snow","rate":5,"colors":["ffffff","e0fff6"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"valentine":{"burst":["ff3d6e","ffd6e2","ffffff"],"emit":[{"type":"heart","rate":3.5,"colors":["ff3d6e","ff8fb0","e8236a"]},{"type":"sparkle","rate":3,"colors":["ffd6e2","ffffff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"lunar":{"burst":["ffd24a","e8232f","fff0a8"],"emit":[{"type":"coin","rate":4,"colors":["ffd24a","ffb020"]},{"type":"rocket","rate":0.7,"colors":["ffd24a","ff3a2a","fff0a8"]},{"type":"glint","rate":2.5,"colors":["fff8dc"]}]},"easter":{"burst":["c9a8ff","a8f0c8","fff3a8","ffb8d9"],"emit":[{"type":"egg","rate":2.5,"colors":["c9a8ff","a8f0c8","fff3a8","ffb8d9","9fdcff"]},{"type":"petal","rate":5,"colors":["ffffff","ffe0ef","fff6c8"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"newyear":{"burst":["ffe08a","ffffff","dcdcf0"],"emit":[{"type":"rocket","rate":1.3,"colors":["ffe08a","ff6fae","7fd8ff","ffffff","b58bff"]},{"type":"confetti","rate":7,"colors":["ffe08a","dcdcf0","d8b45a","ffffff"]},{"type":"star","rate":4,"colors":["ffffff","fff6d0"]}]},"forest":{"burst":["2fd8b0","c8ffb0","ffffff"],"emit":[{"type":"firefly","rate":4,"colors":["9fffe8","f4ff8a"]},{"type":"fairy","rate":10,"colors":["c8ffb0","9fffe8","ffffff"]},{"type":"glint","rate":2.5,"colors":["eaffff"]}]},"matrix":{"burst":["00ff66","d0ffd8","ffffff"],"emit":[{"type":"code","rate":14,"colors":["00ff66","00b84a","006a28"]},{"type":"glint","rate":2.5,"colors":["eaffea"]}]},"ice":{"burst":["ffffff","bfefff","6fb8ff"],"emit":[{"type":"shard","rate":6,"colors":["e6f8ff","9fd4ff","ffffff"]},{"type":"snow","rate":8,"colors":["ffffff","dff4ff"]},{"type":"glint","rate":5,"colors":["ffffff"]}]},"slime":{"burst":["7dff2a","d4ff3a","ffffff"],"emit":[{"type":"drip","rate":4,"colors":["7dff2a","3ad84a","d4ff3a"]},{"type":"bubble","rate":5,"colors":["b8ff6a","e8ffa8"]},{"type":"glint","rate":2.5,"colors":["f8ffd0"]}]},"vaporwave":{"burst":["ff7ad9","7af0ff","fff0a8"],"emit":[{"type":"star","rate":7,"colors":["ff7ad9","7af0ff","ffffff"]},{"type":"firefly","rate":2.5,"colors":["ff9ae6","9af6ff"]},{"type":"sparkle","rate":3,"colors":["7af0ff","ff7ad9"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"coral":{"burst":["ff7a8a","3fe0d0","ffe066"],"emit":[{"type":"fish","rate":1.6,"colors":["ffb020","ff7a8a","3fe0d0","ffe066"]},{"type":"bubble","rate":6,"colors":["9ff4ff","dffcff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"starry":{"burst":["ffffff","c8d0ff","fff1a8"],"emit":[{"type":"meteor","rate":0.8,"colors":["ffffff","c8d0ff","6a7aff"]},{"type":"star","rate":12,"colors":["ffffff","e0e6ff","fff1a8"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"rainy":{"burst":["d8eef0","8ad0d0","ffffff"],"emit":[{"type":"rain","rate":40,"colors":["a8d8f0","d8eef0","7ab0d8"]},{"type":"glint","rate":2,"colors":["f0fbff"]}]},"sunflower":{"burst":["ffc81e","fff3a0","7ac83a"],"emit":[{"type":"bee","rate":0.7,"colors":["ffd21e"]},{"type":"fairy","rate":8,"colors":["fff3a0","ffe066","ffffff"]},{"type":"glint","rate":2.5,"colors":["fffbe0"]}]},"chocolate":{"burst":["f6e2c0","ff8fd0","7dd8ff"],"emit":[{"type":"confetti","rate":10,"colors":["ff8fd0","7dd8ff","fff3a8","9ff2cc","ffffff"]},{"type":"chip","rate":3,"colors":["b0703a","c88a4a"]},{"type":"glint","rate":2.5,"colors":["fff6e6"]}]},"tropical":{"burst":["ff9a1e","7ae83a","ff4a6a","ffe24a"],"emit":[{"type":"slice","rate":2.5,"colors":["ff4a6a","ff9a1e","ffe24a"]},{"type":"sparkle","rate":3,"colors":["ffe24a","ffffff"]},{"type":"glint","rate":2.5,"colors":["fffbe0"]}]},"gameboy":{"burst":["9bbc0f","8bac0f","306230"],"emit":[{"type":"star","rate":8,"colors":["9bbc0f","8bac0f"]},{"type":"sparkle","rate":3,"colors":["9bbc0f","8bac0f"]},{"type":"glint","rate":2.5,"colors":["9bbc0f"]}]},"pirate":{"burst":["ffc81e","ff3a5a","3ad8ff"],"emit":[{"type":"coin","rate":4,"colors":["ffd24a","ffb020"]},{"type":"gem","rate":1.8,"colors":["ff3a5a","3ad8ff","5aff8a","c84aff"]},{"type":"glint","rate":2.5,"colors":["fffbe0"]}]},"noir":{"burst":["ffffff","c8c8c8","8a8a8a"],"emit":[{"type":"grain","rate":30,"colors":["d0d0d0","8a8a8a","ffffff"]},{"type":"scratch","rate":1.2,"colors":["bdbdbd","e8e8e8"]},{"type":"glint","rate":2,"colors":["ffffff"]}]},"rainbow":{"burst":["ff3a3a","ffa21e","ffe02a","3adc5a","4a7aff","b02ad8"],"emit":[{"type":"heart","rate":2,"colors":["ff3a3a","ffa21e","ffe02a","3adc5a","4a7aff","b02ad8"]},{"type":"sparkle","rate":6,"colors":["ff3a3a","ffa21e","ffe02a","3adc5a","4a7aff","b02ad8"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"tokyo":{"burst":["ff3da8","3ad8ff","ffffff"],"emit":[{"type":"rain","rate":30,"colors":["ff3da8","3ad8ff","b44dff"]},{"type":"sparkle","rate":3,"colors":["ff3da8","3ad8ff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"egypt":{"burst":["ffd24a","2a5ad8","fff0b0"],"emit":[{"type":"dust","rate":14,"colors":["f0d08a","e8c070","ffe2a8"]},{"type":"sparkle","rate":4,"colors":["ffd24a","fff0b0"]},{"type":"glint","rate":3,"colors":["fffbe0"]}]},"abyss":{"burst":["2ad8ff","3affd0","ffffff"],"emit":[{"type":"jelly","rate":0.8,"colors":["6af0ff","c08aff","3affd0"]},{"type":"firefly","rate":5,"colors":["3affd0","6af0ff"]},{"type":"bubble","rate":3,"colors":["4ab8e8","8ad8f8"]}]},"sunrise":{"burst":["ff9a8a","fff0e0","c8a0e8"],"emit":[{"type":"mist","rate":4,"colors":["fff0e0","f6d8e0","ffe6d0"]},{"type":"bird","rate":1,"colors":["d8b0d0"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"fire":{"burst":["ffffff","ffd22a","ff5a1a"],"emit":[{"type":"flame","rate":70,"colors":["fff6b0","ffd22a","ff8a1a","e8320a"]},{"type":"ember","rate":14,"colors":["ffe066","ff8a1e","ff3a1a"]}]},"storm":{"burst":["ffffff","3a9aff","c8e8ff"],"emit":[{"type":"lightning","rate":0.6,"colors":["ffffff","c8e8ff","8a6aff"]},{"type":"spark","rate":6,"colors":["3a9aff","c8e8ff","8a6aff"]},{"type":"rain","rate":12,"colors":["8ab8e8","a8c8f0","6a8ac8"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"stone":{"burst":["c8c0b0","8a8a8a","7a9a5a"],"emit":[{"type":"pebble","rate":2.5,"colors":["8a8a8a","a89a8a","6a6460"]},{"type":"snow","rate":8,"colors":["8a8078","a89a8a","6a6460"]},{"type":"glint","rate":2,"colors":["f0ece4"]}]},"blackhole":{"burst":["ff8a2a","c84aff","ffd08a"],"emit":[{"type":"spiral","rate":26,"colors":["ff8a2a","ffd08a","c84aff","8a4aff","ffffff"]},{"type":"star","rate":4,"colors":["ffffff","c8b0ff"]},{"type":"glint","rate":2.5,"colors":["fff0d8"]}]},"strawberry":{"burst":["ff3a4a","fff0e0","7ad84a"],"emit":[{"type":"berry","rate":2.5,"colors":["ff3a4a","e8233a"]},{"type":"heart","rate":1.5,"colors":["ff7a8a","ffb0c0"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"lemonade":{"burst":["ffe24a","8af0c8","ff9ac0"],"emit":[{"type":"fizz","rate":18,"colors":["fffbd0","ffffff","fff0a0"]},{"type":"slice","rate":1.5,"colors":["ffe24a"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"rosegold":{"burst":["f6c8b8","ffffff","e8a090"],"emit":[{"type":"fairy","rate":14,"colors":["f6c8b8","fff0e8","e8a090"]},{"type":"sparkle","rate":6,"colors":["f6c8b8","ffffff"]},{"type":"glint","rate":4,"colors":["ffffff"]}]},"emerald":{"burst":["1ab86a","ffd24a","a8f0c8"],"emit":[{"type":"gem","rate":2,"colors":["1ab86a","3ad88a","0a8a4a"]},{"type":"sparkle","rate":4,"colors":["ffd24a","fff0b0"]},{"type":"glint","rate":3,"colors":["fffbe0"]}]},"holo":{"burst":["ffb0e8","a8ffe0","c8b0ff","fff0a8"],"emit":[{"type":"prism","rate":8,"colors":["ffffff"]},{"type":"star","rate":5,"colors":["ffd0f0","d0fff0","e0d0ff"]},{"type":"glint","rate":4,"colors":["ffffff"]}]},"glitch":{"glitch":true,"burst":["22f2ff","ff2ad8","ffffff"],"emit":[{"type":"streak","rate":34,"colors":["22f2ff","ff2ad8","ffffff","7a2aff"]},{"type":"block","rate":14,"colors":["22f2ff","ff2ad8","e8fdff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"blueprint":{"burst":["ffffff","cfe6ff","8ec0ff"],"emit":[{"type":"cross","rate":5,"colors":["ffffff","cfe6ff"]},{"type":"star","rate":4,"colors":["cfe6ff","ffffff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"arcade":{"burst":["ffe02a","ff3a3a","3a8aff"],"emit":[{"type":"coin","rate":3,"colors":["ffe02a","ffb020"]},{"type":"scanline","rate":0.25,"colors":["5a5a8a"]},{"type":"sparkle","rate":4,"colors":["ff3a3a","3a8aff","ffe02a"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"corporate":{"burst":["ffffff","2ad0c0","4a8aff"],"emit":[{"type":"ping","rate":1.6,"colors":["2ad0c0","4a8aff","3a6ad8"]},{"type":"sparkle","rate":3,"colors":["a8c8ff","ffffff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"loft":{"burst":["ff8a5a","6fe0b8","fff0d0"],"emit":[{"type":"note","rate":1.1,"colors":["ffe04a","6fe0b8","ff9a7a","c8783a"]},{"type":"steam","rate":3,"colors":["f0e4d8","fffaf0"]},{"type":"glint","rate":2.5,"colors":["fffaf0"]}]},"nightshift":{"burst":["ffb43a","fff4d8","8a7aff"],"emit":[{"type":"led","rate":5,"colors":["ffb43a","ffd88a","6a8aff"]},{"type":"steam","rate":2.5,"colors":["c8c8e8","e8e8ff"]},{"type":"star","rate":3,"colors":["fff4d8","ffd88a"]},{"type":"glint","rate":2.5,"colors":["fff4d8"]}]},"cowork":{"burst":["d8a066","8ac85a","fff6e8"],"emit":[{"type":"steam","rate":4,"colors":["f6ece0","ffffff"]},{"type":"leaf","rate":2.5,"colors":["8ac85a","6aa84a","b8e07a"]},{"type":"glint","rate":2.5,"colors":["fffaf0"]}]},"command":{"burst":["3ae8ff","ff9a3a","e8fdff"],"emit":[{"type":"packet","rate":6,"colors":["3ae8ff","9af4ff","ff9a3a"]},{"type":"ping","rate":1,"colors":["ff9a3a","3ae8ff"]},{"type":"glint","rate":2.5,"colors":["e8fdff"]}]},"servers":{"burst":["3aff7a","ffb43a","e0e8ec"],"emit":[{"type":"led","rate":12,"colors":["3aff7a","3aff7a","ffb43a","3ab8ff"]},{"type":"packet","rate":3,"colors":["3aff7a","b8ffd0"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"circuit":{"burst":["ffc83a","3ad86a","fff8d0"],"emit":[{"type":"packet","rate":9,"colors":["ffe48a","ffc83a","7affa0"]},{"type":"sparkle","rate":3,"colors":["ffe48a","ffffff"]},{"type":"glint","rate":2.5,"colors":["fff8d0"]}]},"robots":{"burst":["ff8a1a","ffe04a","c8d4e0"],"emit":[{"type":"nut","rate":2.5,"colors":["c8d4e0","9aa8b8","e8eef4"]},{"type":"ember","rate":9,"colors":["fff0a0","ffc04a","ff8a1a"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"diorama":{"burst":["c8b0ff","ffc8b0","9ad8ff"],"emit":[{"type":"cube","rate":0.7,"colors":["e0d4ff","b8a0f0","8a78d0"]},{"type":"cube","rate":0.45,"colors":["ffe0d0","ffb8a0","e0907a"]},{"type":"sparkle","rate":3,"colors":["9ad8ff","ffffff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"retro90s":{"burst":["ffffff","ff4a4a","ffe04a","3ac84a","3a6aff"],"emit":[{"type":"cursor","rate":1.2,"colors":["ffffff"]},{"type":"floppy","rate":1.6,"colors":["2a2a8a","3a3a3a","8a1a1a"]},{"type":"star","rate":3,"colors":["ffffff","c8c8c8"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"kanban":{"burst":["ffe04a","ff8ac0","5ac0ff","7ae08a"],"emit":[{"type":"note","rate":1.3,"colors":["ffe04a","ff8ac0","5ac0ff","7ae08a","c8a84a"]},{"type":"sparkle","rate":2,"colors":["fffbe0","ffffff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"hq":{"burst":["f0dcb0","f0c040","7a8ad0"],"emit":[{"type":"ping","rate":1.2,"colors":["5a6ad8","3a4590","f0c040"]},{"type":"sparkle","rate":4,"colors":["f0c040","fff4dc"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]},"library":{"burst":["9ab88a","d88a48","fff0d8"],"emit":[{"type":"note","rate":0.9,"colors":["f4ecd8","fffaf0","e8dcc0","c8b890"]},{"type":"fairy","rate":7,"colors":["ffe8b8","fff6dc","e8c890"]},{"type":"glint","rate":2.5,"colors":["f4fbe8"]}]},"lounge":{"burst":["4aa898","e8b840","d85a3a"],"emit":[{"type":"steam","rate":3,"colors":["e8f4f0","ffffff"]},{"type":"firefly","rate":5,"colors":["ffd88a","e8b840","fff0c8"]},{"type":"glint","rate":2.5,"colors":["ecfff8"]}]},"skycampus":{"burst":["ffffff","ffd04a","6ad0ff"],"emit":[{"type":"cloud","rate":0.8,"colors":["ffffff","d8eeff"]},{"type":"plane","rate":0.9,"colors":["ffffff","c8dcf0"]},{"type":"sparkle","rate":3,"colors":["ffe48a","ffffff"]},{"type":"glint","rate":2.5,"colors":["ffffff"]}]}};

/** Display names for the particle types, copied from the theme editor's TYPE_NAMES. */
export const EFFECT_LABELS: Record<string, string> = {
  ember: "Embers", sparkle: "Sparkles", glint: "Glints on the letters", bubble: "Bubbles", snow: "Snow",
  bat: "Bats", star: "Twinkling stars", petal: "Petals", leaf: "Leaves", spark: "Light streaks",
  dust: "Dust", confetti: "Confetti", firefly: "Fireflies", aurora: "Aurora shimmer", heart: "Hearts",
  coin: "Coins", rocket: "Fireworks", egg: "Eggs", fairy: "Fairy dust", code: "Code rain",
  shard: "Ice shards", drip: "Drips", fish: "Fish", meteor: "Shooting stars", rain: "Rain",
  bee: "Bees", chip: "Chocolate chips", slice: "Fruit slices", gem: "Gems", grain: "Film grain",
  scratch: "Film scratches", jelly: "Jellyfish", mist: "Mist", bird: "Birds", flame: "Flames",
  lightning: "Lightning", pebble: "Pebbles", spiral: "Spiral inflow", berry: "Strawberries",
  fizz: "Fizz", prism: "Prism sparkles", streak: "Glitch streaks", block: "Glitch blocks",
  cross: "Registration marks", scanline: "Scanline roll",
  ping: "Chat pings", note: "Sticky notes", steam: "Coffee steam", packet: "Data packets",
  led: "Blinking LEDs", nut: "Nuts and bolts", cube: "Floating cubes", cursor: "Cursors",
  floppy: "Floppy disks", cloud: "Clouds", plane: "Paper planes",
};

/** The unique particle types of a theme's preset, in FX order (the same list a core reports as `emitters`). */
export function themeEffects(theme: string): string[] {
  const preset = FX[theme] || FX.golden;
  return [...new Set(preset.emit.map((e) => e.type))];
}

// Soft background gradient per theme: [top, bottom, glow behind the logo, optional pattern].
// Each was checked for contrast: letters vs background ≥ 3.5:1, every particle type ≥ 2.5:1.
export const BACKGROUNDS: Record<string, [string, string, string, string?]> = {"golden":["#3a1f0a","#1a0d05","#7a3e0e"],"summer":["#0e5a6e","#0a2a4a","#1a8a8a"],"winter":["#24386e","#0e1838","#3a5a9a"],"halloween":["#2e1240","#120818","#5a2a12"],"galaxy":["#1e1050","#07061a","#4a1a6a"],"christmas":["#123a22","#0a1a10","#5a1420"],"sakura":["#5a2a48","#2a1428","#8a3a62"],"ocean":["#0a3a5a","#061a2e","#0e5a7a"],"autumn":["#4a1e0e","#1e0c06","#7a3410"],"neon":["#1a0a3a","#06041a","#4a0a5a"],"desert":["#5a2a3a","#2a1020","#9a4a2a"],"candy":["#5a2a5a","#2a1438","#8a3a7a"],"jungle":["#0e3a1e","#06180c","#1e5a2a"],"volcano":["#2a0c08","#0e0606","#6a140a"],"aurora":["#0e2a4a","#060c1e","#1a5a5a"],"valentine":["#4a0e24","#1e0610","#7a1a3a"],"lunar":["#4a0a0e","#1e0406","#7a3a0a"],"easter":["#3e2e6a","#1c1638","#5a4a8a"],"newyear":["#141a3e","#05060f","#3a2e5a"],"forest":["#0a3a34","#041814","#1a5a4a"],"matrix":["#021a0a","#000502","#06381a"],"ice":["#1a3a6a","#0a1630","#2a5a8a"],"slime":["#1a2e0a","#080e04","#2e4a0a"],"vaporwave":["#3a1a5a","#120a2e","#6a2a6a"],"coral":["#0a4a5a","#06202e","#1a6a6a"],"starry":["#141a4a","#05061a","#2a2a6a"],"rainy":["#2a3a4a","#10161e","#3a5060"],"sunflower":["#1e4a6a","#0e2236","#3a6a8a"],"chocolate":["#4a1e2e","#1e0c12","#6a3a2a"],"tropical":["#0a4a4a","#06202a","#1a6a4a"],"gameboy":["#121e08","#060c02","#1e3408"],"pirate":["#0a2a4a","#05121e","#1a4a6a"],"noir":["#2a2a2a","#0a0a0a","#4a4a4a"],"rainbow":["#2a1a4a","#0e0a1e","#3a2a5a"],"tokyo":["#2a0a3a","#0a0418","#5a0a4a"],"egypt":["#0e1e4a","#060a1e","#4a3a1a"],"abyss":["#04203a","#010610","#0a3a5a"],"sunrise":["#4a2a4a","#1e1424","#8a4a4a"],"fire":["#2a0806","#0a0202","#5a1a06"],"storm":["#141e3a","#060a16","#2a2a5a"],"stone":["#2e3236","#101214","#3e443e"],"blackhole":["#14082a","#000000","#3a1a0a"],"strawberry":["#3a0e18","#14060a","#5a1a24"],"lemonade":["#1a4a4a","#0a2222","#2a6a5a"],"rosegold":["#3a2028","#160a0e","#6a3a3a"],"emerald":["#0a3a24","#04140c","#3a3a0a"],"holo":["#2a2a5a","#0e0e26","#4a3a7a"],"glitch":["#0c0616","#000000","#2a0a40","glitch"],"blueprint":["#1c4c9c","#0e2a66","#2a62b8","grid"],"arcade":["#0c0c18","#000000","#1c1c40","scan"],"corporate":["#14284e","#08101f","#2a4a7a"],"loft":["#3a2018","#160c08","#6a3a24"],"nightshift":["#0e1430","#04060f","#3a2a1a"],"cowork":["#33241a","#150d08","#55402a"],"command":["#0a1e2e","#030a12","#0e3a4a"],"servers":["#1a2026","#080a0c","#1e3a2a"],"circuit":["#0a3a1e","#03140a","#1a5a2a"],"robots":["#262c34","#0e1014","#4a3a24"],"diorama":["#3e3470","#1c1838","#6a5aa0"],"retro90s":["#005858","#002424","#007878"],"kanban":["#2a3346","#121722","#3e4a66"],"skycampus":["#163a70","#081634","#2a5a9a"],"hq":["#1e2450","#0c0e22","#33408a"],"library":["#1e2a1e","#0c120c","#3a4a32"],"lounge":["#183230","#0a1615","#4e3022"]};

// Paint the theme gradient into any 2D canvas context.
export function paintBackground(ctx: CanvasRenderingContext2D, theme: string, w: number, h: number): void {
  const [top, bottom, glow, pattern] = BACKGROUNDS[theme] || BACKGROUNDS.golden;
  const lin = ctx.createLinearGradient(0, 0, 0, h);
  lin.addColorStop(0, top); lin.addColorStop(1, bottom);
  ctx.fillStyle = lin; ctx.fillRect(0, 0, w, h);
  const r = Math.max(w, h) * 0.55;
  const rad = ctx.createRadialGradient(w / 2, h * 0.48, 0, w / 2, h * 0.48, r);
  rad.addColorStop(0, glow + '8c'); rad.addColorStop(1, glow + '00');   // glow at 55% opacity
  ctx.fillStyle = rad; ctx.fillRect(0, 0, w, h);
  if (pattern === 'grid') {                         // blueprint paper grid
    const step = Math.max(8, Math.round(Math.min(w, h) / 18));
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let x = 0; x <= w; x += step) ctx.fillRect(x, 0, 1, h);
    for (let y = 0; y <= h; y += step) ctx.fillRect(0, y, w, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    for (let x = 0; x <= w; x += step * 5) ctx.fillRect(x, 0, 1, h);
    for (let y = 0; y <= h; y += step * 5) ctx.fillRect(0, y, w, 1);
  } else if (pattern === 'glitch') {                // torn cyan / magenta bands (seeded, so it never changes)
    let sd = 1234567; const rr = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 120; i++) {
      const y = rr() * h, bh = 1 + rr() ** 3 * h * 0.1, x = rr() * w * 0.9 - w * 0.1, bw = w * (0.05 + rr() * 0.55);
      const c = rr() < 0.5 ? '34,242,255' : '255,42,216';
      ctx.fillStyle = `rgba(${c},${(0.05 + rr() * 0.28).toFixed(3)})`; ctx.fillRect(x, y, bw, bh);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 18; i++) ctx.fillRect(rr() * w * 0.7, rr() * h, w * (0.1 + rr() * 0.4), 1);
  } else if (pattern === 'scan') {                  // CRT scanlines
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    const step = Math.max(3, Math.round(h / 160));
    for (let y = 0; y < h; y += step) ctx.fillRect(0, y, w, 1);
  }
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
}

// Same gradient as a CSS background value (for a page or a div behind the canvas).
export function backgroundCSS(theme: string): string {
  const [top, bottom, glow, pattern] = BACKGROUNDS[theme] || BACKGROUNDS.golden;
  const pat = pattern === 'grid' ? 'repeating-linear-gradient(0deg, rgba(255,255,255,.08) 0 1px, transparent 1px 24px), repeating-linear-gradient(90deg, rgba(255,255,255,.08) 0 1px, transparent 1px 24px), '
    : pattern === 'scan' ? 'repeating-linear-gradient(0deg, rgba(255,255,255,.04) 0 1px, transparent 1px 4px), '
    : pattern === 'glitch' ? 'linear-gradient(180deg, transparent 0 14%, rgba(255,42,216,.22) 14% 17%, transparent 17% 31%, rgba(34,242,255,.18) 31% 32%, transparent 32% 46%, rgba(34,242,255,.25) 46% 51%, transparent 51% 63%, rgba(255,42,216,.16) 63% 64%, transparent 64% 76%, rgba(255,42,216,.24) 76% 81%, transparent 81% 89%, rgba(34,242,255,.15) 89% 90%, transparent 90%), ' : '';
  return pat + `radial-gradient(ellipse 75% 70% at 50% 48%, ${glow}8c 0%, ${glow}00 100%), linear-gradient(180deg, ${top} 0%, ${bottom} 100%)`;
}

// Draws the logo (and particles) into a plain canvas. No PixiJS needed for this part.
export function createLogoCanvas(opts: LogoOptions = {}): LogoCore {
  // The canvas is a "field" in logo pixels. By default it hugs the logo with a margin;
  // call resize(fieldW, fieldH) to make it cover a whole screen so particles fill it.
  let W: number, H: number, MX: number, MY: number;
  let canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, img: ImageData, buf: Uint32Array;
  let MAXP = 400, rateK = 1;
  const drawLetters = opts.letters !== false;               // false: a letterless field on the whole canvas
  const useDensity = opts.density !== undefined;            // an explicit density owns the area scaling (v4 behaviour)
  const EVENTS = new Set(['lightning', 'bat', 'bird', 'rocket', 'meteor', 'fish', 'jelly', 'bee', 'scratch', 'scanline', 'plane', 'cloud', 'cursor', 'ping']);
  const ON_LOGO = new Set(['glint', 'flame', 'drip']);      // tied to the letters, never scaled
  const BASE_AREA = (LOGO.w + 44) * (LOGO.h + 28);
  function layout(fw: number, fh: number) {
    W = Math.max(G.w + 8, Math.round(fw)); H = Math.max(G.h + 8, Math.round(fh));
    MX = Math.floor((W - G.w) / 2); MY = Math.floor((H - G.h) / 2);
    canvas = opts.canvas || document.createElement('canvas');   // a fresh canvas per size
    canvas.width = W; canvas.height = H;
    ctx = canvas.getContext('2d')!;
    img = ctx.createImageData(W, H);
    buf = new Uint32Array(img.data.buffer);
    rateK = (W * H) / BASE_AREA;                    // same particle density at any size
    MAXP = opts.maxParticles ?? Math.min(2500, Math.round(400 * rateK));
  }

  // Glyphs: the whole word, or the single "A" (its foot, hidden behind the g in the word, is completed).
  function buildGlyph(rows: string[], lrows: string[] | null, w: number, h: number): LogoGlyph {
    const letters: number[][] = [], fillCells: number[] = [], topCells: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x]; if (ch === '.') continue;
        const li = lrows ? +lrows[y][x] : 0, p = ALPH.indexOf(ch);
        (letters[li] ||= []).push(x, y, p);
        if (LOGO.roles[p] !== 1) {
          fillCells.push(x, y);
          const up = y > 0 ? rows[y - 1][x] : '.';
          if (up === '.' || LOGO.roles[ALPH.indexOf(up)] === 1) topCells.push(x, y);   // top edge, for flames
        }
      }
    }
    return { w, h, letters, fillCells, topCells };
  }
  const GLYPHS: Record<"word" | "A", LogoGlyph> = { word: buildGlyph(LOGO.rows, LOGO.letters, LOGO.w, LOGO.h), A: buildGlyph(LOGO.solo.rows, null, LOGO.solo.w, LOGO.solo.h) };
  let G = GLYPHS[opts.mode === "A" ? "A" : "word"], letters = G.letters, fillCells = G.fillCells, topCells = G.topCells;
  layout(opts.width ?? LOGO.w + (opts.marginX ?? 22) * 2, opts.height ?? LOGO.h + (opts.marginY ?? 14) * 2);

  const shinable = LOGO.roles.map(r => r !== 1);   // outline cells never shine

  const pack = (r: number, g: number, b: number) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;   // little-endian RGBA
  const hexTo = (h: string) => { h = h.replace('#', ''); return pack(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)); };
  let pal: Uint32Array, palShine: Uint32Array, fx: FxRuntime, sceneTheme = 'golden';
  function setTheme(name: string | string[]) {
    const hex = Array.isArray(name) ? name : LOGO.themes[name];
    sceneTheme = typeof name === 'string' ? name : (opts.sceneTheme ?? 'golden');
    if (!hex) throw new Error('Unknown theme: ' + name);
    pal = new Uint32Array(hex.length); palShine = new Uint32Array(hex.length);
    hex.forEach((h, i) => {
      h = h.replace('#', '');
      const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
      pal[i] = pack(r, g, b);
      const m = (c: number) => Math.round(c + (255 - c) * 0.6);
      palShine[i] = shinable[i] ? pack(m(r), m(g), m(b)) : pal[i];
    });
    const f = (typeof name === 'string' && FX[name]) || opts.fx || FX.golden;
    fx = { glitch: !!f.glitch, burst: f.burst.map(hexTo), emit: f.emit.map(e => ({ ...e, cols: e.colors.map(hexTo), acc: 0 })) };
    parts.length = 0;
  }

  const state = {
    scene: opts.scene ?? false,        // true = the theme's pixel-art scene behind the logo, "matched" = that scene in the gradient's colours
    sceneMotion: opts.sceneMotion ?? false,  // true = the moving version: the scene scrolls sideways in parallax layers
    sceneSpeed: opts.sceneSpeed ?? 1,        // 1 = default pace, negative = right to left
    showLogo: opts.showLogo ?? true,   // false = scene and particles only
    bounce: opts.bounce ?? true,       // letters hop in a wave
    shine: opts.shine ?? true,         // diagonal light sweep
    particles: opts.particles ?? true, // themed particles
    amp: opts.amplitude ?? 2,          // bounce height in logo pixels
    speed: opts.speed ?? 1,
    density: opts.density ?? 1,        // particle amount multiplier
    pspeed: opts.pspeed ?? 1,          // particle motion multiplier, separate from the letters
    wind: opts.wind ?? 0,              // sideways drift in logo pixels per second
    layer: opts.layer ?? "both",       // behind the letters, in front, or each particle on its own side
    burstSize: opts.burstSize ?? 24,   // particles per click burst
    clickBurst: opts.clickBurst ?? true,
    off: new Set<string>(opts.off ?? []), // emitter types to hide
    offsetY: opts.offsetY ?? 0,        // wordmark shifted up, e.g. to make room for a button
  };
  // Tied-to-the-letters and event particles never blow sideways.
  const NO_WIND = new Set(['glint', 'drip', 'lightning', 'scanline', 'scratch', 'grain', 'aurora', 'cross', 'star', 'burst', 'led', 'packet', 'cursor']);
  const OY = () => Math.round(state.offsetY || 0);

  // ---------- particles ----------
  const parts: Particle[] = [];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const pick = <T>(a: ArrayLike<T>): T => a[(Math.random() * a.length) | 0];
  function spawn(e: EmitRuntime) {
    const c = pick(e.cols), front = Math.random() < 0.5;
    const p: Particle = { type: e.type, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, c, c2: pick(e.cols), c3: e.cols[e.cols.length - 1], front, ph: rnd(0, 6.28), sw: 0 };
    switch (e.type) {
      case 'snow':   Object.assign(p, { x: rnd(0, W), y: -2, vy: rnd(7, 14), sw: rnd(2, 5), life: H / 7 + 2, big: Math.random() < 0.3 }); break;
      case 'petal':  Object.assign(p, { x: rnd(-20, W), y: -2, vx: rnd(4, 9), vy: rnd(5, 9), sw: rnd(3, 6), life: 14 }); break;
      case 'leaf':   Object.assign(p, { x: rnd(-10, W), y: -3, vx: rnd(2, 6), vy: rnd(6, 10), sw: rnd(4, 8), life: 12 }); break;
      case 'confetti': Object.assign(p, { x: rnd(0, W), y: -2, vx: rnd(-3, 3), vy: rnd(8, 14), sw: rnd(2, 4), life: 10 }); break;
      case 'bubble': Object.assign(p, { x: rnd(0, W), y: H + 2, vy: -rnd(6, 12), sw: rnd(2, 4), life: H / 6 + 2, big: Math.random() < 0.35 }); break;
      case 'ember': { const vy = rnd(7, 15); Object.assign(p, { x: rnd(0, W), y: rnd(H - 4, H), vy: -vy, sw: rnd(1, 3), life: rnd(0.5, 1) * (H / vy) }); break; }
      case 'dust':   Object.assign(p, { x: -2, y: rnd(0, H), vx: rnd(10, 20), vy: rnd(-1, 1), sw: rnd(1, 2), life: W / 10 + 2, front: Math.random() < 0.3 }); break;
      case 'spark': { const dir = Math.random() < 0.5 ? 1 : -1; Object.assign(p, { x: dir > 0 ? -4 : W + 4, y: rnd(2, H - 2), vx: dir * rnd(40, 70), life: W / 40 + 1 }); break; }
      case 'star':   Object.assign(p, { x: rnd(0, W), y: rnd(0, H), life: rnd(2, 4), front: false }); break;
      case 'bat': { const dir = Math.random() < 0.5 ? 1 : -1; Object.assign(p, { x: dir > 0 ? -6 : W + 6, y: rnd(2, MY + 6), vx: dir * rnd(14, 22), sw: rnd(2, 4), life: W / 14 + 2, front: true }); break; }
      case 'heart':  Object.assign(p, { x: rnd(4, W - 4), y: H + 3, vy: -rnd(6, 11), sw: rnd(3, 6), life: H / 6 + 3 }); break;
      case 'coin':   Object.assign(p, { x: rnd(2, W - 2), y: -3, vy: rnd(9, 15), sw: rnd(1, 2), life: H / 9 + 3 }); break;
      case 'egg':    Object.assign(p, { x: rnd(2, W - 2), y: -4, vy: rnd(6, 10), sw: rnd(1, 3), life: H / 6 + 3 }); break;
      case 'rocket': { const vy = rnd(45, 60), ty = rnd(4, MY + 2); Object.assign(p, { x: rnd(4, W - 4), y: H + 1, vy: -vy, life: (H + 1 - ty) / vy, front: true, cols: e.cols }); break; }
      case 'firefly': Object.assign(p, { x: rnd(0, W), y: rnd(0, H), vx: rnd(-3, 3), vy: rnd(-3, 3), sw: rnd(2, 4), life: rnd(3, 6) }); break;
      case 'fairy':  Object.assign(p, { x: rnd(0, W), y: rnd(4, H), vx: rnd(-2, 2), vy: -rnd(3, 7), sw: rnd(2, 4), life: rnd(1.5, 3) }); break;
      case 'aurora': Object.assign(p, { x: rnd(0, W), y: rnd(0, MY + 10), life: rnd(1.2, 2.5), len: (rnd(3, 8)) | 0, front: false }); break;
      case 'code':   Object.assign(p, { x: (rnd(0, W)) | 0, y: -6, vy: rnd(25, 45), life: H / 25 + 2, len: (rnd(4, 9)) | 0, front: Math.random() < 0.25 }); break;
      case 'shard':  Object.assign(p, { x: rnd(0, W), y: -3, vx: rnd(-2, 2), vy: rnd(8, 14), sw: rnd(1, 3), life: H / 8 + 3 }); break;
      case 'drip':
        if (drawLetters) { const k = ((Math.random() * fillCells.length / 2) | 0) * 2; Object.assign(p, { x: fillCells[k] + MX, y: fillCells[k + 1] + MY - OY(), vy: 0, life: 3, front: true, grav: true }); }
        else Object.assign(p, { x: rnd(2, W - 2), y: -3, vy: rnd(4, 8), life: H / 8 + 3, front: true, grav: true });   // field: drips from the top edge
        break;
      case 'fish': { const dir = Math.random() < 0.5 ? 1 : -1; Object.assign(p, { x: dir > 0 ? -5 : W + 5, y: rnd(3, H - 3), vx: dir * rnd(10, 18), sw: 0, life: W / 10 + 2, dir }); break; }
      case 'meteor': Object.assign(p, { x: rnd(W * 0.2, W + 10), y: rnd(-4, MY), vx: -rnd(60, 90), vy: rnd(25, 40), life: rnd(0.6, 1.0), front: false }); break;
      case 'rain':   Object.assign(p, { x: rnd(0, W + 10), y: -3, vx: -6, vy: rnd(70, 95), life: H / 70 + 1, front: Math.random() < 0.4, splashY: rnd(H - 8, H - 1) }); break;
      case 'bee':    Object.assign(p, { x: rnd(4, W - 4), y: rnd(2, H - 2), vx: rnd(-8, 8), vy: rnd(-2, 2), sw: rnd(4, 8), life: rnd(5, 8), front: true }); break;
      case 'chip':   Object.assign(p, { x: rnd(0, W), y: -2, vy: rnd(8, 12), sw: rnd(1, 2), life: H / 8 + 3 }); break;
      case 'slice':  Object.assign(p, { x: rnd(2, W - 2), y: -4, vy: rnd(7, 12), sw: rnd(2, 4), life: H / 7 + 3 }); break;
      case 'gem':    Object.assign(p, { x: rnd(2, W - 2), y: -3, vy: rnd(8, 13), sw: rnd(1, 2), life: H / 8 + 3 }); break;
      case 'grain':  Object.assign(p, { x: rnd(0, W), y: rnd(0, H), life: rnd(0.05, 0.15) }); break;
      case 'scratch': Object.assign(p, { x: (rnd(0, W)) | 0, y: 0, life: rnd(0.15, 0.4), front: true }); break;
      case 'jelly':  Object.assign(p, { x: rnd(4, W - 4), y: H + 4, vy: -rnd(4, 7), sw: rnd(2, 4), life: H / 4 + 4 }); break;
      case 'mist':   Object.assign(p, { x: -9, y: rnd(MY, H - 4), vx: rnd(5, 9), life: (W + 24) / 5, len: (rnd(6, 14)) | 0, front: Math.random() < 0.3 }); break;
      case 'bird': { const dir = Math.random() < 0.5 ? 1 : -1; Object.assign(p, { x: dir > 0 ? -4 : W + 4, y: rnd(2, MY), vx: dir * rnd(12, 18), sw: rnd(2, 3), life: W / 12 + 2, front: true }); break; }
      case 'flame':
        if (drawLetters) { const k = ((Math.random() * topCells.length / 2) | 0) * 2; Object.assign(p, { x: topCells[k] + MX, y: topCells[k + 1] + MY - OY() - 2, vy: -rnd(10, 18), sw: rnd(2, 4), life: rnd(0.4, 0.8), front: true, cols: e.cols }); }
        else Object.assign(p, { x: rnd(2, W - 2), y: H - rnd(0, 4), vy: -rnd(10, 18), sw: rnd(2, 4), life: rnd(0.4, 0.8), front: true, cols: e.cols });   // field: flames along the bottom edge
        break;
      case 'lightning': {
        const pts: number[] = []; let lx = rnd(10, W - 10), ly = 0; const end = rnd(H * 0.5, H);
        while (ly < end) { pts.push(lx, ly); ly += 1; lx += (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.3 ? 2 : 1) * (Math.random() < 0.6 ? 1 : 0); }
        Object.assign(p, { x: 0, y: 0, life: 0.35, pts, front: Math.random() < 0.5 }); break; }
      case 'pebble': Object.assign(p, { x: rnd(2, W - 2), y: -2, vy: rnd(2, 6), life: 6, grav: true, front: Math.random() < 0.5 }); break;
      case 'spiral': { const a = rnd(0, 6.283); Object.assign(p, { x: W / 2, y: H / 2, a, r: rnd(W * 0.3, W * 0.6), life: 60 }); break; }
      case 'berry':  Object.assign(p, { x: rnd(2, W - 2), y: -4, vy: rnd(7, 11), sw: rnd(2, 3), life: H / 7 + 3 }); break;
      case 'fizz':   Object.assign(p, { x: rnd(0, W), y: H + 1, vy: -rnd(14, 24), sw: rnd(1, 2), life: H / 14 + 1 }); break;
      case 'prism':  Object.assign(p, { x: rnd(2, W - 2), y: rnd(2, H - 2), life: rnd(0.8, 1.3), front: Math.random() < 0.6 }); break;
      case 'streak': Object.assign(p, { x: rnd(-30, W), y: (rnd(0, H)) | 0, len: (rnd(4, 42)) | 0, th: Math.random() < 0.3 ? 2 : 1, life: rnd(0.08, 0.35) }); break;
      case 'block':  Object.assign(p, { x: (rnd(0, W)) | 0, y: (rnd(0, H)) | 0, bw: (rnd(2, 7)) | 0, bh: (rnd(1, 4)) | 0, life: rnd(0.08, 0.3) }); break;
      case 'cross':  Object.assign(p, { x: rnd(4, W - 4), y: rnd(4, H - 4), vx: rnd(-1.5, 1.5), vy: rnd(-1.5, 1.5), life: rnd(2.5, 4.5), front: false }); break;
      case 'scanline': Object.assign(p, { x: 0, y: -1, vy: rnd(18, 28), life: H / 18 + 1, front: true }); break;
      case 'ping':   Object.assign(p, { x: rnd(4, W - 4), y: rnd(H * 0.3, H - 4), vy: -rnd(3, 6), life: rnd(1.6, 2.6), front: Math.random() < 0.35 }); break;
      case 'note':   Object.assign(p, { x: rnd(0, W), y: -5, vx: rnd(-2, 2), vy: rnd(5, 9), sw: rnd(3, 6), life: H / 5 + 3 }); break;
      case 'steam':  Object.assign(p, { x: rnd(0, W), y: rnd(H * 0.45, H), vy: -rnd(4, 7), sw: rnd(1, 3), life: rnd(1.4, 2.4) }); break;
      case 'packet': { const vert = Math.random() < 0.35, dir = Math.random() < 0.5 ? 1 : -1, sp = rnd(28, 46);
        if (vert) Object.assign(p, { x: ((rnd(1, W / 8)) | 0) * 8, y: dir > 0 ? -3 : H + 3, vy: dir * sp, life: H / 28 + 1, vert: true });
        else Object.assign(p, { x: dir > 0 ? -3 : W + 3, y: ((rnd(1, H / 6)) | 0) * 6, vx: dir * sp, life: W / 28 + 1 });
        p.front = Math.random() < 0.3; break; }
      case 'led':    Object.assign(p, { x: (rnd(1, W - 2)) | 0, y: (rnd(1, H - 1)) | 0, life: rnd(1, 2.5), front: false }); break;
      case 'nut':    Object.assign(p, { x: rnd(2, W - 2), y: -3, vy: rnd(8, 13), sw: rnd(1, 2), life: H / 8 + 3 }); break;
      case 'cube':   Object.assign(p, { x: rnd(3, W - 3), y: H + 4, vy: -rnd(4, 8), sw: rnd(1, 3), life: H / 4 + 3 }); break;
      case 'cursor': Object.assign(p, { x: rnd(4, W - 6), y: rnd(4, H - 8), vx: rnd(-7, 7), vy: rnd(-4, 4), life: rnd(2, 3.4), front: true }); break;
      case 'floppy': Object.assign(p, { x: rnd(2, W - 2), y: -5, vy: rnd(6, 10), sw: rnd(1, 3), life: H / 6 + 3 }); break;
      case 'cloud': { const dir = Math.random() < 0.5 ? 1 : -1; Object.assign(p, { x: dir > 0 ? -10 : W + 10, y: rnd(2, H * 0.62), vx: dir * rnd(4, 8), life: (W + 24) / 4, front: Math.random() < 0.25 }); break; }
      case 'plane': { const dir = Math.random() < 0.5 ? 1 : -1; Object.assign(p, { x: dir > 0 ? -5 : W + 5, y: rnd(3, H * 0.7), vx: dir * rnd(14, 22), vy: rnd(-2, 3), life: W / 14 + 2, front: true, dir }); break; }
      case 'glint':
        if (drawLetters) { const k = ((Math.random() * fillCells.length / 2) | 0) * 2; Object.assign(p, { x: fillCells[k] + MX, y: fillCells[k + 1] + MY - OY(), life: 0.7, front: true }); }
        else Object.assign(p, { x: rnd(2, W - 2), y: rnd(2, H - 2), life: 0.7, front: true });   // field: twinkles anywhere
        break;
      default:       Object.assign(p, { type: 'sparkle', x: rnd(2, W - 2), y: rnd(2, H - 2), life: rnd(0.7, 1.1) });
    }
    parts.push(p);
  }
  function burst(x: number, y: number, n = state.burstSize) {   // x, y in canvas pixels
    for (let i = 0; i < n && parts.length < MAXP + 60; i++) {
      const a = rnd(0, 6.28), sp = rnd(15, 45);
      parts.push({ type: 'burst', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 10, age: 0, life: rnd(0.6, 1.1), c: pick(fx.burst), front: true, ph: 0, sw: 0 });
    }
  }
  const put = (x: number, y: number, c: number) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) buf[y * W + x] = c; };
  const WHITE = pack(255, 255, 255);
  function drawParticle(p: Particle, t: number) {
    const k = p.age / p.life, x = p.x, y = p.y;
    switch (p.type) {
      case 'sparkle': case 'glint': {
        const s = Math.sin(Math.PI * k);
        if (s < 0.4) { put(x, y, p.c); break; }
        put(x, y, WHITE); put(x - 1, y, p.c); put(x + 1, y, p.c); put(x, y - 1, p.c); put(x, y + 1, p.c);
        if (s > 0.8) { put(x - 2, y, p.c); put(x + 2, y, p.c); put(x, y - 2, p.c); put(x, y + 2, p.c); }
        break; }
      case 'snow':
        put(x, y, p.c);
        if (p.big) { put(x - 1, y, p.c2!); put(x + 1, y, p.c2!); put(x, y - 1, p.c2!); put(x, y + 1, p.c2!); }
        break;
      case 'petal': {
        const flip = Math.sin(t * 4 + p.ph) > 0;
        put(x, y, p.c); flip ? put(x + 1, y, p.c2!) : put(x, y + 1, p.c2!); break; }
      case 'leaf': {
        const f = ((t * 3 + p.ph) | 0) % 2;
        put(x, y, p.c); put(x + 1, y + f, p.c); put(x + f, y + 1, p.c2!); break; }
      case 'confetti': {
        const flip = Math.sin(t * 8 + p.ph) > 0;
        put(x, y, p.c); flip ? put(x + 1, y, p.c) : put(x, y + 1, p.c); break; }
      case 'bubble':
        if (p.big) { put(x - 1, y - 2, p.c); put(x, y - 2, p.c); put(x + 1, y - 2, p.c); put(x - 2, y - 1, p.c); put(x + 2, y - 1, p.c); put(x - 2, y, p.c); put(x + 2, y, p.c); put(x - 2, y + 1, p.c); put(x + 2, y + 1, p.c); put(x - 1, y + 2, p.c); put(x, y + 2, p.c); put(x + 1, y + 2, p.c); put(x - 1, y - 1, WHITE); }
        else { put(x - 1, y, p.c); put(x + 1, y, p.c); put(x, y - 1, p.c); put(x, y + 1, p.c); put(x - 1, y - 1, WHITE); }
        break;
      case 'ember': {
        const c = k < 0.4 ? p.c : (k < 0.75 ? p.c2! : p.c3!);
        if (Math.sin(t * 20 + p.ph) > -0.6) put(x, y, c);
        if (k < 0.3) put(x, y + 1, c);
        break; }
      case 'dust': put(x, y, p.c); break;
      case 'spark': { const d = Math.sign(p.vx); put(x, y, WHITE); put(x - d, y, p.c); put(x - 2 * d, y, p.c); put(x - 3 * d, y, p.c2!); break; }
      case 'star': { const b = Math.sin(Math.PI * k); if (b > 0.2) put(x, y, p.c); if (b > 0.85) { put(x - 1, y, p.c2!); put(x + 1, y, p.c2!); put(x, y - 1, p.c2!); put(x, y + 1, p.c2!); } break; }
      case 'bat': {
        const up = Math.sin(t * 16 + p.ph) > 0;
        put(x, y, p.c); put(x - 1, y, p.c); put(x + 1, y, p.c);
        if (up) { put(x - 2, y - 1, p.c); put(x + 2, y - 1, p.c); } else { put(x - 2, y + 1, p.c); put(x + 2, y + 1, p.c); }
        break; }
      case 'heart': {
        const c = p.c; put(x - 1, y - 1, c); put(x + 1, y - 1, c); put(x - 2, y - 1, c); put(x + 2, y - 1, c);
        for (let i = -2; i <= 2; i++) put(x + i, y, c);
        put(x - 1, y + 1, c); put(x, y + 1, c); put(x + 1, y + 1, c); put(x, y + 2, c); put(x - 1, y - 1, WHITE); break; }
      case 'coin': {
        const w = Math.abs(Math.sin(t * 5 + p.ph));
        const dark = ((p.c >>> 1) & 0x7f7f7f) | 0xff000000;
        if (w > 0.5) { put(x - 1, y - 1, p.c); put(x, y - 1, p.c); put(x + 1, y - 1, p.c); put(x - 1, y, p.c); put(x, y, WHITE); put(x + 1, y, p.c); put(x - 1, y + 1, p.c); put(x, y + 1, p.c); put(x + 1, y + 1, p.c); }
        else { put(x, y - 1, p.c); put(x, y, p.c2!); put(x, y + 1, dark); }
        break; }
      case 'egg':
        put(x, y - 2, p.c); put(x - 1, y - 1, p.c); put(x, y - 1, WHITE); put(x + 1, y - 1, p.c);
        put(x - 1, y, p.c2!); put(x, y, p.c2!); put(x + 1, y, p.c2!); put(x - 1, y + 1, p.c); put(x, y + 1, p.c); put(x + 1, y + 1, p.c); break;
      case 'rocket': put(x, y, WHITE); if (Math.sin(t * 30) > 0) put(x, y + 1, p.cols[0]); put(x, y + 2, p.cols[0]); break;
      case 'firefly': case 'fairy': {
        const b = 0.5 + 0.5 * Math.sin(t * (p.type === 'fairy' ? 9 : 3) + p.ph) * Math.sin(Math.PI * k);
        if (b > 0.25) put(x, y, b > 0.6 ? WHITE : p.c);
        if (b > 0.6) { put(x - 1, y, p.c); put(x + 1, y, p.c); put(x, y - 1, p.c); put(x, y + 1, p.c); }
        break; }
      case 'aurora': { const b = Math.sin(Math.PI * k); const n = Math.round(p.len * b); for (let i = 0; i < n; i++) put(x, y + i, i === 0 ? p.c2! : p.c); break; }
      case 'code': {
        put(x, y, WHITE); const step = 2;
        for (let i = 1; i <= p.len; i++) put(x, y - i * step, i < p.len / 2 ? p.c : (i < p.len - 1 ? p.c2! : p.c3!));
        break; }
      case 'shard': {
        const f = ((t * 4 + p.ph) | 0) % 2;
        if (f) { put(x, y - 1, p.c); put(x - 1, y, p.c); put(x, y, WHITE); put(x + 1, y, p.c); put(x, y + 1, p.c2!); }
        else { put(x - 1, y - 1, p.c); put(x, y, WHITE); put(x + 1, y + 1, p.c2!); }
        break; }
      case 'drip': { const st = Math.min(3, Math.round(p.age * 4)); put(x, y, p.c); for (let i = 1; i <= st; i++) put(x, y - i, p.c2!); put(x, y + 1, p.c3 ?? p.c); break; }
      case 'fish': {
        const d = p.dir, tail = Math.sin(t * 12 + p.ph) > 0 ? -1 : 0;
        put(x, y, p.c); put(x - d, y, p.c); put(x - 2 * d, y, p.c); put(x - d, y - 1, p.c); put(x - d, y + 1, p.c);
        put(x - 3 * d, y + tail, p.c); put(x - 3 * d, y + tail + 1, p.c); put(x, y - 1 + 0, WHITE); break; }
      case 'meteor': put(x, y, WHITE); for (let i = 1; i < 7; i++) put(x + i * 1.6, y - i * 0.7, i < 3 ? p.c2! : p.c3!); break;
      case 'rain':
        if (y < p.splashY) { put(x, y, p.c); put(x + 0.3, y - 1, p.c2!); put(x + 0.6, y - 2, p.c3!); }
        else { put(x - 1, p.splashY, p.c2!); put(x + 1, p.splashY, p.c2!); put(x - 2, p.splashY - 1, p.c3!); put(x + 2, p.splashY - 1, p.c3!); p.vy = 0; p.vx = 0; if (!p.hit) { p.hit = 1; p.life = p.age + 0.12; } }
        break;
      case 'bee': {
        const wing = Math.sin(t * 30 + p.ph) > 0, blk = 0xff1a1a1a;
        put(x - 1, y, p.c); put(x, y, blk); put(x + 1, y, p.c); put(x + 2, y, blk);
        put(wing ? x : x + 1, y - 1, WHITE); break; }
      case 'chip': put(x, y, p.c); put(x + 1, y, p.c); put(x, y + 1, p.c2!); put(x + 1, y + 1, p.c); put(x, y - 1, p.c2!); break;
      case 'slice': {
        const rind = p.c === 0xff6a4aff ? 0xff3ab84a : (((p.c >>> 1) & 0x7f7f7f) | 0xff000000);   // watermelon gets a green rind
        for (let i = -3; i <= 3; i++) put(x + i, y, p.c);
        put(x - 3, y + 1, rind); for (let i = -2; i <= 2; i++) put(x + i, y + 1, p.c); put(x + 3, y + 1, rind);
        for (let i = -2; i <= 2; i++) put(x + i, y + 2, rind);
        if (p.c === 0xff6a4aff) { put(x - 1, y + 1, 0xff1a1a1a); put(x + 1, y + 1, 0xff1a1a1a); }
        else { put(x, y, WHITE); put(x, y + 1, WHITE); }
        break; }
      case 'gem': {
        const f = ((t * 4 + p.ph) | 0) % 3 === 0;
        put(x, y - 1, p.c); put(x - 1, y, p.c); put(x, y, f ? WHITE : p.c); put(x + 1, y, p.c); put(x, y + 1, p.c); put(x - 1, y - 1, WHITE); break; }
      case 'grain': put(x, y, p.c); break;
      case 'scratch': for (let yy = 0; yy < H; yy++) if (Math.sin(yy * 1.7 + p.ph * 9) > -0.3) put(x, yy, p.c); break;
      case 'jelly': {
        const pulse = Math.sin(t * 4 + p.ph) > 0;
        put(x - 1, y - 2, p.c); put(x, y - 2, p.c); put(x + 1, y - 2, p.c);
        put(x - 2, y - 1, p.c); put(x - 1, y - 1, WHITE); put(x, y - 1, p.c); put(x + 1, y - 1, p.c); put(x + 2, y - 1, p.c);
        const sp = pulse ? 2 : 1;
        put(x - sp, y, p.c2!); put(x, y, p.c2!); put(x + sp, y, p.c2!);
        put(x - sp, y + 1 + (pulse ? 0 : 1), p.c2!); put(x + sp, y + 2, p.c2!); put(x, y + 2 + (pulse ? 1 : 0), p.c2!);
        break; }
      case 'mist': { const b = Math.sin(Math.PI * k); const n = Math.round(p.len * Math.min(1, b * 1.5)); for (let i = 0; i < n; i++) { put(x + i, y, p.c); if (i > 2 && i < n - 2) put(x + i, y - 1, p.c2!); } break; }
      case 'bird': { const up = Math.sin(t * 10 + p.ph) > 0; put(x, y, p.c); if (up) { put(x - 1, y - 1, p.c); put(x + 1, y - 1, p.c); } else { put(x - 1, y, p.c); put(x + 1, y, p.c); put(x - 2, y + 1, p.c); put(x + 2, y + 1, p.c); } break; }
      case 'flame': {
        const c = p.cols[Math.min(p.cols.length - 1, (k * p.cols.length) | 0)];
        put(x, y, c);
        if (k < 0.6) { put(x, y + 1, c); put(x, y + 2, p.cols[Math.min(p.cols.length - 1, ((k + 0.25) * p.cols.length) | 0)]); if (Math.sin(t * 25 + p.ph) > 0) put(x + 1, y + 1, c); else put(x - 1, y + 1, c); }
        break; }
      case 'lightning': {
        if (Math.sin(t * 60 + p.ph) < -0.2 && k > 0.3) break;   // flicker
        const pts = p.pts;
        for (let i = 0; i < pts.length; i += 2) { put(pts[i], pts[i + 1], WHITE); if (k < 0.5) put(pts[i] + 1, pts[i + 1], p.c2!); }
        break; }
      case 'pebble': put(x, y, p.c); put(x + 1, y, p.c2!); put(x, y - 1, p.c2!); put(x + 1, y - 1, p.c); break;
      case 'spiral': { put(x, y, p.r < 12 ? WHITE : p.c); if (p.r > 25) put(x - Math.sign(Math.cos(p.a)), y, p.c2!); break; }
      case 'berry': {
        const lf = 0xff3ab84a, seed = 0xffa0f0ff;
        put(x - 1, y - 2, lf); put(x, y - 2, lf); put(x + 1, y - 2, lf);
        put(x - 1, y - 1, p.c); put(x, y - 1, p.c); put(x + 1, y - 1, p.c); put(x - 2, y - 1, p.c); put(x + 2, y - 1, p.c);
        put(x - 1, y, p.c); put(x, y, seed); put(x + 1, y, p.c); put(x, y + 1, p.c); put(x - 1, y - 1, seed); put(x + 1, y - 1, p.c);
        break; }
      case 'fizz': put(x, y, p.c); if (p.ph > 4) { put(x + 1, y, p.c2!); } break;
      case 'prism': {
        const hue = (t * 1.5 + p.ph) % 6, i = hue | 0;
        const cols = [0xff8a8aff, 0xff8ad8ff, 0xff8affd0, 0xffffe08a, 0xffff8ac8, 0xffe08aff];
        const c = cols[i], s = Math.sin(Math.PI * k);
        put(x, y, s > 0.5 ? WHITE : c);
        if (s > 0.4) { put(x - 1, y, c); put(x + 1, y, c); put(x, y - 1, c); put(x, y + 1, c); }
        if (s > 0.8) { put(x - 2, y, cols[(i + 2) % 6]); put(x + 2, y, cols[(i + 2) % 6]); put(x, y - 2, cols[(i + 4) % 6]); put(x, y + 2, cols[(i + 4) % 6]); }
        break; }
      case 'streak': {
        const jx = (((t * 40 + p.ph * 7) | 0) % 3) - 1;
        for (let i = 0; i < p.len; i++) { put(x + jx + i, y, i % 9 === 4 ? p.c2! : p.c); if (p.th > 1) put(x + jx + i + 2, y + 1, p.c2!); }
        break; }
      case 'block': for (let j = 0; j < p.bh; j++) for (let i = 0; i < p.bw; i++) put(x + i, y + j, (i + j) % 4 ? p.c : p.c2!); break;
      case 'cross': {                                      // registration mark
        const b = Math.sin(Math.PI * k);
        if (b < 0.2) break;
        put(x, y, p.c);
        const r = b > 0.6 ? 3 : 2;
        for (let i = 2; i <= r; i++) { put(x - i, y, p.c2!); put(x + i, y, p.c2!); put(x, y - i, p.c2!); put(x, y + i, p.c2!); }
        break; }
      case 'ping': {                                       // chat / notification bubble with typing dots, pops at the end
        if (k > 0.86) { put(x - 3, y - 2, p.c); put(x + 3, y - 2, p.c); put(x - 3, y + 2, p.c); put(x + 3, y + 2, p.c); break; }
        for (let i = -1; i <= 1; i++) { put(x + i, y - 2, p.c); put(x + i, y + 2, p.c); }
        for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) put(x + i, y + j, p.c);
        put(x - 2, y + 3, p.c);
        const dot = ((t * 4 + p.ph) | 0) % 3;
        for (let i = -1; i <= 1; i++) if (i + 1 <= dot) put(x + i, y, WHITE === p.c ? p.c2! : WHITE);
        break; }
      case 'note': {                                       // sticky note that flutters as it falls
        const w = Math.sin(t * 3 + p.ph) > 0 ? 4 : 3, x0 = Math.round(x) - (w >> 1);
        for (let j = 0; j < 4; j++) for (let i = 0; i < w; i++) put(x0 + i, y + j, j === 0 ? p.c3! : p.c);
        put(x0 + w - 1, y + 3, p.c3!);
        break; }
      case 'steam': { const b = Math.sin(Math.PI * k); for (let i = 0; i < 3; i++) if (b > 0.25 || i === 1) put(x + Math.round(Math.sin(t * 5 + p.ph + i * 1.3)), y - i, i === 0 ? p.c2! : p.c); break; }
      case 'packet': {
        const vx = p.vert ? 0 : Math.sign(p.vx), vy = p.vert ? Math.sign(p.vy) : 0;
        put(x, y, WHITE); put(x + (vy ? 1 : 0), y + (vx ? 1 : 0), p.c);
        for (const d of [2, 4, 6]) put(x - vx * d, y - vy * d, d === 6 ? p.c3! : p.c);
        break; }
      case 'led': if (Math.sin(t * 9 + p.ph * 3) > -0.2) { put(x, y, p.c); if (Math.sin(t * 9 + p.ph * 3) > 0.7) put(x + 1, y, WHITE); } break;
      case 'nut': {
        const f = ((t * 6 + p.ph) | 0) & 1;
        if (f) { put(x - 1, y - 1, p.c); put(x, y - 1, p.c2!); put(x + 1, y - 1, p.c); put(x - 1, y, p.c); put(x + 1, y, p.c); put(x - 1, y + 1, p.c); put(x, y + 1, p.c); put(x + 1, y + 1, p.c3!); }
        else { put(x, y - 1, p.c2!); put(x - 1, y, p.c); put(x, y, p.c); put(x + 1, y, p.c); put(x, y + 1, p.c3!); put(x, y + 2, p.c3!); }
        break; }
      case 'cube': {                                       // tiny isometric cube: light top, mid left, dark right
        const T = p.c, L = p.c2!, R = p.c3!;
        put(x, y - 2, T); put(x - 1, y - 1, T); put(x, y - 1, T); put(x + 1, y - 1, T); put(x - 2, y, L); put(x - 1, y, T); put(x, y, T); put(x + 1, y, T); put(x + 2, y, R);
        put(x - 2, y + 1, L); put(x - 1, y + 1, L); put(x, y + 1, R); put(x + 1, y + 1, R); put(x + 2, y + 1, R); put(x - 1, y + 2, L); put(x, y + 2, R); put(x + 1, y + 2, R);
        break; }
      case 'cursor': {                                     // arrow pointer with a click ring
        const O = 0xff000000, rows = ['#', '##', '#w#', '#ww#', '#www#', '###', '..#'];
        for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) { const ch = rows[j][i]; if (ch === '#') put(x + i, y + j, O); else if (ch === 'w') put(x + i, y + j, p.c); }
        if (k > 0.55 && k < 0.75) { const r = k < 0.65 ? 2 : 3; put(x - r, y, p.c); put(x + r, y, p.c); put(x, y - r, p.c); put(x - r + 1, y - r + 1, p.c); }
        break; }
      case 'floppy': {                                     // 3.5" floppy disk
        const S = 0xffc8c8c8, Lb = 0xffffffff;
        for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) put(x - 2 + i, y + j, p.c);
        put(x - 1, y, S); put(x, y, S); put(x + 1, y, S); put(x - 1, y + 1, S); put(x + 1, y + 1, S);
        put(x - 1, y + 3, Lb); put(x, y + 3, Lb); put(x + 1, y + 3, Lb); put(x - 1, y + 4, Lb); put(x, y + 4, Lb); put(x + 1, y + 4, Lb);
        break; }
      case 'cloud': {
        const rows = ['..###....', '.#####.#.', '#########', '.#######.'];
        for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) if (rows[j][i] === '#') put(x - 4 + i, y + j, j === 3 ? p.c2! : p.c);
        break; }
      case 'plane': {                                      // paper plane gliding across
        const d = p.dir, rows = ['#....', '##...', '#####', '.##..'];
        for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) if (rows[j][i] === '#') put(x + (d > 0 ? i - 2 : 2 - i), y + j - 2 + (Math.sin(t * 3 + p.ph) > 0.6 ? 1 : 0), j === 3 ? p.c2! : p.c);
        break; }
      case 'scanline': { const yy = Math.round(y); for (let xx = 0; xx < W; xx += 2) put(xx, yy, p.c); break; }
      case 'burst': {
        if (k < 0.5) { put(x, y, WHITE); put(x - 1, y, p.c); put(x + 1, y, p.c); put(x, y - 1, p.c); put(x, y + 1, p.c); }
        else put(x, y, p.c);
        break; }
    }
  }

  const hash = (n: number) => { n |= 0; n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
  const rowDx = new Int8Array(64);
  const GL_M = pack(255, 42, 216), GL_C = pack(34, 242, 255);

  let last: number | null = null;
  function step(t: number) {
    const dt0 = last === null ? 0 : Math.min(0.05, Math.max(0, (t - last) / 1000)) * state.speed;
    const dt = dt0 * state.pspeed;                    // particles run on their own clock
    last = t;
    if (state.particles) {
      for (const e of fx.emit) {
        if (state.off.has(e.type)) continue;
        e.acc += e.rate * state.density * (useDensity ? 1 : ON_LOGO.has(e.type) ? 1 : EVENTS.has(e.type) ? Math.sqrt(rateK) : rateK) * dt;
        while (e.acc >= 1) { e.acc -= 1; if (parts.length < MAXP) spawn(e); }
      }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.type === 'burst') p.vy += (p.g ?? 60) * dt;
      if (p.grav) p.vy += 25 * dt;
      if (p.type === 'spiral') {                              // orbit inward toward the center
        p.a += dt * (0.6 + 40 / Math.max(6, p.r)); p.r -= dt * (6 + 220 / Math.max(8, p.r));
        p.x = W / 2 + Math.cos(p.a) * p.r; p.y = H / 2 + Math.sin(p.a) * p.r * 0.35; p.front = Math.sin(p.a) > 0;
        if (p.r < 3 || p.age >= p.life) parts.splice(i, 1);
        continue;
      }
      if (p.type === 'pebble' && p.y > H - 2 && p.vy > 0) { p.vy *= -0.4; if (Math.abs(p.vy) < 3) p.age = p.life; }
      if (p.type === 'rocket' && p.age >= p.life) {           // firework explodes at its peak
        const c = pick<number>(p.cols), c2 = pick<number>(p.cols);
        for (let j = 0; j < 30; j++) { const a = j / 30 * 6.283, sp = rnd(22, 34); parts.push({ type: 'burst', x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rnd(0.7, 1.1), c: j % 2 ? c : c2, front: false, ph: 0, sw: 0, g: 18 }); }
      }
      const blown = state.wind !== 0 && !NO_WIND.has(p.type);
      p.x += (p.vx + (p.sw ? Math.sin(p.age * 2.2 + p.ph) * p.sw : 0) + (blown ? state.wind : 0)) * dt;
      p.y += p.vy * dt;
      if (blown) { if (p.x < -10) p.x += W + 20; else if (p.x > W + 10) p.x -= W + 20; }   // wrap around in the wind
      if (p.age >= p.life || p.y > H + 6 || p.y < -8 || p.x < -10 || p.x > W + 10) parts.splice(i, 1);
    }
  }

  function draw(t = 0) {
    step(t);
    if (state.scene) buf.set(state.sceneMotion ? sceneFrame(sceneTheme, W, H, t, state.scene === "matched", state.sceneSpeed) : state.scene === "matched" ? paintSceneMatched(sceneTheme, W, H) : paintScene(sceneTheme, W, H));
    else buf.fill(0);
    const ts = t / 1000;
    const behind = (p: Particle) => isBehindLayer(p.front, state.layer);
    for (const p of parts) if (behind(p)) drawParticle(p, ts);
    if (drawLetters && state.showLogo) {
      const s = t / 1000 * state.speed;
      const cyc = (s % 3.2) / 1.4;                   // sweep takes 1.4s, then rests
      const band = state.shine && cyc < 1 ? -40 + cyc * (G.w + 80) : -1e9;
      // glitch themes: RGB split behind the letters and torn horizontal slices
      let gOn = false;
      if (fx.glitch) {
        const tick = Math.floor(s * 14);
        gOn = hash(tick) < 0.22;
        rowDx.fill(0);
        if (gOn) {
          const n = 1 + ((hash(tick + 7) * 3) | 0);
          for (let k = 0; k < n; k++) {
            const y0 = (hash(tick * 3 + k) * G.h) | 0, hh = 2 + ((hash(tick * 5 + k) * 6) | 0), dx = Math.round((hash(tick * 11 + k) - 0.5) * 14);
            for (let y = y0; y < Math.min(G.h, y0 + hh); y++) rowDx[y] = dx;
          }
        }
        const off = gOn ? 3 : 1;
        for (let li = 0; li < letters.length; li++) {
          const cells = letters[li];
          for (let k = 0; k < cells.length; k += 3) {
            const x = cells[k] + MX + rowDx[cells[k + 1]], y = cells[k + 1] + MY - OY();
            put(x - off, y, GL_M); put(x + off, y, GL_C);
          }
        }
      }
      for (let li = 0; li < letters.length; li++) {
        const cells = letters[li];
        const dy = state.bounce ? Math.round(-Math.max(0, Math.sin(s * 3 - li * 0.55)) * state.amp) : 0;
        for (let k = 0; k < cells.length; k += 3) {
          const x = cells[k] + MX + (fx.glitch ? rowDx[cells[k + 1]] : 0), y = cells[k + 1] + MY - OY() + dy, p = cells[k + 2];
          const d = cells[k] + cells[k + 1] * 0.6 - band;
          if (x < 0 || x >= W) continue;
          buf[y * W + x] = ((d >= 0 && d < 6) || (d >= 9 && d < 11)) ? palShine[p] : pal[p];
        }
      }
    }
    for (const p of parts) if (!behind(p)) drawParticle(p, ts);
    ctx.putImageData(img, 0, 0);
  }
  setTheme(opts.theme || 'golden');
  // pre-warm so falling particles are already on screen at start
  if (state.particles) for (let i = 0; i < 160; i++) step(i * 50);
  last = null;
  draw(0);
  const warm = () => { if (state.particles) { last = null; for (let i = 0; i < 400; i++) step(i * 50); } last = null; };
  return {
    get canvas() { return canvas; },
    draw, burst, state,
    get emitters() { return [...new Set(fx.emit.map((e) => e.type))]; },
    get particles() { return parts; },
    removeType(t: string) { for (let i = parts.length - 1; i >= 0; i--) if (parts[i].type === t) parts.splice(i, 1); },
    clear() { parts.length = 0; },
    setTheme(n) { setTheme(n); warm(); },
    resize(fw, fh) { layout(fw, fh); parts.length = 0; warm(); draw(0); },
    // 'word' = whole AGENTOPIA, 'A' = the single letter A. Keeps the current field size.
    setMode(m) {
      G = GLYPHS[m === 'A' ? 'A' : 'word']; letters = G.letters; fillCells = G.fillCells; topCells = G.topCells;
      MX = Math.floor((W - G.w) / 2); MY = Math.floor((H - G.h) / 2);
      parts.length = 0; warm();
    },
    get mode() { return G === GLYPHS.A ? 'A' : 'word'; },
    get glyphWidth() { return G.w; }, get glyphHeight() { return G.h; },
    get width() { return W; }, get height() { return H; },
    get marginX() { return MX; }, get marginY() { return MY; },
  };
}

// ---------- PNG export ----------
// Renders a still, high-resolution PNG (no browser download is started; you get a Blob).
//   backdrop: 'theme' (soft theme gradient) | 'dark' | 'light' | 'transparent'
//   framing:  'tight' (logo + margin; square 1:1 for the letter A) | 'wide' (16:9 banner)
//   scale:    screen pixels per logo pixel (8 => the word is ~2000px wide)
export const BACKDROPS: Record<string, string> = { dark: '#120d1a', light: '#faf7f2' };

export interface RenderedPNG {
  blob: Blob;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
}

export function renderPNG(o: {
  theme?: string;
  mode?: "A" | "word";
  scale?: number;
  backdrop?: "theme" | "dark" | "light" | "transparent" | "scene" | "matched";
  framing?: "tight" | "wide";
  padding?: number;
  particles?: boolean;
} = {}): Promise<RenderedPNG> {
  const theme = o.theme || 'golden', mode = o.mode === 'A' ? 'A' : 'word';
  const scale = Math.max(1, Math.round(o.scale || 8)), backdrop = o.backdrop || 'theme';
  const core = createLogoCanvas({
    theme, mode, bounce: false, shine: false,
    particles: o.particles ?? backdrop !== 'transparent',
    scene: backdrop === 'scene' ? true : backdrop === 'matched' ? 'matched' : false,
  });
  const gw = core.glyphWidth, gh = core.glyphHeight;
  let fw: number, fh: number;
  if (o.framing === 'wide') { fh = Math.round(gh * 2.4); fw = Math.max(Math.round(fh * 16 / 9), Math.round(gw * 1.35)); fh = Math.round(fw * 9 / 16); }
  else { const pad = Math.round(gh * (o.padding ?? 0.3)); fw = gw + pad * 2; fh = gh + pad * 2; if (mode === 'A') fw = fh = Math.max(fw, fh); }   // the A is square
  core.resize(fw, fh);
  core.state.bounce = false; core.state.shine = false;
  core.draw(0);
  const out = document.createElement('canvas');
  out.width = core.width * scale; out.height = core.height * scale;
  const ctx = out.getContext('2d')!;
  if (backdrop === 'theme') paintBackground(ctx, theme, out.width, out.height);
  else if (BACKDROPS[backdrop]) { ctx.fillStyle = BACKDROPS[backdrop]; ctx.fillRect(0, 0, out.width, out.height); }
  ctx.imageSmoothingEnabled = false;                 // crisp pixel blocks
  ctx.drawImage(core.canvas, 0, 0, out.width, out.height);
  return new Promise<RenderedPNG>((res, rej) => out.toBlob(b => b ? res({ blob: b, width: out.width, height: out.height, canvas: out }) : rej(new Error('PNG encode failed')), 'image/png'));
}

export interface LogoTheme {
  id: string;
  label: string;
}

// Labels are copied from the NAMES map in the original index.html.
export const THEME_LABELS: Record<string, string> = {
  golden: "Golden",
  summer: "Summer beach",
  winter: "Winter",
  halloween: "Halloween",
  galaxy: "Galaxy",
  christmas: "Christmas",
  sakura: "Sakura",
  ocean: "Ocean",
  autumn: "Autumn",
  neon: "Neon",
  desert: "Desert",
  candy: "Candy",
  jungle: "Rainforest jungle",
  volcano: "Volcano lava",
  aurora: "Arctic aurora",
  valentine: "Valentine",
  lunar: "Lunar New Year",
  easter: "Easter pastel",
  newyear: "New Year fireworks",
  forest: "Enchanted forest",
  matrix: "Matrix",
  ice: "Ice crystal",
  slime: "Toxic slime",
  vaporwave: "Vaporwave",
  coral: "Coral reef",
  starry: "Starry night",
  rainy: "Rainy day",
  sunflower: "Sunflower field",
  chocolate: "Chocolate caramel",
  tropical: "Tropical fruit",
  gameboy: "Gameboy classic",
  pirate: "Pirate treasure",
  noir: "Monochrome noir",
  rainbow: "Rainbow pride",
  tokyo: "Neon Tokyo",
  egypt: "Egyptian gold",
  abyss: "Underwater abyss",
  sunrise: "Mountain sunrise",
  fire: "Fire blaze",
  storm: "Electric storm",
  stone: "Earth & stone",
  blackhole: "Black hole",
  strawberry: "Kawaii strawberry",
  lemonade: "Lemonade summer",
  rosegold: "Rose gold luxe",
  emerald: "Emerald royalty",
  holo: "Holographic",
  glitch: "Glitch",
  blueprint: "Blueprint",
  arcade: "Arcade CRT",
  corporate: "Corporate HQ",
  loft: "Startup loft",
  nightshift: "Night shift",
  cowork: "Cozy coworking",
  command: "Agent command center",
  servers: "Server room",
  circuit: "Circuit board",
  robots: "Robot workforce",
  diorama: "Isometric diorama",
  retro90s: "Retro 90s office",
  kanban: "Sticky-note board",
  skycampus: "Sky campus",
  hq: "Agentopia HQ",
  library: "Library nook",
  lounge: "Teal lounge",
};

export const LOGO_THEMES: LogoTheme[] = THEMES.map((id) => ({ id, label: THEME_LABELS[id] ?? id }));

/** A known theme id, or the first theme when the id is unknown. */
export function resolveLogoTheme(theme: string): string {
  return LOGO.themes[theme] ? theme : THEMES[0];
}

export interface LogoSizeOptions {
  maxCssWidth?: number;
  maxCssHeight?: number;
  /** Fill the available width (the sidebar rail) instead of snapping to whole device pixels. */
  fill?: boolean;
}

export interface LogoSize {
  cssWidth: number;
  cssHeight: number;
  crisp: boolean;
}

/**
 * Whole-number device-pixel scale for a core canvas of `coreWidth` x `coreHeight`,
 * like the original demo's `s = max(1, floor(available / logo.width))`. Below 1x it
 * falls back to a smooth fractional fit, because nearest-neighbor downscaling would
 * drop letter rows.
 */
export function logoSize(
  availableCssWidth: number,
  dpr: number,
  coreWidth: number,
  coreHeight: number,
  opts: LogoSizeOptions = {},
): LogoSize {
  const maxW = opts.maxCssWidth ?? Infinity;
  const maxH = opts.maxCssHeight ?? Infinity;
  const avail = Math.max(0, Math.min(availableCssWidth, maxW, maxH === Infinity ? Infinity : (maxH * coreWidth) / coreHeight));
  if (opts.fill) {
    // Pixelated only from 2x device scale; below that, uneven pixels are visible, so smooth.
    return { cssWidth: avail, cssHeight: (avail * coreHeight) / coreWidth, crisp: (avail * dpr) / coreWidth >= 2 };
  }
  const k = Math.floor((avail * dpr) / coreWidth);
  if (k >= 1) return { cssWidth: (coreWidth * k) / dpr, cssHeight: (coreHeight * k) / dpr, crisp: true };
  return { cssWidth: avail, cssHeight: (avail * coreHeight) / coreWidth, crisp: false };
}

export interface EdgeFade {
  xPercent: number;
  yPercent: number;
  mask: string;
}

/**
 * CSS mask that fades the canvas to transparent at all four edges, the way the demo's
 * stage does. Each fade ends inside the particle margin, so the letters never fade.
 */
export function edgeFade(marginX: number, marginY: number, coreWidth: number, coreHeight: number): EdgeFade {
  const x = (Math.min(marginX, coreWidth / 2) / coreWidth) * 100;
  const y = (Math.min(marginY, coreHeight / 2) / coreHeight) * 100;
  return {
    xPercent: x,
    yPercent: y,
    mask: `linear-gradient(to right, transparent 0%, #000 ${x}%, #000 ${100 - x}%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 ${y}%, #000 ${100 - y}%, transparent 100%)`,
  };
}
