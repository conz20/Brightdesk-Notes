# Brightdesk CAB extraction adapter — source record

Derived from AlienTechSoftware/NoteCraft crates/import/src/package.rs.
Upstream revision reviewed: 930c6b3326ac4c809aac272b7b4426acacdc661f.
Original licence: MIT. The full upstream MIT notice is preserved in ../LICENSES/NOTECRAFT-IMPORT-MIT.txt.

The adapted module is located at `vendor-notecraft/onepkg-package-adapter.rs` and is loaded by the Brightdesk Notes native OneNote helper. It retains the upstream CAB-reading approach, safe relative-path mapping, bounded streaming extraction and RAII scratch cleanup pattern. Brightdesk-specific changes include a 128 MiB per-file and 256 MiB aggregate expansion cap, a 10,000-member cap, a 32-level path cap, Windows device-name rejection, case-insensitive and file/directory collision checks, create-new-only extraction, exact decompressed-size verification and discovery of one .onetoc2 plus at least one .one section.

The module is used only to make a local private staging copy of a selected OneNote .onepkg archive. The original archive is never modified. The OneNote parser reads the extracted notebook index through the existing Brightdesk import path. No NoteCraft application code, user interface, branding, fonts, icons, themes, OCR models, voice models, cloud-folder integration or telemetry is included.
