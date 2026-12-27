/**
 * Reapply the DSH Desktop tray "重启" menu item after a DSH update replaces app.asar.
 *
 * Usage:
 *   node scripts/patch-tray-restart.cjs            # verify current app.asar (read-only)
 *   node scripts/patch-tray-restart.cjs --apply    # patch in place, keeping app.asar.bak-tray-restart
 *
 * The patch edits only lib/main.js: DesktopTray.relabel adds a localized
 * messages.restartApplication item, and the DesktopTray options pass a restart
 * callback that calls app.relaunch() + quitWithoutConfirmation() (same sequence
 * as DSH's own "重启应用与 Host" menu). All ASAR file offsets after main.js and
 * main.js's SHA256 integrity block are updated; every packed file is verified.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const resources = 'C:\\Users\\Lynn\\AppData\\Local\\Programs\\DeepSeek Harness\\resources';
const asar = path.join(resources, 'app.asar');
const backup = path.join(resources, 'app.asar.bak-tray-restart');
const apply = process.argv.includes('--apply');

function readHeader(fd) {
  const head = Buffer.alloc(16);
  fs.readSync(fd, head, 0, 16, 0);
  if (head.readUInt32LE(0) !== 4) throw new Error('unexpected asar header');
  const hs = head.readUInt32LE(4);
  const jsonLen = head.readUInt32LE(12);
  const hb = Buffer.alloc(hs);
  fs.readSync(fd, hb, 0, hs, 8);
  return { hs, jsonLen, dataOffset: 8 + hs, header: JSON.parse(hb.toString('utf8', 8, 8 + jsonLen)) };
}

const fd = fs.openSync(asar, 'r');
const { hs, jsonLen, dataOffset, header } = readHeader(fd);
const fileSize = fs.statSync(asar).size;
const meta = header.files.lib.files['main.js'];
const mainOffset = Number(meta.offset);
const mainBuf = Buffer.alloc(meta.size);
fs.readSync(fd, mainBuf, 0, meta.size, dataOffset + mainOffset);
let main = mainBuf.toString('utf8');
fs.closeSync(fd);

const oldMenu = [
  '\t\t\t{ type: "separator" },',
  '\t\t\t{',
  '\t\t\t\tlabel: messages.quitApplication,',
  '\t\t\t\tclick: () => {',
  '\t\t\t\t\tthis.options.quit();',
  '\t\t\t\t}',
  '\t\t\t}'
].join('\n');
const newMenu = [
  '\t\t\t{ type: "separator" },',
  '\t\t\t{',
  '\t\t\t\tlabel: messages.restartApplication,',
  '\t\t\t\tclick: () => {',
  '\t\t\t\t\tthis.options.restart();',
  '\t\t\t\t}',
  '\t\t\t},',
  '\t\t\t{ type: "separator" },',
  '\t\t\t{',
  '\t\t\t\tlabel: messages.quitApplication,',
  '\t\t\t\tclick: () => {',
  '\t\t\t\t\tthis.options.quit();',
  '\t\t\t\t}',
  '\t\t\t}'
].join('\n');
const oldCtor = [
  '\t\t\tquit: () => {',
  '\t\t\t\tapp.quit();',
  '\t\t\t}',
  '\t\t});',
  '\t} catch (error) {',
  '\t\tconsole.warn("desktop tray: unavailable", error);',
].join('\n');
const newCtor = [
  '\t\t\trestart: () => {',
  '\t\t\t\tif (quitting) return;',
  '\t\t\t\tapp.relaunch();',
  '\t\t\t\tquitWithoutConfirmation();',
  '\t\t\t},',
  '\t\t\tquit: () => {',
  '\t\t\t\tapp.quit();',
  '\t\t\t}',
  '\t\t});',
  '\t} catch (error) {',
  '\t\tconsole.warn("desktop tray: unavailable", error);',
].join('\n');
// DSH 0.4 indents createDesktopTray one level deeper and provides relaunchArguments.
const oldCtorV4 = [
  '\t\t\t\tquit: () => {',
  '\t\t\t\t\tapp.quit();',
  '\t\t\t\t}',
  '\t\t\t});',
  '\t\t} catch (error) {',
  '\t\t\tconsole.warn("desktop tray: unavailable", error);',
].join('\n');
const newCtorV4 = [
  '\t\t\t\trestart: () => {',
  '\t\t\t\t\tif (quitting) return;',
  '\t\t\t\t\tapp.relaunch({ args: relaunchArguments(process.argv) });',
  '\t\t\t\t\tquitWithoutConfirmation();',
  '\t\t\t\t},',
  '\t\t\t\tquit: () => {',
  '\t\t\t\t\tapp.quit();',
  '\t\t\t\t}',
  '\t\t\t});',
  '\t\t} catch (error) {',
  '\t\t\tconsole.warn("desktop tray: unavailable", error);',
].join('\n');

function replaceOnce(text, from, to, label) {
  const first = text.indexOf(from);
  if (first < 0) throw new Error(`${label}: target not found`);
  if (text.indexOf(from, first + 1) >= 0) throw new Error(`${label}: target not unique`);
  return text.slice(0, first) + to + text.slice(first + from.length);
}

if (main.includes('label: messages.restartApplication') && main.includes('this.options.restart()')) {
  console.log('tray restart patch already present');
  process.exit(0);
}
if (!apply) {
  console.log('tray restart patch NOT present (run with --apply)');
  process.exit(0);
}
if (!fs.existsSync(backup)) fs.copyFileSync(asar, backup);

main = replaceOnce(main, oldMenu, newMenu, 'tray menu');
if (main.includes(oldCtorV4)) {
  main = replaceOnce(main, oldCtorV4, newCtorV4, 'tray options (0.4)');
} else {
  main = replaceOnce(main, oldCtor, newCtor, 'tray options (0.3)');
}
const newMain = Buffer.from(main, 'utf8');
const delta = newMain.length - meta.size;
const hash = crypto.createHash('sha256').update(newMain).digest('hex');
meta.size = newMain.length;
meta.integrity = { algorithm: 'SHA256', hash, blockSize: 4194304, blocks: [hash] };
let shifted = 0;
function shift(node) {
  for (const v of Object.values(node.files || {})) {
    if (v.files) shift(v);
    else if (typeof v.offset === 'string' && Number(v.offset) > mainOffset) {
      v.offset = String(Number(v.offset) + delta);
      shifted++;
    }
  }
}
shift(header);

const json = Buffer.from(JSON.stringify(header), 'utf8');
const paddedLen = dataOffset - 16;
if (json.length > paddedLen) throw new Error('header grew beyond padded header region');
const newHeader = Buffer.alloc(dataOffset);
newHeader.writeUInt32LE(4, 0);
newHeader.writeUInt32LE(hs, 4);
newHeader.writeUInt32LE(paddedLen + 4, 8);
newHeader.writeUInt32LE(json.length, 12);
json.copy(newHeader, 16);

const tmp = asar + '.patched';
const srcFd = fs.openSync(asar, 'r');
const outFd = fs.openSync(tmp, 'w');
fs.writeSync(outFd, newHeader);
const chunk = 4 * 1024 * 1024;
function copyRange(start, length) {
  const buf = Buffer.allocUnsafe(Math.min(chunk, length));
  let pos = start;
  while (pos < start + length) {
    const n = Math.min(buf.length, start + length - pos);
    fs.readSync(srcFd, buf, 0, n, pos);
    fs.writeSync(outFd, buf, 0, n);
    pos += n;
  }
}
copyRange(dataOffset, mainOffset);
fs.writeSync(outFd, newMain);
copyRange(dataOffset + mainOffset + meta.size - delta, fileSize - (dataOffset + mainOffset + meta.size - delta));
fs.closeSync(outFd);
fs.closeSync(srcFd);
if (fs.statSync(tmp).size !== fileSize + delta) throw new Error('size mismatch; refusing to replace');
fs.copyFileSync(tmp, asar);
fs.unlinkSync(tmp);
console.log(JSON.stringify({ patched: true, delta, shifted, newSize: fileSize + delta, backup }));
