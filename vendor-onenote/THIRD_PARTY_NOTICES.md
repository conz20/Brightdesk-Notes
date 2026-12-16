# OneNote parser third-party notices

## onenote_parser 2.1.1

- Upstream: https://github.com/msiemens/onenote.rs/tree/v2.1.1
- Source crate: https://github.com/msiemens/onenote.rs/tree/v2.1.1/crates/parser
- Licence: Mozilla Public License 2.0 (MPL-2.0)
- Exact Cargo dependency: `onenote_parser = "=2.1.1"`
- Local licence text: [MPL-2.0](LICENSES/MPL-2.0.txt)

The parser is a separate Rust dependency. Brightdesk Notes and the native helper's own source remain under their separately declared licences; this notice does not relicense Brightdesk as a whole. Any modifications to MPL-covered parser source must remain available under the MPL, and recipients of any distributed helper executable must be told how to obtain the corresponding MPL-covered source form and this licence.

The dependency is pinned in the helper manifest. A Cargo.lock file, complete transitive Rust dependency inventory, executable packaging and final distribution-source procedure are still pending. Do not describe the OneNote parser as shipped until those gates are reviewed and passed.

The parser's optional `onepkg` feature is not enabled. Brightdesk uses a separate local CAB extraction adapter for `.onepkg` archives; the existing OneNote parser then reads the extracted `.onetoc2` index and `.one` sections.


## Ideademic/NoteCraft MS-ONESTORE and MS-ONE format crates

- Upstream: https://github.com/Ideademic/NoteCraft
- Pinned revision: 3889627fc14df0a5000196b0d495e3192af8da0a
- Crates: notecraft-geom, notecraft-doc, notecraft-onestore, notecraft-one
- Licence: MIT OR Apache-2.0
- Original licence texts and NOTICE: `third-party/ideademic-notecraft/LICENSE-MIT`, `third-party/ideademic-notecraft/LICENSE-APACHE` and `third-party/ideademic-notecraft/NOTICE`.
- Brightdesk adapter/provenance record: src/onenote_writer.rs and `third-party/ideademic-notecraft/SOURCE.md`

This writer source is separate from the AlienTechSoftware NoteCraft integration. The upstream writer's own documentation says Microsoft OneNote acceptance remains experimental and unverified. Brightdesk's OneNote desktop acceptance is still outstanding.


## OneNote .onepkg CAB extraction

- Adapted source: AlienTechSoftware/NoteCraft, crates/import/src/package.rs
- Upstream tree revision reviewed: 930c6b3326ac4c809aac272b7b4426acacdc661f
- Original source licence: MIT; copyright 2026 AlienTech Software and the NoteCraft contributors.
- Required copyright and permission notice: LICENSES/NOTECRAFT-IMPORT-MIT.txt
- Brightdesk adaptation: src/package.rs (bounded CAB extraction and private scratch-folder lifecycle).
- Runtime dependency: cab = "0.6" (Matthew D. Steele, MIT); its CAB decompressor uses lzxd (Lonami Exo, MIT OR Apache-2.0) and byteorder (Andrew Gallant, MIT OR Unlicense). Their notices remain the responsibility of the dependency packages and are recorded in the upstream NoteCraft NOTICE.
- Excluded: NoteCraft UI, desktop shell, fonts, logos, themes, cloud storage, OCR models and speech-recognition assets.

The Brightdesk adapter is deliberately bounded more tightly than the upstream implementation: 128 MiB per extracted member, 256 MiB total, 10,000 members and 32 path levels. It rejects unsafe paths, platform-reserved names, case collisions, file/directory collisions, overwrites and incomplete extraction. It does not upload package contents or alter the source archive. The source file and its tests are Brightdesk-adapted; this attribution does not make Brightdesk a NoteCraft product.


## Vendored OneNote compatibility reader (MIT)

The parser under the `third-party/brightdesk-onenote-reader/` is copied from `AlienTechSoftware/NoteCraft` revision `930c6b3326ac4c809aac272b7b4426acacdc661f`, source path `crates/onenote/src/`. It is dual-licensed upstream under MIT OR Apache-2.0; this build selects MIT. The full required notice is retained at `LICENSES/NOTECRAFT-ONENOTE-MIT.txt`. The crate manifest and crate-level description are adapted; no upstream product UI, logo, theme or artwork is bundled.


## Notebook recycle-bin feature design

Brightdesk's notebook-local recycle bin follows the user-facing recovery model in AlienTechSoftware/NoteCraft `crates/store/src/recycle.rs` (MIT-licensed project). The Brightdesk implementation in `src/notes-service.js` is a native JavaScript adaptation to Brightdesk's JSON notebook records and local attachment store; it is not a copied Rust module and does not import NoteCraft application branding or UI. Deleted pages and nested subpages remain in Brightdesk's local notebook data until restored or permanently deleted. Their local attachment files are retained while recycled and removed only during permanent deletion.
