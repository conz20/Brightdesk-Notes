'use strict';
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const EXPECTED_RUNTIME_REVISION='5ffc3637f27af1cf74f57394a81a1096106adc48',EXPECTED_ONEDNN_REVISION='4db284662a37cf46401655b5ee99391d9de52c00';
function sha256File(p){return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');}
function verifyNativeVoiceRuntime({directory,platform=process.platform}){
 if(typeof directory!=='string'||!path.isAbsolute(directory))throw new TypeError('The native voice runtime directory must be an absolute path.');
 const mp=path.join(directory,'voice-runtime-manifest.json');if(!fs.existsSync(mp))throw new Error('The native voice runtime manifest is missing: '+mp);
 const m=JSON.parse(fs.readFileSync(mp,'utf8'));
 if(m.version!==1||m.runtimeRevision!==EXPECTED_RUNTIME_REVISION||m.oneDNNRevision!==EXPECTED_ONEDNN_REVISION||m.platform!==platform||!Array.isArray(m.files)||m.files.length<4)throw new Error('The staged native voice runtime manifest does not match the pinned build.');
 const names=new Set();for(const e of m.files){if(!e||typeof e.name!=='string'||path.basename(e.name)!==e.name||!/^[a-f0-9]{64}$/u.test(e.sha256)||names.has(e.name))throw new Error('The native voice runtime manifest contains an invalid file record.');names.add(e.name);const fp=path.join(directory,e.name);let st;try{st=fs.statSync(fp);}catch{throw new Error('A file listed in the native voice runtime manifest is missing: '+e.name);}if(!st.isFile()||st.size<=0||sha256File(fp)!==e.sha256)throw new Error('A native voice runtime file failed its SHA-256 check: '+e.name);}
 const exe=platform==='win32'?'brightdesk-voice-native-host.exe':'brightdesk-voice-native-host';if(!names.has(exe))throw new Error('The native voice executable is missing from the staged runtime.');
 if(!names.has('LICENSE-ONEDNN.txt')||!names.has('THIRD-PARTY-PROGRAMS-ONEDNN.txt'))throw new Error('The native voice runtime is missing required oneDNN legal notices.');
 const pattern=platform==='win32'?/^dnnl\.dll$/i:platform==='darwin'?/^libdnnl.*\.dylib(?:\.\d+)*$/i:/^libdnnl\.so(?:\.\d+)*$/i;
 if(![...names].some(n=>pattern.test(n)))throw new Error('The matching oneDNN dynamic library is missing from the native voice runtime.');
 if([...names].some(n=>/\.(?:vfr|vfrm|pth|onnx)$/i.test(n)))throw new Error('Model weights must not be bundled in the Brightdesk installer.');
 return Object.freeze({directory,platform,runtimeRevision:m.runtimeRevision,oneDNNRevision:m.oneDNNRevision,fileCount:m.files.length});
}
// The installer carries Brightdesk Voice's dictation pack, the backup for this product's own dictation.
function verifyDictationPack({directory}){
 if(typeof directory!=='string'||!path.isAbsolute(directory))throw new TypeError('The native voice runtime directory must be an absolute path.');
 const pack=path.join(directory,'dictation');
 for(const part of ['runtime','model']){
  const folder=path.join(pack,part);let names=[];
  try{names=fs.readdirSync(folder);}catch{throw new Error('The Brightdesk Voice dictation pack is missing its '+part+' folder: '+folder);}
  if(!names.some(name=>{const stats=fs.statSync(path.join(folder,name));return stats.isFile()&&stats.size>0;}))throw new Error('The Brightdesk Voice dictation '+part+' folder is empty: '+folder);
 }
 return Object.freeze({directory:pack});
}
if(require.main===module){const directory=path.resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||path.join(__dirname,'..','release','voice-native-host'));try{const r=verifyNativeVoiceRuntime({directory});console.log('Verified Brightdesk Voice native runtime: '+r.fileCount+' files, '+r.platform);if(process.argv.includes('--dictation')){verifyDictationPack({directory});console.log('Verified the Brightdesk Voice dictation pack.');}}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={EXPECTED_ONEDNN_REVISION,EXPECTED_RUNTIME_REVISION,sha256File,verifyDictationPack,verifyNativeVoiceRuntime};
