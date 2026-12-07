import React from 'react';
import {Composition,registerRoot} from 'remotion';
import {BarComparison,barComparison} from '../components/BarComparison';

registerRoot(()=> <Composition id="ML-BarComparison" component={BarComparison} schema={barComparison.schema}
  width={1080} height={1440} fps={30} durationInFrames={120} defaultProps={barComparison.parse({})}/>);
