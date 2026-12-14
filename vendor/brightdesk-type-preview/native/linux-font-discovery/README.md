# Linux Fontconfig system-font collector

This directory contains the native Linux system-font collector for Brightdesk Type Preview.

## What it does

- Calls Fontconfig's `FcInit`, `FcFontList` and typed pattern accessors to enumerate fonts available from the local Fontconfig configuration.
- Reads family, style, full face name, PostScript name, weight and slant.
- Groups the returned faces by their exact Fontconfig family name and preserves separate named faces.
- Converts Fontconfig weight values to OpenType/CSS-style numeric weights with `FcWeightToOpenTypeDouble`.
- Emits the shared JSON contract:
  - `source: "system"`
  - `platform: "linux"`
  - `provider: "linux-fontconfig"`
  - family and face records with explicit style, weight, italic/oblique flags and an axes array.
- Does not emit font file paths, binary hashes, cache locations, download URLs or font binaries.

Fontconfig's property catalogue exposes family/style/fullname/slant/weight and a PostScript name. It also exposes a `fontvariations` property, but that does not provide the per-axis min/default/max contract required by Brightdesk. This collector therefore emits `axes: []` rather than inventing variable-axis ranges. A future variable-font metadata reader must add verified ranges before those axes can be advertised.

## Build and test

Requires:
- Linux with the Fontconfig runtime library `libfontconfig.so.1`
- Fontconfig **2.12.92 or newer** for the OpenType weight conversion API
- a C11 compiler (GCC or Clang)
- Node.js for the JSON-contract test

From this directory:

```sh
make
make test
build/brightdesk-fontconfig-discovery
```

The executable writes one JSON object to standard output and diagnostics to standard error. It accepts no command-line arguments. Enumeration is bounded to 100,000 Fontconfig face records.

The build includes the public `FcFontSet` ABI declaration documented by Fontconfig so it can compile against a runtime image that has the shared library but does not install development headers. The helper checks the public structure layout at compile time and checks the Fontconfig version at runtime. It does not depend on parsing the output of `fc-list`.

## Runtime and licensing boundary

The collector calls the local operating-system Fontconfig library. It does not bundle Fontconfig, copy installed fonts, open font file paths, create checksums, change font configuration, install fonts or use a network service. Linux packaging must ensure that the system Fontconfig runtime dependency is present.

## Current limitations

- Fontconfig does not provide the full OpenType variation-axis ranges through the properties selected here, so the axis list stays empty.
- Language coverage and glyph coverage are not included in this first collector.
- This package has been compiled and exercised on the current Linux development environment; Windows/macOS parity and product installer packaging remain separate tasks.

## Fontconfig API references

- [Fontconfig Developers Reference](https://fontconfig.pages.freedesktop.org/fontconfig/fontconfig-devel/) — public data types and property definitions.
- [FcFontList](https://fontconfig.pages.freedesktop.org/fontconfig/fontconfig-devel/#FcFontList) — lists fonts matching the supplied pattern and object set.
- [FcPatternGetString / FcPatternGetInteger](https://fontconfig.pages.freedesktop.org/fontconfig/fontconfig-devel/#FcPatternGet-Type) — typed access to returned font properties.
- [FcWeightToOpenTypeDouble](https://fontconfig.pages.freedesktop.org/fontconfig/fontconfig-devel/#FcWeight) — converts Fontconfig weights to OpenType numeric weights.
