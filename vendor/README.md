# Brightdesk Notes — vendored source

This directory documents third-party source code that Brightdesk Notes includes or adapts. Vendored code is kept in the repository's `main` branch, reviewed and pinned to an upstream revision, and must retain its applicable licence and copyright notices.

## NoteCraft source

Brightdesk Notes uses selected format-implementation crates from [Ideademic/NoteCraft](https://github.com/Ideademic/NoteCraft), pinned to upstream commit `3889627fc14df0a5000196b0d495e3192af8da0a` (NoteCraft 0.2.0 source line).

The source crates currently used by the native OneNote helper are:

- `notecraft-doc`
- `notecraft-one`
- `notecraft-onestore`
- `notecraft-geom` (supporting crate)

**Current source location:** [native/onenote-helper/vendor/ideademic-notecraft](../native/onenote-helper/vendor/ideademic-notecraft/)

The crates are located beside the Rust helper that builds against them so Cargo can use local path dependencies. This top-level directory is the repository-wide index for vendored sources; it does not duplicate the implementation or create a second copy that could drift out of sync.

## Purpose and boundaries

The selected NoteCraft crates provide reusable OneNote file-format implementation code for Brightdesk Notes' local native helper. They are not a separate Brightdesk product and are not a runtime dependency on the NoteCraft application.

Brightdesk Notes remains the product, owns the customer experience and branding, and adapts the selected code for its own OneNote workflow. NoteCraft's desktop/web interface, application shell, CLI, visual branding, logos, fonts, icons, themes and cloud services are not included.

The OneNote writer remains experimental until independent Microsoft OneNote desktop open/save/reopen acceptance has passed. Internal parser round-trips alone do not establish compatibility.

## Licensing and modifications

The vendored source retains its upstream MIT and Apache-2.0 licence texts and NOTICE file in the source directory. See [SOURCE.md](../native/onenote-helper/vendor/ideademic-notecraft/SOURCE.md) for the pinned revision, included and excluded components, Brightdesk modifications and compatibility limitations.

Do not remove or rewrite upstream copyright, licence or NOTICE material. Record any further Brightdesk changes in the source documentation and commit history.
