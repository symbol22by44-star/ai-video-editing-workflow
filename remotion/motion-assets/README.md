# 个人动效资产库

在本机双击 [打开动效库.cmd](打开动效库.cmd)，或在项目根目录运行 `node remotion/motion-assets/server.mjs`，再访问 [动效档案台](http://127.0.0.1:3042/)。页面可以按类别和状态浏览，用名称、编号及关键词检索，播放 MP4、查看静帧、源码和来源，给参数化资产改参试渲染。用户通过审美验收后，可以正式导出 MP4。

| 目录 | 放什么 |
|---|---|
| `01-external` | 用户提供的 36 个外部案例，保存按项目分类的源码、离线预览、网页、来源和授权信息。六个上游入口及固定提交在 [参考索引](01-external/index.json)。 |
| `02-experimental` | 待验收的组件。包括 [柱状比较](02-experimental/01-data/MG-01-001/README.md)、[文件条款标注](02-experimental/04-document/MG-04-001/README.md)、[空间拆解](02-experimental/06-three-d/MG-06-001/README.md) 和 [证据聚光](02-experimental/10-focus/MG-10-001/README.md)。 |
| `03-production` | 用户验收后形成带版本、带审核哈希的正式副本。总索引是 [registry.json](registry.json)。 |
| `theme` | [全局设计变量与客户、项目配置](theme/README.md)，包含六种内置风格、品牌锁、审计和回归测试。 |

## 下次怎么用

在粗剪时间轴锁定后，按 [正式调用流程](SKILL.md) 选择客户、项目和已验收组件。三个新样板使用通用视觉风格，支持 3:4、9:16、16:9。打开动效详情改内容、做风格对比，再通过「审美验收」检查当前版本的基准预览并登记结论。

```powershell
node remotion/motion-assets/library.mjs list approved
node remotion/motion-assets/library.mjs inspect MG-10-001
node remotion/motion-assets/library.mjs render MG-10-001 --draft --out=证据聚光预览.mp4
```

动效名称、分类、版本和授权独立保存在本目录。换机时复制整个 `motion-assets`，可跳过临时渲染缓存 `.jobs`。若通过 Git 恢复，需要另从备份复制 `01-external/upstream` 的四个原始仓库。分类案例和授权存档使用相对路径，Shotpack 原码引用现有的 `remotion/motion-library/references/shotpack-camera`。先在 `remotion` 运行 `npm ci` 恢复依赖，并确认 Node.js 24、FFmpeg 和 Remotion 的浏览器运行环境可用。随资产备份所需字体及字体授权，跨设备渲染需检查本机中文字体。

`collect-references.py` 用于重新核对原始链接和固定提交。来源项目代码与案例演示素材各自按实际授权使用。离线静帧、当前样板及完整上游仓库均保留在本机供查看。
