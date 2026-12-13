import type {Content} from './schema';
import type {ActionProgress} from '../../../web/keyframes.js';

type Camera={perspective:number;tilt:number;yaw:number;depth:number};

export function Component({layers,progress,action,scale:q,portrait,camera,intensity}:Content & {
  progress:number;action?:ActionProgress;scale:number;portrait:boolean;camera:Camera;intensity:number;
}) {
  const view=action?.('camera')??progress;
  const tilt=camera.tilt+24*view;
  const yaw=camera.yaw-(1-view)*15*intensity;
  const distance=camera.depth*q*progress;
  return <div style={{position:'absolute',inset:0,display:'grid',gap:26*q,
    gridTemplateColumns:portrait?'1fr':'minmax(0,1.55fr) minmax(0,1fr)',
    gridTemplateRows:portrait?'minmax(0,64%) auto':'minmax(0,1fr)'}}>
    <div style={{position:'relative',minHeight:0,perspective:camera.perspective*q,
      background:'repeating-linear-gradient(0deg, transparent 0 32px, var(--line) 33px, transparent 34px)',
      borderBottom:'1px solid var(--line)'}}>
      <div style={{position:'absolute',left:'50%',top:portrait?'56%':'59%',width:portrait?'66%':'70%',height:portrait?'55%':'71%',
        transform:`translate(-50%,-50%) rotateX(${tilt}deg) rotateZ(${yaw}deg)`,transformStyle:'preserve-3d'}}>
        {[2,1,0].map(index=><div key={index} style={{position:'absolute',inset:0,
          transform:`translateZ(${(2-index)*(distance+9*q)}px)`,transformStyle:'preserve-3d'}}>
          <div style={{position:'absolute',inset:0,transform:`translateZ(${-6*q}px) translateY(${9*q}px)`,
            background:'var(--line)',borderRadius:'var(--radius)',boxShadow:'var(--shadow)'}}/>
          <div style={{position:'absolute',inset:0,border:`${2*q}px solid var(--accent)`,background:index===0?'var(--finish)':'var(--surface)',
            borderRadius:'var(--radius)',padding:22*q,display:'flex',gap:18*q,alignItems:'center',color:'var(--ink)'}}>
            <div style={{fontFamily:'var(--mono)',fontSize:37*q,color:'var(--accent)'}}>{String(index+1).padStart(2,'0')}</div>
            <div style={{flex:1}}>
              <div style={{fontSize:24*q,fontWeight:700}}>{layers[index].label}</div>
              <div style={{marginTop:12*q,height:3*q,width:`${75-index*15}%`,background:'var(--line)'}}/>
            </div>
          </div>
        </div>)}
      </div>
    </div>
    <div style={{display:'grid',alignContent:'center',gap:12*q}}>
      {layers.map((layer,index)=><div key={index} style={{borderBottom:'1px solid var(--line)',padding:`${11*q}px 0`,
        display:'grid',gridTemplateColumns:`${46*q}px 1fr`,opacity:Math.min(1,.2+progress*(1.2-index*.12))}}>
        <div style={{fontFamily:'var(--mono)',color:'var(--accent)',fontSize:22*q}}>{String(index+1).padStart(2,'0')}</div>
        <div>
          <div style={{fontSize:26*q,fontWeight:750}}>{layer.label}</div>
          <div style={{fontSize:20*q,marginTop:3*q,color:'var(--muted)'}}>{layer.detail}</div>
        </div>
      </div>)}
    </div>
  </div>;
}
