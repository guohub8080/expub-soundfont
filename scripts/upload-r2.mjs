#!/usr/bin/env node
/**
 * 把公网白名单内的 SoundFont / Sampler CDN 产物上传到 R2（桶 guohub-assets 的 soundfont/ 前缀），
 * 对外经自定义域名 assets.guohub.top/soundfont/ 提供。
 *
 *   node scripts/upload-r2.mjs              # 增量上传（sha1 清单，只传变化文件）
 *   node scripts/upload-r2.mjs --since v0.1 # 只上传某 git ref 以来新增/改动的白名单文件
 *   node scripts/upload-r2.mjs --all        # 无视清单全量重传
 *   node scripts/upload-r2.mjs --dry-run    # 只列出会上传的文件
 *
 * 前置：已安装 Cloudflare CLI（npm i -g cf）并登录（cf auth login）。零项目依赖。
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BUCKET = 'guohub-assets';
const PREFIX = 'soundfont'; // 桶内前缀 → https://assets.guohub.top/soundfont/...
const MANIFEST = path.join(ROOT, '.r2-manifest.json');
const CONCURRENCY = 6;

const PUBLIC_TOP_FILES = new Set(['soundfonts.json', 'index.html']);
const PUBLIC_ASSET_RE =
  /^(?:banks\/[^/]+\/(?:manifest\.json|[^/]+\.sf[23])|samplers\/[^/]+\/(?:manifest\.json|.+\.(?:wav|ogg|mp3|flac))|synths\/[^/]+\/(?:manifest\.json|[^/]+\.synth\.json))$/i;

/** 判定相对路径是否属于公网 CDN 白名单资产 */
export function isPublicCdnFile(rel) {
  const normalized = rel.replace(/\\/g, '/');
  if (PUBLIC_TOP_FILES.has(normalized)) return true;
  if (normalized.endsWith('/.DS_Store') || normalized === '.DS_Store') return false;
  return PUBLIC_ASSET_RE.test(normalized);
}

const CONTENT_TYPES = {
  '.sf2': 'application/octet-stream',
  '.sf3': 'application/octet-stream',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

export function resolveCfCommand() {
  if (process.platform === 'win32') {
    try {
      const found = execFileSync('where.exe', ['cf.cmd'], { encoding: 'utf8' })
        .split(/\r?\n/)
        .map((s) => s.trim())
        .find(Boolean);
      if (found) {
        const jsEntry = path.join(path.dirname(found), 'node_modules', 'cf', 'bin', 'cf');
        if (fs.existsSync(jsEntry)) {
          return { cmd: process.execPath, prefixArgs: [jsEntry] };
        }
      }
    } catch {
      // fall through
    }
    throw new Error('未找到 Cloudflare CLI（cf），请先执行：npm install -g cf && cf auth login');
  }
  return { cmd: 'cf', prefixArgs: [] };
}

export function listPublicFiles(sinceRef = null) {
  const gitArgs = sinceRef
    ? ['diff', '--name-only', '--diff-filter=ACMR', '-z', `${sinceRef}..HEAD`]
    : ['ls-files', '-z'];
  const out = execFileSync('git', gitArgs, { cwd: ROOT });
  return out
    .toString()
    .split('\0')
    .filter((rel) => rel.length > 0 && isPublicCdnFile(rel));
}

function sha1(file) {
  return createHash('sha1').update(fs.readFileSync(file)).digest('hex');
}

function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  } catch {
    return {};
  }
}

function upload(cfBin, rel, abs) {
  const args = [
    ...cfBin.prefixArgs,
    'r2',
    'objects',
    'put',
    `${PREFIX}/${rel}`,
    '--bucket-name',
    BUCKET,
    '--file',
    abs,
    '--quiet',
  ];
  const ct = CONTENT_TYPES[path.extname(rel).toLowerCase()];
  if (ct) args.push('--content-type', ct);
  return new Promise((resolve) => {
    const p = spawn(cfBin.cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.stdout.on('data', (d) => {
      const s = String(d);
      if (s.includes('"error"')) err += s;
    });
    p.on('error', (e) => resolve(String(e)));
    p.on('close', (code) => resolve(code === 0 ? null : err.slice(-400)));
  });
}

async function uploadWithRetry(cfBin, rel, abs, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    const err = await upload(cfBin, rel, abs);
    if (!err) return null;
    if (i === tries) return err;
    await new Promise((r) => setTimeout(r, 1500 * i));
  }
}

async function main() {
  const forceAll = process.argv.includes('--all');
  const dryRun = process.argv.includes('--dry-run');
  const sinceIdx = process.argv.indexOf('--since');
  const sinceRef = sinceIdx >= 0 ? process.argv[sinceIdx + 1] : null;

  const files = listPublicFiles(sinceRef);
  const manifest = forceAll ? {} : readManifest();
  const todo = [];
  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const sum = sha1(abs);
    if (!sinceRef && manifest[rel] === sum) continue;
    todo.push([rel, abs, sum]);
  }

  const modeLabel = sinceRef ? `--since ${sinceRef} 差异` : forceAll ? '--all 全量' : '清单增量';
  console.log(`CDN 白名单产物 ${files.length} 个，本次待上传 ${todo.length} 个（${modeLabel}）`);
  if (dryRun) {
    for (const [rel] of todo) console.log(`  ${rel}`);
    process.exit(0);
  }
  if (todo.length === 0) process.exit(0);

  const cfBin = resolveCfCommand();

  const queue = [...todo];
  const nextManifest = { ...manifest };
  const failed = [];
  let done = 0;

  async function worker() {
    for (;;) {
      const item = queue.shift();
      if (item === undefined) return;
      const [rel, abs, sum] = item;
      const err = await uploadWithRetry(cfBin, rel, abs);
      if (err) {
        failed.push(rel);
        console.error(`✗ ${rel}\n${err}`);
      } else {
        nextManifest[rel] = sum;
      }
      done++;
      if (done % 25 === 0 || done === todo.length) console.log(`… ${done}/${todo.length}`);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  fs.writeFileSync(MANIFEST, `${JSON.stringify(nextManifest, null, 2)}\n`);

  if (failed.length) {
    console.error(`完成 ${done - failed.length}/${todo.length}，失败 ${failed.length} —— 重跑本脚本自动续传`);
    process.exit(1);
  }
  console.log(`全部完成：${todo.length} 个对象 → r2://${BUCKET}/${PREFIX}/`);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  await main();
}
