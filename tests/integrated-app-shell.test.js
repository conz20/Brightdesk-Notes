'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'src','app.js'),'utf8');
const html=fs.readFileSync(path.join(root,'src','index.html'),'utf8');
const catalog=require('../src/app-catalog');
const english=require('../src/languages/en-AU.json').translations;
test('the fixed product catalogue remains exactly ten approved apps',()=>{assert.deepEqual(catalog.map(x=>x.id),['pages','sheets','slides','notes','database','forms','lists','planner','todo','loop']);assert.equal(catalog.length,10);for(const id of ['outlook','onedrive','teams'])assert.equal(catalog.some(x=>x.id===id),false);});
test('all ten approved apps are available in the integrated suite',()=>{assert.ok(catalog.every(x=>x.availability==='available'),'every approved app must be marked available once its implementation is integrated');});

test('product navigation follows the saved installation selection',()=>{
  const match=app.match(/function installedApp\(id\) \{[^}]*\}/);
  assert.ok(match,'installedApp helper exists');
  const isInstalled=vm.runInNewContext(match[0]+'; installedApp',{state:{installedApps:['pages','lists']}});
  assert.equal(isInstalled('pages'),true);
  assert.equal(isInstalled('lists'),true);
  for(const id of ['todo','forms','planner','database','loop']) assert.equal(isInstalled(id),false, id+' should follow saved selection');
});


test('product centre uses approved Brightdesk desktop wording',()=>{
  assert.equal(english['manager.eyebrow'],'BRIGHTDESK PRODUCT CENTRE');
  assert.equal(english['manager.chooseTitle'],'Choose the products you need');
  assert.equal(english['manager.manageTitle'],'Manage your products');
  assert.equal(english['manager.installSelected'],'Add selected products');
  assert.equal(english['sidebar.getApps'],'Get products');
  assert.doesNotMatch(app,/Download standalone|standalone installer/i);
  assert.doesNotMatch(html,/YOUR APPS|Get apps|Desktop app|Back to apps/i);
  assert.doesNotMatch(app,/Keep at least one app installed|Choose at least one app to install|Desktop app ·/i);
});
