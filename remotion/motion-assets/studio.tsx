import {Composition,registerRoot} from 'remotion';
import {Component} from './02-experimental/10-focus/MG-10-001/Component';
import {schema,sizes} from './02-experimental/10-focus/MG-10-001/schema';
import type {Props} from './02-experimental/10-focus/MG-10-001/schema';
import defaults from './02-experimental/10-focus/MG-10-001/default-props.json';
registerRoot(()=><Composition id="MG-10-001" component={Component} schema={schema}
  width={1080} height={1440} fps={30} durationInFrames={156} defaultProps={schema.parse(defaults)}
  calculateMetadata={({props}: {props:Props})=>({width:sizes[props.ratio][0],height:sizes[props.ratio][1],
    durationInFrames:Math.round(props.seconds*30)})}/>);
