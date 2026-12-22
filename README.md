# expub-soundfont

跨项目通用的 **SoundFont 切片与多音区采样器 CDN 资产库**（零构建分发，原生对接 `midistage`）。

按乐器把体积庞大的 `.sf2` / `.sf3` 裁成独立的微型 Ogg Vorbis `.sf3` 切片（文件名自带 8 位 SHA-256 哈希，支持永久不可变缓存），并统一收纳 `.wav` / `.ogg` 采样器。任何交互电子书、网页乐谱或 Tauri 应用都可以直接通过 CDN 按需懒加载单乐器切片，**不需要把几十 MB 音色重复打包进书包或仓库**。权威规范见 [docs/SOUNDFONT_LIBRARY_SPEC.md](docs/SOUNDFONT_LIBRARY_SPEC.md)。

## 已收录音色包（55 个音色包：54 套 SF3 + 1 套 0 KB 算法合成器 / 507 条记录 / ~284 MB）

### 1. 通用 GM1 + 经典 GS/行进鼓机全套（每套按乐器/鼓机独立切片按需懒加载）

| 音色包 | 命名空间 | 切片数 | 总大小 | 单切片最大体积 | 许可证 | 适用场景 |
|---|---|---|---|---|---|---|
| `banks/gm-generaluser` | `expub/gm-generaluser` | 141（含 13 套 GS 鼓机） | 18.92 MB | 0.88 MB | GeneralUser GS v2.0 | **极速轻量首选**：含 808/909、Dance、Electronic、Jazz、Brush、Orchestral、SFX |
| `banks/gm-fluid` | `expub/gm-fluid` | 140（含 12 套鼓机/行进鼓） | 51.78 MB | 9.22 MB | MIT | 经典 FluidR3Mono 均衡音质（含 TR-808、Brush、行进鼓） |
| `banks/gm-musescore` | `expub/gm-musescore` | 140（含 12 套鼓机/行进鼓） | 88.31 MB | 13.84 MB | MIT | MuseScore 官方高配通用音色（含 TR-808、Brush、行进鼓） |

### 2. 中国民乐 / 东方传统乐器包（全部 `CC0-1.0`）

| 音色包 | 命名空间 | 乐器 | 切片数 | 体积 |
|---|---|---|---|---|
| `banks/erhu` | `expub/erhu` | 二胡（半音阶立体声实录） | 1 | 1.08 MB |
| `banks/guzheng` | `expub/guzheng` | 中国古筝（D2–D6 实录） | 1 | 0.53 MB |
| `banks/zither-dantranh` | `expub/zither-dantranh` | 东方筝 · 越南筝（拨奏 + 摇指，筝族） | 2 | 2.23 MB |
| `banks/dizi` | `expub/dizi` | 中国竹笛（C 调 8 音实录） | 1 | 0.84 MB |
| `banks/xiao` | `expub/xiao` | 中国洞箫（长音 + 颤音） | 2 | 1.67 MB |
| `banks/suona` | `expub/suona` | 中国唢呐（长音 + 颤音双力度） | 2 | 2.13 MB |
| `banks/gong-chinese` | `expub/gong-chinese` | 中国大锣、木鼓、木鱼与碰铃 | 1 | 0.83 MB |

### 3. 复古硬件单机鼓机 & 棚录原声鼓（总计 6 台独立鼓机 + 模拟合成鼓）

| 音色包 | 命名空间 | 鼓机 / 鼓组 | 切片数 | 体积 | 许可证 |
|---|---|---|---|---|---|
| `banks/drum-tr808` | `expub/drum-tr808` | Roland TR-808（GM 鼓组 + 808 Sub Bass） | 2 | 0.26 MB | CC0-1.0 |
| `banks/drum-linndrum` | `expub/drum-linndrum` | LinnDrum LM-2（1982 经典 80s 鼓机） | 1 | 0.22 MB | Public Domain |
| `banks/drum-cr78` | `expub/drum-cr78` | Roland CompuRhythm CR-78（1978 模拟鼓机） | 1 | 0.17 MB | Public Domain |
| `banks/drum-tr505` | `expub/drum-tr505` | Roland TR-505（1986 PCM 鼓机） | 1 | 0.21 MB | Public Domain |
| `banks/drum-mrk2` | `expub/drum-mrk2` | Maestro Rhythm King MRK-2 | 1 | 0.18 MB | Public Domain |
| `banks/drum-synth-fp` | `expub/drum-synth-fp` | 模拟合成打击乐（FreePats） | 1 | 0.22 MB | CC0-1.0 |
| `banks/drum-acoustic-muldjord` | `expub/drum-acoustic-muldjord` | MuldjordKit 棚录多力度真鼓 | 1 | 20.46 MB | CC-BY-4.0 |

### 4. 独立精品单乐器 / 管弦声部包（1 乐器 1 包，按需秒载）

| 音色包 | 命名空间 | 乐器 | 切片数 | 体积 | 许可证 |
|---|---|---|---|---|---|
| `banks/piano-salamander-c5` | `expub/piano-salamander-c5` | Yamaha C5 · Salamander Grand Piano V3（4 力度轻量版） | 1 | 13.77 MB | CC-BY-3.0 |
| `banks/piano-headroom-c3` | `expub/piano-headroom-c3` | Headroom Piano（Yamaha C3 三角钢琴，5 力度近距） | 1 | 17.87 MB | CC-BY-4.0 |
| `banks/piano-ydp` | `expub/piano-ydp` | Yamaha Disklavier Pro 音乐会三角钢琴 | 1 | 9.99 MB | CC-BY-3.0 |
| `banks/piano-upright-yamaha` | `expub/piano-upright-yamaha` | Yamaha 立式钢琴（VCSL 3 力度立体声） | 1 | 3.13 MB | CC0-1.0 |
| `banks/piano-upright-kw` | `expub/piano-upright-kw` | Kawai 立式钢琴 | 1 | 0.80 MB | CC0-1.0 |
| `banks/piano-cp80` | `expub/piano-cp80` | Yamaha CP-80 电声三角钢琴（4 力度） | 1 | 2.69 MB | CC-BY-3.0 |
| `banks/ep-fm` | `expub/ep-fm` | Yamaha DX7 风格 FM 电钢 1（4 档） | 4 | 6.58 MB | CC0-1.0 |
| `banks/ep-fm2` | `expub/ep-fm2` | Yamaha DX7 风格 FM 电钢 2（清亮版） | 1 | 1.18 MB | CC0-1.0 |
| `banks/organ-church` | `expub/organ-church` | 教堂管风琴（Aeolus） | 1 | 1.09 MB | CC0-1.0 |
| `banks/organ-drawbar` | `expub/organ-drawbar` | Hammond 拉杆电风琴 | 1 | 0.41 MB | CC0-1.0 |
| `banks/guitar-spanish` | `expub/guitar-spanish` | 西班牙古典吉他 | 1 | 1.45 MB | CC0-1.0 |
| `banks/guitar-electric-clean` | `expub/guitar-electric-clean` | 清音电吉他（FSBS） | 1 | 0.80 MB | CC0-1.0 |
| `banks/guitar-electric-jazz` | `expub/guitar-electric-jazz` | 爵士电吉他（FSBS） | 1 | 0.46 MB | CC0-1.0 |
| `banks/ukulele` | `expub/ukulele` | 尤克里里（含拍板/闷音） | 1 | 0.30 MB | CC0-1.0 |
| `banks/bass-finger` | `expub/bass-finger` | Yamaha RBX 指弹电贝斯 | 1 | 0.31 MB | CC0-1.0 |
| `banks/bass-picked` | `expub/bass-picked` | Yamaha RBX 拨片电贝斯 | 1 | 0.31 MB | CC0-1.0 |
| `banks/bass-lately` | `expub/bass-lately` | 90s Lately Bass（Yamaha TX81Z FM） | 1 | 0.39 MB | CC0-1.0 |
| `banks/strings-violin` | `expub/strings-violin` | 交响小提琴组（VSCO-2） | 1 | 1.88 MB | CC0-1.0 |
| `banks/strings-cello` | `expub/strings-cello` | 交响大提琴组（VSCO-2） | 1 | 2.11 MB | CC0-1.0 |
| `banks/harp-concert` | `expub/harp-concert` | 音乐会竖琴（Versilian） | 1 | 0.81 MB | CC0-1.0 |
| `banks/harp-folk` | `expub/harp-folk` | 凯尔特民谣竖琴（VCSL 双力度） | 1 | 4.49 MB | CC0-1.0 |
| `banks/flute-concert` | `expub/flute-concert` | 音乐会长笛（VSCO-2） | 1 | 1.41 MB | CC0-1.0 |
| `banks/clarinet` | `expub/clarinet` | 独奏单簧管 | 1 | 0.75 MB | CC0-1.0 |
| `banks/sax-tenor` | `expub/sax-tenor` | 次中音萨克斯（VCSL） | 1 | 1.15 MB | CC0-1.0 |
| `banks/trumpet` | `expub/trumpet` | 音乐会小号（VSCO-2） | 1 | 1.64 MB | CC0-1.0 |
| `banks/recorder` | `expub/recorder` | 木质竖笛（3 预设） | 3 | 1.92 MB | CC0-1.0 |
| `banks/ocarina` | `expub/ocarina` | 陶笛 | 1 | 0.35 MB | CC0-1.0 |
| `banks/marimba` | `expub/marimba` | 音乐会马林巴（VCSL） | 1 | 1.00 MB | CC0-1.0 |
| `banks/vibraphone` | `expub/vibraphone` | 音乐会颤音琴（硬/软槌） | 2 | 2.53 MB | CC0-1.0 |
| `banks/xylophone` | `expub/xylophone` | 木琴（VCSL） | 1 | 0.44 MB | CC0-1.0 |
| `banks/timpani` | `expub/timpani` | 交响定音鼓（VCSL） | 1 | 1.97 MB | CC0-1.0 |
| `banks/tubular-bells` | `expub/tubular-bells` | 管钟（VCSL） | 1 | 0.74 MB | CC0-1.0 |
| `banks/wind-chimes` | `expub/wind-chimes` | 风铃、铃树与旋律手铃（VCSL，2 预设） | 2 | 2.73 MB | CC0-1.0 |
| `banks/glockenspiel` | `expub/glockenspiel` | 交响钟琴（VCSL 三力度） | 1 | 1.32 MB | CC0-1.0 |
| `banks/hang-drum` | `expub/hang-drum` | D 小调手碟 | 1 | 2.24 MB | CC0-1.0 |
| `banks/kalimba` | `expub/kalimba` | 卡林巴拇指琴 | 1 | 0.83 MB | CC0-1.0 |
| `banks/percussion-world` | `expub/percussion-world` | 世界打击乐（卡宏/邦戈/康加） | 1 | 1.70 MB | CC0-1.0 |

### 5. 0 KB 算法合成器预设包（`synths/expub-core/`，全部 24 预设合计 ~14 KB，MIT）

搭配 `midistage` 原生 / WASM 同源五合一算法合成核，**零音频下载即可凑齐完整「四大件（钢琴 / 吉他 / 提琴弦乐 / GM 鼓组）+ Pad」与民乐拨弦**，并支持与 `.sf3` / Sampler 轨道同曲混排：

| 算法内核 | 消费 ID | 特点 |
|---|---|---|
| **物理建模钢琴 / 吉他 / 拨弦** | `piano-physical-grand`、`piano-bright-stage`、`guitar-steel-acoustic`、`guitar-electric-clean`、`pluck-nylon-guitar`、`pluck-pipa`、`pluck-guzheng`、`pluck-harp` | Karplus-Strong 分数延迟线 + 双弦微失谐（Unison）+ 琴槌塑形 + 木质琴体共鸣 |
| **提琴 / 弦乐 / VA 减法模拟** | `violin-bowed-solo`、`strings-ensemble`、`va-warm-pad`、`va-analog-bass`、`va-super-lead`、`va-synth-brass` | 双 PolyBLEP 振荡器 + 延迟起颤 + 木质琴体共振峰 + 谐振滤波，实时响应 `CC74` / `CC71` |
| **GM 合成鼓机（`drum_kit`）** | `drum-kit-808`、`drum-kit-acoustic` | 完整 GM 键位（35–81）：Kick/Snare/Clap/6 频金属踩镲（含开闭镲互切）/Tom/Crash/Ride/Cowbell |
| **4-op FM** | `fm-wind-chimes`、`fm-glass-bells`、`fm-dx-epiano`、`fm-punch-bass` | 4 算子相位调制，晶莹风铃/玻璃钟琴/DX 电钢/FM 贝斯 |
| **Chiptune** | `chip-square-lead`、`chip-pwm-arp`、`chip-triangle-bass`、`chip-retro-noise` | NES 方波/三角波/脉宽琶音/LFSR 复古噪声 |

## 怎么消费（搭配 `midistage`）

### 方式一：按命名 `id` 清单按需加载 + 预加载进度条（推荐）

根清单 `soundfonts.json`（及各子包 `banks/<pack>/manifest.json`、`samplers/<pack>/manifest.json`）均遵循 `midistage` 的 **`SoundAssetManifest` v1** 协议，自带 `id`、`file`、`sizeBytes`、`sha256`、`label`：

```ts
import { createPlayer } from "midistage"

const player = await createPlayer()

// 1. 加载总清单或单个音色包清单（仅几 KB，不立刻下载音频）
await player.loadSoundFontManifest("https://expub-soundfont.pages.dev/soundfonts.json")

// 2. 可选：查询离线缓存状态 & 并发预下载所需乐器（带进度条与 SHA-256 完整性校验）
const status = await player.inspectSoundFontsOffline(["expub/piano-upright-kw/0-0-upright-piano-kw"])
if (!status.isFullyReady) {
  await player.preloadSoundFonts({
    ids: ["expub/piano-upright-kw/0-0-upright-piano-kw"],
    onProgress: (p) => console.log(`${Math.round(p.ratio * 100)}% ${p.currentId}`),
  })
}

// 3. 曲谱轨道写 `soundFontId: "expub/piano-upright-kw/0-0-upright-piano-kw"` 或 SMF 轨道名写 `@sf:expub/piano-upright-kw/0-0-upright-piano-kw`
//    未预载的音色也会在 loadMidi / loadScore 时自动按需拉取并跨曲共享内存。
```

### 方式二：标准 GM MIDI 按 `(bank, program)` 自动切片懒加载

如果播放标准 `.mid`（未写自定义 `@sf:<id>` 标签），直接把任意 `banks/<pack>/manifest.json` 传给 `SplitManifestSoundBankProvider`：

```ts
import { createPlayer, SplitManifestSoundBankProvider } from "midistage"

const player = await createPlayer({
  soundBankProvider: new SplitManifestSoundBankProvider({
    manifestUrl: "https://expub-soundfont.pages.dev/banks/gm-generaluser/manifest.json",
  }),
})
```

### 方式三：离线静态打包 + 在线 CDN 双模兜底（自动区分 Tauri 原生 vs 网页环境）

不同运行环境的本地打包位置不同：
- **纯网页 / ExPubBook（`--target web`）**：物化到 `<app>/public/soundfonts/`，由浏览器 HTTP 静态提供；
- **Tauri 2 桌面/移动端（`--target tauri`）**：物化到 `<app>/src-tauri/resources/soundfonts/` 并写入 `tauri.conf.json` 的 `bundle.resources`，运行时由 Rust 插件通过 `tauri::path::BaseDirectory::Resource` + `std::path::PathBuf` 跨平台零拷贝直读磁盘，免 HTTP fetch 与 IPC 搬运。

```bash
# 查看全部音色包及体积
node scripts/bundle-offline.mjs --list

# 网页 / 电子书项目：物化到 public/soundfonts/
node scripts/bundle-offline.mjs --target web --app-dir ../my-web-app \
  --packs piano-upright-kw,erhu,drum-tr808 --clean

# Tauri 2 应用：物化到 src-tauri/resources/soundfonts/
node scripts/bundle-offline.mjs --target tauri --app-dir ../my-tauri-app \
  --packs piano-ydp,erhu,drum-tr808 --clean
```

同一份业务代码同时适配 Tauri 与纯网页（`midistage` 自动区分环境：Tauri 优先走 `tauriLocal` 原生磁盘零拷贝，纯网页自动跳过 `tauriLocal` 走 `localManifestUrl`，未打包音色自动回落 CDN）：

```ts
await player.loadSoundFontManifest({
  tauriLocal: { baseDir: "resource", manifestPath: "soundfonts/soundfonts.json" },
  localManifestUrl: "/soundfonts/soundfonts.json",
  fallbackManifestUrls: [
    "https://expub-soundfont.pages.dev/soundfonts.json",
    "https://fastly.jsdelivr.net/gh/<owner>/expub-soundfont@v0.1/soundfonts.json",
  ],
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
banks/<pack>/      按乐器裁片后的单乐器 .sf3 / .sf2 切片 + manifest.json
samplers/<pack>/   单/多音区自定义采样器（.wav / .ogg / .flac）+ manifest.json
synths/<pack>/     0 KB 声明式算法合成器预设（*.synth.json）+ manifest.json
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
