# Brightdesk Notes font browsing

Notes includes a shared searchable font browser in addition to its existing per-note font-family menu. The shared browser uses the locally saved Brightdesk font catalogue and the fonts reported by the local operating system.

## Available fonts

The current Notes distribution includes eight approved font families and their local font files:

- Inter
- Roboto
- Open Sans
- IBM Plex Sans
- Playfair Display
- Archivo
- Geist Mono
- Carter One

Their font files, family/face metadata and complete OFL notices are included with Notes. Search, collection filtering, family information and local previews work offline.

## Installed system fonts

Windows DirectWrite, macOS Core Text and Linux Fontconfig provide the installed system font inventory. Notes uses only exact OS-reported family names and real installed face metadata. The local discovery helper does not fetch, install, copy, upload or modify font files.

The shared browser includes system families beyond Aptos. A family can be applied only when the current OS discovery result confirms that family is installed. Notes adds safe OS-reported family names to its per-note font allow-list only after the trusted local discovery result passes platform/provider validation.

## Microsoft Aptos

Aptos, Aptos Display, Aptos Mono, Aptos Narrow and Aptos Serif remain Microsoft publisher-owned fonts. They are searchable as publisher-only entries when absent from the system, but have no selectable face or local preview. When the OS confirms a real installed face, that family becomes selectable in the shared browser.

When Aptos is absent, **Open official source** passes only the opaque `microsoft-aptos` source ID through the preload bridge. The trusted Electron main process checks the curated publisher registry and opens the fixed Microsoft Download Center page after the user selects the action. The renderer cannot send a URL. Brightdesk does not fetch, proxy, cache, package, install, embed or redistribute Aptos binaries; the user follows Microsoft's instructions and installs Aptos outside Brightdesk.

## Online and offline

- **Offline:** search, filtering, local catalogue details, and previews for installed faces stay available. The Microsoft publisher handoff is disabled while offline.
- **Online:** the local catalogue remains available. If Aptos is absent, the user can explicitly open Microsoft's official page.
- **Not connected yet:** Notes does not yet have a signed Brightdesk font-package download/install handler or dedicated signed font-catalogue refresh handler. These controls stay disabled until the approved signed Resource Delivery workflow is available.

The online/offline signal only controls external publisher handoff availability; it does not claim that a remote service is reachable.

## Per-note preference

Applying a family from the shared browser saves only the note's existing `fontFamily` preference. It does not alter the note's title or text and does not add formatting to Markdown or plain-text exports. The current Notes preference model does not persist face, point size, weight, italic or variable-axis settings, so the browser hides those advanced controls for this product.

A saved Aptos preference is retained when the font is not installed; Notes uses the Inter fallback until the OS reports the requested family again.

## Reproducible browser bundle

Regenerate the classic-script shared picker from the pinned Design System source:

```sh
npm run build:font-picker-browser
```

Check that the committed browser bundle matches the pinned source:

```sh
npm run check:font-picker-browser
```

Exact source revisions and file blob identities are recorded in `src/vendor/brightdesk-font-picker/UPSTREAM.json`. Notes does not bundle Microsoft Aptos font files.
