# Windows DirectWrite system-font collector

This directory contains Brightdesk's native Windows system-font collector.

## What it does

- Uses DirectWrite's system font collection to enumerate installed Windows font families and their faces.
- Preserves the family name localised for the current Windows user, falling back to English (United States), then the first available name.
- Reads the full face name, PostScript name, weight and italic/oblique style from DirectWrite.
- Uses DirectWrite 3 locality information to include only fonts whose files are fully local. Remote and partially downloaded cloud-font entries are excluded. No download or remote-font request is started.
- Uses `IDWriteFontFace5` and `IDWriteFontResource` to read actual variable-axis ranges, defaults and tags when Windows exposes them.
- Uses the actual integer default of a `wght` axis. It rejects unrepresentable or malformed variable-weight metadata instead of silently rounding.
- Emits the common JSON contract:
  - `source: "system"`
  - `platform: "windows"`
  - `provider: "windows-directwrite"`
  - families and faces with style, weight, italic/oblique flags and variable axes.
- Does not emit file paths, font binaries, checksums, cache locations or URLs.

## Build and test on Windows

Requires:
- Windows 10 desktop or newer for DirectWrite 3 locality information, which is required to include only fully local font files.
- Windows 10 version 1709 (Build 16299) or newer for DirectWrite 3 variable-axis range/default interfaces. On earlier supported Windows 10 versions, local static face metadata can still be returned, but variable-axis metadata is unavailable.
- Visual Studio 2022 with the Desktop development with C++ workload, Windows 10/11 SDK and CMake.
- Node.js 26.14.0, matching the Type Preview package engine pin and the Brightdesk portfolio toolchain.

From the Brightdesk-Type-Preview repository root, run:

```powershell
npm run native:build:windows
npm run native:test:windows
```

The build creates the executable under `native/windows-font-discovery/build/bin/Release/`. The test command builds first, then enumerates the local Windows font collection and validates every record against the shared JavaScript contract.

The helper accepts no command-line arguments. It uses a bounded family, face, axis and JSON-output size; diagnostics go to standard error and one JSON result goes to standard output.

## Offline and licensing boundary

The collector reads the Windows system font collection only. It checks DirectWrite locality and includes fully local files. It does not ask Windows to download remote fonts or call Microsoft 365/Office cloud fonts. It does not copy, convert, bundle or redistribute Microsoft font files. Local rendering by the operating system is separate from Brightdesk application redistribution or document embedding rights.

## Compatibility and limitations

- Static system fonts can be enumerated on Windows versions that support DirectWrite 3 locality information.
- Variable font axes are included only when DirectWrite's font-resource interfaces expose real axis ranges/defaults. On older interfaces without axis support, the face is returned without axis metadata.
- System font availability depends on Windows version, language packs and installed fonts. A font family is reported only when DirectWrite includes a fully local face.
- The C++ helper source is in the draft Type Preview branch. It has not yet been compiled with the Windows SDK or run on a Windows machine; no Windows build/test pass is claimed.

## Microsoft API references

- [Get the system font collection](https://learn.microsoft.com/en-us/windows/win32/api/dwrite/nf-dwrite-idwritefactory-getsystemfontcollection)
- [IDWriteFont3::GetLocality](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/nf-dwrite_3-idwritefont3-getlocality)
- [IDWriteFontFace5](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/nn-dwrite_3-idwritefontface5)
- [DWRITE_FONT_AXIS_RANGE](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/ns-dwrite_3-dwrite_font_axis_range)
- [IDWriteFontResource::GetDefaultFontAxisValues](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/nf-dwrite_3-idwritefontresource-getdefaultfontaxisvalues)
