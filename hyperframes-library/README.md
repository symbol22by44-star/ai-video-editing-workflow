# HyperFrames Library V0.1

本库归档你选中的 HyperFrames 官方动效。每条记录对应一个官方组件 ID 和一个固定的 Git 提交。预览默认使用官方内容、画布比例和配色。

## 查阅和入库

打开 [catalog.json](./catalog.json) 查看分类、适用场景、官方变量、可编辑源码线索、依赖、许可证、预览路径和审核状态。所有文件路径都以库根目录为起点。首批资产可先看 [缩略图总览](./preview-grid.jpg)。

在库目录运行以下命令。常规入库同时生成独立 Composition、MP4 和 PNG 缩略图。

```powershell
node workflow.mjs add https://hyperframes.heygen.com/catalog/blocks/lt-color-block
node workflow.mjs list
node workflow.mjs inspect lt-color-block
```

- 已在库的同一组件或同一提交会去重。归档新版本时加 `--new-version`。官网目录链接使用当时的上游版本，GitHub 组件链接可以指定要归档的提交。
- `components/<id>/<commit>/original/` 保留官方 CLI 安装的源码、依赖、安装回执、清单和许可证。源码快照带 SHA-256 完整性校验。
- `components/<id>/<commit>/previews/<attempt>/` 保存该次独立预览。生成时在预览副本内挂载组件、解析资源路径，并本地保存已识别的固定版本运行时。保留布局、默认内容和颜色。MP4 用于审阅，透明交付由生产导出流程生成。
- `parameters.official` 来自官方清单或源码声明。静态扫描列出的文件是编辑线索。调整后，应审核实际画面、关键帧和可用时长。
- 官方项目代码的许可证依据见源文件目录。样例照片、地图、音效、字体、模型和外部脚本需按各自来源核对。品牌令牌保存在 `brands/maige.json`，只在另行制作品牌派生稿时按组件实际支持的参数应用。

## 渲染失败和重试

需要 Node.js、HyperFrames 官方启动器，以及 Chrome、FFmpeg 和 FFprobe。脚本固定使用已验证的 HyperFrames CLI 0.10.0，并自动查找本机剪辑项目的已有依赖。没有共享环境时，可将 FFmpeg/FFprobe 加入 PATH，通过 `HYPERFRAMES_BROWSER_PATH` 指定 Chrome，并用安装了 npm 的 Node.js 启动。

失败时，`logs/<attempt>/failure.json` 记录阶段、具体原因和对应 CLI 日志。源码已归档的组件可直接重跑预览。

```powershell
node workflow.mjs preview <ID>
# 官方片段缺少可运行的 demo 时，提供自备的独立预览宿主
node workflow.mjs preview <ID> --preview-html <本地HTML路径>
```

自备宿主会复制为预览项目的 `index.html`，可引用已归档在项目内的原始素材路径。相对依赖应存在于该项目。需要变动原视觉、内容或品牌时，应在独立派生稿中完成并重新核对预览。

## 人工审核与 Remotion

只有实际收到人工确认后才记录批准。审核依赖具体组件版本、预览 Composition 和画面文件的哈希。每个新组件或新版本入库后的状态是 `pending`。

```powershell
node workflow.mjs review <ID> --revision <提交SHA> --approve --reviewer "<人工审核人>" --note "<确认记录>"
node workflow.mjs export <ID> --revision <提交SHA>
```

`export` 只接受仍与审核快照一致的已批准版本。使用隔离副本渲染，并将 ProRes 4444 MOV 和 `remotion-cue.json` 一起发布到 `remotion-public/`。ProRes 可保留 alpha，画面原本绘制的实色背景也会保留。

将生成的 `hyperframes-library/<id>/<commit>/asset.mov` 放入 Remotion 的 `public`，在剪辑 Composition 中引入 [HyperFramesOverlay.tsx](./remotion/HyperFramesOverlay.tsx)。使用 cue 指定片段，通过 `from`、`x`、`y`、`scale` 和 `fit` 安排叠加。默认静音，由现有时间轴负责音频与最终视频合成。

```tsx
<HyperFramesOverlay cue={cue} from={120} x={0} y={80} scale={0.9} />
```

现有 Remotion 动效库、文字模板、音乐和素材决策流程继续从各自入口执行。
