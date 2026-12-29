// HARMONIA · 和律 官方下载站 Cloudflare Worker
// 提供高速静态官网托管、/download/* 官方直链分发与 /api/release 版本元数据接口。

const RELEASE_VERSION = '2.3.0';
const GITHUB_REPO = 'makongno733/Harmonia';
const CONTACT_EMAIL = 'makongno733@gmail.com';
const RELEASE_BASE = `https://github.com/${GITHUB_REPO}/releases/download/v${RELEASE_VERSION}`;

const DOWNLOAD_TARGETS = Object.freeze({
  macos: {
    file: `Harmonia-${RELEASE_VERSION}-mac-arm64.dmg`,
    platform: 'macOS 14+ (Apple Silicon DMG)',
    url: `${RELEASE_BASE}/Harmonia-${RELEASE_VERSION}-mac-arm64.dmg`
  },
  'macos-dmg': {
    file: `Harmonia-${RELEASE_VERSION}-mac-arm64.dmg`,
    platform: 'macOS 14+ (Apple Silicon DMG)',
    url: `${RELEASE_BASE}/Harmonia-${RELEASE_VERSION}-mac-arm64.dmg`
  },
  'macos-zip': {
    file: `Harmonia-${RELEASE_VERSION}-macos-arm64.zip`,
    platform: 'macOS 14+ (Apple Silicon ZIP)',
    url: `${RELEASE_BASE}/Harmonia-${RELEASE_VERSION}-macos-arm64.zip`
  },
  windows: {
    file: 'Harmonia-Setup-x64.exe',
    platform: 'Windows 10/11 (x64 Installer)',
    url: `${RELEASE_BASE}/Harmonia-Setup-x64.exe`
  },
  'windows-portable': {
    file: `Harmonia-${RELEASE_VERSION}-win-x64-portable.zip`,
    platform: 'Windows 10/11 (x64 Portable ZIP)',
    url: `${RELEASE_BASE}/Harmonia-${RELEASE_VERSION}-win-x64-portable.zip`
  },
  checksums: {
    file: `SHA256SUMS-v${RELEASE_VERSION}.txt`,
    platform: 'SHA-256 Checksums',
    url: `${RELEASE_BASE}/SHA256SUMS-v${RELEASE_VERSION}.txt`
  }
});

const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
});

function withSecurityHeaders(response, extraHeaders = {}) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  for (const [k, v] of Object.entries(extraHeaders)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (pathname === '/api/health') {
      return Response.json(
        { ok: true, service: 'harmonia-download-site', version: RELEASE_VERSION, host: url.hostname },
        { headers: { 'Cache-Control': 'no-store', ...SECURITY_HEADERS } }
      );
    }

    if (pathname === '/api/release') {
      return Response.json(
        {
          version: RELEASE_VERSION,
          tag: `v${RELEASE_VERSION}`,
          license: 'MIT',
          contact: CONTACT_EMAIL,
          repo: `https://github.com/${GITHUB_REPO}`,
          contributing: `https://github.com/${GITHUB_REPO}/blob/main/CONTRIBUTING.md`,
          releasePage: `https://github.com/${GITHUB_REPO}/releases/tag/v${RELEASE_VERSION}`,
          downloads: {
            macos: { ...DOWNLOAD_TARGETS.macos, directPath: '/download/macos' },
            macosZip: { ...DOWNLOAD_TARGETS['macos-zip'], directPath: '/download/macos-zip' },
            windows: { ...DOWNLOAD_TARGETS.windows, directPath: '/download/windows' },
            windowsPortable: { ...DOWNLOAD_TARGETS['windows-portable'], directPath: '/download/windows-portable' },
            checksums: { ...DOWNLOAD_TARGETS.checksums, directPath: '/download/checksums' }
          }
        },
        { headers: { 'Cache-Control': 'public, max-age=300', ...SECURITY_HEADERS } }
      );
    }

    if (pathname.startsWith('/download/')) {
      const key = pathname.slice('/download/'.length).toLowerCase();
      const target = DOWNLOAD_TARGETS[key];
      if (!target) {
        return Response.json(
          { error: 'Unknown download target', available: Object.keys(DOWNLOAD_TARGETS) },
          { status: 404, headers: SECURITY_HEADERS }
        );
      }
      console.log(JSON.stringify({
        event: 'harmonia_download_redirect',
        target: key,
        file: target.file,
        version: RELEASE_VERSION,
        country: request.cf?.country || 'unknown'
      }));
      return new Response(null, {
        status: 302,
        headers: {
          Location: target.url,
          'Cache-Control': 'no-cache',
          ...SECURITY_HEADERS
        }
      });
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status === 404 && request.method === 'GET') {
      const indexUrl = new URL('/index.html', url.origin);
      const fallback = await env.ASSETS.fetch(new Request(indexUrl, request));
      return withSecurityHeaders(fallback, { 'Cache-Control': 'public, max-age=300' });
    }

    const isImmutableMedia = /\.(png|jpg|jpeg|webp|svg|ico|mp3|woff2?)$/i.test(pathname);
    return withSecurityHeaders(assetResponse, {
      'Cache-Control': isImmutableMedia ? 'public, max-age=86400' : 'public, max-age=300'
    });
  }
};
