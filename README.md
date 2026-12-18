# 中国象棋

在浏览器里下中国象棋。棋盘和规则在页面里，Pikafish 编成单线程 WebAssembly，在一个 Web Worker 里本地算棋。不需要安装，也不把局面送到服务器。

手机用 Safari 打开即可：先点棋子，再点高亮的格子。棋盘放在 `100dvh` 里，不横向滚动。

## 本地运行

```bash
npm install
npm run dev
```

浏览器打开终端里给出的地址。生产构建：

```bash
npm run build
npm run preview
```

引擎已经编好，放在 `public/engine/`。只有改了补丁才需要重编：

```bash
# 需要已激活的 Emscripten 3.1.74
npm run build:engine
```

## 引擎

| | |
|---|---|
| 引擎 | [Pikafish](https://github.com/official-pikafish/Pikafish) `f1b2208ba7fb92f72d5e36f40e17ccf1187fbde0`（2026-12-14） |
| 许可 | GPL-3，见 `public/engine/COPYING.txt` |
| 补丁 | `scripts/single-thread.patch`、`scripts/wasm_api.cpp` |
| 工具链 | Emscripten 3.1.74，wasm32，单线程 |
| 权重 | 官方 `master-net` 的 `pikafish.nnue`，放在 `public/__cursor/assets/`（不进 git），页面从 `/__cursor/assets/pikafish.nnue` 读取 |
| 权重校验 | sha256 `071aefc0730e124876a97609a4a75624d62fa5d3155858c9646a1a8272e9e458` |
| 权重许可 | `public/engine/NNUE-LICENSE.txt`（合法使用，未经许可不得商用，和 GPL 分开） |

构建**没有** `-pthread`，生成文件里也没有 `SharedArrayBuffer`。搜索在调用 `pikafish_command` 的那条 Worker 线程上跑完再返回，所以页面不需要 COOP/COEP。iOS Safari 能加载普通的单线程 WASM 和 Worker；这个构建用了 WASM SIMD，需要 iOS 16.4 或更新的系统。第一次要下载约 48 MB 的权重。

本仓库的开发机是 Linux，不能跑真机 iOS Safari。验收用的是 Chromium 的 iPhone 视口，外加 Node 里的 Worker 同款 WASM 冒烟测试。

## 测试

```bash
npm run test:rules
npm run smoke
```
