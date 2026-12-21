// Takes the pictures on the New page. It opens every template in the real product, the way a person does, and photographs the result.
// Run it with: npm run templates:pictures      (or add the name of one template to take only that one)
'use strict';

const { spawnSync } = require('node:child_process');
const { app, dialog, nativeTheme } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const settings = require('./template-picture-settings');
const { fingerprints } = require('./template-fingerprints');
const folder = path.join(root, 'src/template-pictures');
const indexFile = path.join(folder, 'index.json');
const only = process.argv.slice(2).filter(word => /^[a-z][a-z0-9-]+$/.test(word));
const wait = time => new Promise(resolve => setTimeout(resolve, time));

// Light and dark are taken one after the other, each in a product that is as good as new.
const all = settings.themes || ['light'];
const one = process.env.BRIGHTDESK_PICTURE_THEME;
if (!one) {
  const bad = all.find(theme => spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, BRIGHTDESK_PICTURE_THEME: theme } }).status !== 0);
  process.exit(bad ? 1 : 0);
}

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pictures-'));
app.setPath('userData', data);
app.setAppPath(root);
const terms = fs.readFileSync(path.join(root, 'TERMS_AND_CONDITIONS.txt'), 'utf8');
fs.writeFileSync(
  path.join(data, 'terms-acceptance.json'),
  JSON.stringify({
    accepted: true,
    termsSha256: crypto.createHash('sha256').update(terms).digest('hex')
  })
);
dialog.showMessageBox = async () => ({ response: 1 });

async function work(window) {
  const contents = window.webContents;
  const run = code => contents.executeJavaScript(code, true);
  contents.debugger.attach('1.3');
  const { width = 1440, height = 900, size = 800, quality = 0.84, shots, before } = settings;
  const themes = [one];
  window.setContentSize(width, height);
  await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: settings.sharp || 1,
    mobile: false
  });
  await wait(1500);
  await run('window.confirm = () => true; 1');

  // The part of the window between two edges, as a small file for the New page.
  async function photograph(name, clip) {
    const { data: png } = await contents.debugger.sendCommand('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
      clip: { ...clip, scale: 1 }
    });
    const written = await run(`(async () => {
      const image = new Image();
      image.src = 'data:image/png;base64,${png}';
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(${size}, image.width);
      canvas.height = Math.round(image.height * canvas.width / image.width);
      const pen = canvas.getContext('2d');
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', ${quality});
    })()`);
    if (!written.startsWith('data:image/webp')) throw new Error(`The picture ${name} could not be made.`);
    fs.writeFileSync(path.join(folder, `${name}.webp`), Buffer.from(written.slice(written.indexOf(',') + 1), 'base64'));
  }

  const index = (only.length || one !== all[0]) && fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, 'utf8')) : {};
  const wanted = settings.items.filter(item => !only.length || only.includes(item.id));
  for (const theme of themes) {
    await run(settings.theme ? settings.theme(theme) : '1');
    nativeTheme.themeSource = theme;
    await wait(500);
    for (const item of wanted) {
      if (before) await run(before);
      await run(
        `(${settings.openNew || "() => [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === 'File').click()"})(); 1`
      );
      await wait(150);
      const opened = await run(`(async () => {
        const press = element => { if (!element) throw new Error('A button is missing.'); element.click(); };
        press([...document.querySelectorAll('.bd-file-rail button')].find(b => b.dataset.page === 'new'));
        press(document.querySelector('.bd-tpl .bd-tpl-card[data-template="${item.id}"]'));
        press(document.querySelector('.bd-tpl-look .bd-tpl-go'));
        return true;
      })()`);
      if (!opened) throw new Error(`${item.name} did not open.`);
      await run('document.fonts.ready.then(() => 1)');
      await wait(settings.settle || 900);
      if (settings.prepare) await run(settings.prepare);
      for (let number = 1; number <= (item.pictures || 1); number += 1) {
        const clip = await run(`(${shots})(${number})`);
        if (!clip) throw new Error(`${item.name} has no part ${number}.`);
        // The mouse would light up whatever is below it.
        await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
        await wait(settings.between || 120);
        await photograph(`${item.id}${number > 1 ? `-${number}` : ''}${theme === 'dark' ? '-dark' : ''}`, clip);
      }
      const extra = await run(`(${shots})(${(item.pictures || 1) + 1})`);
      console.log(`${theme.padEnd(5)} ${item.id}${extra ? '   MORE PARTS THAN PICTURES' : ''}`);
      index[item.id] = {
        made: fingerprints()[item.id],
        pictures: item.pictures || 1
      };
    }
  }
  // Whatever starts something new, opened from its card the way a person does. The empty one comes first.
  for (const { id, file, steps, shot } of [{ id: 'blank', steps: settings.blank, shot: settings.blankShot }, ...(settings.starts || [])].filter(({ id }) => !only.length || only.includes(id))) {
    if (file) {
      const sample = path.join(data, file.name);
      fs.writeFileSync(sample, file.text);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [sample] });
    }
    for (const theme of themes) {
      await run(settings.theme ? settings.theme(theme) : '1');
      nativeTheme.themeSource = theme;
      await wait(500);
      await run("document.querySelectorAll('dialog[open]').forEach(box => box.close()); 1");
      if (before) await run(before);
      await run(
        `(${settings.openNew || "() => [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === 'File').click()"})(); 1`
      );
      await wait(150);
      await run(`(() => {
        [...document.querySelectorAll('.bd-file-rail button')].find(b => b.dataset.page === 'new').click();
        const card = document.querySelector('.bd-tpl .bd-tpl-card[data-template="${id}"]');
        if (!card) throw new Error('${id} has no card.');
        card.click();
        return 1;
      })()`);
      await run(steps || '1');
      await run('document.fonts.ready.then(() => 1)');
      await wait(settings.settle || 900);
      if (settings.prepare) await run(settings.prepare);
      await photograph(`${id}${theme === 'dark' ? '-dark' : ''}`, shot || (await run(`(${shots})(1)`)));
      console.log(`${theme.padEnd(5)} ${id}`);
    }
  }
  fs.writeFileSync(
    indexFile,
    `${JSON.stringify(Object.fromEntries(settings.items.filter(({ id }) => index[id]).map(({ id }) => [id, index[id]])), null, 2)}\n`
  );
}

fs.mkdirSync(folder, { recursive: true });
let started = false;
app.on('browser-window-created', (_event, window) => {
  if (started) return;
  started = true;
  window.webContents.on('console-message', event => event.level === 'error' && console.log('WINDOW', event.message.slice(0, 240)));
  window.webContents.once('did-finish-load', () =>
    work(window)
      .then(() => app.exit(0))
      .catch(error => {
        console.error(error);
        app.exit(1);
      })
  );
});
require(path.join(root, 'src/main.js'));
