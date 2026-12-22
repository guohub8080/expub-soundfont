#!/usr/bin/env node
/**
 * expub-soundfont 机械门禁校验脚本（exdevai verify soundfonts）
 *
 * 按 docs/SOUNDFONT_LIBRARY_SPEC.md 校验全部 7 项不变量：
 *   1. soundfonts.json 与 buildRootManifest() 确定性输出逐字节一致
 *   2. 全局 id 唯一且非空
 *   3. 零死链：所有 file 均指向磁盘真实文件
 *   4. SHA-256 与 sizeBytes 与磁盘字节严格吻合
 *   5. 零孤儿音频文件（banks/ 与 samplers/ 下所有音频文件须被对应 manifest.json 引用）
 *   6. 每个子包在 scripts/catalog.json 登记合法开源许可证与 HTTPS 来源
 *   7. R2 上传白名单不包含任何内部治理/工程文件且覆盖全部公开资产
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRootManifest, discoverPacks, renderRootManifest } from './generate-manifest.mjs';
import { isPublicCdnFile } from './upload-r2.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ASSET_EXT_RE = /\.(?:sf2|sf3|wav|ogg|mp3|flac|synth\.json)$/i;
const ALLOWED_LICENSES = new Set([
  'MIT',
  'Apache-2.0',
  'CC0-1.0',
  'Public Domain',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC-BY-4.0',
  'CC-BY-3.0',
  'GeneralUser-GS-2.0',
  'ISC',
  'Unlicense',
]);

const errors = [];

function fail(message) {
  errors.push(message);
}

function sha256File(absPath) {
  return createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');
}

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(abs));
    } else if (entry.isFile()) {
      results.push(abs);
    }
  }
  return results;
}

// 1. 校验根 soundfonts.json 一致性
const rootManifestPath = path.join(ROOT, 'soundfonts.json');
let expectedManifest = { version: 1, entries: [] };
try {
  expectedManifest = buildRootManifest(ROOT);
} catch (err) {
  fail(`聚合清单失败：${err.message}`);
}

if (!fs.existsSync(rootManifestPath)) {
  fail('缺少根目录 soundfonts.json，请运行 node scripts/generate-manifest.mjs');
} else {
  const actualText = fs.readFileSync(rootManifestPath, 'utf8');
  const expectedText = renderRootManifest(expectedManifest);
  if (actualText !== expectedText) {
    fail('soundfonts.json 与磁盘子包清单不一致，请运行 node scripts/generate-manifest.mjs');
  }
}

// 2 & 3 & 4. 全局 id 唯一 + 零死链 + SHA-256 & 体积精确校验
const seenIds = new Set();
for (const entry of expectedManifest.entries) {
  const id = typeof entry.id === 'string' ? entry.id.trim() : '';
  if (id.length === 0) {
    fail(`存在空 id 条目：${JSON.stringify(entry)}`);
  } else if (seenIds.has(id)) {
    fail(`存在重复音色 id：${id}`);
  } else {
    seenIds.add(id);
  }

  const absFile = path.join(ROOT, entry.file);
  if (!fs.existsSync(absFile)) {
    fail(`死链：${id} 引用的文件不存在 -> ${entry.file}`);
    continue;
  }

  const actualSize = fs.statSync(absFile).size;
  if (entry.sizeBytes !== actualSize) {
    fail(`体积不匹配：${id} (${entry.file}) 清单=${entry.sizeBytes} 实际=${actualSize}`);
  }

  const actualSha = sha256File(absFile);
  if (String(entry.sha256 || '').toLowerCase() !== actualSha) {
    fail(`SHA-256 不匹配：${id} (${entry.file}) 清单=${entry.sha256} 实际=${actualSha}`);
  }

  if (!isPublicCdnFile(entry.file)) {
    fail(`R2 白名单遗漏公开音频文件：${entry.file}`);
  }
}

// 5 & 6. 零孤儿音频文件 + catalog.json 许可证台账校验
const catalogPath = path.join(ROOT, 'scripts', 'catalog.json');
let catalogPacks = [];
if (!fs.existsSync(catalogPath)) {
  fail('缺少 scripts/catalog.json 许可证台账');
} else {
  try {
    const parsed = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    if (parsed.version !== 1 || !Array.isArray(parsed.packs)) {
      fail('scripts/catalog.json 格式非法：必须包含 version: 1 与 packs 数组');
    } else {
      catalogPacks = parsed.packs;
    }
  } catch (err) {
    fail(`解析 scripts/catalog.json 失败：${err.message}`);
  }
}

const catalogMap = new Map();
for (const item of catalogPacks) {
  const key = `${item.zone}/${item.pack}`;
  catalogMap.set(key, item);
  if (!ALLOWED_LICENSES.has(item.license)) {
    fail(`catalog.json 存在未授权许可证：${key} -> ${item.license}`);
  }
  if (typeof item.origin !== 'string' || !item.origin.startsWith('https://')) {
    fail(`catalog.json 缺少合法 HTTPS origin：${key}`);
  }
}

const packs = discoverPacks(ROOT);
for (const { zone, pack, packDir, manifestPath } of packs) {
  const key = `${zone}/${pack}`;
  if (!catalogMap.has(key)) {
    fail(`子包 ${key} 未在 scripts/catalog.json 登记元数据与许可证`);
  }
  if (!fs.existsSync(manifestPath)) {
    fail(`子包 ${key} 缺少 manifest.json`);
    continue;
  }

  const subManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const referenced = new Set(
    (Array.isArray(subManifest.entries) ? subManifest.entries : [])
      .map((e) => e.file || e.url)
      .filter(Boolean)
      .map((rel) => path.resolve(packDir, rel)),
  );

  for (const absFile of walkFiles(packDir)) {
    if (ASSET_EXT_RE.test(absFile) && !referenced.has(path.resolve(absFile))) {
      fail(`孤儿音色资产未被 manifest.json 引用：${path.relative(ROOT, absFile).replace(/\\/g, '/')}`);
    }
  }
}

// 7. R2 上传白名单安全边界
const forbiddenSamples = [
  '.githooks/pre-commit',
  '.gitattributes',
  '.gitignore',
  'exdevai.toml',
  'handoffs/README.md',
  'docs/SOUNDFONT_LIBRARY_SPEC.md',
  'AGENTS.md',
  'README.md',
  'CREDITS.md',
  'package.json',
  'r2-cors.json',
  '_headers',
  'scripts/upload-r2.mjs',
  'scripts/check-soundfonts.mjs',
  'scripts/generate-manifest.mjs',
  'scripts/bundle-offline.mjs',
  'scripts/build-sf2-from-wavs.mjs',
  'scripts/catalog.json',
  'sources/gm.sf2',
];
for (const sample of forbiddenSamples) {
  if (isPublicCdnFile(sample)) {
    fail(`R2 白名单泄漏内部文件：${sample}`);
  }
}

const requiredPublic = ['soundfonts.json', 'index.html'];
for (const req of requiredPublic) {
  if (!isPublicCdnFile(req)) {
    fail(`R2 白名单遗漏公开文件：${req}`);
  }
}

if (errors.length > 0) {
  console.error(`[check-soundfonts] 失败：共 ${errors.length} 项问题`);
  for (const err of errors) console.error(`  ✗ ${err}`);
  process.exit(1);
}

console.log(
  `[check-soundfonts] OK：${packs.length} 个音色包 / ${expectedManifest.entries.length} 条记录全部通过（清单一致、SHA-256 吻合、零死链、零孤儿、许可证与 R2 白名单合规）`,
);
