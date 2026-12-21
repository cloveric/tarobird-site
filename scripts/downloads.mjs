// The canonical page owns the CLI and aggregate checksums. Resolve all other
// assets from their platform releases, even when an older page also mirrored them.
const root = 'https://github.com/cloveric/tarobird/releases/';
const stable = r => r?.draft === false && r.prerelease === false && Array.isArray(r.assets);
const valid = v => /^(?:0|[1-9]\d{0,7})(?:[.](?:0|[1-9]\d{0,7})){2}$/.test(v);
const newer = (a, b) => a.localeCompare(b, 'en', { numeric: true }) > 0;

function findAsset(release, name) {
  const matches = release.assets.filter(a => a.name === name);
  const asset = matches[0];
  const url = root + 'download/' + release.tag_name + '/' + name;
  if (matches.length === 1 && asset.state === 'uploaded' && asset.browser_download_url === url &&
      Number.isSafeInteger(asset.size) && asset.size > 0) return { url, size: asset.size };
}

export function downloads(latest, releases, current, currentAndroid) {
  if (!stable(latest) || !Array.isArray(releases)) return;
  const version = latest.tag_name?.slice(1);
  if (!valid(version) || latest.tag_name !== 'v' + version || newer(current, version)) return;
  const channel = (platform, v) => releases.find(r => stable(r) && r.tag_name === platform + '-tarobot-v' + v);
  const mac = channel('macos', version), win = channel('windows', version);
  if (!mac || !win || mac.target_commitish !== latest.target_commitish || win.target_commitish !== latest.target_commitish) return;
  const files = {
    mac: findAsset(mac, 'TaroBird_' + version + '_aarch64.dmg'),
    win: findAsset(win, 'TaroBird_' + version + '_x64-setup.exe'),
    cli: findAsset(latest, 'tarobird-' + version + '.tgz'),
  };
  const checksums = findAsset(latest, 'SHA256SUMS');
  if (!checksums || !files.mac || !files.win || !files.cli) return;

  // A desktop-only release links an earlier Android package. Only accept the
  // exact published asset linked from the latest page, or the pinned fallback.
  let android = currentAndroid;
  for (const release of releases) {
    if (!stable(release) || !release.tag_name.startsWith('android-tarobot-v')) continue;
    const v = release.tag_name.slice('android-tarobot-v'.length);
    if (!valid(v) || newer(v, version) || newer(android, v)) continue;
    const asset = findAsset(release, 'TaroBird_' + v + '_android.apk');
    const sums = findAsset(release, 'SHA256SUMS');
    if (!asset || !sums) continue;
    const linked = latest.body?.includes('](' + asset.url + ')');
    const mirrored = v === version && findAsset(latest, 'TaroBird_' + v + '_android.apk');
    if (!linked && !mirrored && v !== currentAndroid) continue;
    if (v === version && release.target_commitish !== latest.target_commitish) continue;
    files.apk = { ...asset, sums: sums.url };
    android = v;
  }
  return { version, android, files, sums: checksums.url, notes: root + 'tag/v' + version };
}
