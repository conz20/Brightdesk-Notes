# Vendored OneNote format implementation

**Upstream:** [Ideademic/NoteCraft](https://github.com/Ideademic/NoteCraft)  
**Pinned upstream commit:** `3889627fc14df0a5000196b0d495e3192af8da0a` (NoteCraft 0.2.0 source line)  
**Upstream licence:** MIT OR Apache-2.0, at Brightdesk's choice.  
**Copied source crates:** `notecraft-geom`, `notecraft-doc`, `notecraft-onestore`, `notecraft-one`.  
**Excluded:** desktop/web UI, CLI, app shell, fonts, icons, themes, cloud services and .onepkg/CAB support.

The copied source is used as a format implementation reference and adapted as a local
Brightdesk Notes helper dependency. The serializer producer label is changed from
"NoteCraft" to "Brightdesk Notes". Source crate names are retained for provenance and
internal compatibility only. Brightdesk's typed manifest adapter is separate from this
vendor tree.

## Brightdesk OneNote table-of-contents adaptation

Brightdesk has modified the vendored `crates/one/src/ids.rs` and
`crates/one/src/toc.rs` so newly written `.onetoc2` files use the standard
Microsoft MS-ONE TOC properties rather than NoteCraft-private TOC fields:

- Root `TOCEntryIndex_OidIndex` (PropertyID `0x24001CF6`) references the ordered child entries.
- Each section/group entry carries `FileIdentityGuid`, `FolderChildFilename`,
  `NotebookElementOrderingID` (PropertyID `0x14001CB9`) and `NotebookColor`.
- `FolderChildFilename` uses PropertyID `0x1C001D6B` and is emitted for every entry.
- Legacy `NC_TOC_*` values remain read-compatible only; the writer no longer emits them.

The mapping was cross-checked against Microsoft's published
[jcidPersistablePropertyContainerForTOC](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-one/4a323cf6-fdf9-4538-ba8e-eb039a6bc28a)
and
[jcidPersistablePropertyContainerForTOCSection](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-one/6c1dd264-850b-4e46-af62-50b4dba49b62)
structures. Brightdesk added property-level and read-back regression cases. No
OfficeIMO implementation source has been copied; it was reviewed separately as a
cross-check for the standard property mapping.

## Brightdesk outline-element author adaptation

Brightdesk has modified `crates/one/src/ids.rs` and `crates/one/src/write.rs` so every outline
element refers to an author object through `AuthorOriginal` (`0x20001D78`) and `AuthorMostRecent`
(`0x20001D79`). Microsoft's published
[AuthorOriginal](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-one/feedce1b-72d5-4413-bc8e-b8b295a6dbdb)
structure requires it, and readers that follow it skipped whole sections without it. The author is
always the program name, never the name of the person.

The upstream project documents that its writer creates internally round-trippable
files, but acceptance by Microsoft OneNote remains experimental and unverified.
Brightdesk must retain this limitation until Windows and macOS OneNote desktop
open/save/reopen acceptance has passed. A round trip through the same parser alone
is not proof of Microsoft OneNote compatibility.

No upstream application branding, logos, font assets or other visual assets are copied.
The original MIT and Apache-2.0 licence texts and upstream NOTICE are retained in this
directory. Brightdesk-specific modifications are to remain identified in this document
and in the corresponding file comments/commit history.
