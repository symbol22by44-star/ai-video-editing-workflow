import type {Content} from './schema';
import type {ActionProgress} from '../../../web/keyframes.js';

export function Component({rows,unit,source,progress,action,scale:q,portrait}:Content & {progress:number;action?:ActionProgress;scale:number;portrait:boolean}) {
  const maximum=Math.max(...rows.map(row=>row.value));
  const magnitude=10**Math.floor(Math.log10(maximum/4));
  const step=Math.ceil(maximum/4/magnitude)*magnitude;
  const domain=4*step;
  const ticks=Array.from({length:5},(_,i)=>Number((i*step).toPrecision(6)));
  return <div style={{position:'absolute',inset:0,display:'flex',flexDirection:'column',gap:18*q}}>
    <div style={{flex:portrait?'0 1 70%':1,background:'var(--finish)',border:'var(--border) solid var(--line)',
      borderRadius:'var(--radius)',boxShadow:'var(--shadow)',padding:30*q,display:'flex',flexDirection:'column',minHeight:0}}>
      <div style={{display:'grid',gridTemplateColumns:portrait?'26% 1fr':'19% 1fr',alignItems:'end',gap:12*q}}>
        <span style={{color:'var(--muted)',fontSize:20*q}}>{unit}</span>
        <div style={{display:'flex',justifyContent:'space-between',fontFamily:'var(--mono)',fontSize:19*q,color:'var(--muted)'}}>
          {ticks.map(tick=><span key={tick}>{tick}</span>)}
        </div>
      </div>
      <div style={{position:'relative',flex:1,display:'grid',gridTemplateRows:`repeat(${rows.length},1fr)`,marginTop:12*q,minHeight:0}}>
        {rows.map((row,index)=>{
          const bar=action? action('data',index*.08) : Math.min(1,Math.max(0,(progress-index*.08)/(1-index*.08)));
          const emphasis=row.value===maximum;
          return <div key={index} style={{display:'grid',gridTemplateColumns:portrait?'26% 1fr':'19% 1fr',alignItems:'center',gap:12*q,minHeight:0}}>
            <div style={{fontSize:24*q,fontWeight:emphasis?700:500,overflowWrap:'anywhere'}}>{row.label}</div>
            <div style={{position:'relative',height:'100%',display:'flex',alignItems:'center',backgroundImage:'linear-gradient(90deg, var(--line) 1px, transparent 1px)',backgroundSize:'25% 100%',borderRight:'1px solid var(--line)'}}>
              <div style={{width:`${100*row.value/domain*bar}%`,height:`${38+(emphasis?15:0)}%`,maxHeight:77*q,
                background:emphasis?'var(--accent)':'var(--muted)',opacity:emphasis?1:.62,borderRadius:'min(8px,var(--radius))'}}/>
              <span style={{position:'absolute',right:8*q,top:5*q,fontSize:25*q,fontFamily:'var(--mono)',color:'var(--ink)',fontWeight:700,opacity:bar}}>
                {row.value}
              </span>
            </div>
          </div>;
        })}
      </div>
    </div>
    <div style={{fontSize:19*q,color:'var(--muted)'}}>{source}</div>
  </div>;
}
