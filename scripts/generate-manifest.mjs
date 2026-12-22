#!/usr/bin/env node
/**
 * 扫描 banks/、samplers/ 与 synths/ 下所有子包 manifest.json，确定性生成根 soundfonts.json
 * （遵循 midistage SoundAssetManifest v1 规范）。
 *
 *   node scripts/generate-manifest.mjs
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ZONES = ['banks', 'samplers', 'synths'];

function toPosix(relPath) {
  return relPath.replace(/\\/g, '/');
}

function sha256File(absPath) {
  return createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');
}

export function discoverPacks(rootDir = ROOT) {
  const packs = [];
  for (const zone of ZONES) {
    const zoneDir = path.join(rootDir, zone);
    if (!fs.existsSync(zoneDir)) continue;
    const names = fs
      .readdirSync(zoneDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    for (const pack of names) {
      const packDir = path.join(zoneDir, pack);
      const manifestPath = path.join(packDir, 'manifest.json');
      packs.push({ zone, pack, packDir, manifestPath });
    }
  }
  return packs;
}

export function buildRootManifest(rootDir = ROOT) {
  const packs = discoverPacks(rootDir);
  const entries = [];

  for (const { zone, pack, packDir, manifestPath } of packs) {
    if (!fs.existsSync(manifestPath)) continue;
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (raw.version !== 1 || !Array.isArray(raw.entries)) {
      throw new Error(`无效的子包清单：${toPosix(path.relative(rootDir, manifestPath))}`);
    }

    for (const item of raw.entries) {
      const relFile = item.file || item.url;
      if (!relFile || typeof relFile !== 'string') {
        throw new Error(`清单条目缺少 file：${zone}/${pack} (${item.id || 'unknown'})`);
      }
      const absFile = path.join(packDir, relFile);
      const rootRelFile = toPosix(path.join(zone, pack, relFile));
      const statExists = fs.existsSync(absFile);
      const sizeBytes = statExists ? fs.statSync(absFile).size : (item.sizeBytes ?? item.bytes ?? 0);
      const sha256 = item.sha256 || (statExists ? sha256File(absFile) : '');

      const kind =
        item.kind || (zone === 'samplers' ? 'sample' : zone === 'synths' ? 'synth' : 'sf2');
      const id =
        item.id ||
        `expub/${pack}/${item.bank ?? 0}-${item.program ?? 0}`;
      const label = item.label || item.name || id;

      const normalized = {
        id,
        kind,
        label,
        file: rootRelFile,
        sizeBytes,
        sha256,
      };
      if (item.format !== undefined) normalized.format = item.format;
      if (item.bank !== undefined) normalized.bank = item.bank;
      if (item.program !== undefined) normalized.program = item.program;
      if (item.minNote !== undefined) normalized.minNote = item.minNote;
      if (item.maxNote !== undefined) normalized.maxNote = item.maxNote;
      if (item.sampleConfig !== undefined) normalized.sampleConfig = item.sampleConfig;
      if (item.sampleFormat !== undefined) normalized.sampleFormat = item.sampleFormat;
      if (item.shouldReplace !== undefined) normalized.shouldReplace = item.shouldReplace;
      if (item.isRequired !== undefined) normalized.isRequired = item.isRequired;

      entries.push(normalized);
    }
  }

  entries.sort((a, b) => a.id.localeCompare(b.id));
  return {
    version: 1,
    entries,
  };
}

export function renderRootManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  const manifest = buildRootManifest(ROOT);
  const outPath = path.join(ROOT, 'soundfonts.json');
  fs.writeFileSync(outPath, renderRootManifest(manifest), 'utf8');
  console.log(`[generate-manifest] 已生成 soundfonts.json（${manifest.entries.length} 条音色记录）`);
}
