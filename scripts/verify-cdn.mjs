#!/usr/bin/env node
/**
 * 校验 R2 首选源（assets.guohub.top/soundfont/）的 CORS 与缓存头（只读）。
 *
 *   node scripts/verify-cdn.mjs
 */
const ORIGIN = 'https://expub-soundfont.pages.dev';
const BASE_URL = 'https://assets.guohub.top/soundfont/';
const MANIFEST_URL = `${BASE_URL}soundfonts.json`;

const failures = [];

function checkHeaders(label, response, url) {
  const allowOrigin = response.headers.get('access-control-allow-origin');
  const cacheControl = response.headers.get('cache-control');

  if (allowOrigin !== '*' && allowOrigin !== ORIGIN) {
    failures.push(`${label} 缺少有效 CORS: ${url} (access-control-allow-origin=${allowOrigin ?? '(missing)'})`);
  }
  if (!cacheControl || !cacheControl.includes('max-age=')) {
    failures.push(`${label} 缺少 cache-control max-age: ${url} (${cacheControl ?? '(missing)'})`);
  }

  console.log(`[verify-cdn] ${label} ${url}`);
  console.log(`  access-control-allow-origin: ${allowOrigin ?? '(missing)'}`);
  console.log(`  cache-control: ${cacheControl ?? '(missing)'}`);
  console.log(`  cf-cache-status: ${response.headers.get('cf-cache-status') ?? '(missing)'}`);
}

async function fetchWithOrigin(url) {
  return fetch(url, {
    headers: { Origin: ORIGIN },
    redirect: 'follow',
  });
}

try {
  const manifestRes = await fetchWithOrigin(MANIFEST_URL);
  checkHeaders('MANIFEST', manifestRes, MANIFEST_URL);
  if (!manifestRes.ok) {
    failures.push(`清单请求失败: ${MANIFEST_URL} (HTTP ${manifestRes.status})`);
  } else {
    const manifest = await manifestRes.json();
    const first = Array.isArray(manifest.entries) ? manifest.entries[0] : null;
    if (first && first.file) {
      const assetUrl = new URL(first.file, BASE_URL).href;
      const assetRes = await fetchWithOrigin(assetUrl);
      checkHeaders('ASSET', assetRes, assetUrl);
      if (!assetRes.ok) {
        failures.push(`音色切片请求失败: ${assetUrl} (HTTP ${assetRes.status})`);
      }
    }
  }
} catch (cause) {
  failures.push(`校验异常: ${cause.message}`);
}

if (failures.length > 0) {
  failures.forEach((f) => console.error(`[verify-cdn] FAIL ${f}`));
  process.exitCode = 1;
} else {
  console.log('[verify-cdn] OK：soundfonts.json 与切片 CORS / cache-control 均正常');
}
