# Shotpack Camera 镜头参考

这里收录 Camera & Space 分类的 10 组免费 Remotion 参考。源文件和动作说明在 `upstream` 里，共有 17 个实现变体。`upstream-index.json` 记录官方目录、下载地址、版本、文件大小和 SHA-256。来源为 [Camera & Space](https://getshotpack.com/category/camera) 与 [官方目录](https://getshotpack.com/api/catalog.json)。

## 在展厅查看

在本项目 `remotion` 目录沿用动效库展厅入口。在左侧打开 `Shotpack-Camera` 分组，可按原示例的 16:9 画幅播放 13 个镜头。每个预览保留官网示例的运动结构和实际用到的代码素材。

[代表镜头截图](previews/camera-overview.jpg) · [13 个镜头的本地渲染记录](previews/checked.json)

```powershell
node node_modules/@remotion/cli/remotion-cli.js studio motion-library/preview/index.tsx
```

| 镜头 | 本地状态 | 用在我们的片子里 |
| --- | --- | --- |
| [Basic 3D Scene](https://getshotpack.com/animations/basic-3d-scene) | 展厅 `SP-Basic3DScene` | 从三张卡片逐一讲条件，最后拉回总览。适合项目对比和流程解释。 |
| [Crash Zoom Punch](https://getshotpack.com/animations/crash-zoom-punch) | 两套运镜源码已归档，复用时接项目图片 | 快速落到金额、日期或条款。大幅推近用在语义落点，停稳后留给观众阅读。 |
| [Cursor Flyover](https://getshotpack.com/animations/cursor-flyover) | 展厅 `SP-CursorFlyover` | 用同一个镜头依次指向资料的不同区域。适合政策页面、房型图和网页介绍。 |
| [Depth Layer Moves](https://getshotpack.com/animations/depth-layer-moves) | 两套运镜源码和布局已归档，复用时接项目图片 | 用前后层的不同位移让截图有纵深。视差适合素材过场，变焦适合情绪转折。 |
| [Graze Face Tour](https://getshotpack.com/animations/graze-face-tour) | 展厅 `SP-GrazeFaceTour` | 贴近页面扫过一排信息。用于栏目或品牌展示，正文密集的原始政策页用更平稳的镜头。 |
| [Overhead Camera Moves](https://getshotpack.com/animations/overhead-camera-moves) | 展厅 `SP-TiltReveal`、`SP-OverheadTabletopDrop` | 先交代手上的几份资料，再进入其中一份，适合政策文件或对比素材。 |
| [Space Camera Moves](https://getshotpack.com/animations/space-camera-moves) | 展厅 `SP-ExplodedView`、`SP-DroneDiveLanding` | 用拆解或俯冲展示一个对象的结构，可以承担一段较重的解释。 |
| [Steep Tilt Glide](https://getshotpack.com/animations/steep-tilt-glide) | 展厅 `SP-SteepTiltGlide` | 斜侧巡览长页面，适合品牌或产品页。阅读条款时收小角度并保留平视停留。 |
| [Tension Camera Moves](https://getshotpack.com/animations/tension-camera-moves) | 展厅 `SP-BulletTimeFreezeOrbit`、`SP-DutchRollToLevel`、`SP-PullBackIsolation`、`SP-SlowPushIn` | 用慢推、回正或拉远强调转折和收尾，按实际口播节奏取一个动作。 |
| [Terminal 3D](https://getshotpack.com/animations/terminal-3d) | 展厅 `SP-Terminal3D` | 适合工具、技术操作和分步骤过程。 |

政策、数据和房产口播优先参考 Cursor Flyover、Overhead Camera Moves 和 Basic 3D Scene。用于 3:4 正片时，用实际资料重新选择镜头落点、阅读停留和蓝白配色。`preview.tsx` 是展厅入口，文案和绘图坐标保存在各示例的 TSX 中。

免费示例的源码和说明可以用于制作、修改自己的视频和产品。原始 TSX 作为独立模板包再分发受官方条款限制。带外部媒体的镜头使用自有或已授权的项目素材。 [Shotpack 使用条款](https://getshotpack.com/terms-of-service)
