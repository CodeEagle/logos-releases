# Logos Releases (`CodeEagle/logos-releases`)

《言灵大陆：异乡旅人》公开持续构建与测试验收仓库，基于 [PocketFlutter/pocket-releases](https://github.com/PocketFlutter/pocket-releases) 官方独立 Release SDK 运行 GitHub Actions 流水线。

## 自动化验收与 Release / Pages 发布流程

`.github/workflows/logos-source-ci.yml` 支持按固定提交哈希触发全链路验收与可玩版本发布：

- **`compliance`**：行数上限（`<= 1,000` 行）、零 DOM/Web 全局对象及静态数据同步检查。
- **`pocket-sdk-build-and-test`**：安装最新稳定版 Pocket Release SDK，依次执行 `npm run check`、`npm run lint`、`npm test`、`npm run build`、`npm run build:mobile` 与 `npm run build:web`，擦除私有源码目录后自动发布 **GitHub Release**（含完整浏览器可玩压缩包与原生 Guest 资产包）并推送 `gh-pages`。
- **`deploy-pages`**：自动将可玩 WebAssembly 构建部署至本仓库 GitHub Pages 在线验收台，打开即可直接在浏览器中试玩验收。
