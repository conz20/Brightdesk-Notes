# Brightdesk Notes — OneNote helper vendored sources

This directory contains third-party source used only by the native Microsoft OneNote reader, writer and package importer. These components intentionally stay under `native/onenote-helper/`; they are not part of Brightdesk Notes' separate NoteCraft portable-folder adapter.

## Contents

- `ideademic-notecraft/`: selected OneNote revision-store and MS-ONE file-format crates from [Ideademic/NoteCraft](https://github.com/Ideademic/NoteCraft), pinned to `3889627fc14df0a5000196b0d495e3192af8da0a`. The crates provide OneNote-format implementation code; they are not the NoteCraft portable notebook application. See its `SOURCE.md`, upstream MIT and Apache-2.0 licences, and NOTICE.
- `brightdesk-onenote-reader/`: Brightdesk-adapted read-only OneNote compatibility parser from [AlienTechSoftware/NoteCraft](https://github.com/AlienTechSoftware/notecraft), pinned to `930c6b3326ac4c809aac272b7b4426acacdc661f`. It is a fallback reader for supported `.one` and `.onetoc2` content. Its full selected MIT notice is retained in `native/onenote-helper/LICENSES/NOTECRAFT-ONENOTE-MIT.txt`.
- `BRIGHTDESK-ONEPKG-SOURCE.md`: provenance and adaptation notes for the bounded local OneNote cabinet-package extraction code in `native/onenote-helper/src/package.rs`.

## Usage and boundaries

The Rust helper's Cargo dependencies point to the local crates in this directory. No NoteCraft application process, account, cloud service or runtime network connection is required. Brightdesk Notes owns the OneNote import/export protocol, validation, staging, integrity checks, warnings and product interface.

The writer's internal read-back is not proof that Microsoft OneNote desktop accepts its output. Independent Microsoft OneNote open/save/reopen acceptance and native platform validation remain outstanding.

Do not move these OneNote-only files into `native/notecraft/`. That folder is reserved for the separate NoteCraft portable-folder integration.
