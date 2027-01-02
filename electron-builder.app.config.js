'use strict';

const path = require('node:path');
const { getOneNoteHelperResource } = require('./scripts/onenote-helper-packaging');

const appId = process.env.BRIGHTDESK_APP_ID;
const appNames = {
  pages: 'Pages',
  sheets: 'Sheets',
  slides: 'Decks',
  notes: 'Notes',
  database: 'Database',
  forms: 'Forms',
  lists: 'Lists',
  planner: 'Planner',
  todo: 'To Do',
  loop: 'Workspace'
};
const appSlugs = {
  pages: 'Pages',
  sheets: 'Sheets',
  slides: 'Decks',
  notes: 'Notes',
  database: 'Database',
  forms: 'Forms',
  lists: 'Lists',
  planner: 'Planner',
  todo: 'To-Do',
  loop: 'Workspace'
};

if (!appNames[appId]) {
  throw new Error('Set BRIGHTDESK_APP_ID to one of: pages, sheets, slides, notes, database, forms, lists, planner, todo, loop.');
}

// The reading runtime comes with many builds for web pages. Only the files that Notes uses are packed.
const readingFiles = [
  '!node_modules/onnxruntime-web/{lib,docs,types}/**',
  '!node_modules/onnxruntime-web/dist/!(ort.wasm.min.js|ort.node.min.js|ort-wasm-simd-threaded.mjs|ort-wasm-simd-threaded.wasm)'
];

const appName = appNames[appId];
const appSlug = appSlugs[appId];
const hasAppleCertificate = Boolean(process.env.CSC_LINK || process.env.CSC_NAME);

// The files Notes offers to open. The Windows part is in installer/file-types.nsh.
const fileTypes = appId === 'notes' ? require('./src/open-from-computer').FILE_TYPES : null;

// The macOS install window and the details for Linux software centres belong to Notes only.
const macWindow = appId === 'notes' ? require('./installer/mac-window/layout') : null;
const storeDetails = `org.brightdesk.${appId}.metainfo.xml`;

module.exports = {
  // Shows the Mac installer's end screen in the person's own language (see the script).
  artifactBuildCompleted: require('./scripts/mac-installer-languages.js').artifactBuildCompleted,
  appId: `org.brightdesk.${appId}`,
  productName: 'Brightdesk ' + appName,
  extraMetadata: { brightdeskAppId: appId, productName: 'Brightdesk ' + appName, desktopName: `org.brightdesk.${appId}.desktop` },
  asar: true,
  files: ['src/**/*', ...(appId === 'notes' ? ['vendor-notecraft/**/*'] : []), 'package.json', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'TERMS_AND_CONDITIONS.txt', ...readingFiles],
  directories: { output: path.join('release', 'apps', appId) },
  beforePack: async () => {
    await require('./scripts/prepare-speech-model').prepareSpeechModel();
    const { prepareNativeHost } = require('@brightdesk/voice/prepare-native-host');
    const directory = path.resolve(__dirname, 'release/voice-native-host');
    await prepareNativeHost({ destinationDirectory: directory });
    require('./scripts/verify-native-voice-runtime').verifyNativeVoiceRuntime({directory,platform:process.platform});
  },
  extraResources: [
    ...(appId === 'notes' ? [getOneNoteHelperResource(process.platform)] : []),
    { from: 'release/speech-model', to: 'speech-model', filter: ['**/*'] },
    { from: 'release/voice-native-host', to: 'native-host', filter: ['**/*'] }
  ],
  publish: [],
  win: {
    icon: 'installer/icons/icon.ico',
    target: ['nsis'],
    artifactName: 'Brightdesk-' + appSlug + '-${version}-${arch}.${ext}'
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    license: 'TERMS_AND_CONDITIONS.txt',
    ...(fileTypes ? { include: 'installer/file-types.nsh' } : {})
  },
  mac: {
    // Until there is an Apple certificate, the product signs itself. With only the signature Electron came with,
    // macOS cannot remember that the person allowed the microphone, and asks again and again.
    // What is in Resources keeps its own signature: the voice files are checked against fixed checksums.
    ...(hasAppleCertificate ? {} : { identity: '-', hardenedRuntime: false, signIgnore: ['\\.app/Contents/Resources/'] }),
    // Always "Alternate": the program someone already uses for these files stays the chosen one.
    ...(fileTypes ? { fileAssociations: fileTypes.map(({ ext, name }) => ({ ext, name, role: 'Editor', rank: 'Alternate' })) } : {}),
    x64ArchFiles: 'Contents/Resources/native-host/dictation/**',
    icon: 'installer/icons/icon.icns',
    target: ['dmg', 'pkg', 'zip'],
    category: 'public.app-category.productivity',
    entitlements: 'installer/entitlements.mac.plist',
    entitlementsInherit: 'installer/entitlements.mac.plist',
    extendInfo: { NSMicrophoneUsageDescription: 'Brightdesk uses the microphone only when you press Dictate, Record sound or Record video, or start local voice conversion.', NSCameraUsageDescription: 'Brightdesk uses the camera only when you press Record video.' },
    artifactName: 'Brightdesk-' + appSlug + '-${version}-${arch}.${ext}'
  },
  dmg: {
    license: 'TERMS_AND_CONDITIONS.txt',
    ...(macWindow
      ? {
          // The sharper background@2x.png beside it is found by itself.
          background: 'installer/mac-window/background.png',
          iconSize: macWindow.iconSize,
          contents: [{ ...macWindow.program }, { ...macWindow.applications, type: 'link', path: '/Applications' }]
        }
      : {})
  },
  pkg: {
    license: 'TERMS_AND_CONDITIONS.txt',
    welcome: 'installer/mac-welcome.txt',
    conclusion: 'installer/mac-conclusion.txt',
    installLocation: '/Applications',
    // Otherwise macOS may put it over a copy it finds elsewhere, such as in Downloads, and leave Applications empty.
    isRelocatable: false
  },
  deb: {
    ...(macWindow ? { fpm: [`${path.join(__dirname, 'installer/linux', storeDetails)}=/usr/share/metainfo/${storeDetails}`] } : {})
  },
  linux: {
    ...(fileTypes ? { fileAssociations: fileTypes } : {}),
    icon: 'installer/icons/linux',
    syncDesktopName: true,
    target: ['AppImage', 'deb'],
    category: 'Office',
    artifactName: 'brightdesk-' + appSlug.toLowerCase() + '-${version}-${arch}.${ext}'
  }
};
