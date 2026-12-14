# macOS Core Text system-font collector

This directory contains the first native operating-system font collector for Brightdesk Type Preview.

## What it does

- Uses `CTFontCollectionCreateFromAvailableFonts` and `CTFontCollectionCreateMatchingFontDescriptors` to enumerate fonts available to the macOS user session.
- Reads each face's family, display and PostScript names, style traits and language metadata from Core Text.
- Reads real variation axis identifiers and min/default/max values through `CTFontCopyVariationAxes`.
- Uses the real integer default of an exposed `wght` axis. When there is no `wght` axis, it converts Core Text's normalized weight trait to an approximate CSS weight; the conversion is explicitly an estimate, not a font-file measurement.
- Checks each descriptor's Core Text source URL with `CTFontManagerGetScopeForURL` and excludes process-only registrations, so app-private bundled fonts are not reported as operating-system fonts. Descriptors without a source URL are omitted because their registration scope cannot be verified.
- Emits the shared JSON contract consumed by `discoverSystemFonts`.

The collector does not open or copy font files, calculate checksums, install fonts, alter font settings, access the network or upload document/specimen text.

## Build and test on macOS

Requires Swift 5.9 or newer and macOS 10.15 or newer.

From the Type Preview repository root, run:

```sh
npm run native:build:macos
npm run native:test:macos
native/macos-font-discovery/.build/release/brightdesk-font-discovery
```

The build uses Swift Package Manager. The test command runs the compiled Core Text collector and validates its live JSON output with Node.js; it does not require XCTest or a full Xcode installation. Run the build first so the native executable exists.

The last command writes one JSON object to standard output. Diagnostics go to standard error. The resulting object uses:

- `source: "system"`
- `platform: "macos"`
- `provider: "macos-coretext"`
- `families[].familyName`
- `families[].faces[]` with exact face/PostScript names, style, integer weight, italic/oblique flags, axes and optional languages

No path, URL, font binary or SHA-256 field is emitted.

## Calling the helper from Brightdesk

The JavaScript bridge is exported as `createMacOSCoreTextAdapter` from the Type Preview package. Supply the absolute path to the packaged helper and the absolute trusted resource directory containing it, then pass the adapter to `discoverSystemFonts`. The bridge resolves both paths, verifies the helper is an executable file beneath the trusted directory, launches it with `execFile` (no shell and no arguments), applies a 15-second timeout and a 16 MiB output limit, and validates the exact JSON envelope before normalisation. Do not point it at a user-selected or downloaded executable.

Example:

```js
const adapter = createMacOSCoreTextAdapter({
  executablePath: bundledHelperPath,
  trustedResourceRoot: bundledNativeRoot
});
const fonts = await discoverSystemFonts(adapter);
```

The product packaging step still needs to build and place this helper into the trusted application resources directory. The Swift package build command does not yet modify the Suite or product packaging pipelines.

## Platform and verification boundary

This package implements only the macOS Core Text provider. Windows DirectWrite and Linux Fontconfig collectors remain separate implementation tasks.

The native collector is built with Swift Package Manager. Its macOS acceptance test executes the built helper on a real Mac and validates the returned Core Text collection using Node.js, avoiding a dependency on XCTest being present in the selected developer toolchain. The actual Core Text target must still be built and tested on macOS before it is considered verified.

## Apple API references

- [CTFontCollectionCreateFromAvailableFonts](https://developer.apple.com/documentation/coretext/ctfontcollectioncreatefromavailablefonts%28_%3A%29)
- [CTFontCollectionCreateMatchingFontDescriptors](https://developer.apple.com/documentation/coretext/ctfontcollectioncreatematchingfontdescriptors%28_%3A%29)
- [CTFontDescriptorCopyAttribute](https://developer.apple.com/documentation/coretext/ctfontdescriptorcopyattribute%28_%3A_%3A%29)
- [CTFontCopyVariationAxes](https://developer.apple.com/documentation/coretext/ctfontcopyvariationaxes%28_%3A%29)
- [CTFontManagerGetScopeForURL](https://developer.apple.com/documentation/coretext/ctfontmanagergetscopeforurl%28_%3A%29)
