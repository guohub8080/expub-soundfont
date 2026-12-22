#!/usr/bin/env node
/**
 * 按需静态物化脚本：从本地 expub-soundfont 仓库或远程 CDN 镜像中精准挑选指定音色包 / 切片，
 * 输出到目标项目的 public/soundfonts/ 或 Tauri bundle resources 目录，实现断网零秒加载。
 *
 * 用法示例：
 *   node scripts/bundle-offline.mjs --list
 *   node scripts/bundle-offline.mjs --packs piano-upright-kw,ukulele --out ../my-app/public/soundfonts
 *   node scripts/bundle-offline.mjs --ids expub/gm-generaluser/0-0-stereo-grand,expub/gm-generaluser/128-0-standard-1 --out ../my-app/public/soundfonts
 *   node scripts/bundle-offline.mjs --packs piano-upright-kw --source-url https://expub-soundfont.pages.dev --out ./public/soundfonts --clean
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function toPosix(relPath) {
  return relPath.replace(/\\/g, '/');
}

function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function fmtSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function splitCsv(raw) {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function parseArgs(argv) {
  const opts = {
    packs: [],
    ids: [],
    isAll: false,
    isList: false,
    isClean: false,
    shouldVerify: true,
    target: 'web',
    appDir: '',
    outDir: '',
    sourceUrl: '',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--packs' || arg === '-p') {
      const next = argv[i + 1];
      if (!next) throw new Error(`${arg} 缺少参数`);
      opts.packs.push(...splitCsv(next));
      i += 1;
    } else if (arg === '--ids' || arg === '-i') {
      const next = argv[i + 1];
      if (!next) throw new Error(`${arg} 缺少参数`);
      opts.ids.push(...splitCsv(next));
      i += 1;
    } else if (arg === '--target' || arg === '-t') {
      const next = (argv[i + 1] || '').trim().toLowerCase();
      if (next !== 'web' && next !== 'tauri') {
        throw new Error(`--target 仅支持 web 或 tauri，收到：${next}`);
      }
      opts.target = next;
      i += 1;
    } else if (arg === '--app-dir') {
      const next = argv[i + 1];
      if (!next) throw new Error('--app-dir 缺少参数');
      opts.appDir = next;
      i += 1;
    } else if (arg === '--out' || arg === '-o') {
      const next = argv[i + 1];
      if (!next) throw new Error(`${arg} 缺少参数`);
      opts.outDir = next;
      i += 1;
    } else if (arg === '--source-url') {
      const next = argv[i + 1];
      if (!next) throw new Error('--source-url 缺少参数');
      opts.sourceUrl = next.replace(/\/+$/, '');
      i += 1;
    } else if (arg === '--all') {
      opts.isAll = true;
    } else if (arg === '--list') {
      opts.isList = true;
    } else if (arg === '--clean') {
      opts.isClean = true;
    } else if (arg === '--no-verify') {
      opts.shouldVerify = false;
    } else if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}（使用 --help 查看用法）`);
    }
  }
  return opts;
}

function resolveDefaultOutDir(opts) {
  if (opts.outDir) return path.resolve(opts.outDir);
  if (!opts.appDir) return '';
  if (opts.target === 'tauri') {
    return path.resolve(opts.appDir, 'src-tauri', 'resources', 'soundfonts');
  }
  return path.resolve(opts.appDir, 'public', 'soundfonts');
}

function printUsage() {
  console.log(`用法: node scripts/bundle-offline.mjs [options]

选项:
  --list                     列出全部可用音色包、切片数与体积
  --packs, -p <p1,p2,...>    按包名挑选（如 piano-upright-kw,erhu,drum-tr808）
  --ids, -i <id1,id2,...>    按精确 id 或前缀通配挑选（如 expub/gm-generaluser/128-25-*）
  --all                      打包全部音色包
  --target, -t <web|tauri>   目标运行环境（默认 web）：
                               web   -> <app-dir>/public/soundfonts（WebView/浏览器 HTTP 静态资产）
                               tauri -> <app-dir>/src-tauri/resources/soundfonts（Tauri 原生 bundle.resources 磁盘零拷贝）
  --app-dir <dir>            目标应用根目录（与 --target 配合自动按跨平台 path.join 推导输出目录）
  --out, -o <dir>            显式指定输出目录（优先级高于 --app-dir）
  --source-url <url>         从远程 CDN 源站拉取而非本地仓库读取（如 https://expub-soundfont.pages.dev）
  --clean                    写入前清空输出目录
  --no-verify                跳过 SHA-256 完整性校验
  --help, -h                 显示帮助`);
}

function extractPackInfo(relFile) {
  const parts = toPosix(relFile).split('/');
  if (parts.length < 3) return null;
  const zone = parts[0];
  const pack = parts[1];
  const fileInPack = parts.slice(2).join('/');
  return { zone, pack, key: `${zone}/${pack}`, fileInPack };
}

function matchesIdFilter(entryId, pattern) {
  if (pattern.endsWith('*')) {
    const prefix = pattern.slice(0, -1);
    return entryId.startsWith(prefix);
  }
  return entryId === pattern;
}

async function readManifest(sourceUrl) {
  if (sourceUrl) {
    const url = `${sourceUrl}/soundfonts.json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`拉取远程清单失败 (${res.status}): ${url}`);
    return res.json();
  }
  const localPath = path.join(ROOT, 'soundfonts.json');
  if (!fs.existsSync(localPath)) {
    throw new Error(`未找到 ${localPath}，请先运行 node scripts/generate-manifest.mjs`);
  }
  return JSON.parse(fs.readFileSync(localPath, 'utf8'));
}

async function readAssetBytes(relFile, sourceUrl) {
  const posixRel = toPosix(relFile);
  if (sourceUrl) {
    const url = `${sourceUrl}/${posixRel}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`拉取远程切片失败 (${res.status}): ${url}`);
    return Buffer.from(await res.arrayBuffer());
  }
  const absPath = path.join(ROOT, ...posixRel.split('/'));
  if (!fs.existsSync(absPath)) {
    throw new Error(`本地切片不存在：${absPath}`);
  }
  return fs.readFileSync(absPath);
}

async function readSubManifestIfPresent(zone, pack, sourceUrl) {
  const rel = `${zone}/${pack}/manifest.json`;
  if (sourceUrl) {
    const res = await fetch(`${sourceUrl}/${rel}`);
    if (!res.ok) return null;
    return res.json();
  }
  const absPath = path.join(ROOT, zone, pack, 'manifest.json');
  if (!fs.existsSync(absPath)) return null;
  return JSON.parse(fs.readFileSync(absPath, 'utf8'));
}

function listPacks(manifest) {
  const groups = new Map();
  for (const entry of manifest.entries) {
    const info = extractPackInfo(entry.file);
    if (!info) continue;
    const prev = groups.get(info.key) || { zone: info.zone, pack: info.pack, count: 0, bytes: 0 };
    prev.count += 1;
    prev.bytes += Number(entry.sizeBytes || 0);
    groups.set(info.key, prev);
  }
  const sorted = [...groups.values()].sort((a, b) => a.pack.localeCompare(b.pack));
  let grandBytes = 0;
  let grandCount = 0;
  for (const item of sorted) {
    grandBytes += item.bytes;
    grandCount += item.count;
    console.log(
      `  ${item.pack.padEnd(20)} (${item.zone})  slices=${String(item.count).padStart(3)}  size=${fmtSize(item.bytes).padStart(9)}`,
    );
  }
  console.log(`\n共 ${sorted.length} 个音色包 / ${grandCount} 个切片 / ${fmtSize(grandBytes)}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const manifest = await readManifest(opts.sourceUrl);
  if (manifest.version !== 1 || !Array.isArray(manifest.entries)) {
    throw new Error('无效的 soundfonts.json 清单格式');
  }

  if (opts.isList) {
    listPacks(manifest);
    return;
  }

  const outRoot = resolveDefaultOutDir(opts);
  if (!outRoot) {
    throw new Error('缺少 --out <dir> 或 --app-dir <dir>（使用 --help 查看用法）');
  }
  if (!opts.isAll && opts.packs.length === 0 && opts.ids.length === 0) {
    throw new Error('请至少指定 --packs、--ids 或 --all 之一');
  }

  const normalizedPackTargets = new Set(opts.packs.map((p) => toPosix(p).replace(/^\/+|\/+$/g, '')));
  const matchedPacks = new Set();
  const matchedIds = new Set();

  const selected = [];
  for (const entry of manifest.entries) {
    const info = extractPackInfo(entry.file);
    let isPicked = opts.isAll;

    if (!isPicked && info) {
      if (normalizedPackTargets.has(info.pack) || normalizedPackTargets.has(info.key)) {
        isPicked = true;
        matchedPacks.add(info.pack);
        matchedPacks.add(info.key);
      }
    }
    if (!isPicked && opts.ids.length > 0) {
      for (const pattern of opts.ids) {
        if (matchesIdFilter(entry.id, pattern)) {
          isPicked = true;
          matchedIds.add(pattern);
          break;
        }
      }
    }
    if (isPicked) {
      selected.push(entry);
    }
  }

  const missingPacks = opts.packs.filter((p) => {
    const clean = toPosix(p).replace(/^\/+|\/+$/g, '');
    return !matchedPacks.has(clean);
  });
  const missingIds = opts.ids.filter((pattern) => !matchedIds.has(pattern));
  if (missingPacks.length > 0) {
    throw new Error(`未找到指定音色包：${missingPacks.join(', ')}（可用 --list 查看）`);
  }
  if (missingIds.length > 0) {
    throw new Error(`未匹配到指定音色 id：${missingIds.join(', ')}`);
  }
  if (selected.length === 0) {
    throw new Error('未选中任何音色切片');
  }

  if (opts.isClean && fs.existsSync(outRoot)) {
    fs.rmSync(outRoot, { recursive: true, force: true });
  }
  fs.mkdirSync(outRoot, { recursive: true });

  const entriesByPack = new Map();
  let totalBytes = 0;

  for (const entry of selected) {
    const bytes = await readAssetBytes(entry.file, opts.sourceUrl);
    if (opts.shouldVerify && entry.sha256) {
      const actualSha = sha256Buffer(bytes);
      if (actualSha !== String(entry.sha256).toLowerCase()) {
        throw new Error(`SHA-256 校验失败：${entry.id} (${entry.file})`);
      }
    }

    const dstPath = path.join(outRoot, ...toPosix(entry.file).split('/'));
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    fs.writeFileSync(dstPath, bytes);
    totalBytes += bytes.byteLength;

    const info = extractPackInfo(entry.file);
    if (info) {
      const list = entriesByPack.get(info.key) || [];
      list.push({ entry, info });
      entriesByPack.set(info.key, list);
    }
  }

  // 生成各子包精简 manifest.json（与 SplitManifestSoundBankProvider 完全兼容）
  for (const [, packEntries] of entriesByPack.entries()) {
    const { zone, pack } = packEntries[0].info;
    const origSub = await readSubManifestIfPresent(zone, pack, opts.sourceUrl);
    const selectedFiles = new Set(packEntries.map((item) => item.info.fileInPack));
    let subManifest;
    if (origSub && Array.isArray(origSub.entries)) {
      subManifest = {
        ...origSub,
        entries: origSub.entries.filter((e) => selectedFiles.has(toPosix(e.file || e.url || ''))),
      };
    } else {
      subManifest = {
        version: 1,
        namespace: `expub/${pack}`,
        entries: packEntries.map(({ entry, info }) => ({
          ...entry,
          file: info.fileInPack,
        })),
      };
    }
    const subManifestPath = path.join(outRoot, zone, pack, 'manifest.json');
    fs.mkdirSync(path.dirname(subManifestPath), { recursive: true });
    fs.writeFileSync(subManifestPath, `${JSON.stringify(subManifest, null, 2)}\n`, 'utf8');
  }

  // 生成根离线 soundfonts.json（SoundAssetManifest v1）
  const outEntries = [...selected].sort((a, b) => a.id.localeCompare(b.id));
  const outManifest = {
    version: 1,
    entries: outEntries,
  };
  fs.writeFileSync(
    path.join(outRoot, 'soundfonts.json'),
    `${JSON.stringify(outManifest, null, 2)}\n`,
    'utf8',
  );

  console.log(
    `[bundle-offline] target=${opts.target} 已物化 ${entriesByPack.size} 个包 / ${outEntries.length} 个切片（${fmtSize(totalBytes)}）→ ${outRoot}`,
  );
  console.log(`  根清单：${path.join(outRoot, 'soundfonts.json')}`);
  if (opts.target === 'tauri') {
    console.log('  Tauri 2 接入提示（src-tauri/tauri.conf.json → bundle.resources）：');
    console.log('    "resources": { "resources/soundfonts/**/*": "soundfonts/" }');
    console.log('  midistage 接入提示（Rust 原生跨平台 PathBuf 零拷贝，Web 端自动忽略 tauriLocal）：');
    console.log('    await player.loadSoundFontManifest({');
    console.log('      tauriLocal: { baseDir: "resource", manifestPath: "soundfonts/soundfonts.json" },');
    console.log('      localManifestUrl: "/soundfonts/soundfonts.json",');
    console.log('      fallbackManifestUrls: ["https://expub-soundfont.pages.dev/soundfonts.json"],');
    console.log('    })');
  } else {
    console.log('  Web / ExPubBook 接入提示：');
    console.log('    await player.loadSoundFontManifest({');
    console.log('      localManifestUrl: "/soundfonts/soundfonts.json",');
    console.log('      fallbackManifestUrls: ["https://expub-soundfont.pages.dev/soundfonts.json"],');
    console.log('    })');
  }
}

main().catch((err) => {
  console.error(`[bundle-offline] 失败：${err.message}`);
  process.exit(1);
});
