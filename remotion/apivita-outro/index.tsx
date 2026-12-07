import {Composition, registerRoot} from 'remotion';
import {ApivitaOutro, outroSchema} from './ApivitaOutro';

const Root = () => (
  <Composition
    id="ApivitaOutro"
    component={ApivitaOutro}
    width={1080}
    height={1440}
    fps={30}
    durationInFrames={150}
    schema={outroSchema}
    defaultProps={{
      brand: 'APIVITA',
      englishLine: 'MEDITERRANEAN BEAUTY',
      philosophy: '来自希腊的自然之美',
      sourcing: '希腊本土 · 当地采购',
      invitation: '关注我们 · 直播间见',
    }}
  />
);

registerRoot(Root);
