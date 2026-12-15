# OneNote compatibility reader

A dependency-free, read-only parser used by Brightdesk Notes as a secondary import path for OneNote section files and notebook table-of-contents files. It also reads OneDrive/SharePoint revision-store packaging.

The parser modules are vendored under the local crate name `brightdesk-onenote-reader`. The crate manifest and top-level crate description are adapted for this repository. No upstream product interface, logo, theme or UI is included.

- Upstream source: https://github.com/AlienTechSoftware/notecraft
- Exact upstream revision: `930c6b3326ac4c809aac272b7b4426acacdc661f`
- Source directory: `crates/onenote/src/`
- Selected licence: MIT (upstream offers MIT OR Apache-2.0)
- Full original notice: `native/onenote-helper/LICENSES/NOTECRAFT-ONENOTE-MIT.txt`

The adapter uses this reader only when the primary parser cannot read a selected section or notebook index. It bounds file sizes and notebook paths, reads source files without changing them, and reports omitted content. It is not proof of Microsoft OneNote desktop acceptance.
