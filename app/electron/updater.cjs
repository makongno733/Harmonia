// HARMONIA · 非侵入式 GitHub Releases 版本检查器
// 仅在用户主动触发或启动静默检查时请求 GitHub 公开 Release 元数据，零遥测、断网安全静默降级。

const REPO = 'makongno733/Harmonia';
const DOWNLOAD_PAGE = 'https://harmonia.kongnoma279.com';

function parseSemver(raw) {
  const cleaned = String(raw || '').trim().replace(/^v/i, '').split('-')[0];
  const parts = cleaned.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

async function checkLatestRelease({ currentVersion, repo = REPO, timeoutMs = 8000, fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') {
    return { ok: false, offline: true, error: '当前运行环境不支持网络请求。' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, {
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `HARMONIA/${currentVersion || '2.3.0'}`
      }
    });
    if (!res.ok) {
      return { ok: false, status: res.status, error: `GitHub API HTTP ${res.status}` };
    }
    const data = await res.json();
    const tagName = String(data?.tag_name || '').trim();
    const latestVersion = tagName.replace(/^v/i, '');
    const hasUpdate = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
    return {
      ok: true,
      hasUpdate,
      currentVersion: String(currentVersion || ''),
      latestVersion,
      tagName,
      title: String(data?.name || tagName),
      releaseUrl: String(data?.html_url || `https://github.com/${repo}/releases/latest`),
      downloadPage: DOWNLOAD_PAGE,
      publishedAt: String(data?.published_at || ''),
      notes: String(data?.body || '').slice(0, 1200)
    };
  } catch (error) {
    return { ok: false, offline: true, error: String(error?.message || error) };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { parseSemver, compareSemver, checkLatestRelease, DOWNLOAD_PAGE };
