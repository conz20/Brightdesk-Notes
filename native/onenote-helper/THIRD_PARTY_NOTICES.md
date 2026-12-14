# OneNote parser third-party notices

## onenote_parser 2.1.1

- Upstream: https://github.com/msiemens/onenote.rs/tree/v2.1.1
- Source crate: https://github.com/msiemens/onenote.rs/tree/v2.1.1/crates/parser
- Licence: Mozilla Public License 2.0 (MPL-2.0)
- Exact Cargo dependency: `onenote_parser = "=2.1.1"`
- Local licence text: [MPL-2.0](LICENSES/MPL-2.0.txt)

The parser is a separate Rust dependency. Brightdesk Notes and the native helper's own source remain under their separately declared licences; this notice does not relicense Brightdesk as a whole. Any modifications to MPL-covered parser source must remain available under the MPL, and recipients of any distributed helper executable must be told how to obtain the corresponding MPL-covered source form and this licence.

The dependency is pinned in the helper manifest. A Cargo.lock file, complete transitive Rust dependency inventory, executable packaging and final distribution-source procedure are still pending. Do not describe the OneNote parser as shipped until those gates are reviewed and passed.

The parser's optional `onepkg` feature is not enabled. Brightdesk's first import scope is selected local `.one` and `.onetoc2` files only.
