import { mountFontPreview } from './font-preview.mjs';

// The application's preload script provides window.brightdeskFonts.
const root = document.getElementById('app');
for (const node of [document.documentElement, document.body, root]) node.style.height = '100%';
document.body.style.margin = '0';
mountFontPreview(root, { bridge: window.brightdeskFonts }).catch(error => {
  root.setAttribute('role', 'alert');
  root.textContent = `Fonts could not be opened. ${error.message}`;
});
