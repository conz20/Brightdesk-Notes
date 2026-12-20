#![deny(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::unimplemented,
    clippy::todo,
    clippy::unreachable
)]
//! Brightdesk OneNote compatibility reader: reads `.one` sections and optional `.onetoc2`
//! color metadata into plain models.
//!
//! Format behavior follows Microsoft's published [MS-ONESTORE] and [MS-ONE] specifications.
//! This vendored parser is from AlienTechSoftware/NoteCraft at revision
//! 930c6b3326ac4c809aac272b7b4426acacdc661f; its upstream licence and provenance are recorded
//! in the Brightdesk repository's third-party notices. The undocumented `NotebookColor`
//! property ID is corroborated by public parser sources, recorded in
//! `docs/research/onenote-file-format/import-sources.md`; ink has its own documented reader
//! in `ink.rs`. No Microsoft code or decompiled binaries were used.
//!
//! Read only. This crate never writes a file and has no file system or UI dependency
//! beyond reading the bytes it is handed. Damaged input is an error, never a panic.

mod bytes;
mod error;
mod guid;
mod ink;
mod one;
mod packaged;
mod props;
mod store;
mod toc;
#[cfg(test)]
#[allow(clippy::expect_used)]
// The upstream test fixture uses expect for readable setup assertions.
mod toc_tests;

/// Builders for synthetic section and TOC files, for tests in this and other crates.
#[cfg(feature = "testing")]
pub mod testing {
    pub use crate::store::build::{Attachment, FileDecl, Line, One, OneNote, Pen, Toc};
}

pub use error::{OneError, Result};
pub use guid::{CompactId, ExtendedGuid, FILE_FORMAT_PACKAGED, Guid};
pub use ink::{Ink, InkPoint, InkStroke};
pub use one::{Content, List, Page, Place, Run, Section, section};
pub use props::{Property, PropertySet, Value};
pub use store::{Header, Object, ObjectData, ObjectSpace, Store, read, read_header};
pub use toc::{Toc, TocSection};

/// Reads a OneNote `.onetoc2` notebook table of contents.
pub fn read_toc(data: &[u8]) -> Result<Toc> {
    toc::parse(&store::read_toc_store(data)?)
}
