# AGENTS.md

为在本仓库（`expub-soundfont` —— 跨项目通用的 SoundFont 切片与采样器 CDN 资产仓）工作的 AI agent 提供指引。权威契约与不变量见 `docs/SOUNDFONT_LIBRARY_SPEC.md`。

## 仓库定位与核心原则

**产物直接进 git，零构建部署。** 仓库内容 = 站点内容：push 后 jsDelivr / GitHub Pages / Cloudflare Pages 原样分发；首选 R2 层（`assets.guohub.top/soundfont/`，桶 `guohub-assets` 的 `soundfont/` 前缀）用 `node scripts/upload-r2.mjs` 按公网白名单增量同步（sha1 清单 `.r2-manifest.json`，gitignore）。任何一层都**不跑 Build**（否则 jsDelivr 两层失效）。

消费方（`midistage` / 交互电子书 / 乐谱应用）不复制任何 `.sf2`/`.wav` 文件，只按 CDN URL 与 `soundfonts.json`（或单包 `banks/<pack>/manifest.json`）按需懒加载、SHA-256 校验与本地缓存。

## 命令与 exdevai 治理

```bash
# 用 midistage-sf2-split 离线裁剪源 .sf2（从 sources/ 切到 banks/<pack>/）
cargo run --manifest-path ../midistage/Cargo.toml -p midistage-sf2-split -- \
  sources/<source>.sf2 --out banks/<pack> --namespace expub/<pack>

node scripts/generate-manifest.mjs      # 聚合 banks/ & samplers/ 生成根 soundfonts.json
exdevai verify soundfonts               # 7 项机械门禁校验（node scripts/check-soundfonts.mjs）
exdevai verify docs                     # 治理自检（exdevai check）
node scripts/upload-r2.mjs --dry-run    # 预演 R2 公网白名单上传清单
node scripts/upload-r2.mjs --since v0.1 # 差异增量上传 R2（推荐）
node scripts/verify-cdn.mjs             # 校验 R2 CORS 与缓存头
```

- **工单与写锁**：接手先跑 `exdevai handoff status`；有 `IN_PROGRESS` 工单时只改 `writable_paths` 内文件；临时文件放 `dev_temp/`，禁止硬编码 `/tmp/`。
- **提交纪律**：Conventional Commits；**显式 `git add <路径>`**（禁止 `git add -A` / `git add .`）；**绝对禁止 `git push`**（pre-push 钩子拦截，人类推送带 `EXDEVAI_ALLOW_PUSH=1`）。
- **Tag 不可变**：jsDelivr 按 `@vX.Y` 永久缓存，绝不 force 重指已推送 tag，新增或变更音色一律 bump 新 tag。
- **公开文案去个人品牌**：`README.md` 与 `index.html` 面向公开消费者，不写个人用户名/私有域名（保持通用占位符与 `expub-soundfont.pages.dev`）。

## 目录结构与单一事实源

```text
banks/<pack>/      按乐器裁片后的单乐器 .sf2 切片 + manifest.json（带 8 位内容哈希文件名）
samplers/<pack>/   单/多音区自定义采样器（.wav / .ogg / .flac）+ manifest.json
sources/           上游未裁剪原始大文件（.gitignore，不进 git）
scripts/           catalog.json（包级元数据与许可证台账）、generate-manifest.mjs、
                   check-soundfonts.mjs、upload-r2.mjs、verify-cdn.mjs
docs/              SOUNDFONT_LIBRARY_SPEC.md（权威规范与不变量）
soundfonts.json    自动生成的根 SoundAssetManifest v1（直接供 midistage loadSoundFontManifest 使用）
index.html         深色音色清单自检与检索页（动态读取 soundfonts.json）
CREDITS.md         全部入库音色/采样的上游来源与许可证台账
```

## 许可证红线（严禁违规）

- 仅允许入库**明确允许免费商用与再分发**的开源/公有领域音源（如 `MIT`、`Apache-2.0`、`CC0-1.0`、`Public Domain`、`BSD-3-Clause`、`CC-BY-4.0` 且已完整署名）。
- **严禁入库**商业收费采样库、游戏/ROM 拆包音色、无明确许可或禁止再分发的 `.sf2`/`.wav`，以及 `AGPL`/`GPL` 传染性资产。
- 每个包入库前必须在 `scripts/catalog.json` 与 `CREDITS.md` 同步登记原始出处、作者与精确许可证标识。
