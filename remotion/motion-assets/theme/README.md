# 多客户动效配置

| 层 | 文件 | 作用 |
|---|---|---|
| 通用动效 | `02-experimental`、`03-production` | 十二类组件的内容接口、构图、运动顺序及实现。主题兼容组件声明 `themeContract: 1`。 |
| 通用风格 | `theme/styles/*.json` | 每个风格独立声明需要覆盖的视觉和运动变量。初始含新闻纪录片、Apple 极简、商务财经、科技未来、生活方式、电影叙事。 |
| 客户配置 | `theme/clients/*.json` | 默认风格、品牌覆盖、锁定项和开放给项目的字段。麦哥保留黄白强调色，澄光设计与远岚科技为示例客户。 |
| 项目配置 | `theme/projects/*.json` | 客户、选用风格、本片主题变量和叙事节奏。`quarterly-explainer` 为示例。 |

独立视觉规范可把客户配置放在 `theme/brands/<客户>/brand.json`。BANANA 个人账号的 [品牌规范](brands/banana/DESIGN_GUIDELINES.md) 和 [样板预览](brands/banana/previews/README.md) 保存在这里。标为 `pending` 的独立品牌使用实验预览。

`resolver.mjs` 依次合并系统默认、风格、品牌、项目。临时基调与编辑属于项目级。单次动效填写内容字段，支持画幅覆盖的组件还可指定画幅。嵌套对象逐字段继承，设置颜色中的一个值会保留其他颜色。显式风格优先于项目风格，项目风格优先于品牌默认。客户锁定值必须在品牌配置中明确声明。项目字段范围由 `projectPaths` 约束，锁定项 `locks` 支持整组或精确字段。无效值、未知字段、跨客户项目、越权覆盖会返回具体错误。动画结构及关键顺序由代码决定，正式库用版本和快照校验。

`system.json` 定义色彩、字体、排版、形状、材质、光影、摄像机、节奏、视觉强度、标识、画幅与安全区。`stage.tsx` 实现通用外观和确定性的逐帧时序。`hold` 是阅读停留的目标下限。长度不足时，普通配置按总时长缩放节奏。涉及品牌锁定的时序时，会拒绝不足以容纳该节奏的时长。特别复杂的风格可以在同一资产内按风格扩展渲染策略，与资产版本一起验收。

## 在档案台编辑

动效台顶部的「关键帧曲线」可对照线性运动和缓动。使用「主题编辑与保存」中的「缓动 → 按动作分配」为不同动作单独选择曲线。详见[关键帧曲线与代码动画接入](关键帧曲线.md)。

顶部设置客户、风格、项目和基调。选择兼容动效时，改配置会自动生成一段 Remotion MP4。展开「主题编辑与保存」，可用颜色控件、字体下拉框和速度输入设置临时项目参数。选择保存类型后可编辑完整配置 JSON，填写唯一 `id` 和 `name`。保存同一编号会更新该配置。品牌标识图片的用法见 [logos](logos/README.md)。

展开动效详情的「同一动效 · 风格对比」，可看固定样片，再为 A、B 各选客户和风格，用当前内容渲染。固定样片保留首次验收画面的配置。测试渲染可以下载预览 MP4；正式视频要等样板进入正式库后导出。

## 命令行接入

项目上下文示例 `motion-context.json` 如下。

```json
{"client":"maige","project":"quarterly-explainer","style":"finance","tone":"reflective"}
```

```powershell
node remotion/motion-assets/library.mjs theme .\motion-context.json
node remotion/motion-assets/library.mjs list approved
node remotion/motion-assets/library.mjs render MG-04-001 --context=.\motion-context.json --props=.\content.json --out=.\文件条款预览.mp4 --draft
node --test remotion/motion-assets/theme/resolver.test.mjs
```

剪辑调用先解析一次项目配置，再从正式库选择匹配的动效 ID，填入文案和内容，运行无 `--draft` 的渲染。每次运行把实际 `props.json`、已解析的 `theme.json` 保存在 `.jobs` 的任务目录。交付工程时保留此次数据及最终素材路径以便复核。原版 `MG-10-001` 继续用原先的 `theme` 内容参数。

## 参考与后续迁移

运行 `python remotion/motion-assets/theme/audit-upstream.py` 可生成 [静态检查结果](upstream-audit.json)，按参考 ID 或上游文件检索颜色、字体、布局、光影和运动参数的候选行号。已支持参数的上游组件，下一步做薄封装。依赖其原始舞台、资源解析或三维灯光的组件，先做独立适配验证。原码及授权记录继续保存在 `01-external`，各样板在自己的 `reference` 目录登记来源。
