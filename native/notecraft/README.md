# Brightdesk Notes — NoteCraft integration

This folder contains the NoteCraft portable-notebook integration used by Brightdesk Notes. It is separate from Microsoft OneNote support.

## What is here

- `notes-notecraft-runtime.js`: safely inspects a selected NoteCraft notebook folder and prepares a local, preview-first import.
- `notes-notecraft-import.js`: validates the preview and maps supported NoteCraft notebook, group, section, page, metadata and attachment records into the Brightdesk Notes model.
- `notes-notecraft-export.js`: creates a bounded export plan for the NoteCraft portable folder format.
- `notes-notecraft-export-runtime.js`: writes the planned folder locally using private staging, integrity checks, cancellation and no-overwrite safeguards.
- `notes-shapes.js`: Brightdesk's local shape tool and automatic shape-recognition adaptation, including the selected NoteCraft recognition algorithm.

The related regression tests remain under the repository's top-level `tests/` directory. UI and main-process code load these modules from this folder; the installer configuration includes `native/notecraft/**`.

## Upstream reference and boundaries

The portable folder format implementation is based on the reviewed [AlienTechSoftware/NoteCraft](https://github.com/AlienTechSoftware/notecraft) source reference, pinned in the adapter profile to commit `fd03158e08450f15862ede653af6d45a93780967`. The shape-recognition adaptation records its source file and selected licence in the repository's root `THIRD_PARTY_NOTICES.md`.

Brightdesk Notes implements its own bounded import/export orchestration around the reviewed format. This folder is not a copy of the complete NoteCraft application: it does not include NoteCraft's app shell, desktop/web UI, brand identity, logos, themes, fonts, cloud services or other unrelated components. Brightdesk Notes remains the product and owns the customer experience.

The NoteCraft portable folder format is version 0, draft and unstable, with no embedded version marker. The adapter reports unsupported content and compatibility warnings; its internal round-trip tests do not replace acceptance using independent NoteCraft application builds on supported platforms.

## Microsoft OneNote is separate

Anything that reads, writes, parses or packages Microsoft OneNote files belongs in `native/onenote-helper/`, including OneNote-only third-party crates and source notices in `native/onenote-helper/vendor/`. In particular, the Ideademic/NoteCraft OneNote format crates are OneNote implementation dependencies; despite their upstream project name, they do not belong in this portable NoteCraft integration folder.
