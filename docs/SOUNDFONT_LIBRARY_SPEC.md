# SOUNDFONT_LIBRARY_SPEC — expub-soundfont 协议与机械不变量

`expub-soundfont` 是跨站点共享的 SoundFont 切片与采样器 CDN 资产仓库。**产物直接入库、零构建部署**，经五层 CDN（R2 首选 + Cloudflare Pages + GitHub Pages + jsDelivr 主域 / fastly）对外分发，并向 `midistage` 及交互书消费方提供机器可读的单一事实源 `soundfonts.json`。

状态：**权威规范**（由 `node scripts/check-soundfonts.mjs` / `exdevai verify soundfonts` 机械把关）。

---

## 1. 分发与兼容红线

1. **零构建分发**：仓库内静态文件即站点内容，不引入部署期构建步骤（否则 jsDelivr 两层立即失效）。
2. **内容寻址与向后兼容**：单乐器切片文件名默认带 8 位 SHA-256 哈希（`bank000-prog000.<sha8>.sf2`），已发布 `id` 与切片内容不可静默破坏；内容变更须生成新哈希文件并 bump 新 tag。
3. **Tag 不可变**：jsDelivr 按 `@vX.Y` 永久缓存，禁止 force 重指已推送 tag。
4. **许可证红线**：仅接受明确允许免费商用与再分发的开源/公有领域音源；每个包必须在 `scripts/catalog.json` 与 `CREDITS.md` 同步登记许可证与上游出处。

---

## 2. 目录与双兼容清单规范

三类分区布局：

| 目录 | 定位 | 子包清单 |
|---|---|---|
| `banks/<pack>/` | 按 `(bank, program)` 裁片后的单乐器 `.sf3` / `.sf2` 包 | `banks/<pack>/manifest.json`（由 `midistage-sf2-split --namespace expub/<pack>` 生成） |
| `samplers/<pack>/` | 单/多音区采样器（`.wav` / `.ogg` / `.mp3` / `.flac`） | `samplers/<pack>/manifest.json`（`SoundAssetManifest` v1） |
| `synths/<pack>/` | 声明式 0 KB 算法合成器预设（`.synth.json`） | `synths/<pack>/manifest.json`（`SoundAssetManifest` v1，`kind: "synth"`） |

`banks/<pack>/manifest.json` 的每条记录同时满足两种消费协议：
- **`SplitManifestSoundBankProvider`（GM 自动切片协议）**：`bank`、`program`、`name`、`file`、`bytes`、`sha256`；
- **`SoundAssetManifest` v1（`midistage` 命名共享协议）**：`id`、`kind`（`"sf2"` / `"sample"` / `"synth"`）、`label`、`file`、`sizeBytes`、`sha256`（采样器另可携带 `sampleConfig` / `sampleFormat`）。

根文件 `soundfonts.json` 由 `node scripts/generate-manifest.mjs` 扫描全部 `banks/*/manifest.json`、`samplers/*/manifest.json` 与 `synths/*/manifest.json` 确定性聚合生成，每条记录的 `file` 规范化为相对仓库根的正斜杠路径（如 `banks/gm-lite/bank000-prog000.a1b2c3d4.sf3` 或 `synths/expub-core/pluck-pipa.synth.json`）。

---

## 3. 7 项机械不变量（`check-soundfonts.mjs`）

1. **根清单一致**：`soundfonts.json` 与 `buildRootManifest()` 确定性输出逐字节一致。
2. **全局 `id` 唯一**：全部 `banks/` 与 `samplers/` 聚合后不得出现重复或空白 `id`。
3. **零死链**：每条记录引用的 `file` 必须 100% 指向磁盘真实存在的文件。
4. **SHA-256 与体积精确吻合**：磁盘实际文件字节的 SHA-256 与 `byteLength` 必须与清单中 `sha256` / `sizeBytes` 严格一致。
5. **零孤儿音频文件**：`banks/` 与 `samplers/` 下所有 `.sf2`/`.wav`/`.ogg`/`.mp3`/`.flac` 文件都必须被其所在包的 `manifest.json` 引用。
6. **许可证与出处台账完备**：每个存在的子包必须在 `scripts/catalog.json` 中登记 `pack`、`zone`、`namespace`、`label`、`license`（位于白名单许可集合）、`origin`（HTTPS URL）。
7. **R2 公网白名单零泄漏**：`scripts/upload-r2.mjs` 显式白名单绝不允许上传 `.githooks/`、`handoffs/`、`AGENTS.md`、`exdevai.toml`、`scripts/*.mjs`、`sources/` 等内部文件，且必须覆盖全部公开资产。

---

## 4. R2 上传白名单边界

仅允许上传至 R2（`r2://<your-r2-bucket>/soundfont/`）：
- `soundfonts.json`、`index.html`
- `banks/<pack>/manifest.json`、`banks/<pack>/*.{sf2,sf3}`
- `samplers/<pack>/manifest.json`、`samplers/<pack>/**/*.{wav,ogg,mp3,flac}`
- `synths/<pack>/manifest.json`、`synths/<pack>/*.synth.json`
