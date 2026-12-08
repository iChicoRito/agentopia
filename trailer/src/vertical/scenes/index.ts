import type {Scene, SceneId} from '../../types.ts';
import V01 from './V01-ColdOpen.tsx';
import V02 from './V02-OfficeAlive.tsx';
import V03a from './V03a-CharacterSelect.tsx';
import V03b from './V03b-AgentsAtWork.tsx';
import V04a from './V04a-OfficeBuilder.tsx';
import V04b from './V04b-Integrations.tsx';
import V06 from './V06-ThemeShowcase.tsx';
import V07b from './V07b-OfficeFinale.tsx';
import V08 from './V08-EndCard.tsx';

/** The vertical edition's scene map; the manifest lists the same ids for Node tests. */
export const verticalScenes: Partial<Record<SceneId, Scene>> = {
  '01': V01,
  '02': V02,
  '03a': V03a,
  '03b': V03b,
  '04': V04a,
  '04b': V04b,
  '06': V06,
  '07b': V07b,
  '08': V08,
};
