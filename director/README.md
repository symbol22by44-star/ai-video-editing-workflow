# 视频导演台 V2.0

## 口播选点与模板调用

字幕提供日期地名、分组依据、时段对照或留言动作时，按实际口播位置找对应镜头。已有字体作用相同时，先留出阅读时间。计划列出每个使用或保留口播的位置及理由。

这一步从两份本地组件目录核对模板。日期、标题和时段标牌可选 HyperFrames 的色块名条，指定词组可用光标标注，分组和时间对照可用 Remotion 的对应组件。HyperFrames 在项目派生稿中替换文字、颜色和尺寸，沿用已有动画，并记录原始版本。

在工作区运行以下命令。填写实际字幕路径、片长及输出目录。需要避让已有字效时传入当前草稿里的位点 JSON。

~~~powershell
.\run-director.ps1 motion-plan --srt "口播字幕.srt" --duration 71 --out "动效试剪" --emphasis "文字强调位点.json" --render
~~~

用执行表直接指定镜头时，通过 `--brief` 传入锚点、配色和各组件的内容参数。输出 `motion_plan.json` 以及按位点存放的透明 MOV 和模板来源记录。


[导演总控 Skill](../presets/video-director/SKILL.md) 管理整片的设计方案、时间轴、审批和质检。现有粗剪程序、剪映预设、本地音频库及两套动效目录继续使用自己的入口和审核记录。

## 打开项目

双击 `打开导演台.cmd`，或从工作区运行 `./run-director.ps1`。自动打开《独家代理与推广动力》的本地导演台。指定其他工作副本时用 `node director/cli.mjs serve --project "项目目录" --open`。终端显示真实的监听地址。`Ctrl+C` 关闭服务。

每个项目导出的 `director-board.html` 可直接打开做便携审阅。它可以改镜头和导出 JSON。正式审批、同目录写入和分段媒体读取使用本地服务。导出后可用 `import` 导入修改；影音仍取原本地文件。

时间轴展示 14 条轨道。选镜头查看原台词、设计、取舍和卡点。选事件可以看参数或修改视觉范围，锁轴的音乐、字幕和留白保持只读。资产页可预览已有的短片、配乐和音效，查看预设封面、来源与授权。审核页有三个备选创意方向、两轮评价记录和方案审批。

## 项目文件与审批

| 文件 | 用途 |
| --- | --- |
| `director-plan.json` | 唯一导演输入。保存章节、镜头、多轨事件、资产引用、转章和审批历史。 |
| `design-spec.md` | 品牌、字幕、构图、缓动、素材密度和声音的项目目标。变更后重新审批。 |
| `asset-registry.json` | 引用本地素材、原生预设及引擎组件，登记授权、审核和版本。 |
| `time-mapping.json` 与 `retimed.srt` | 从导演方案导出。字幕保留毫秒定位，画面以统一帧坐标编排。 |
| `execution-plan.json` | 按既定阶段拆给专业 Skills 和实际执行器。 |
| `motion-decisions.json`、`motion-storyboard.md`、`motion-plan.json`、`motion-qc.json` | 动效候选、逐段决策、分镜、入轨参数及实际预览检查。 |
| `qc-report.json` 与 `critique.json` | 真实成片指标、抽帧证据、两种来源的独立判断及具体返修状态。 |

音乐骨架确认只锁定该时间轴。人工批准明确的导演方案后，会生成带版本和摘要的冻结文件。对已试用组件可登记确切渲染文件的本片批准，原库仍按自己的版本审核。锁轴变化走新的工作副本。正式渲染保存方案副本、可编辑剪映工程和 Remotion 声画合成文件。麦哥套装和字体强调由剪映原生工程呈现。

后期音效可在事件 `params` 中设置 `source_in_ms` 和 `source_duration_ms`。例如有起势和尾音的扫风可从源文件第 100 毫秒读取 950 毫秒。所选区间的波形峰仍与确认的动作帧对齐。短提示音沿用默认的 220 毫秒取样。实际取样长度和峰位写入 `sfx_selection.json`，复听时可定位原素材。

## 常用命令

```powershell
# 审稿快照及下游数据
node director/cli.mjs board
node director/cli.mjs compile
node director/cli.mjs validate

# 样片的两段图解原型
node director/cli.mjs preview --ids RM-FEE,RM-PROMO

# 只在实际收到对明确版本的人工同意后登记
node director/cli.mjs review --decision approve --by "审核人" --note "实际审核依据"
node director/cli.mjs approve-visuals --ids RM-FEE,RM-PROMO,HF-CHAPTER --by "审核人" --note "实际审过的版本与意见"
node director/cli.mjs validate --production
node director/cli.mjs render --out "renders/V2-首轮"

# 对剪映实际导出的文件再次质检
node director/cli.mjs qc --film "剪映导出.mp4" --execution "执行记录.json"
node director/cli.mjs critique --input "成片人工评分与返修.json"
```

`init` 接受已有计划、规格和本地资产表。导入便携版的编辑使用 `import --input ... --by ... --note ...`。默认端口为 48760，占用时可传 `--port 0`。项目的执行环境使用已锁定的 Remotion 依赖及工作区 FFmpeg。原生工程接入已验证的麦哥三章节复合片段。剪映安装器由操作员按需运行，成片需在实际剪映版本打开和导出后另行验收。

自动质检可查帧数、时间戳、黑场、低运动候选、音频真峰值、响度和疑似异常静音。人物遮挡、资料准确、字幕可读性、运动自然和声音质感以真实预览和听审为准。正式评审按十项评分，低项对应独立返修任务。当前可自动执行的返修包括真峰值超限的总线衰减，可通过 `repair-headroom` 对同轮合成输出复测。其他修改按负责 Skill 执行并保留人工依据。

系统依赖本地源素材和资产。对照样片中的音乐、音效和库存画面以内部试剪用途登记，公开发布另核实际授权。

## 验证

```powershell
node --test director/tests/workflow.test.mjs
node director/cli.mjs validate --production
```

测试写入独立工作副本，包含 49 条字幕、50 帧留白、正式审批阻拦、冻结摘要、修改后的状态重置、原型批准的范围和三轮返修上限。实际用户项目的同意状态以自己的台账为准。
