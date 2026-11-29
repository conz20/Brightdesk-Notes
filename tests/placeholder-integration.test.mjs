import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
const html=readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const styles=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const vendor=new URL('../src/vendor/brightdesk-design-system/',import.meta.url);
const upstream=JSON.parse(readFileSync(new URL('../src/vendor/brightdesk-design-system/UPSTREAM.json',import.meta.url),'utf8'));
function blobSha(text){const bytes=Buffer.from(text);return createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');}
test('placeholder browser script and CSS are loaded locally before the renderer',()=>{
 const css='vendor/brightdesk-design-system/placeholder.css',js='vendor/brightdesk-design-system/placeholder.browser.js';
 assert.ok(html.includes('href="'+css+'"'));assert.ok(html.includes('src="'+js+'"'));assert.ok(html.indexOf(js)<html.indexOf('app.js'));
});
test('App Centre preview failures use the shared local image placeholder',()=>{
 assert.match(app,/preview\.addEventListener\('error'/);assert.match(app,/BrightdeskPlaceholder\.createPlaceholder/);assert.match(app,/preview\.replaceWith\(fallback\)/);assert.match(styles,/\.bd-placeholder\.app-preview/);
});
test('vendored component, CSS and eight SVGs match their exact Design System blobs',()=>{
 assert.equal(upstream.upstreamRepository,'conz20/Brightdesk-Design-System');assert.equal(upstream.upstreamCommit,'83928a53956d8956ed6cadbeef2cdd519455ed6a');
 for(const [path,source] of Object.entries(upstream.files)){const file=new URL(path,vendor);assert.ok(existsSync(file),'missing '+path);assert.equal(blobSha(readFileSync(file,'utf8')),source.gitBlobSha,'changed '+path);}
 assert.equal(Object.keys(upstream.files).length,10);
});
