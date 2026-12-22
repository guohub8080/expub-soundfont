#!/usr/bin/env node
/**
 * 内部构建工具：将规范核验过的开源 PCM WAV 采样按 JSON 配方组装为标准 SoundFont 2.01 (.sf2)，
 * 随后交由 Rust `midistage-sf2-split --compress-sf3` 无损裁片并转压为微型 Ogg Vorbis `.sf3`。
 *
 * 支持 8/16/24/32-bit PCM 及 32-bit IEEE Float WAV（单声道或立体声自动生成标准 L/R 配对 sample）。
 *
 * 用法：
 *   node scripts/build-sf2-from-wavs.mjs <recipe.json> <output.sf2>
 */
import fs from 'node:fs';
import path from 'node:path';

const SF2_PAD_SAMPLES = 46;

function readWavPcm16(wavPath) {
  const buf = fs.readFileSync(wavPath);
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`非法 WAV 文件头：${wavPath}`);
  }

  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataStart = -1;
  let dataSize = 0;

  let pos = 12;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === 'fmt ') {
      audioFormat = buf.readUInt16LE(body);
      numChannels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      bitsPerSample = buf.readUInt16LE(body + 14);
      if (audioFormat === 0xfffe && size >= 40) {
        // WAVE_FORMAT_EXTENSIBLE: subFormat first 2 bytes
        audioFormat = buf.readUInt16LE(body + 24);
      }
    } else if (id === 'data') {
      dataStart = body;
      dataSize = Math.min(size, buf.length - body);
      break;
    }
    pos = body + size + (size & 1);
  }

  if (dataStart < 0 || numChannels < 1 || numChannels > 2 || sampleRate <= 0) {
    throw new Error(`不支持的 WAV 结构 (${wavPath}): fmt=${audioFormat} ch=${numChannels} sr=${sampleRate}`);
  }

  const bytesPerSample = bitsPerSample / 8;
  const frameSize = bytesPerSample * numChannels;
  const frameCount = Math.floor(dataSize / frameSize);
  const left = new Int16Array(frameCount);
  const right = numChannels === 2 ? new Int16Array(frameCount) : null;

  const readSample16 = (offset) => {
    if (audioFormat === 1 && bitsPerSample === 16) {
      return buf.readInt16LE(offset);
    }
    if (audioFormat === 1 && bitsPerSample === 24) {
      let v = buf[offset] | (buf[offset + 1] << 8) | (buf[offset + 2] << 16);
      if (v & 0x800000) v |= 0xff000000;
      return Math.max(-32768, Math.min(32767, Math.round(v / 256)));
    }
    if (audioFormat === 1 && bitsPerSample === 32) {
      return Math.max(-32768, Math.min(32767, Math.round(buf.readInt32LE(offset) / 65536)));
    }
    if (audioFormat === 1 && bitsPerSample === 8) {
      return (buf[offset] - 128) * 256;
    }
    if (audioFormat === 3 && bitsPerSample === 32) {
      const f = buf.readFloatLE(offset);
      const c = Number.isFinite(f) ? Math.max(-1, Math.min(1, f)) : 0;
      return Math.max(-32768, Math.min(32767, Math.round(c * 32767)));
    }
    throw new Error(`不支持的 WAV 编码 (${wavPath}): format=${audioFormat} bits=${bitsPerSample}`);
  };

  for (let i = 0; i < frameCount; i += 1) {
    const base = dataStart + i * frameSize;
    left[i] = readSample16(base);
    if (right) {
      right[i] = readSample16(base + bytesPerSample);
    }
  }

  return { sampleRate, channels: numChannels, left, right };
}

function trimSilence(pcmL, pcmR, sampleRate, maxSeconds) {
  const maxFrames = maxSeconds ? Math.min(pcmL.length, Math.floor(maxSeconds * sampleRate)) : pcmL.length;
  let peak = 0;
  for (let i = 0; i < maxFrames; i += 1) {
    const a = Math.abs(pcmL[i]);
    const b = pcmR ? Math.abs(pcmR[i]) : 0;
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  const threshold = Math.max(4, Math.min(48, Math.floor(peak * 0.015)));
  const tailThreshold = Math.max(2, Math.min(16, Math.floor(peak * 0.005)));

  let start = 0;
  while (start < maxFrames - 1) {
    const a = Math.abs(pcmL[start]);
    const b = pcmR ? Math.abs(pcmR[start]) : 0;
    if (a >= threshold || b >= threshold) break;
    start += 1;
  }
  start = Math.max(0, start - 16);

  let end = maxFrames;
  while (end > start + 64) {
    const a = Math.abs(pcmL[end - 1]);
    const b = pcmR ? Math.abs(pcmR[end - 1]) : 0;
    if (a >= tailThreshold || b >= tailThreshold) break;
    end -= 1;
  }
  end = Math.min(maxFrames, end + 64);

  const sliceL = pcmL.subarray(start, end);
  const sliceR = pcmR ? pcmR.subarray(start, end) : null;
  // Gentle 20ms fade-out if truncated by maxSeconds
  if (maxSeconds && end === maxFrames && end < pcmL.length) {
    const fadeLen = Math.min(Math.floor(sampleRate * 0.04), sliceL.length);
    const copyL = new Int16Array(sliceL);
    const copyR = sliceR ? new Int16Array(sliceR) : null;
    for (let i = 0; i < fadeLen; i += 1) {
      const gain = (fadeLen - 1 - i) / fadeLen;
      const idx = copyL.length - fadeLen + i;
      copyL[idx] = Math.round(copyL[idx] * gain);
      if (copyR) copyR[idx] = Math.round(copyR[idx] * gain);
    }
    return { left: copyL, right: copyR };
  }
  return { left: sliceL, right: sliceR };
}

function secondsToTimecents(sec) {
  if (!Number.isFinite(sec) || sec <= 0.001) return -12000;
  return Math.max(-12000, Math.min(8000, Math.round(1200 * Math.log2(sec))));
}

function writeFixedAscii(buf, offset, str, len) {
  buf.fill(0, offset, offset + len);
  const ascii = String(str || '').replace(/[^\x20-\x7e]/g, '').slice(0, len - 1);
  buf.write(ascii, offset, 'ascii');
}

function makeChunk(fourcc, body) {
  const pad = body.length & 1;
  const out = Buffer.alloc(8 + body.length + pad);
  out.write(fourcc, 0, 'ascii');
  out.writeUInt32LE(body.length, 4);
  body.copy(out, 8);
  return out;
}

function makeList(listType, children) {
  const typeBuf = Buffer.from(listType, 'ascii');
  const body = Buffer.concat([typeBuf, ...children]);
  return makeChunk('LIST', body);
}

function sanitizeSampleName(raw, fallbackIndex) {
  const clean = String(raw || `smp_${fallbackIndex}`)
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .slice(0, 17);
  return clean || `smp_${fallbackIndex}`;
}

export function buildSf2FromRecipe(recipe, baseDir) {
  const bankName = recipe.name || 'expub-soundfont';
  const presets = recipe.presets || [];
  if (presets.length === 0) {
    throw new Error('recipe.presets 不能为空');
  }

  const smplChunks = [];
  let smplCursor = 0;
  const sampleHeaders = [];
  const sampleCache = new Map();

  function addMonoSample({ name, data, sampleRate, origPitch, sampleType, sampleLink, loopStart, loopEnd }) {
    const start = smplCursor;
    const end = start + data.length;
    const rawBuf = Buffer.alloc((data.length + SF2_PAD_SAMPLES) * 2);
    for (let i = 0; i < data.length; i += 1) {
      rawBuf.writeInt16LE(data[i], i * 2);
    }
    smplChunks.push(rawBuf);
    smplCursor += data.length + SF2_PAD_SAMPLES;

    const idx = sampleHeaders.length;
    const safeLoopStart =
      typeof loopStart === 'number' && loopStart >= 0 && loopStart < data.length - 16
        ? start + loopStart
        : start + Math.min(8, Math.max(0, data.length - 1));
    const safeLoopEnd =
      typeof loopEnd === 'number' && loopEnd > (loopStart ?? 0) && loopEnd <= data.length
        ? start + loopEnd
        : Math.max(safeLoopStart + 1, end - 8);

    sampleHeaders.push({
      name: name.slice(0, 19),
      start,
      end,
      startLoop: safeLoopStart,
      endLoop: safeLoopEnd,
      sampleRate,
      origPitch: Math.max(0, Math.min(127, Math.round(origPitch))),
      pitchCorrection: 0,
      sampleLink,
      sampleType,
    });
    return idx;
  }

  function loadAndInternSample(zone) {
    const absWav = path.resolve(baseDir, zone.wav);
    const cacheKey = `${absWav}|${zone.maxSeconds ?? ''}|${zone.forceMono ? 'm' : 's'}|${zone.rootKey}`;
    if (sampleCache.has(cacheKey)) return sampleCache.get(cacheKey);

    const decoded = readWavPcm16(absWav);
    const trimmed = trimSilence(
      decoded.left,
      zone.forceMono ? null : decoded.right,
      decoded.sampleRate,
      zone.maxSeconds,
    );
    if (trimmed.left.length < 32) {
      throw new Error(`采样过短或静音：${absWav}`);
    }

    const baseName = sanitizeSampleName(zone.sampleName || path.basename(absWav, path.extname(absWav)), sampleHeaders.length);
    let entry;
    if (trimmed.right) {
      const leftIdx = sampleHeaders.length;
      const rightIdx = leftIdx + 1;
      addMonoSample({
        name: `${baseName.slice(0, 17)}_L`,
        data: trimmed.left,
        sampleRate: decoded.sampleRate,
        origPitch: zone.rootKey,
        sampleType: 4, // leftSample
        sampleLink: rightIdx,
        loopStart: zone.loopStart,
        loopEnd: zone.loopEnd,
      });
      addMonoSample({
        name: `${baseName.slice(0, 17)}_R`,
        data: trimmed.right,
        sampleRate: decoded.sampleRate,
        origPitch: zone.rootKey,
        sampleType: 2, // rightSample
        sampleLink: leftIdx,
        loopStart: zone.loopStart,
        loopEnd: zone.loopEnd,
      });
      entry = { leftIdx, rightIdx };
    } else {
      const monoIdx = addMonoSample({
        name: baseName,
        data: trimmed.left,
        sampleRate: decoded.sampleRate,
        origPitch: zone.rootKey,
        sampleType: 1, // monoSample
        sampleLink: 0,
        loopStart: zone.loopStart,
        loopEnd: zone.loopEnd,
      });
      entry = { leftIdx: monoIdx, rightIdx: null };
    }
    sampleCache.set(cacheKey, entry);
    return entry;
  }

  const phdrList = [];
  const pbagList = [];
  const pgenList = [];
  const instList = [];
  const ibagList = [];
  const igenList = [];

  for (let pIdx = 0; pIdx < presets.length; pIdx += 1) {
    const preset = presets[pIdx];
    const bank = preset.bank ?? 0;
    const program = preset.program ?? 0;
    const name = preset.name || `Preset ${pIdx}`;
    const zones = preset.zones || [];
    if (zones.length === 0) continue;

    const instIndex = instList.length;
    phdrList.push({
      name,
      preset: program,
      bank,
      bagIndex: pbagList.length,
    });
    pbagList.push({ genIndex: pgenList.length, modIndex: 0 });
    pgenList.push({ oper: 41, amount: instIndex }); // instrument

    instList.push({
      name,
      bagIndex: ibagList.length,
    });

    for (const zone of zones) {
      const { leftIdx, rightIdx } = loadAndInternSample(zone);
      const loKey = Math.max(0, Math.min(127, zone.loKey ?? zone.rootKey ?? 60));
      const hiKey = Math.max(loKey, Math.min(127, zone.hiKey ?? zone.rootKey ?? 60));
      const loVel = Math.max(0, Math.min(127, zone.loVel ?? 0));
      const hiVel = Math.max(loVel, Math.min(127, zone.hiVel ?? 127));
      const rootKey = Math.max(0, Math.min(127, zone.rootKey ?? 60));

      const emitChannelZone = (sampleId, panValue) => {
        ibagList.push({ genIndex: igenList.length, modIndex: 0 });
        igenList.push({ oper: 43, amount: (loKey & 0xff) | ((hiKey & 0xff) << 8) }); // keyRange
        if (loVel > 0 || hiVel < 127) {
          igenList.push({ oper: 44, amount: (loVel & 0xff) | ((hiVel & 0xff) << 8) }); // velRange
        }
        if (typeof panValue === 'number') {
          igenList.push({ oper: 17, amount: panValue }); // pan (-500..+500)
        }
        if (typeof zone.attackSec === 'number') {
          igenList.push({ oper: 34, amount: secondsToTimecents(zone.attackSec) }); // attackVolEnv
        }
        if (typeof zone.releaseSec === 'number') {
          igenList.push({ oper: 38, amount: secondsToTimecents(zone.releaseSec) }); // releaseVolEnv
        } else if (zone.isPercussive) {
          // Let percussive one-shots decay naturally on short MIDI triggers
          igenList.push({ oper: 38, amount: secondsToTimecents(2.5) });
        } else {
          igenList.push({ oper: 38, amount: secondsToTimecents(0.35) });
        }
        if (typeof zone.attenuationCb === 'number' && zone.attenuationCb > 0) {
          igenList.push({ oper: 48, amount: Math.min(1440, Math.round(zone.attenuationCb)) });
        }
        if (typeof zone.tuneCents === 'number' && zone.tuneCents !== 0) {
          const semitones = Math.trunc(zone.tuneCents / 100);
          const fine = Math.round(zone.tuneCents - semitones * 100);
          if (semitones !== 0) igenList.push({ oper: 51, amount: semitones }); // coarseTune
          if (fine !== 0) igenList.push({ oper: 52, amount: fine }); // fineTune
        }
        if (typeof zone.loopMode === 'number' && zone.loopMode > 0) {
          igenList.push({ oper: 54, amount: zone.loopMode }); // sampleModes
        }
        if (zone.isPercussive) {
          igenList.push({ oper: 56, amount: 0 }); // scaleTuning=0 (fixed drum pitch)
        }
        igenList.push({ oper: 58, amount: rootKey }); // overridingRootKey
        igenList.push({ oper: 53, amount: sampleId }); // sampleID (must be last)
      };

      if (rightIdx !== null) {
        emitChannelZone(leftIdx, -500);
        emitChannelZone(rightIdx, 500);
      } else {
        emitChannelZone(leftIdx, null);
      }
    }
  }

  // Terminal sentinels
  phdrList.push({ name: 'EOP', preset: 255, bank: 255, bagIndex: pbagList.length });
  pbagList.push({ genIndex: pgenList.length, modIndex: 0 });
  pgenList.push({ oper: 0, amount: 0 });
  instList.push({ name: 'EOI', bagIndex: ibagList.length });
  ibagList.push({ genIndex: igenList.length, modIndex: 0 });
  igenList.push({ oper: 0, amount: 0 });
  sampleHeaders.push({
    name: 'EOS',
    start: 0,
    end: 0,
    startLoop: 0,
    endLoop: 0,
    sampleRate: 0,
    origPitch: 0,
    pitchCorrection: 0,
    sampleLink: 0,
    sampleType: 0,
  });

  // Serialize INFO
  const ifil = Buffer.alloc(4);
  ifil.writeUInt16LE(2, 0);
  ifil.writeUInt16LE(1, 2);
  const strChunk = (id, text) => {
    const raw = Buffer.from(`${text}\0`, 'ascii');
    const even = raw.length & 1 ? Buffer.concat([raw, Buffer.from([0])]) : raw;
    return makeChunk(id, even);
  };
  const infoList = makeList('INFO', [
    makeChunk('ifil', ifil),
    strChunk('isng', 'EMU8000'),
    strChunk('INAM', bankName),
    strChunk('ISFT', 'expub-soundfont build-sf2-from-wavs'),
  ]);

  // Serialize sdta
  const smplBody = Buffer.concat(smplChunks);
  const sdtaList = makeList('sdta', [makeChunk('smpl', smplBody)]);

  // Serialize pdta tables
  const phdrBuf = Buffer.alloc(phdrList.length * 38);
  phdrList.forEach((p, i) => {
    const o = i * 38;
    writeFixedAscii(phdrBuf, o, p.name, 20);
    phdrBuf.writeUInt16LE(p.preset, o + 20);
    phdrBuf.writeUInt16LE(p.bank, o + 22);
    phdrBuf.writeUInt16LE(p.bagIndex, o + 24);
  });

  const pbagBuf = Buffer.alloc(pbagList.length * 4);
  pbagList.forEach((b, i) => {
    pbagBuf.writeUInt16LE(b.genIndex, i * 4);
    pbagBuf.writeUInt16LE(b.modIndex, i * 4 + 2);
  });

  const pmodBuf = Buffer.alloc(10);

  const pgenBuf = Buffer.alloc(pgenList.length * 4);
  pgenList.forEach((g, i) => {
    pgenBuf.writeUInt16LE(g.oper, i * 4);
    pgenBuf.writeInt16LE(g.amount, i * 4 + 2);
  });

  const instBuf = Buffer.alloc(instList.length * 22);
  instList.forEach((inst, i) => {
    writeFixedAscii(instBuf, i * 22, inst.name, 20);
    instBuf.writeUInt16LE(inst.bagIndex, i * 22 + 20);
  });

  const ibagBuf = Buffer.alloc(ibagList.length * 4);
  ibagList.forEach((b, i) => {
    ibagBuf.writeUInt16LE(b.genIndex, i * 4);
    ibagBuf.writeUInt16LE(b.modIndex, i * 4 + 2);
  });

  const imodBuf = Buffer.alloc(10);

  const igenBuf = Buffer.alloc(igenList.length * 4);
  igenList.forEach((g, i) => {
    igenBuf.writeUInt16LE(g.oper, i * 4);
    if (g.oper === 43 || g.oper === 44 || g.oper === 53 || g.oper === 54 || g.oper === 58 || g.oper === 48 || g.oper === 56) {
      igenBuf.writeUInt16LE(g.amount & 0xffff, i * 4 + 2);
    } else {
      igenBuf.writeInt16LE(g.amount, i * 4 + 2);
    }
  });

  const shdrBuf = Buffer.alloc(sampleHeaders.length * 46);
  sampleHeaders.forEach((s, i) => {
    const o = i * 46;
    writeFixedAscii(shdrBuf, o, s.name, 20);
    shdrBuf.writeUInt32LE(s.start, o + 20);
    shdrBuf.writeUInt32LE(s.end, o + 24);
    shdrBuf.writeUInt32LE(s.startLoop, o + 28);
    shdrBuf.writeUInt32LE(s.endLoop, o + 32);
    shdrBuf.writeUInt32LE(s.sampleRate, o + 36);
    shdrBuf.writeUInt8(s.origPitch, o + 40);
    shdrBuf.writeInt8(s.pitchCorrection, o + 41);
    shdrBuf.writeUInt16LE(s.sampleLink, o + 42);
    shdrBuf.writeUInt16LE(s.sampleType, o + 44);
  });

  const pdtaList = makeList('pdta', [
    makeChunk('phdr', phdrBuf),
    makeChunk('pbag', pbagBuf),
    makeChunk('pmod', pmodBuf),
    makeChunk('pgen', pgenBuf),
    makeChunk('inst', instBuf),
    makeChunk('ibag', ibagBuf),
    makeChunk('imod', imodBuf),
    makeChunk('igen', igenBuf),
    makeChunk('shdr', shdrBuf),
  ]);

  const sfbkBody = Buffer.concat([Buffer.from('sfbk', 'ascii'), infoList, sdtaList, pdtaList]);
  return makeChunk('RIFF', sfbkBody);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const [recipeArg, outArg] = process.argv.slice(2);
  if (!recipeArg || !outArg) {
    console.error('用法: node scripts/build-sf2-from-wavs.mjs <recipe.json> <output.sf2>');
    process.exit(2);
  }
  const recipePath = path.resolve(recipeArg);
  const recipe = JSON.parse(fs.readFileSync(recipePath, 'utf8'));
  const sf2 = buildSf2FromRecipe(recipe, path.dirname(recipePath));
  const outPath = path.resolve(outArg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, sf2);
  console.log(`[build-sf2] 生成 ${outPath} (${(sf2.length / (1024 * 1024)).toFixed(2)} MB)`);
}
