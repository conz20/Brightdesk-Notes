'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),test=require('node:test');
const {PRODUCT_ICON_PATHS,getProductIconPath}=require('../src/app-icons.js');
const IDS=['pages','sheets','slides','notes','database','forms','lists','planner','todo','loop'];
test('maps ten Brightdesk products to local SVG files',()=>{
 assert.deepEqual(Object.keys(PRODUCT_ICON_PATHS),IDS);
 for(const id of IDS){
  const rel=getProductIconPath(id);
  assert.match(rel,/^assets\/product-icons\/[a-z-]+\.svg$/);
  const full=path.join(__dirname,'..','src',rel);
  assert.ok(fs.existsSync(full),`Missing icon: ${id}`);
  const svg=fs.readFileSync(full,'utf8');
  assert.match(svg,/<svg\b/);
  assert.doesNotMatch(svg,/(?:href|src)=["']https?:\/\//i);
 }
});
test('routes slides and loop to Decks and Workspace art',()=>{
 assert.equal(getProductIconPath('slides'),'assets/product-icons/decks.svg');
 assert.equal(getProductIconPath('loop'),'assets/product-icons/workspace.svg');
});
test('rejects product IDs outside the fixed ten-product set',()=>{
 assert.throws(()=>getProductIconPath('brightdesk-ai'),RangeError);
});
test('App Centre and dynamic navigation use the icon registry',()=>{
 const app=fs.readFileSync(path.join(__dirname,'..','src','app.js'),'utf8');
 const manager=app.slice(app.indexOf('function renderAppManager'),app.indexOf('function toggleAppInstall'));
 const nav=app.slice(app.indexOf('function syncAppNavigation'),app.indexOf('async function refreshLanguageData'));
 assert.match(manager,/createProductIcon\(item\.id, 'card'\)/);
 assert.doesNotMatch(manager,/item\.icon/);
 assert.match(nav,/createProductIcon\\(item\\.id,\\s*'navigation'\\)/);
 assert.doesNotMatch(nav,/icon\.textContent\s*=\s*item\.icon/);
 const html=fs.readFileSync(path.join(__dirname,'..','src','index.html'),'utf8');
 assert.ok(html.indexOf('app-icons.js')<html.indexOf('app.js'));
 const pkg=JSON.parse(fs.readFileSync(path.join(__dirname,'..','package.json'),'utf8'));
 assert.ok(pkg.build.files.includes('src/**/*'));
});
