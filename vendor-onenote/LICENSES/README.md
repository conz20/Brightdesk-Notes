# Licences for the OneNote helper

This directory contains the licence texts relevant to the Brightdesk-maintained
OneNote helper source and the separately licensed parser dependency.

- [MIT.txt](MIT.txt) applies to the Brightdesk-maintained helper package code in
  this folder, as declared by `vendor-onenote/Cargo.toml`. It is an exact copy
  of the repository-root `LICENSE`; it does not replace third-party licences.
- [MPL-2.0.txt](MPL-2.0.txt) is the Mozilla Public License 2.0 text for the
  `onenote_parser 2.1.1` dependency.

NoteCraft-derived components are intentionally kept separate in the sibling
`vendor-notecraft/` directory. Their licence texts and notices are not
duplicated here:

- The adapted OneNote reader uses
  [NOTECRAFT-ONENOTE-MIT.txt](../../vendor-notecraft/LICENSES/NOTECRAFT-ONENOTE-MIT.txt).
- The `notecraft-*` format crates retain their MIT and Apache-2.0 texts and
  NOTICE at
  [vendor-notecraft/third-party/ideademic-notecraft](../../vendor-notecraft/third-party/ideademic-notecraft/).
- The adapted OneNote package/CAB reader uses
  [NOTECRAFT-IMPORT-MIT.txt](../../vendor-notecraft/LICENSES/NOTECRAFT-IMPORT-MIT.txt).

See [the helper's third-party notices](../THIRD_PARTY_NOTICES.md) for component
versions, upstream locations, provenance and distribution notes. A licence
listed here applies only to the component identified; it does not relicense
the other components or Brightdesk Notes as a whole.
