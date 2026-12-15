// Keeps this script's names out of the scope that all page scripts share.
(() => {
'use strict';

const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const MAX_ENTRIES = 50000;
const MAX_ITEM_BYTES = 10 * 1024 * 1024;
const MAX_RESOURCE_BYTES = 10 * 1024 * 1024;
const MAX_RESOURCE_TOTAL_BYTES = 25 * 1024 * 1024;
const MAX_NOTES = 20000;
const MAX_TITLE_LENGTH = 200;
const SUPPORTED_RESOURCE_EXTENSIONS = new Set(['pdf','png','jpg','jpeg','gif','webp','txt','md','docx','xlsx','pptx','csv','json','zip']);
const RESOURCE_MIME_TYPES = Object.freeze({
  pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',
  txt:'text/plain',md:'text/markdown',
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv:'text/csv',json:'application/json',zip:'application/zip'
});
const SAFE_ID = /^[a-f0-9]{32}$/i;

function asBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(input)) return new Uint8Array(input.buffer,input.byteOffset,input.byteLength);
  throw new Error('Choose a valid Joplin .jex file.');
}
function ascii(bytes,start,length) {
  let result='';
  for(let i=start;i<Math.min(start+length,bytes.length)&&bytes[i]!==0;i++) result+=String.fromCharCode(bytes[i]);
  return result.trim();
}
function octal(bytes,start,length,label) {
  const value=ascii(bytes,start,length);
  if(!value) return 0;
  if(!/^[0-7]+$/.test(value)) throw new Error('Invalid or unsupported Joplin tar '+label+'.');
  const number=parseInt(value,8);
  if(!Number.isSafeInteger(number)||number<0) throw new Error('Invalid Joplin tar '+label+'.');
  return number;
}
function safePath(value) {
  const path=String(value||'').replace(/\\/g,'/');
  if(!path||path.startsWith('/')||/^[a-z]:/i.test(path)||path.split('/').some(part=>part==='..'||part==='.')||/[\x00-\x1f\x7f]/.test(path)) {
    throw new Error('The Joplin archive contains an unsafe archive path.');
  }
  return path;
}
function readTarEntries(input) {
  const bytes=asBytes(input);
  if(bytes.length<1024||bytes.length>MAX_ARCHIVE_BYTES) throw new Error('The Joplin archive size is invalid or the file is not a complete tar archive (maximum 50 MB).');
  const entries=[]; let offset=0,zeroBlocks=0;
  while(offset+512<=bytes.length) {
    const header=bytes.subarray(offset,offset+512);
    if(header.every(byte=>byte===0)){zeroBlocks++;offset+=512;if(zeroBlocks===2)break;continue;}
    if(zeroBlocks) throw new Error('The Joplin archive has an incomplete tar end marker.');
    const expected=octal(header,148,8,'checksum');let actual=0;
    for(let i=0;i<512;i++) actual+=i>=148&&i<156?32:header[i];
    if(expected!==actual) throw new Error('The Joplin archive failed its tar checksum.');
    const name=ascii(header,0,100),prefix=ascii(header,345,155);
    const path=safePath(prefix?prefix+'/'+name:name),size=octal(header,124,12,'entry size'),kind=String.fromCharCode(header[156]||48);
    const start=offset+512,end=start+size;
    if(end>bytes.length) throw new Error('The Joplin archive is truncated.');
    if(path.startsWith('resources/')&&size>MAX_RESOURCE_BYTES) throw new Error('A Joplin resource exceeds the 10 MB attachment limit.');
    if(!path.startsWith('resources/')&&size>MAX_ITEM_BYTES) throw new Error('A Joplin item exceeds the 10 MB item limit.');
    if(kind==='0'||kind==='\0') entries.push({path,data:bytes.slice(start,end)});
    else if(kind!=='5') throw new Error('Unsupported Joplin tar entry type.');
    offset=start+Math.ceil(size/512)*512;
    if(offset>bytes.length) throw new Error('The Joplin archive is truncated.');
    if(entries.length>MAX_ENTRIES) throw new Error('The Joplin archive contains too many files.');
  }
  if(zeroBlocks<2||!entries.length) throw new Error('The file is not a complete Joplin tar archive.');
  return entries;
}
function parseKeyValue(line) {
  const at=line.indexOf(':');
  if(at<1)return null;
  const key=line.slice(0,at);
  return /^[a-zA-Z0-9_]+$/.test(key)?[key,line.slice(at+1).replace(/^ /,'')]:null;
}
function cleanTitle(value,fallback='Untitled') {
  const text=String(value||'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,200);
  return text||fallback;
}
function parseItem(raw) {
  const lines=String(raw).replace(/\r\n?/g,'\n').replace(/^\uFEFF/,'').split('\n');
  let start=lines.length;
  for(let i=lines.length-1;i>=0;i--){
    if(!lines[i].trim()){if(start<lines.length)break;continue;}
    if(!parseKeyValue(lines[i]))break;
    start=i;
  }
  if(start===lines.length)return null;
  const metadata=Object.create(null);
  for(const line of lines.slice(start)){
    const pair=parseKeyValue(line);
    if(!pair)continue;
    if(Object.prototype.hasOwnProperty.call(metadata,pair[0]))return null;
    metadata[pair[0]]=pair[1];
  }
  const id=String(metadata.id||'').toLowerCase();
  const rawType=String(metadata.type_||'');
  const type=/^(?:0|[1-9]\d*)$/.test(rawType)?Number(rawType):NaN;
  if(!SAFE_ID.test(id)||!Number.isSafeInteger(type))return null;
  const end=start>0&&!lines[start-1].trim()?start-1:start;
  const content=lines.slice(0,end);
  return {id,type,title:cleanTitle(content[0]),body:content.length>2&&!content[1].trim()?content.slice(2).join('\n'):content.slice(1).join('\n'),metadata};
}
function escapeHtml(value) {
  return String(value||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function renderInline(value) {
  let html=escapeHtml(value);
  html=html.replace(/\x60([^\x60\n]+)\x60/g,'<code>$1</code>');
  html=html.replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_\n]+)__/g,'<strong>$1</strong>');
  html=html.replace(/(^|[^*])\*([^*\n]+)\*/g,'$1<em>$2</em>').replace(/(^|[^_])_([^_\n]+)_/g,'$1<em>$2</em>');
  html=html.replace(/~~([^~\n]+)~~/g,'<s>$1</s>');
  html=html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/gi,(_m,label,href)=>{
    try{const url=new URL(href);if(!['https:','http:','mailto:'].includes(url.protocol)||url.username||url.password||url.href.length>2048)return label;
      return '<a href="'+escapeHtml(url.href)+'" rel="noopener noreferrer">'+label+'</a>';}catch{return label;}
  });
  html=html.replace(/!\[([^\]]*)\]\(:\/([a-f0-9]{32})\)/gi,'$1 (attached resource)');
  return html;
}
function renderMarkdown(value) {
  const lines = String(value || '').replace(/\r\n?/g, '\n').split('\n');
  const output = [];
  let paragraph = [], listType = null, inCode = false, codeLines = [];
  const flushParagraph = () => {
    if (paragraph.length) output.push('<p>' + paragraph.map(renderInline).join('<br>') + '</p>');
    paragraph = [];
  };
  const closeList = () => {
    if (listType) output.push('</' + listType + '>');
    listType = null;
  };
  const tableCells = line => {
    let text = String(line || '').trim();
    if (text.startsWith('|')) text = text.slice(1);
    if (text.endsWith('|')) text = text.slice(0, -1);
    return text.replace(/\\\|/g, '\u0000').split('|').map(cell => cell.replace(/\u0000/g, '|').trim());
  };
  const isTableDivider = line => {
    const cells = tableCells(line);
    return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell));
  };
  const renderTableRow = (cells, tag, columnCount) => {
    const normalized = Array.from({ length: columnCount }, (_, index) => cells[index] || '');
    output.push('<tr>' + normalized.map(cell => '<' + tag + '>' + renderInline(cell) + '</' + tag + '>').join('') + '</tr>');
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^\s*\x60{3}/.test(line)) {
      flushParagraph(); closeList();
      if (inCode) {
        output.push('<pre><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
        codeLines = []; inCode = false;
      } else inCode = true;
      continue;
    }
    if (inCode) { codeLines.push(line); continue; }
    if (!line.trim()) { flushParagraph(); closeList(); continue; }

    if (line.includes('|') && index + 1 < lines.length && isTableDivider(lines[index + 1])) {
      flushParagraph(); closeList();
      const headers = tableCells(line);
      const columnCount = Math.max(1, headers.length);
      output.push('<table><thead>');
      renderTableRow(headers, 'th', columnCount);
      output.push('</thead><tbody>');
      index += 2;
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        renderTableRow(tableCells(lines[index]), 'td', columnCount);
        index += 1;
      }
      output.push('</tbody></table>');
      index -= 1;
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph(); closeList();
      const level = Math.min(6, heading[1].length);
      output.push('<h' + level + '>' + renderInline(heading[2]) + '</h' + level + '>');
      continue;
    }
    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph(); closeList();
      output.push('<blockquote><p>' + renderInline(quote[1]) + '</p></blockquote>');
      continue;
    }
    const listItem = line.match(/^\s*(?:[-+*]|\d+[.)])\s+(.*)$/);
    if (listItem) {
      flushParagraph();
      const next = /^\s*\d/.test(line) ? 'ol' : 'ul';
      if (listType !== next) { closeList(); output.push('<' + next + '>'); listType = next; }
      const task = listItem[1].match(/^\[([ xX])\]\s*(.*)$/);
      const text = task ? (task[1].toLowerCase() === 'x' ? '☑' : '☐') + ' ' + task[2] : listItem[1];
      output.push('<li>' + renderInline(text) + '</li>');
      continue;
    }
    flushParagraph(); closeList(); paragraph.push(line);
  }
  flushParagraph(); closeList();
  if (inCode) output.push('<pre><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
  return output.join('');
}
function resourceIdFromPath(path) {
  const name=path.slice(10).split('/').pop(),id=name.split('.')[0].toLowerCase();
  return SAFE_ID.test(id)?id:null;
}
function inferResourceName(meta,path) {
  const raw=String(meta.filename||meta.title||path.split('/').pop()).replace(/[\\/]/g,'_').replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,200);
  let extension=String(meta.file_extension||'').replace(/^\./,'').toLowerCase();
  if(!/^[a-z0-9]{1,10}$/.test(extension))extension='';
  if(!extension&&raw.includes('.'))extension=raw.split('.').pop().toLowerCase();
  const base=cleanTitle(raw.replace(/\.[^.]*$/,'').trim(),'Joplin attachment').replace(/[. ]+$/g,'');
  return {fileName:base+(extension?'.'+extension:''),extension};
}
function hasRasterImageSignature(data, extension) {
  if (extension === 'png') {
    return data.length >= 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47 &&
      data[4] === 0x0d && data[5] === 0x0a && data[6] === 0x1a && data[7] === 0x0a;
  }
  if (extension === 'jpg' || extension === 'jpeg') return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  if (extension === 'gif') {
    const signature = String.fromCharCode(...data.subarray(0, 6));
    return data.length >= 6 && (signature === 'GIF87a' || signature === 'GIF89a');
  }
  if (extension === 'webp') {
    return data.length >= 12 && String.fromCharCode(...data.subarray(0, 4)) === 'RIFF' &&
      String.fromCharCode(...data.subarray(8, 12)) === 'WEBP';
  }
  return true;
}

function parseJoplinArchive(input,archiveName='Joplin import') {
  const entries=readTarEntries(input),items=new Map(),resourceBytes=new Map(),resourcePaths=new Map();
  const skippedItems = [];
  let skippedItemCount = 0;
  const recordSkippedItem = (path, reason) => {
    skippedItemCount += 1;
    if (skippedItems.length < 10) skippedItems.push({ path, reason });
  };
  for(const entry of entries){
    if(entry.path.startsWith('resources/')){
      const id=resourceIdFromPath(entry.path);
      if(id){if(resourceBytes.has(id))throw new Error('Duplicate Joplin resource ID.');resourceBytes.set(id,entry.data);resourcePaths.set(id,entry.path);}
      continue;
    }
    if(!entry.path.toLowerCase().endsWith('.md')||entry.path.includes('/'))continue;
    const item=parseItem(new TextDecoder('utf-8',{fatal:false}).decode(entry.data));
    if(!item) {
      recordSkippedItem(entry.path, 'The item metadata or ID could not be parsed.');
      continue;
    }
    if(items.has(item.id))throw new Error('Duplicate Joplin item ID in '+entry.path+'.');
    items.set(item.id,item);
    if(items.size>MAX_NOTES+5000)throw new Error('The Joplin archive contains too many items.');
  }
  const folders=new Map(),notes=[],tags=new Map(),tagLinks=[],resourceMeta=new Map();
  for(const item of items.values()){
    const parentId=String(item.metadata.parent_id||'').toLowerCase();
    if(item.type===1)notes.push({id:item.id,title:item.title,body:item.body,parentId,isTodo:item.metadata.is_todo==='1',
      completed:item.metadata.todo_completed!==undefined&&item.metadata.todo_completed!=='0'&&item.metadata.todo_completed!=='',
      updated:Number(item.metadata.updated_time||item.metadata.user_updated_time||0),tags:[]});
    else if(item.type===2)folders.set(item.id,{id:item.id,title:item.title,parentId});
    else if(item.type===4)resourceMeta.set(item.id,item.metadata);
    else if(item.type===5)tags.set(item.id,cleanTitle(item.title,'Tag').slice(0,32));
    else if(item.type===6){const noteId=String(item.metadata.note_id||'').toLowerCase(),tagId=String(item.metadata.tag_id||'').toLowerCase();if(SAFE_ID.test(noteId)&&SAFE_ID.test(tagId))tagLinks.push({noteId,tagId});}
    else recordSkippedItem(item.id+'.md', 'Unsupported Joplin item type '+item.type+'.');
  }
  if(!notes.length)throw new Error('The Joplin archive contains no valid notes.');
  const noteMap=new Map(notes.map(note=>[note.id,note]));
  for(const link of tagLinks){const note=noteMap.get(link.noteId),tag=tags.get(link.tagId);if(note&&tag&&!note.tags.includes(tag))note.tags.push(tag);}
  for(const note of notes){if(note.isTodo&&!note.tags.includes('To Do'))note.tags.push('To Do');if(note.completed&&!note.tags.includes('Completed'))note.tags.push('Completed');}
  const notesByParent=new Map();
  for(const note of notes){const list=notesByParent.get(note.parentId)||[];list.push(note);notesByParent.set(note.parentId,list);}
  for(const list of notesByParent.values())list.sort((a,b)=>(a.updated&&b.updated?a.updated-b.updated:a.title.localeCompare(b.title)));
  const childrenByParent=new Map();
  for(const folder of folders.values()){const parent=folders.has(folder.parentId)?folder.parentId:'';const list=childrenByParent.get(parent)||[];list.push(folder);childrenByParent.set(parent,list);}
  for(const list of childrenByParent.values())list.sort((a,b)=>a.title.localeCompare(b.title));
  const missingResources = new Set(), unsupportedResources = new Set();
  const resourceFor=id=>{
    const meta=resourceMeta.get(id),data=resourceBytes.get(id),path=resourcePaths.get(id);
    if(!meta||!data||!path){missingResources.add(id);return null;}
    const named=inferResourceName(meta,path);
    if(!SUPPORTED_RESOURCE_EXTENSIONS.has(named.extension)||data.length>MAX_RESOURCE_BYTES||!hasRasterImageSignature(data,named.extension)){unsupportedResources.add(id);return null;}
    return {id,fileName:named.fileName,extension:named.extension,mimeType:RESOURCE_MIME_TYPES[named.extension]||'application/octet-stream',sizeBytes:data.length,data};
  };
  const convertNote=note=>{
    const ids=new Set(),pattern=/:\/([a-f0-9]{32})/gi;let match;
    while((match=pattern.exec(note.body)))ids.add(match[1].toLowerCase());
    const resources=[...ids].map(resourceFor).filter(Boolean);
    if(resources.length>20)throw new Error('A Joplin note refers to more than 20 attachments.');
    const content=renderMarkdown(note.body);
    if(content.length>10*1024*1024)throw new Error('The imported page "'+note.title+'" exceeds Brightdesk’s 10 MB page-content limit after formatting.');
    return {title:note.title,content,tags:note.tags.slice(0,20),resources};
  };
  const imported=[],usedTitles=new Set();
  const archiveTitle=cleanTitle(String(archiveName||'').replace(/\.jex$/i,'').split(/[\\/]/).pop(),'Joplin import');
  const uniqueTitle=value=>{
    const base=cleanTitle(value,archiveTitle);let title=base,counter=2;
    while(usedTitles.has(title.toLowerCase())){const suffix=' ('+counter+')';counter++;title=base.slice(0,MAX_TITLE_LENGTH-suffix.length).trimEnd()+suffix;}
    usedTitles.add(title.toLowerCase());return title;
  };
  const makeSection=(title,groupTitle,pageNotes)=>({title:cleanTitle(title,'Notes'),groupTitle:groupTitle||null,pages:pageNotes.map(convertNote)});
  const roots=childrenByParent.get('')||[];
  for(const root of roots){
    const sections=[],direct=(notesByParent.get(root.id)||[]).map(convertNote);
    if(direct.length)sections.push({title:'Notes',groupTitle:null,pages:direct});
    const visit=(folder,pathParts,topGroup,depth)=>{
      if(depth>32)throw new Error('The Joplin folder hierarchy exceeds the 32-level limit.');
      const owned=notesByParent.get(folder.id)||[];
      if(owned.length)sections.push(makeSection(pathParts.length===1?'Notes':pathParts.slice(1).join(' / '),topGroup,owned));
      for(const child of childrenByParent.get(folder.id)||[])visit(child,pathParts.concat(child.title),topGroup,depth+1);
    };
    for(const child of childrenByParent.get(root.id)||[])visit(child,[child.title],child.title,1);
    if (sections.length > 500) throw new Error('A Joplin notebook exceeds the 500-section limit.');
    const groupCount = new Set(sections.map(section => section.groupTitle).filter(Boolean)).size;
    if (groupCount > 500) throw new Error('A Joplin notebook exceeds the 500-section-group limit.');
    if(sections.length)imported.push({title:uniqueTitle(root.title),sections});
  }
  const knownFolders=new Set(folders.keys()),orphans=notes.filter(note=>!knownFolders.has(note.parentId));
  if(orphans.length)imported.push({title:uniqueTitle(roots.length?archiveTitle+' - Other notes':archiveTitle),sections:[makeSection('Notes',null,orphans)]});
  if(!imported.length)throw new Error('No Joplin notebooks or notes could be imported.');
  if(imported.length>200)throw new Error('The Joplin archive exceeds the 200-notebook limit.');
  let pages=0,sectionCount=0,attachments=0,attachmentBytes=0;
  for(const notebook of imported)for(const section of notebook.sections){sectionCount++;for(const page of section.pages){pages++;attachments+=page.resources.length;attachmentBytes+=page.resources.reduce((sum,r)=>sum+r.sizeBytes,0);}}
  if(pages>MAX_NOTES)throw new Error('The Joplin archive exceeds the 20,000-page limit.');
  if(attachmentBytes>MAX_RESOURCE_TOTAL_BYTES)throw new Error('The Joplin archive exceeds the 25 MB total attachment limit.');
  const describeResource = id => {
    const metadata = resourceMeta.get(id), path = resourcePaths.get(id);
    let fileName = null;
    if (metadata && path) {
      try { fileName = inferResourceName(metadata, path).fileName; } catch {}
    }
    return { id, fileName };
  };
  const warningDetails = {
    missingResources: [...missingResources].slice(0, 10).map(describeResource),
    unsupportedResources: [...unsupportedResources].slice(0, 10).map(describeResource),
    skippedItems,
    omittedMissingResources: Math.max(0, missingResources.size - 10),
    omittedUnsupportedResources: Math.max(0, unsupportedResources.size - 10),
    omittedSkippedItems: Math.max(0, skippedItemCount - skippedItems.length)
  };
  return {notebooks:imported,counts:{notebooks:imported.length,sections:sectionCount,pages,attachments,attachmentBytes,warnings:{missingResources:missingResources.size,unsupportedResources:unsupportedResources.size,skippedItems:skippedItemCount,details:warningDetails}}};
}

function createImportSession() {
  let cancelled = false;
  return Object.freeze({
    cancel() { cancelled = true; },
    get cancelled() { return cancelled; },
    throwIfCancelled() {
      if (!cancelled) return;
      const error = new Error('Joplin import cancelled.');
      error.name = 'AbortError';
      throw error;
    }
  });
}

const JoplinImportApi=Object.freeze({parseJoplinArchive,createImportSession,MAX_ARCHIVE_BYTES,MAX_RESOURCE_BYTES,MAX_RESOURCE_TOTAL_BYTES});
if(typeof module!=='undefined'&&module.exports)module.exports=JoplinImportApi;
if(typeof window!=='undefined')window.BrightdeskJoplinImport=JoplinImportApi;
})();
