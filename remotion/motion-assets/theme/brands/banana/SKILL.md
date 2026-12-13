---
name: banana-visual-editing
description: 当用户指定 BANANA、个人账号或这套现代黄白黑编辑式视觉时，读取独立品牌配置、检查原片与锁轴字幕、选择网格排版和动作，并为剪映交付准备适配样片。
---

# BANANA 视觉调用

1. 先读本目录的 [设计规范](DESIGN_GUIDELINES.md) 与 [包装配置](packaging.json)。客户上下文使用 `client: banana`。品牌色、字标和字体来自 [brand.json](brand.json)，字级与网格来自 [typography.json](typography.json)，动作顺序和阅读时间来自 [motion.json](motion.json)。涉及具体参考时查看对应原图。
2. 接到原片后，按项目说明确认本次是粗剪、审美样片还是正式包装。先看构图、口播关键词、实拍信息和字幕安全区，根据本片选择画幅。需要试风格时，选一个含开头观点、一个事实或 B-roll、一个自然停顿的实际片段。
3. 从文案和锁轴 SRT 选择需要表达的结构。观点用字报，分类或对比用信息页，关系用连接图，空间内容用真实素材或几何体。为每一处先写主视觉角色，再写触发词、起落点、稳定阅读时长及与字幕、声音的关系。
4. 从正式库优先查找兼容的 `themeContract` 资产。六个 BANANA 样板位于实验库，审美批准前用于局部试渲染。在项目根目录运行 `node remotion/motion-assets/library.mjs render MG-05-001 --context=remotion/motion-assets/theme/brands/banana/preview-context.json --draft --out=output/banana-review.mp4`。创建输出目录并选新文件名。可用 `--props=` 传入内容 JSON。媒体从 Remotion `public` 使用相对路径，填写真实来源和素材时长。
5. 试片里检查思源字形、阅读顺序、品牌色、图形连接、素材真实性及安全区。真实剪辑工程以剪映为出口。使用已经验证过的本地工作流和预设，保留人声、字幕和素材的可编辑轨道。正式库和正式工作流中的 BANANA 配置按实际人工验收结果启用。
