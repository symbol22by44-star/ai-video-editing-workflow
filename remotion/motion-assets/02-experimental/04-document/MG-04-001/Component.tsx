import type {Content} from './schema';
import type {ActionProgress} from '../../../web/keyframes.js';

export function Component({document,lines,focus,note,source,progress,action,scale:q,portrait}:Content & {progress:number;action?:ActionProgress;scale:number;portrait:boolean}) {
  const reveal=action?.('focus',.32)??Math.max(0,(progress-.32)/.68);
  const explain=action?.('reveal',.66)??Math.max(0,(progress-.66)/.34);
  return <div style={{display:'grid',inset:0,position:'absolute',
    gridTemplateColumns:portrait?'1fr':'minmax(0,1.85fr) minmax(0,1fr)',
    gridTemplateRows:portrait?'auto auto':'minmax(0,1fr)',alignContent:portrait?'start':undefined,
    alignItems:portrait?'start':'center',gap:(portrait?42:30)*q}}>
    <div style={{boxShadow:'var(--shadow)',alignSelf:portrait?'stretch':'center',
      background:'var(--finish)',border:'var(--border) solid var(--line)',
      borderRadius:'var(--radius)',padding:`${26*q}px ${26*q}px`,display:'flex',flexDirection:'column',justifyContent:'center',gap:16*q}}>
      <div style={{fontSize:28*q,fontWeight:760,borderBottom:'1px solid var(--line)',paddingBottom:10*q}}>{document}</div>
      {lines.map((line,index)=><div key={index} style={{position:'relative',display:'flex',gap:16*q,alignItems:'center',
        color:'var(--ink)',opacity:index===focus-1?1:1-.44*reveal,fontSize:(portrait?32:23)*q,padding:`${9*q}px ${10*q}px`}}>
        {index===focus-1 && <span style={{position:'absolute',inset:0,width:`${100*reveal}%`,borderLeft:`${4*q}px solid var(--accent)`,
          background:'var(--accent)',opacity:.24,borderRadius:'min(7px,var(--radius))'}}/>}
        <span style={{position:'relative',fontFamily:'var(--mono)',color:'var(--muted)'}}>{String(index+1).padStart(2,'0')}</span>
        <span style={{position:'relative',fontWeight:index===focus-1?700:500,overflowWrap:'anywhere'}}>{line}</span>
      </div>)}
      <div style={{color:'var(--muted)',fontSize:17*q,lineHeight:1.3,borderTop:'1px solid var(--line)',paddingTop:10*q}}>{source}</div>
    </div>
    <div style={{alignSelf:'center',opacity:explain,transform:`translateY(${(1-explain)*12*q}px)`,
      borderLeft:`${5*q}px solid var(--accent)`,paddingLeft:17*q,display:'grid',gap:12*q}}>
      <div style={{color:'var(--muted)',fontSize:20*q}}>第 {focus} 条 · 阅读提示</div>
      <div style={{fontSize:(portrait?42:34)*q,fontWeight:740,lineHeight:1.3,overflowWrap:'anywhere'}}>{note}</div>
    </div>
  </div>;
}
