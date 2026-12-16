# Brightdesk Notes — NoteCraft sources and integration

This is the single repository location for NoteCraft-related integration code, adapted NoteCraft source, provenance records and the corresponding licence notices.

## Portable NoteCraft folder integration

- `notes-notecraft-runtime.js`: safely inspects a selected portable notebook folder and prepares a local, preview-first import.
- `notes-notecraft-import.js`: validates the preview and maps supported notebooks, groups, sections, pages, metadata and attachments into the Brightdesk Notes model.
- `notes-notecraft-export.js`: creates a bounded export plan for the portable folder format.
- `notes-notecraft-export-runtime.js`: writes the planned folder locally with private staging, integrity checks, cancellation and no-overwrite safeguards.
- `notes-shapes.js`: Brightdesk's local shape tool and automatic shape-recognition adaptation.

The portable folder format reference is [AlienTechSoftware/NoteCraft](https://github.com/AlienTechSoftware/notecraft), pinned in the adapter profile to commit `fd03158e08450f15862ede653af6d45a93780967`.

## NoteCraft-derived sources also used by Microsoft OneNote

All third-party source taken from a NoteCraft project is kept under `third-party/`, even where the Brightdesk OneNote helper consumes it:

- `third-party/brightdesk-onenote-reader/`: Brightdesk-adapted, read-only OneNote parser from AlienTechSoftware/NoteCraft revision `930c6b3326ac4c809aac272b7b4426acacdc661f`. The OneNote helper references this crate through a local Cargo path.
- `third-party/ideademic-notecraft/`: selected `notecraft-geom`, `notecraft-doc`, `notecraft-onestore` and `notecraft-one` crates from [Ideademic/NoteCraft](https://github.com/Ideademic/NoteCraft), pinned to `3889627fc14df0a5000196b0d495e3192af8da0a`. The OneNote helper uses these for its OneNote file-format implementation.
- `third-party/BRIGHTDESK-ONEPKG-SOURCE.md`: provenance record for the Brightdesk OneNote cabinet extraction adapter derived from AlienTechSoftware/NoteCraft.

The NoteCraft-derived OneNote CAB extraction adapter is `onepkg-package-adapter.rs`; the native OneNote helper loads it as its `package` module. The OneNote helper, protocol and writer remain under `vendor-onenote/`, and its Cargo manifest points to the NoteCraft-derived crates in this folder. Keeping NoteCraft-derived code together does not move the OneNote reader/writer itself into the portable-folder adapter.

## Licences and product identity

Original NoteCraft licence texts and notices are preserved under `LICENSES/` and alongside the relevant source under `third-party/`. The repository's root `THIRD_PARTY_NOTICES.md` records the revisions, adaptations and attribution.

Brightdesk Notes remains the product and owns the customer experience. This folder does not include the NoteCraft app shell, desktop/web UI, branding, logos, themes, fonts, cloud services, accounts, telemetry or other unrelated components.

The portable folder format version 0 remains draft and unstable. Internal tests do not replace acceptance against independent NoteCraft application builds. The read-only OneNote parser does not provide a production writer, and the adapted OneNote writer remains subject to independent Microsoft OneNote acceptance testing.
