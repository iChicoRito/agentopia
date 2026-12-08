import type {SceneId} from '../../types.ts';

/**
 * The vertical scene manifest, kept free of .tsx imports so Node tests can load it.
 * `scenes/index.ts` (bundler-only) maps these ids to the actual components.
 */
export const VERTICAL_SCENE_IDS = [
  '01', '02', '03a', '03b', '04', '04b', '06', '07b', '08',
] as const satisfies readonly SceneId[];
