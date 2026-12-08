import {Composition} from 'remotion';
import LogoSheet from './logos/LogoSheet';
import {OfficeReview} from './review/OfficeReview';
import {SceneReview} from './review/SceneReview';
import {Trailer} from './Trailer';
import {compositionFrames} from './timing';
import type {TrailerProps} from './types';
import {VerticalTrailer} from './vertical/VerticalTrailer';
import './styles.css';

const Main = (props: TrailerProps) => <Trailer {...props} cut="main" />;
const Cut60 = (props: TrailerProps) => <Trailer {...props} cut="60" />;
const Cut15 = (props: TrailerProps) => <Trailer {...props} cut="15" />;
const compositions = [['Main', 'main', Main], ['Cut60', '60', Cut60], ['Cut15', '15', Cut15]] as const;

const Vertical = (props: TrailerProps) => <VerticalTrailer {...props} />;
const verticalCompositions = [
  ['Vertical', 1080, 1920],
  ['Vertical720', 720, 1280],
  ['VerticalPreview', 540, 960],
] as const;

export function Root() {
  return <>
    {compositions.map(([id, cut, component]) => <Composition key={id} id={id} component={component}
      width={1920} height={1080} fps={30} durationInFrames={compositionFrames(cut)}
      defaultProps={{beatMarker: false}} />)}
    {verticalCompositions.map(([id, width, height]) => <Composition key={id} id={id} component={Vertical}
      width={width} height={height} fps={30} durationInFrames={compositionFrames('main')}
      defaultProps={{beatMarker: false}} />)}
    <Composition id="LogoSheet" component={LogoSheet} width={640} height={360} fps={30} durationInFrames={1} />
    <Composition id="OfficeReview" component={OfficeReview} width={1920} height={1080} fps={30} durationInFrames={300}
      defaultProps={{office: 'Garage Startup', zoom: 2, leads: 4, helpers: 3, warmup: 30}} />
    <Composition id="SceneReview" component={SceneReview} width={1920} height={1080} fps={30} durationInFrames={700}
      defaultProps={{scene: '02'}} />
  </>;
}
