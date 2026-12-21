# expub-soundfont

跨项目通用的 **SoundFont 切片与多音区采样器 CDN 资产库**（零构建分发，原生对接 `midistage`）。

按乐器把体积庞大的 `.sf2` 裁成独立的微型切片（文件名自带 8 位 SHA-256 哈希，支持永久不可变缓存），并统一收纳 `.wav` / `.ogg` 采样器。任何交互电子书、网页乐谱或 Tauri 应用都可以直接通过 CDN 懒加载，**不需要把几十 MB 音色重复打包进书包或仓库**。权威规范见 [docs/SOUNDFONT_LIBRARY_SPEC.md](docs/SOUNDFONT_LIBRARY_SPEC.md)。

## 怎么消费（搭配 `midistage`）

### 方式一：按命名 `id` 清单按需加载 + 预加载进度条（推荐）

根清单 `soundfonts.json`（及各子包 `banks/<pack>/manifest.json`、`samplers/<pack>/manifest.json`）均遵循 `midistage` 的 **`SoundAssetManifest` v1** 协议，自带 `id`、`file`、`sizeBytes`、`sha256`、`label`：

```ts
import { createPlayer } from "midistage"

const player = await createPlayer()

// 1. 加载总清单或单个音色包清单（仅几 KB，不立刻下载音频）
await player.loadSoundFontManifest("https://expub-soundfont.pages.dev/soundfonts.json")

// 2. 可选：查询离线缓存状态 & 并发预下载所需乐器（带进度条与 SHA-256 完整性校验）
const status = await player.inspectSoundFontsOffline(["expub/gm-lite/0-0-piano"])
if (!status.isFullyReady) {
  await player.preloadSoundFonts({
    ids: ["expub/gm-lite/0-0-piano"],
    onProgress: (p) => console.log(`${Math.round(p.ratio * 100)}% ${p.currentId}`),
  })
}

// 3. 曲谱轨道写 `soundFontId: "expub/gm-lite/0-0-piano"` 或 SMF 轨道名写 `@sf:expub/gm-lite/0-0-piano`
//    未预载的音色也会在 loadMidi / loadScore 时自动按需拉取并跨曲共享内存。
```

### 方式二：标准 GM MIDI 按 `(bank, program)` 自动切片懒加载

如果播放标准 `.mid`（未写自定义 `@sf:<id>` 标签），直接把任意 `banks/<pack>/manifest.json` 传给 `SplitManifestSoundBankProvider`：

```ts
import { createPlayer, SplitManifestSoundBankProvider } from "midistage"

const player = await createPlayer({
  soundBankProvider: new SplitManifestSoundBankProvider({
    manifestUrl: "https://expub-soundfont.pages.dev/banks/gm-lite/manifest.json",
  }),
})
```

### 五层 CDN 镜像

五层源目录结构完全一致，可按需选择或组成降级链：

| 源 | URL 前缀 | 特点 |
|---|---|---|
| R2 自有域名 | `https://<your-r2-domain>/soundfont/` | **首选**：自有域名走 Cloudflare 边缘，缓存与 CORS 自控 |
| Cloudflare Pages | `https://expub-soundfont.pages.dev/` | 独立冗余，跟 `main` 分支即时更新 |
| jsDelivr 主域 | `https://cdn.jsdelivr.net/gh/<owner>/expub-soundfont@v0.1/` | 海外最快；按 tag 永久缓存 |
| jsDelivr 大陆优化域 | `https://fastly.jsdelivr.net/gh/<owner>/expub-soundfont@v0.1/` | **大陆用户推荐** |
| GitHub Pages | `https://<owner>.github.io/expub-soundfont/` | 最终兜底，跟 `main` 分支 |

> **缓存约定**：切片文件名自带 8 位内容哈希（如 `bank000-prog000.a1b2c3d4.sf2`），可安全 `immutable` 长期缓存；jsDelivr 镜像务必引用不可变 tag（`@vX.Y`），不要用 `@main`。

## 目录结构

```text
banks/<pack>/      按乐器裁片后的单乐器 .sf2 切片 + manifest.json
samplers/<pack>/   单/多音区自定义采样器（.wav / .ogg / .flac）+ manifest.json
sources/           上游未裁剪源音色（.gitignore，不进 git）
scripts/           catalog.json（包级元数据与许可证台账）、generate-manifest.mjs、
                   check-soundfonts.mjs、upload-r2.mjs、verify-cdn.mjs
docs/              SOUNDFONT_LIBRARY_SPEC.md（规范与机械不变量）
soundfonts.json    自动生成的根 SoundAssetManifest v1（单一事实源）
index.html         音色清单预览与节点自检页
CREDITS.md         全部音源的作者、原始链接与许可证声明
```

## 接入新音色包（切片流程）

1. 核验上游音源许可证（仅接受 `MIT`、`Apache-2.0`、`CC0-1.0`、`Public Domain`、`BSD`、`CC-BY-4.0` 等允许再分发的自由/开源许可），将源 `.sf2` 放入被忽略的 `sources/`。
2. 使用 `midistage-sf2-split` 离线按乐器裁片并生成双兼容 `manifest.json`：
   ```bash
   cargo run --manifest-path ../midistage/Cargo.toml -p midistage-sf2-split -- \
     sources/gm-lite.sf2 --out banks/gm-lite --namespace expub/gm-lite
   ```
3. 在 `scripts/catalog.json` 与 `CREDITS.md` 登记包元信息、出处与许可证。
4. 重新生成根清单并跑全量门禁：
   ```bash
   node scripts/generate-manifest.mjs
   exdevai verify soundfonts
   exdevai verify docs
   ```
5. 确认门禁全绿并 commit 后，增量同步 R2（`node scripts/upload-r2.mjs --since <prev-ref>`）并校验 CORS/缓存（`node scripts/verify-cdn.mjs`），最后 bump 新 tag 发布。

## 许可证说明

本仓库脚本与元数据采用 `MIT OR Apache-2.0`；所有入库音色与采样的原始版权与许可证均单独列明于 [CREDITS.md](CREDITS.md)。
