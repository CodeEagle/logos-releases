# Logos Releases (`CodeEagle/logos-releases`)

《言灵大陆：异乡旅人》公开持续构建与测试验收仓库，基于 [PocketFlutter/pocket-releases](https://github.com/PocketFlutter/pocket-releases) 官方独立 Release SDK 运行 GitHub Actions 流水线。

## 工作流说明

`.github/workflows/logos-source-ci.yml` 支持按固定提交哈希触发两阶段全链路验收：

- **`compliance`**：行数上限（`<= 1,000` 行）、零 DOM/Web 全局对象及静态数据同步检查。
- **`pocket-sdk-build-and-test`**：安装最新稳定版 Pocket Release SDK，依次执行 `npm run check`、`npm run lint`、`npm test`、`npm run build`、`npm run build:mobile` 与 `npm run build:web`，输出字节码 ABI 与产物体积摘要。
