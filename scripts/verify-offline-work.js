'use strict';

// Opens the real packaged or installed product with the internet cut off, makes something through its own
// window, ends it without warning, opens it again and checks the work is still there. Every outgoing request
// is recorded, so anything other than an official update check fails the run.
//
// usage: node scripts/verify-offline-work.js <path to the installed program> [--profile=<folder to keep>] [--reopen]
// --reopen expects the work an earlier run left in that folder, which is how installing over the top is checked.

const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const { name: productId } = require('../package.json');
const { savedFiles } = require('./verify-saved-files');

const MARKER = 'Offline proof 4821';
// The quiet check for a new version, once releases exist to check against.
const UPDATE_HOSTS = /^(?:github\.com|api\.github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com):443$/;
// The official Brightdesk-Fonts catalogue, only after the customer asks for new fonts.
const FONT_HOST = 'raw.githubusercontent.com:443';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function until(what, check, seconds = 30) {
  const end = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < end) {
    try {
      last = await check();
      if (last) return last;
    } catch (error) {
      last = error.message;
    }
    await pause(200);
  }
  throw new Error(`Timed out waiting for ${what}. Last answer: ${JSON.stringify(last)}`);
}

// Stands in for the internet and keeps a note of every request. While "connected" is false it refuses them.
// Once connected it lets the product begin a secure connection and then hangs up, so nothing is downloaded.
async function standInInternet() {
  // "carried" keeps the first bytes of every request (and, once connected, the start of the secure connection),
  // so a check can look for customer words in them. Nothing is sent on.
  const internet = { asked: [], reached: [], carried: [], connected: false };
  const server = net.createServer(socket => {
    socket.on('error', () => {});
    socket.once('data', data => {
      const [method, target = ''] = data.toString('latin1').split('\r\n')[0].split(' ');
      internet.asked.push(target);
      internet.carried.push({ target, bytes: Buffer.from(data) });
      if (!internet.connected || method !== 'CONNECT') {
        socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
        return;
      }
      socket.once('data', hello => {
        internet.reached.push(target);
        internet.carried.push({ target, bytes: Buffer.from(hello) });
        socket.destroy();
      });
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  internet.port = server.address().port;
  internet.close = () => server.close();
  return internet;
}

async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

class Page {
  // type is 'page' for a window, or 'node' for the program's main process when it is started with --inspect.
  static async open(port, match, type = 'page') {
    const target = await until(
      `a window matching ${match}`,
      async () => {
        const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        return targets.find(item => item.type === type && match.test(item.url));
      },
      60
    );
    const page = new Page();
    page.url = target.url;
    page.waiting = new Map();
    page.count = 0;
    page.socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      page.socket.onopen = resolve;
      page.socket.onerror = () => reject(new Error('The window could not be reached.'));
    });
    page.socket.onmessage = event => {
      const answer = JSON.parse(event.data);
      page.waiting.get(answer.id)?.(answer);
      page.waiting.delete(answer.id);
    };
    return page;
  }

  send(method, params = {}) {
    this.count += 1;
    const id = this.count;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${method} had no answer.`)), 15000);
      this.waiting.set(id, answer => {
        clearTimeout(timer);
        resolve(answer);
      });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async run(source, ...values) {
    const answer = await this.send('Runtime.evaluate', {
      expression: `(${source})(...${JSON.stringify(values)})`,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true
    });
    if (answer.result.exceptionDetails) throw new Error(answer.result.exceptionDetails.exception?.description || 'The window reported an error.');
    return answer.result.result.value;
  }

  // Click a visible button by its id or by the words on it.
  click(label) {
    return until(
      `the button "${label}"`,
      () =>
        this.run(
          `label => {
      const seen = item => item.getClientRects().length && !item.disabled;
      const words = item => (item.getAttribute('aria-label') || item.textContent).trim();
      const items = [...document.querySelectorAll('button,[role="button"],[role="menuitem"]')].filter(seen);
      const found = label.startsWith('#') ? document.querySelector(label) : items.find(item => words(item) === label);
      if (!found || !seen(found)) return false;
      found.click();
      return true;
    }`,
          label
        ),
      15
    );
  }

  // Put real typing into a field, the way a keyboard does.
  async type(selector, text) {
    await until(
      `the field ${selector}`,
      () =>
        this.run(
          `selector => {
      const field = [...document.querySelectorAll(selector)].find(item => item.getClientRects().length);
      if (!field) return false;
      field.focus();
      field.select?.();
      return document.activeElement === field;
    }`,
          selector
        ),
      15
    );
    await this.send('Input.insertText', { text });
  }

  async press(key, code = key, number = { Enter: 13, Tab: 9, Escape: 27 }[key]) {
    const text = key === 'Enter' ? '\r' : undefined;
    await this.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key,
      code,
      windowsVirtualKeyCode: number,
      text
    });
    await this.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode: number
    });
  }

  shows(text) {
    return this.run(
      `text => document.body.innerText.includes(text)
      || [...document.querySelectorAll('input,textarea')].some(field => field.getClientRects().length && field.value.includes(text))`,
      text
    );
  }

  stored(text) {
    return this.run('text => Object.keys(localStorage).some(key => localStorage[key].includes(text))', text);
  }

  describe() {
    return this.run(`() => JSON.stringify({
      dialogs: [...document.querySelectorAll('dialog[open],[role="dialog"]')].filter(d => d.getClientRects().length).map(d => (d.id || d.className) + ': ' + d.innerText.slice(0, 300)),
      focus: document.activeElement?.outerHTML.slice(0, 200),
      fields: [...document.querySelectorAll('input,textarea,select,[contenteditable="true"],[contenteditable=""]')].filter(f => f.getClientRects().length).slice(0, 25).map(f => f.outerHTML.slice(0, 130)),
      buttons: [...document.querySelectorAll('button')].filter(b => b.getClientRects().length).slice(-30).map(b => (b.id ? '#' + b.id + ' ' : '') + (b.getAttribute('aria-label') || b.textContent.trim()).slice(0, 30))
    }, null, 1)`);
  }

  close() {
    this.socket.close();
  }
}

// A product can open on its Home page, like Word's start screen. Esc goes straight to the work, as a customer would.
const HOME = "() => [...document.querySelectorAll('[data-page=\"home\"][aria-current=\"page\"]')].some(item => item.getClientRects().length > 0)";
async function leaveHome(page) {
  if (!(await page.run(HOME))) return;
  await until('the Home page to close', async () => {
    if (!(await page.run(HOME))) return true;
    await page.press('Escape');
    return false;
  }, 15);
}

// What a customer does first in each product. "make" creates the work, "find" opens it again.
const WORK = {
  'brightdesk-pages': {
    make: async page => {
      await page.type('[contenteditable="true"],[contenteditable=""]', MARKER);
    }
  },
  'brightdesk-decks': {
    make: async page => {
      await page.type('.slide-title', MARKER);
      await page.press('Tab');
    }
  },
  'brightdesk-sheets': {
    make: async page => {
      await page.type('.grid-cell', MARKER);
      await page.press('Enter');
    }
  },
  'brightdesk-to-do': {
    make: async page => {
      await page.type('#todo-new-title', MARKER);
      await page.press('Enter');
    }
  },
  'brightdesk-notes': {
    make: async page => {
      await page.type('#notes-page-title', MARKER);
      await page.press('Tab');
    }
  },
  'brightdesk-lists': {
    make: async page => {
      await page.click('Add new item');
      await page.type('.bd-dialog input[type="text"]', MARKER);
      await page.click('Create list');
    }
  },
  'brightdesk-planner': {
    make: async page => {
      await page.click('Add task');
      await page.type('.planner-new-dialog input[type="text"]', MARKER);
      await page.click('Create');
    }
  },
  'brightdesk-database': {
    make: async page => {
      await page.click('New record');
      await page.type('#database-field-name', MARKER);
      await page.click('Add field');
    }
  },
  'brightdesk-forms': {
    make: async page => {
      await page.click('New form');
      await page.type('.forms-new-dialog input[type="text"]', MARKER);
      await page.click('Create');
    }
  },
  'brightdesk-workspace': {
    make: async page => {
      await page.click('#workspace-home-new-page');
      await page.type('#workspace-page-title-input', MARKER);
      await page.click('Create page');
    }
  }
};

// Answers { value } or { error }, as the font list in the product receives it.
const askForNewFonts = page => page.run("() => window.brightdeskFonts.call('refreshCatalogue').catch(error => ({ error: { message: error.message } }))");

function start(program, profile, debugPort, proxyPort, extra = []) {
  const proxy = `http://127.0.0.1:${proxyPort}`;
  const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/proxy$/i.test(name) && name !== 'NODE_OPTIONS'));
  const child = spawn(
    program,
    [
      `--user-data-dir=${profile}`,
      `--remote-debugging-port=${debugPort}`,
      '--remote-allow-origins=*',
      `--proxy-server=http://127.0.0.1:${proxyPort}`,
      '--proxy-bypass-list=<-loopback>',
      ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
      ...extra
    ],
    {
      // Windows and the program behind them use the internet by different routes, so both lead to the stand-in.
      env: { ...environment, NODE_USE_ENV_PROXY: '1', HTTP_PROXY: proxy, HTTPS_PROXY: proxy, NO_PROXY: '', APPIMAGE_EXTRACT_AND_RUN: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32'
    }
  );
  child.said = '';
  for (const stream of [child.stdout, child.stderr])
    stream.on('data', data => {
      child.said = (child.said + data).slice(-6000);
    });
  return child;
}

// Ends the product at once, like a power cut, so nothing gets a last chance to save.
// Windows can report an error when a part of the program has just closed by itself. What counts is that the program ended.
async function cutPower(child, { platform = process.platform, run = execFileSync, patience = 15000 } = {}) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  let timer;
  const ended = new Promise(resolve => child.once('exit', () => resolve(true)));
  const tooLong = new Promise(resolve => {
    timer = setTimeout(resolve, patience, false);
  });
  let problem;
  try {
    if (platform === 'win32')
      run('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore'
      });
    else process.kill(-child.pid, 'SIGKILL');
  } catch (error) {
    problem = error;
  }
  const isOver = await Promise.race([ended, tooLong]);
  clearTimeout(timer);
  if (!isOver) throw problem || new Error('The program did not end when it was told to.');
  await pause(500);
}

async function main() {
  const program = process.argv[2] && path.resolve(process.argv[2]);
  if (!program || !fs.existsSync(program)) throw new Error('Give the path of the installed program.');
  const work = WORK[productId];
  if (!work) throw new Error(`No offline steps are written for ${productId}.`);

  const kept = process.argv.find(item => item.startsWith('--profile='))?.slice('--profile='.length);
  const reopenOnly = process.argv.includes('--reopen');
  if (reopenOnly && !kept) throw new Error('--reopen needs the --profile of the earlier run.');
  const profile = kept ? path.resolve(kept) : fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-offline-'));
  const internet = await standInInternet();
  let child;
  let page;
  let beforeReopening;
  try {
    if (!reopenOnly) {
      const debugPort = await freePort();
      child = start(program, profile, debugPort, internet.port);
      // Windows and macOS installers collect the agreement before installing, so the installed program opens
      // straight into the product there. Linux packages have no installer page and still ask on first launch.
      const first = await Page.open(debugPort, /(terms|index)\.html/i);
      if (/terms\.html/i.test(first.url)) {
        const terms = first;
        await until('the Terms', () =>
          terms.run(`() => {
      const agree = document.querySelector('#agree');
      if (!agree) return false;
      agree.checked = true;
      agree.dispatchEvent(new Event('change', { bubbles: true }));
      const accept = document.querySelector('#accept');
      if (accept.disabled) return false;
      setTimeout(() => accept.click(), 50);
      return true;
    }`)
        );
        terms.close();
      } else {
        if (process.platform === 'linux') throw new Error('The installed program opened without asking for the Terms, but Linux packages must ask on first launch.');
        first.close();
      }

      page = await Page.open(debugPort, /index\.html/i);
      await until('the product to finish opening', () => page.run("() => document.readyState === 'complete' && Object.keys(localStorage).length > 2"));
      await pause(1500);
      await leaveHome(page);
      await work.make(page);
      await until('the new work on screen', () => page.shows(MARKER), 10);
      await until('the new work to be kept on this computer', () => page.stored(MARKER), 10);
      // Chromium writes local storage to disk a few seconds after a change.
      await pause(8000);
      page.close();
      await cutPower(child);
    }

    beforeReopening = savedFiles(profile, MARKER);
    const secondPort = await freePort();
    child = start(program, profile, secondPort, internet.port);
    page = await Page.open(secondPort, /index\.html/i);
    await until(reopenOnly ? 'the work from before the new installation' : 'the work to survive the sudden stop', () => page.stored(MARKER), 20);
    await leaveHome(page);
    if (work.find) await work.find(page);
    await until('the work on screen after reopening', () => page.shows(MARKER), 20);
    // Nobody has asked for anything online yet.
    await pause(14000);
    const uninvited = internet.asked.filter(target => !UPDATE_HOSTS.test(target));
    if (uninvited.length) throw new Error(`Requests nobody asked for: ${JSON.stringify(uninvited)}`);

    // The customer asks for new fonts without a connection: only that fails, and the work stays where it is.
    const lost = await askForNewFonts(page);
    if (!lost.error) throw new Error(`Asking for new fonts claimed to work without a connection: ${JSON.stringify(lost)}`);
    if (!internet.asked.includes(FONT_HOST))
      throw new Error(`The request did not pass the stand-in internet, so it cannot vouch for what is sent: ${JSON.stringify(lost)}`);
    if (!(await page.shows(MARKER))) throw new Error('The work left the screen when the connection was lost.');

    // The connection returns: the same running product can ask again.
    internet.connected = true;
    await askForNewFonts(page);
    if (!internet.reached.includes(FONT_HOST)) throw new Error('Asking for new fonts did not work again after reconnecting.');
    if (!(await page.shows(MARKER)) || !(await page.stored(MARKER))) throw new Error('The work changed after reconnecting.');

    const unexpected = [...new Set(internet.asked)].filter(target => target !== FONT_HOST && !UPDATE_HOSTS.test(target));
    if (unexpected.length) throw new Error(`Unexpected outgoing requests: ${JSON.stringify(unexpected)}`);
    console.log(
      `Verified offline work in ${productId} on ${process.platform} ${process.arch}: ${reopenOnly ? 'still there after installing again' : 'made, kept through a sudden stop, reopened'}, and unchanged by losing and regaining the connection. Only these addresses were contacted: ${[...new Set(internet.asked)].join(', ')}`
    );
  } catch (error) {
    const view = page ? await page.describe().catch(() => 'window gone') : 'no window';
    const keys = page ? await page.run('() => Object.keys(localStorage).join(", ")').catch(() => 'window gone') : 'no window';
    const files = [
      ...(beforeReopening ? ['Saved files before reopening:', ...beforeReopening] : []),
      'Saved files now:',
      ...savedFiles(profile, MARKER)
    ].join('\n  ');
    throw new Error(`${error.message}\nWindow: ${view}\nLoaded entries: ${keys}\n${files}\nProgram said: ${child?.said.slice(-1500)}`);
  } finally {
    page?.close();
    if (child) await cutPower(child);
    internet.close();
    if (!kept)
      fs.rmSync(profile, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 300
      });
  }
}

// The installed acceptance check (scripts/verify-installed-acceptance.js) drives the product with the same tools.
module.exports = { MARKER, UPDATE_HOSTS, FONT_HOST, Page, until, pause, standInInternet, freePort, start, cutPower, leaveHome };

if (require.main === module)
  main().then(
    () => process.exit(0),
    error => {
      console.error(error.message);
      process.exit(1);
    }
  );
