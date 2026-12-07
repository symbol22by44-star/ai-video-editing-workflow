import {Composition} from "remotion";
import {z} from "zod";
import {DeveloperChecklist} from "./DeveloperChecklist";
import {MaigeCardMotion} from "./MaigeCardMotion";
import {MaigeLogoReveal, MaigeLogoRevealDemo} from "./MaigeLogoReveal";
import {MaigeAgencyPromotion, MaigeAgencyResponsibility} from "./MaigeAgencyMotion";
import {AgencyPromotionRefined, AgencyResponsibilityRefined} from "./MaigeAgencyEditorial";
import {MaigeMotionPilot} from "./motion/MaigeMotionPilot";

export const Root = () => (
  <>
    <Composition id="MaigeMotionPilot" component={MaigeMotionPilot}
      width={1080} height={1440} fps={30} durationInFrames={633}
      schema={z.object({accent: z.string(), first: z.string(), second: z.string(), staticLayout: z.boolean()})}
      defaultProps={{accent: "#0060E8", first: "创造就业", second: "更有效拉动经济增长", staticLayout: false}} />
    <Composition id="AgencyResponsibilityRefined" component={AgencyResponsibilityRefined}
      width={1080} height={1440} fps={30} durationInFrames={129}
      schema={z.object({title:z.string(),name:z.string(),result:z.string()})}
      defaultProps={{title:"房产委托",name:"独家代理",result:"责任清晰"}} />
    <Composition id="AgencyPromotionRefined" component={AgencyPromotionRefined}
      width={1080} height={1440} fps={30} durationInFrames={198}
      schema={z.object({title:z.string(),scenario:z.string(),conclusion:z.string()})}
      defaultProps={{title:"推广动力",scenario:"一种多家代理情形",conclusion:"签独家约"}} />
    <Composition
      id="MaigeAgencyResponsibility"
      component={MaigeAgencyResponsibility}
      width={1080}
      height={1440}
      fps={30}
      durationInFrames={231}
      schema={z.object({title: z.string(), selected: z.string(), result: z.string(), accent: z.string()})}
      defaultProps={{title: "房产委托", selected: "独家代理", result: "责任清晰", accent: "#0060E8"}}
    />
    <Composition
      id="MaigeAgencyPromotion"
      component={MaigeAgencyPromotion}
      width={1080}
      height={1440}
      fps={30}
      durationInFrames={239}
      schema={z.object({title: z.string(), scenario: z.string(), conclusion: z.string(), accent: z.string()})}
      defaultProps={{title: "推广动力", scenario: "多家代理的情形", conclusion: "签独家约", accent: "#0060E8"}}
    />
    <Composition
      id="DeveloperChecklist"
      component={DeveloperChecklist}
      width={1080}
      height={1440}
      fps={30}
      durationInFrames={312}
      schema={z.object({
        title: z.string(),
        accent: z.string(),
        speakerFile: z.string(),
      })}
      defaultProps={{
        title: "核实开发商",
        accent: "#197AFF",
        speakerFile: "developer-checklist-speaker.mp4",
      }}
    />
    <Composition
      id="MaigeCardMotion"
      component={MaigeCardMotion}
      width={1080}
      height={1440}
      fps={30}
      durationInFrames={132}
      schema={z.object({
        title: z.string(),
        team: z.string(),
        project: z.string(),
        avatar: z.string(),
      })}
      defaultProps={{
        title: "核实开发商",
        team: "工程师 · 设计师 · 施工团队",
        project: "在建项目 · 自有楼盘",
        avatar: "maige-motion-avatar.jpg",
      }}
    />
    <Composition
      id="MaigeLogoReveal"
      component={MaigeLogoReveal}
      width={1080}
      height={1440}
      fps={60}
      durationInFrames={240}
      schema={z.object({
        name: z.string(),
        serviceLine: z.string(),
        accent: z.string(),
        avatar: z.string(),
      })}
      defaultProps={{
        name: "希腊麦哥",
        serviceLine: "专业看希腊",
        accent: "#0066DF",
        avatar: "maige-reveal-portrait-1.jpg",
      }}
    />
    <Composition
      id="MaigeLogoRevealDemo"
      component={MaigeLogoRevealDemo}
      width={1080}
      height={1440}
      fps={60}
      durationInFrames={960}
    />
  </>
);
