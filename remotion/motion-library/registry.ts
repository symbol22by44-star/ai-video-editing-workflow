import React from 'react';
import {z} from 'zod';
import {barComparison} from './components/BarComparison';
import {contrastPair,keywordFocus,listReveal,numberCounter} from './components/Editorial';
import {documentHighlight,mediaFrame} from './components/Media';
import {processFlow,relationshipDiagram,timeline} from './components/Structure';
import {greeceMap} from './components/GreeceMap';
import approvals from './approvals.json';

export const libraryVersion='0.1.0';
type Meta={
  title:string;
  purpose:string;
  applicable:string[];
  exclusions:string[];
  constraints?:string[];
};
type Definition<S extends z.ZodType<unknown,Record<string,unknown>>> = {
  schema:S;
  parse:(props:unknown)=>z.output<S>;
  Component:(props:z.input<S>)=>React.JSX.Element;
};
function entry<S extends z.ZodType<unknown,Record<string,unknown>>>(definition:Definition<S>,meta:Meta,revision=2){
  const {schema,parse,Component}=definition;
  return {
    ...definition,...meta,revision,
    defaults:parse({}),
    render:(params:unknown)=>{
      const validated=parse(params);
      // Runtime parsing proves the output is safe to render as the input on these schemas.
      return React.createElement<z.input<S>>(Component,validated as z.input<S>);
    },
  };
}

export const registry={
  KeywordFocus:entry(keywordFocus,{
    title:'关键词强调',purpose:'用局部揭示突出一句话的核心词。',
    applicable:['术语引入','核心观点','关键限定词'],exclusions:['整句字幕','无信息增量的重复'],
  }),
  ContrastPair:entry(contrastPair,{
    title:'两项对照',purpose:'先展示参照，再揭示并列差异。',
    applicable:['概念辨析','条件差别','逻辑纠正'],exclusions:['两组以上','要求比较数量比例'],
  }),
  ListReveal:entry(listReveal,{
    title:'逐项清单',purpose:'揭示同一层级的两至五条信息。',
    applicable:['核查要点','并列条件','注意事项'],exclusions:['强因果或时间顺序','超过五项'],
  }),
  NumberCounter:entry(numberCounter,{
    title:'核心数字',purpose:'展示单个具有口径及单位的数值变化。',
    applicable:['总量','差额','单项趋势结论'],exclusions:['多项比较','随时间分布'],
  }),
  BarComparison:entry(barComparison,{
    title:'条形对比',purpose:'用零起点和共同尺度比较两个至五个数值。',
    applicable:['同口径项目比较','同单位数量差异'],exclusions:['混合单位','负值','密集时间序列'],
    constraints:['maxValue 须大于零，且不小于任何一项。未指定时使用数据最大值，全零时使用 1。'],
  }),
  ProcessFlow:entry(processFlow,{
    title:'流程推进',purpose:'按执行顺序呈现步骤和连接。',
    applicable:['办事步骤','审核流程','服务交接'],exclusions:['并行分支','循环流程'],
  }),
  Timeline:entry(timeline,{
    title:'事件时间线',purpose:'沿时间轴逐个揭示日期与事件。',
    applicable:['项目进程','事件回顾','政策演进'],exclusions:['未知日期','无时间关系的并列项'],
    constraints:['日期用 YYYY-MM-DD，按非递减顺序排列。同日多事件可以按叙事排序。'],
  }),
  RelationshipDiagram:entry(relationshipDiagram,{
    title:'关系图',purpose:'以有向连线展示节点间的具体关系。',
    applicable:['角色责任','服务对接','已知或明确标注的待核实关系'],exclusions:['不可核实的因果','复杂拓扑'],
    constraints:['节点 ID 唯一且位置不重叠。关系引用不同的现有节点，同方向仅一条。'],
  }),
  MediaFrame:entry(mediaFrame,{
    title:'资料框',purpose:'包装既有图片或无声视频，并显示可选来源。',
    applicable:['已选定的实拍或资料','上下文插图'],exclusions:['未获授权的素材','把示意图冒充现场'],
    constraints:['src 为 public 下的相对路径；视频模式必须传 src。预览默认用内部示意图。'],
  }),
  GreeceMap:entry(greeceMap,{
    title:'希腊地形定位图',purpose:'由地形轮廓推进到希腊及重点城市，依次揭示定位标注。',
    applicable:['希腊房产区位','雅典或其他希腊城市导入','旅行与企业落地解说'],
    exclusions:['精确导航','施工或地籍定位','将图中标注当作实际道路'],
    constraints:['标记使用经纬度，最多五处。箭头仅指向地理位置。底图为 1:50m 区域示意。'],
  },1),
  DocumentHighlight:entry(documentHighlight,{
    title:'文件聚焦',purpose:'在文件局部逐渐聚焦高亮信息。',
    applicable:['公告原文','合同或条款','资料举证'],exclusions:['扫描件中无法辨认的段落','未经裁切的敏感信息'],
    constraints:['src 为 public 下的相对路径。region 对应素材左上角坐标，pageAspect 须与裁好的页面一致。'],
  }),
} as const;

export type MotionId=keyof typeof registry;
export type MotionParams<I extends MotionId>=z.input<(typeof registry)[I]['schema']>;
export const motionIds=Object.keys(registry) as MotionId[];
export function isMotionId(value:string):value is MotionId {
  return Object.hasOwn(registry,value);
}

const reviewEntry=z.strictObject({
  status:z.enum(['approved','rejected']),reviewer:z.string().trim().min(2),
  reviewedAt:z.iso.datetime(),revision:z.number().int().positive(),
  notes:z.string().trim().min(1),
});
export const reviewSchema=z.record(z.string(),reviewEntry);
export type ReviewLedger=z.input<typeof reviewSchema>;
const ledger=reviewSchema.parse(approvals);
export function reviewFor(id:MotionId, records:ReviewLedger=ledger) {
  const result=reviewEntry.safeParse(records[id]);
  if(!result.success || result.data.revision!==registry[id].revision) return {status:'pending' as const};
  return result.data;
}
export function resolveProduction(id:string,params:unknown){
  if(!isMotionId(id)) throw new Error('未知动效组件 '+id);
  if(reviewFor(id).status!=='approved') throw new Error('人工审核未通过，生产入口拒绝 '+id);
  return registry[id].render(params);
}

export function buildCatalog(){
  return {
    version:libraryVersion,
    components:motionIds.map((id)=>{
      const {title,purpose,applicable,exclusions,schema,defaults,revision,...rest}=registry[id];
      return {
        id,title,purpose,applicable,exclusions,revision,
        constraints:'constraints' in rest?rest.constraints:[],
        parameters:z.toJSONSchema(schema,{io:'input',target:'draft-2020-12'}),
        defaults,studioComposition:'ML-'+id,
        preview:{video:'preview/renders/'+id+'.mp4',thumbnail:'preview/renders/'+id+'.png'},
        review:reviewFor(id),
      };
    }),
  };
}
