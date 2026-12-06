# 史可 · 项目作品集

三个独立自研的 AI / 数据智能体系统主页与案例展示，以及一页可打印总览。

- `index.html` — 项目总览（3 项 + 工程原则）
- `book-corpus/` — 长文档混合检索与 AI 伴读系统静态橱窗与 69s 录屏（源仓库 [sk123qaq/book-corpus](https://github.com/sk123qaq/book-corpus)）
- `data-analysis.html` — 数据分析 Skill 工作流案例（`data_analysis_pro` + 碳酸锂六主题实战审计 + 9 道硬 Gate）
- `video-pipeline.html` — 内容生产自动化流水线案例（ASR → 解说 → TTS → 剪辑 → 9 项门禁）
- `assets/overview-1page.pdf` — 1 页总览，可直接附件发送
- `assets/resume.pdf` — 简历

## 重新生成

页面是纯静态 HTML + 内联 CSS/JS，无构建步骤。

```bash
# 本地预览
python3 -m http.server 8899   # 打开 http://127.0.0.1:8899/index.html

# 重新导出 1 页总览 PDF（打印样式把内容压进 A4 一页）
google-chrome --headless=new --disable-gpu --no-pdf-header-footer \
  --print-to-pdf=assets/overview-1page.pdf http://127.0.0.1:8899/index.html
pdftoppm -png -r 100 assets/overview-1page.pdf /tmp/check   # 目视核对仍是 1 页

# 全站相对链接与大文件自检
node scripts/check-links.mjs
```
