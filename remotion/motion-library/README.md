# Motion Library V0.1

面向财经解读、知识科普和纪实口播的 Remotion 动效库。动效设计交付组件 ID 和参数。剪辑执行沿用原有帧区间、字幕、素材与音乐决策。库使用项目已有的 Remotion 4.0.544、React 19.2.0 和 Zod 4。

## 打开展厅

下列命令在 AI剪辑工具的 remotion 目录运行。

```powershell
node node_modules/@remotion/cli/remotion-cli.js studio motion-library/preview/index.tsx
```

展厅有十一个独立的 ML 合成。选中组件后，在 Studio 的 Props 中修改内容、品牌、锚点、位置、宽度、缩放、对齐或速度。每个组件有 MP4 预览和 PNG 缩略图，位于 preview/renders。预览为 540 × 720，30 fps。常规组件 4 秒，GreeceMap 6 秒。BarComparisonVariant 展示浅色主题、不同位置、缩放、右对齐、加速和自定义共同刻度。

| 组件 | 重点参数 |
|---|---|
| KeywordFocus | context、keyword、detail |
| ContrastPair | title、first、second |
| ListReveal | title、items |
| NumberCounter | label、from、value、prefix、unit、decimals、caption |
| BarComparison | title、caption、items、unit、decimals、maxValue |
| ProcessFlow | title、steps |
| Timeline | title、events |
| RelationshipDiagram | title、nodes、edges |
| MediaFrame | title、src、kind、fit、aspectRatio、caption、source |
| DocumentHighlight | title、src、region、pageAspect、caption、source |
| GreeceMap | title、subtitle、markers、showNeighbors、showRelief、cameraPush |

catalog.json 由 registry.ts 和 approvals.json 生成。它包含每个组件的默认值、输入 JSON Schema、适合与排除场景、预览路径和审核状态。额外的跨字段约束见目录中的 constraints，运行时由相应 Zod schema 执行。组件文件导出的 TypeScript Props 类型允许省略有默认值的字段。

## 设计参数

- design/tokens.ts 管理字体、字号、留白和基准画幅。design/themes.ts 包含 maige、editorial 和 ivory。默认 maige 采用参考色板的品牌蓝 #0129E1 与白色 #FFFFFF，辅以浅蓝分隔和深灰蓝文字。accent 可覆盖主强调色。
- motion/primitives.ts 管理帧驱动曲线、入场、错峰与计数时长。speed 越大播放越快，staticLayout 可直接预览稳定帧。
- x、y 是锚点在画面中的归一化位置。maxWidth 按画幅宽度指定基础宽度上限，scale 在此基础上调整整体大小。alignment 调整组件内部文字。
- 文件素材先切成可读画面，放进现有 public 目录。src 是相对 public 的路径。DocumentHighlight 的 region 以该页左上角为原点，使用 0 到 1 的坐标。pageAspect 应对应实际裁切后的宽高比。

希腊地图采用 Natural Earth 1:50m 国界和 AWS Terrain Tiles 实际高程。标记使用经纬度，最多五处，支持左右引线、主标记和地形开关。

## Shotpack 镜头与空间参考

[Shotpack Camera 本地目录](references/shotpack-camera/README.md)收录镜头源码、使用说明和来源校验。展厅的 `Shotpack-Camera` 分组可以审阅可独立运行的示例。挑中运动方式后，使用项目自己的截图、文案、画幅和品牌配色制作具体镜头，再按动效库的审核流程入轨。

## 人工审核与生产准入

1. 审核员在展厅观看 MP4，检查稳定帧、中间帧和参数变体。
2. 审核员在 approvals.json 下以真实组件 ID 写入人工结论。通过项填写 status 为 approved，并填写 reviewer、UTC reviewedAt、与 registry.ts 一致的 revision 和 notes。退回项使用 rejected。
3. 更新目录。组件有影响视觉的修订时提高 revision，旧结论会自动视为 pending。若共用设计变更影响多个组件，各受影响组件都应提高版本。
4. 正式剪辑通过 production.tsx 的 MotionTrack 或下列独立 Alpha 导出执行。它们读取同一份审核记录，不使用剪辑计划自称的审核状态。未知、待审、退回或审核版本不一致的组件会报错并停止生产渲染。

```powershell
node motion-library/generate-catalog.cjs
node motion-library/generate-catalog.cjs --check
node motion-library/tests/run.cjs
node motion-library/render-previews.cjs
node motion-library/render-previews.cjs --pilot
```

## 接入现有剪辑计划

保留现有决策文件中的 component_id、decision、start_frame、end_frame 和 layout，把组件内容按 catalog.json 的字段填写到 params。fixtures/production-plan.json 给出对照样例。时间使用现有剪辑帧坐标，区间为左闭右开。时间轴提供总帧数 durationInFrames。布局可沿用 x_norm、y_norm、max_width_norm、scale、anchor、alignment，params 中明确传入的值优先。执行支持 motion.speed 和可选的 FADE_OUT 退出区间。其余设计字段保留在原有计划用于审稿。详细入场和发展节奏来自组件运动库。

| 现有技能 | 与组件库的连接 |
|---|---|
| Text Emphasis | 先在剪映时间轴核验原预设，给动效计划提供词组和已经占用的时间区间 |
| Motion Design | 同时查阅本库与本地 HyperFrames 组件目录，根据实际审核状态和项目需要选组件 |
| B-roll Selection | 动效完成后补入已选定并核验的实拍或资料，与现有 MediaFrame、DocumentHighlight 等动效对齐 |
| Rhythm Design | 提供镜头入出点、速度和可选淡出。音乐、音效及素材放置保持原流程处理 |

只有计划通过审核检查后，下面的正式命令才会生成 1080 × 1440 等计划指定画幅的透明素材。示例计划包含待审组件，交付时应触发拦截。

```powershell
node node_modules/@remotion/cli/remotion-cli.js render motion-library/production-entry.tsx MotionLibraryProduction motion-track.mov --props=motion-library/fixtures/production-plan.json --codec=prores --prores-profile=4444 --pixel-format=yuva444p10le --image-format=png
```
