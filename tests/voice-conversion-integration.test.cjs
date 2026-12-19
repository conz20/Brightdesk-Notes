'use strict';
const normaliseGitUrl = value => value.replace(/^git\\+ssh:\\/\\/git@github\\.com\\//, 'git+https://github.com/');

const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),test=require('node:test');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),pkg=JSON.parse(read('package.json')),lock=JSON.parse(read('package-lock.json'));
const rev='4c2bb3d5d3c535bce2f1941eb9548388afac7150',dep=`git+https://github.com/conz20/Brightdesk-Voice.git#${rev}`;
test('Notes pins the immutable shared Brightdesk Voice package',()=>{assert.equal(normaliseGitUrl(pkg.dependencies['@brightdesk/voice']), dep);assert.equal(normaliseGitUrl(lock.packages[''].dependencies['@brightdesk/voice']), dep);assert.equal(normaliseGitUrl(lock.packages['node_modules/@brightdesk/voice'].resolved), dep);});
test('Electron main creates and disposes its local voice manager',()=>{const m=read('src/main.js');assert.match(m,/require\('@brightdesk\/voice\/electron\/voice-manager'\)/);assert.match(m,/createVoiceManagerHost\(/);assert.match(m,/voiceManagerHost\?\.dispose\(\)/);});
test('preload exposes the fixed manager launcher',()=>assert.match(read('src/preload.js'),/openVoiceConversion:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('brightdesk:voice-conversion:open-manager'\)/));
test('Notes sidebar launches local voice conversion',()=>{assert.match(read('src/index.html'),/id="manage-voice-conversion"/);assert.match(read('src/app.js'),/window\.brightdesk\.openVoiceConversion\(\)/);});
test('installer preserves OneNote helper and speech resources while including RVC runtime',()=>{const c=read('electron-builder.app.config.js');assert.match(c,/getOneNoteHelperResource/);assert.match(c,/release\/speech-model/);assert.match(c,/prepareNativeHost\(/);assert.match(c,/release\/voice-native-host/);});
test('license policy records the exact runtime and source-voice rights gate',()=>{const c=read('scripts/verify-licenses.js');assert.match(c,/requiredVoiceDependency/);assert.match(c,/BUNDLED_VOICE_NOTICE_LINES/);assert.match(c,/source-voice permission/);});
