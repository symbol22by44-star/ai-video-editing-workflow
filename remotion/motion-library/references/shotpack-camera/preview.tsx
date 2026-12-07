import React from 'react';
import {Composition, Folder} from 'remotion';
import {Basic3DScene} from './upstream/basic-3d-scene/Basic3DScene';
import {CursorFlyover} from './upstream/cursor-flyover/CursorFlyover';
import {GrazeFaceTour} from './upstream/graze-face-tour/GrazeFaceTour';
import {OverheadTabletopDrop} from './upstream/overhead-camera-moves/OverheadTabletopDrop';
import {TiltReveal} from './upstream/overhead-camera-moves/TiltReveal';
import {DroneDiveLanding} from './upstream/space-camera-moves/DroneDiveLanding';
import {ExplodedView} from './upstream/space-camera-moves/ExplodedView';
import {SteepTiltGlide} from './upstream/steep-tilt-glide/SteepTiltGlide';
import {BulletTimeFreezeOrbit} from './upstream/tension-camera-moves/BulletTimeFreezeOrbit';
import {DutchRollToLevel} from './upstream/tension-camera-moves/DutchRollToLevel';
import {PullBackIsolation} from './upstream/tension-camera-moves/PullBackIsolation';
import {SlowPushIn} from './upstream/tension-camera-moves/SlowPushIn';
import {Terminal3D} from './upstream/terminal-3d/Terminal3D';

export const ShotpackCameraPreviews = () => (
  <Folder name="Shotpack-Camera">
    <Composition id="SP-Basic3DScene" component={Basic3DScene} width={1920} height={1080} fps={30} durationInFrames={180}/>
    <Composition id="SP-CursorFlyover" component={CursorFlyover} width={1920} height={1080} fps={30} durationInFrames={180}/>
    <Composition id="SP-GrazeFaceTour" component={GrazeFaceTour} width={1920} height={1080} fps={30} durationInFrames={150}/>
    <Composition id="SP-OverheadTabletopDrop" component={OverheadTabletopDrop} width={1920} height={1080} fps={30} durationInFrames={141}/>
    <Composition id="SP-TiltReveal" component={TiltReveal} width={1920} height={1080} fps={30} durationInFrames={144}/>
    <Composition id="SP-DroneDiveLanding" component={DroneDiveLanding} width={1920} height={1080} fps={30} durationInFrames={150}/>
    <Composition id="SP-ExplodedView" component={ExplodedView} width={1920} height={1080} fps={30} durationInFrames={150}/>
    <Composition id="SP-SteepTiltGlide" component={SteepTiltGlide} width={1920} height={1080} fps={30} durationInFrames={120}/>
    <Composition id="SP-BulletTimeFreezeOrbit" component={BulletTimeFreezeOrbit} width={1920} height={1080} fps={30} durationInFrames={150}/>
    <Composition id="SP-DutchRollToLevel" component={DutchRollToLevel} width={1920} height={1080} fps={30} durationInFrames={140}/>
    <Composition id="SP-PullBackIsolation" component={PullBackIsolation} width={1920} height={1080} fps={30} durationInFrames={150}/>
    <Composition id="SP-SlowPushIn" component={SlowPushIn} width={1920} height={1080} fps={30} durationInFrames={150}/>
    <Composition id="SP-Terminal3D" component={Terminal3D} width={1920} height={1080} fps={30} durationInFrames={180}/>
  </Folder>
);
