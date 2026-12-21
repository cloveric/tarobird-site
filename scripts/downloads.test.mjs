import assert from 'node:assert/strict';
import { test } from 'node:test';
import { downloads } from './downloads.mjs';

function fixture(android = '2.0.0') {
  function channel(tag_name, ...names) {
    const assets = names.map(name => ({
      name, size: 10, state: 'uploaded',
      browser_download_url: 'https://github.com/cloveric/tarobird/releases/download/' + tag_name + '/' + name,
    }));
    return { tag_name, target_commitish: 'a'.repeat(40), draft: false, prerelease: false, assets };
  }
  const mac = channel('macos-tarobot-v2.0.0', 'TaroBird_2.0.0_aarch64.dmg');
  const win = channel('windows-tarobot-v2.0.0', 'TaroBird_2.0.0_x64-setup.exe');
  const phone = channel('android-tarobot-v' + android, 'TaroBird_' + android + '_android.apk', 'SHA256SUMS');
  const page = channel('v2.0.0', 'tarobird-2.0.0.tgz', 'SHA256SUMS');
  page.body = '[GitHub APK](' + phone.assets[0].browser_download_url + ')';
  const read = () => downloads(page, [page, win, phone, mac], '1.9.8', '1.9.8');
  return { mac, win, phone, page, read };
}

test('direct platform links and matching canonical CLI and checksum URLs', () => {
  const { mac, win, phone, page, read } = fixture();
  const index = read();
  assert.equal(index.files.mac.url, mac.assets[0].browser_download_url);
  assert.equal(index.files.win.url, win.assets[0].browser_download_url);
  assert.equal(index.files.apk.url, phone.assets[0].browser_download_url);
  assert.equal(index.files.cli.url, page.assets[0].browser_download_url);
  assert.equal(index.sums, page.assets[1].browser_download_url);
});

test('retains the actual APK and checksum version on a desktop-only release', () => {
  const { phone, read } = fixture('1.9.10');
  phone.target_commitish = 'b'.repeat(40);
  assert.equal(read().android, '1.9.10');
  assert.equal(read().files.apk.sums, phone.assets[1].browser_download_url);
  phone.draft = true;
  assert.equal(read().files.apk, undefined);
  assert.equal(read().android, '1.9.8');
});

test('keeps the static index if discovery is incomplete, stale, ambiguous or external', () => {
  for (const change of [
    f => { f.page.prerelease = true; }, f => { f.mac.draft = true; },
    f => { f.win.assets = []; }, f => { f.page.assets.pop(); },
    f => { f.win.target_commitish = 'c'.repeat(40); },
    f => { f.mac.assets[0].browser_download_url = 'https://example.com/other.dmg'; },
    f => { f.win.assets.push(f.win.assets[0]); },
  ]) {
    const f = fixture();
    change(f);
    assert.equal(f.read(), undefined);
  }
});
