# Brightdesk Notes — vendored source

This is the repository's top-level home for third-party source code used or adapted by Brightdesk Notes. These directories live directly on the `main` branch under `vendor/`, alongside `src/`, `native/`, `docs/` and `tests/`.

## What is here

### `ideademic-notecraft/` — OneNote format writer crates

Selected crates from [Ideademic/NoteCraft](https://github.com/Ideademic/NoteCraft), pinned to upstream commit `3889627fc14df0a5000196b0d495e3192af8da0a` (NoteCraft 0.2.0 source line). The source includes the `notecraft-geom`, `notecraft-doc`, `notecraft-onestore` and `notecraft-one` crates used by the Brightdesk Notes native helper to create OneNote-format files.

The directory retains the upstream MIT and Apache-2.0 licence texts and NOTICE. [`ideademic-notecraft/SOURCE.md`](ideademic-notecraft/SOURCE.md) documents the pinned revision, included and excluded components, Brightdesk modifications and compatibility limits.

### `brightdesk-onenote-reader/` — secondary OneNote reader

A Brightdesk-adapted, read-only parser copied from [AlienTechSoftware/NoteCraft](https://github.com/AlienTechSoftware/notecraft), pinned to revision `930c6b3326ac4c809aac272b7b4426acacdc661f`. It is used as a secondary local import path when the primary parser cannot read a selected OneNote section or notebook index. Its provenance and selected MIT notice are recorded in the native helper's third-party notices and `native/onenote-helper/LICENSES/NOTECRAFT-ONENOTE-MIT.txt`.

### `BRIGHTDESK-ONEPKG-SOURCE.md` — local package extraction

Records the source and adaptation used for bounded, local CAB extraction from OneNote package files. The Brightdesk adapter and its safeguards remain in `native/onenote-helper/src/package.rs`; this document records source provenance, not a separate runtime component.

## How Brightdesk Notes uses these sources

The Rust helper in `native/onenote-helper/` uses local Cargo path dependencies into the top-level vendor directories. No NoteCraft application process, account, cloud service or network access is required at runtime.

Brightdesk Notes owns the customer experience, notebook model, import/export orchestration, validation, staging, integrity checks, warnings and product identity. No NoteCraft desktop or web interface, logo, font, icon, theme, application shell or other visual branding is included.

## Compatibility boundary

The OneNote writer's internal parser read-back is not proof that Microsoft OneNote desktop accepts the generated files. Independent Microsoft OneNote open/save/reopen testing on the supported desktop platforms remains outstanding. The secondary reader is read-only and may not preserve all layout, metadata or nested hierarchy.

Do not describe either adapter as fully compatible or release-verified until its outstanding independent and platform checks have passed.

## Licensing and maintenance

Retain all upstream copyright, licence and NOTICE files in the corresponding vendor source directory. Keep upstream provenance, pinned revisions and Brightdesk modifications documented. Further changes must be reviewable in Git history and must not add upstream product branding to Brightdesk Notes.
