//! \`.onetoc2\` notebook tables of contents ([MS-ONE] §2.1.15).
//!
//! Newly written tables of contents use Microsoft's named properties:
//! TOCEntryIndex_OidIndex, FileIdentityGuid, FolderChildFilename,
//! NotebookElementOrderingID and NotebookColor. Older experimental NoteCraft
//! files used private NC_TOC_* properties; those remain read-compatible only.

use std::collections::HashSet;

use notecraft_doc::{Color, Guid};
use notecraft_onestore::bytes::from_utf16le;
use notecraft_onestore::{ExtendedGuid, FileKind, PropertySet, PropertyValue, Store};

use crate::build::SpaceBuilder;
use crate::ids::{jcid, prop, role};
use crate::read::View;
use crate::util::{from_colorref, guid, string, to_colorref, wz_bytes};
use crate::{Error, NotebookToc, Result, TOC_FILE_NAME, TocEntry};

/// Most entries read from one table of contents.
const MAX_ENTRIES: usize = 10_000;
/// "No colour" in a NotebookColor.
const NO_COLOR: u32 = 0xFFFF_FFFF;

/// The store for a table of contents. \`entry_ids\` are the FileIdentityGuids of the entries
/// (the sections' and section groups' ids), in order.
fn toc_store(toc: &NotebookToc, entry_ids: &[Guid], ancestor: Guid) -> Store {
    let root_id = ExtendedGuid::from_guid(Guid::new(), 1);
    let mut builder = SpaceBuilder::new(root_id);
    let mut entries = Vec::with_capacity(toc.entries.len());

    for (index, entry) in toc.entries.iter().enumerate() {
        let (name, color) = match entry {
            TocEntry::Section { file_name, color } => {
                (file_name.as_str(), color.map_or(NO_COLOR, to_colorref))
            }
            TocEntry::Group { folder_name } => (folder_name.as_str(), NO_COLOR),
        };
        let identity = entry_ids.get(index).copied().unwrap_or_else(Guid::new);
        let mut properties = PropertySet::default();
        properties
            .push(
                prop::FILE_IDENTITY_GUID,
                PropertyValue::Bytes(identity.0.to_vec()),
            )
            .push(prop::FOLDER_CHILD_FILENAME, wz_bytes(name))
            .push(
                prop::NOTEBOOK_ELEMENT_ORDERING_ID,
                PropertyValue::U32(index as u32),
            )
            .push(prop::NOTEBOOK_COLOR, PropertyValue::U32(color));
        entries.push(builder.add(jcid::TOC_CONTAINER, properties));
    }

    let mut root_properties = PropertySet::default();
    if !entries.is_empty() {
        root_properties.push(
            prop::TOC_ENTRY_INDEX_OID_INDEX,
            PropertyValue::Ids(entries),
        );
    }
    root_properties.push(
        prop::NOTEBOOK_COLOR,
        PropertyValue::U32(to_colorref(toc.color)),
    );
    if toc.history_disabled {
        root_properties.push(prop::ENABLE_HISTORY, PropertyValue::Bool(false));
    }

    let root = builder.add(jcid::TOC_CONTAINER, root_properties);
    builder.root(role::CONTENT, root);
    Store {
        kind: FileKind::Toc,
        file_id: if toc.id.is_nil() { Guid::new() } else { toc.id },
        ancestor,
        file_name: TOC_FILE_NAME.to_owned(),
        root: root_id,
        spaces: vec![builder.finish()],
        warnings: Vec::new(),
    }
}

/// Reads a table of contents store; also returns each entry's FileIdentityGuid.
/// Standard Microsoft TOC properties are preferred. Private NC_TOC_* data is only
/// used as a backwards-compatible fallback for older experimental Brightdesk files.
pub fn toc(store: &Store) -> Result<(NotebookToc, Vec<Option<Guid>>)> {
    if store.kind != FileKind::Toc {
        return Err(Error::Format("not a notebook table of contents (.onetoc2)".into()));
    }
    let space = store
        .root_space()
        .ok_or_else(|| Error::Format("root object space missing".into()))?;
    let view = View::new(space);
    let root = view.root(role::CONTENT);
    let color = root
        .and_then(|item| item.props.u32(prop::NOTEBOOK_COLOR))
        .and_then(from_colorref)
        .unwrap_or(Color::NOTECRAFT);
    // Standard MS-ONE TOCs carry the notebook identity and colour but not a portable
    // notebook display name. The enclosing directory supplies that name to the caller.
    let name = root
        .and_then(|item| string(&item.props, prop::NC_TOC_NAME))
        .unwrap_or_default();

    let (candidates, legacy_order) = match root {
        Some(item) if item.props.has(prop::TOC_ENTRY_INDEX_OID_INDEX) => (
            view.children(&item.props, prop::TOC_ENTRY_INDEX_OID_INDEX)
                .into_iter()
                .map(|object| &object.props)
                .collect::<Vec<_>>(),
            false,
        ),
        Some(item) if item.props.has(prop::NC_TOC_ENTRIES) => (
            view.children(&item.props, prop::NC_TOC_ENTRIES)
                .into_iter()
                .map(|object| &object.props)
                .collect::<Vec<_>>(),
            true,
        ),
        _ => (
            space
                .objects
                .iter()
                .filter(|object| Some(object.id) != space.root(role::CONTENT))
                .map(|object| &object.props)
                .collect::<Vec<_>>(),
            true,
        ),
    };

    let mut ordered = Vec::new();
    for (index, properties) in candidates.into_iter().take(MAX_ENTRIES).enumerate() {
        let Some(entry) = entry(properties) else {
            continue;
        };
        let order = if legacy_order {
            properties
                .u32(prop::NC_TOC_ORDER)
                .or_else(|| properties.u32(prop::NOTEBOOK_ELEMENT_ORDERING_ID))
        } else {
            properties.u32(prop::NOTEBOOK_ELEMENT_ORDERING_ID)
        }
        .unwrap_or(index as u32);
        ordered.push((
            order,
            index,
            guid(properties, prop::FILE_IDENTITY_GUID),
            entry,
        ));
    }
    ordered.sort_by_key(|(order, index, _, _)| (*order, *index));

    let mut entries = Vec::with_capacity(ordered.len());
    let mut ids = Vec::with_capacity(ordered.len());
    for (_, _, id, item) in ordered {
        ids.push(id);
        entries.push(item);
    }

    let history_disabled =
        root.and_then(|item| item.props.bool(prop::ENABLE_HISTORY)) == Some(false);
    Ok((
        NotebookToc {
            id: store.file_id,
            name,
            color,
            entries,
            history_disabled,
        },
        ids,
    ))
}

fn entry(properties: &PropertySet) -> Option<TocEntry> {
    let name = string(properties, prop::FOLDER_CHILD_FILENAME)
        .or_else(|| string(properties, prop::NC_TOC_FILE_NAME))
        .or_else(|| file_name_like(properties))?;
    if name.trim().is_empty()
        || name.len() > 255
        || name.contains(['/', '\\'])
        || name == "."
        || name == ".."
        || name.chars().any(char::is_control)
    {
        return None;
    }

    let is_group = match properties.uint(prop::NC_TOC_IS_GROUP) {
        Some(value) => value != 0,
        None => !name.to_ascii_lowercase().ends_with(".one"),
    };
    if is_group {
        return Some(TocEntry::Group { folder_name: name });
    }

    let color = properties
        .u32(prop::NOTEBOOK_COLOR)
        .and_then(from_colorref);
    Some(TocEntry::Section {
        file_name: name,
        color,
    })
}

/// For old tables of contents that omit FolderChildFilename: find the first
/// null-terminated UTF-16 filename-like property beside FileIdentityGuid.
fn file_name_like(properties: &PropertySet) -> Option<String> {
    if !properties.has(prop::FILE_IDENTITY_GUID) {
        return None;
    }
    properties.props.iter().find_map(|(id, value)| match value {
        PropertyValue::Bytes(bytes)
            if id.0 != prop::FILE_IDENTITY_GUID
                && bytes.len() >= 4
                && bytes.len().is_multiple_of(2)
                && bytes.ends_with(&[0, 0]) =>
        {
            let value = from_utf16le(bytes.get(..bytes.len() - 2)?);
            (!value.is_empty() && value.chars().all(|character| !character.is_control()))
                .then_some(value)
        }
        _ => None,
    })
}

/// Writes a table of contents file.
pub fn write(toc: &NotebookToc, entry_ids: &[Guid], ancestor: Guid) -> Result<Vec<u8>> {
    // An empty list is the established public write_toc() contract: generate fresh
    // entry identities. A non-empty list must describe every entry exactly once.
    if !entry_ids.is_empty() && entry_ids.len() != toc.entries.len() {
        return Err(Error::Format(
            "the OneNote TOC identity count does not match its entry count".into(),
        ));
    }
    if !entry_ids.is_empty() {
        let mut unique_ids = HashSet::with_capacity(entry_ids.len());
        if entry_ids.iter().any(|id| id.is_nil() || !unique_ids.insert(*id)) {
            return Err(Error::Format(
                "OneNote TOC entry identities must be non-nil and unique".into(),
            ));
        }
    }
    Ok(notecraft_onestore::write(&toc_store(toc, entry_ids, ancestor))?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_toc_entry_identity_count_mismatch() {
        let toc = NotebookToc {
            id: Guid::new(),
            name: "Identity validation".to_owned(),
            color: Color::NOTECRAFT,
            entries: vec![TocEntry::Section {
                file_name: "Planning.one".to_owned(),
                color: None,
            }],
            history_disabled: false,
        };

        let error = write(&toc, &[Guid::new(), Guid::new()], Guid::NIL)
            .expect_err("an identity list with extra section identities must be rejected");
        assert!(error.to_string().contains("identity count does not match"));
    }


    #[test]
    fn writes_standard_microsoft_toc_entry_properties() {
        let section_id = Guid::new();
        let group_id = Guid::new();
        let notebook = NotebookToc {
            id: Guid::new(),
            name: "Engineering".to_owned(),
            color: Color::NOTECRAFT,
            entries: vec![
                TocEntry::Section {
                    file_name: "Plans.one".to_owned(),
                    color: Some(Color::rgb(0x8A, 0xA8, 0xE4)),
                },
                TocEntry::Group {
                    folder_name: "Projects".to_owned(),
                },
            ],
            history_disabled: false,
        };
        let store = toc_store(&notebook, &[section_id, group_id], Guid::NIL);
        let space = store.root_space().expect("TOC root object space");
        let view = View::new(space);
        let root = view.root(role::CONTENT).expect("TOC root");

        assert_eq!(root.jcid, jcid::TOC_CONTAINER);
        assert!(root.props.has(prop::TOC_ENTRY_INDEX_OID_INDEX));
        assert!(!root.props.has(prop::NC_TOC_ENTRIES));
        assert!(!root.props.has(prop::NC_TOC_NAME));
        assert_eq!(
            root.props.u32(prop::NOTEBOOK_COLOR),
            Some(to_colorref(notebook.color))
        );

        let entries = view.children(&root.props, prop::TOC_ENTRY_INDEX_OID_INDEX);
        assert_eq!(entries.len(), 2);
        assert!(entries.iter().all(|entry| entry.jcid == jcid::TOC_CONTAINER));
        assert_eq!(
            string(&entries[0].props, prop::FOLDER_CHILD_FILENAME).as_deref(),
            Some("Plans.one")
        );
        assert_eq!(
            entries[0].props.u32(prop::NOTEBOOK_ELEMENT_ORDERING_ID),
            Some(0)
        );
        assert_eq!(
            guid(&entries[0].props, prop::FILE_IDENTITY_GUID),
            Some(section_id)
        );
        assert_eq!(
            entries[0].props.u32(prop::NOTEBOOK_COLOR),
            Some(to_colorref(Color::rgb(0x8A, 0xA8, 0xE4)))
        );
        assert!(!entries[0].props.has(prop::NC_TOC_FILE_NAME));
        assert!(!entries[0].props.has(prop::NC_TOC_IS_GROUP));
        assert!(!entries[0].props.has(prop::NC_TOC_ORDER));
        assert_eq!(
            string(&entries[1].props, prop::FOLDER_CHILD_FILENAME).as_deref(),
            Some("Projects")
        );
        assert_eq!(
            entries[1].props.u32(prop::NOTEBOOK_ELEMENT_ORDERING_ID),
            Some(1)
        );
        assert_eq!(
            guid(&entries[1].props, prop::FILE_IDENTITY_GUID),
            Some(group_id)
        );
        assert_eq!(entries[1].props.u32(prop::NOTEBOOK_COLOR), Some(NO_COLOR));
        assert!(!entries[1].props.has(prop::NC_TOC_FILE_NAME));
        assert!(!entries[1].props.has(prop::NC_TOC_IS_GROUP));
        assert!(!entries[1].props.has(prop::NC_TOC_ORDER));
    }

    #[test]
    fn standard_toc_round_trips_sections_groups_identity_colour_and_order() {
        let section_id = Guid::new();
        let group_id = Guid::new();
        let notebook = NotebookToc {
            id: Guid::new(),
            name: "Engineering".to_owned(),
            color: Color::NOTECRAFT,
            entries: vec![
                TocEntry::Group {
                    folder_name: "Projects".to_owned(),
                },
                TocEntry::Section {
                    file_name: "Plans.one".to_owned(),
                    color: Some(Color::rgb(0x8A, 0xA8, 0xE4)),
                },
            ],
            history_disabled: true,
        };
        let store = toc_store(&notebook, &[group_id, section_id], Guid::NIL);
        let bytes = notecraft_onestore::write(&store)
            .expect("standard TOC should serialize to a real revision-store file");
        let parsed_store = notecraft_onestore::read(&bytes)
            .expect("serialized standard TOC should parse back from bytes");
        let (read, ids) = toc(&parsed_store).expect("serialized standard TOC should read");
        assert_eq!(read.entries, notebook.entries);
        assert_eq!(ids, vec![Some(group_id), Some(section_id)]);
        assert!(read.history_disabled);
        assert_eq!(read.color, notebook.color);
    }

    #[test]
    fn writer_preserves_anonymous_toc_api_and_rejects_partial_identity_lists() {
        let notebook = NotebookToc {
            id: Guid::new(),
            name: "Engineering".to_owned(),
            color: Color::NOTECRAFT,
            entries: vec![
                TocEntry::Section {
                    file_name: "Plans.one".to_owned(),
                    color: None,
                },
                TocEntry::Group {
                    folder_name: "Projects".to_owned(),
                },
            ],
            history_disabled: false,
        };

        // The public standalone write_toc API intentionally generates fresh entry IDs.
        let anonymous_bytes = crate::write_toc(&notebook)
            .expect("standalone write_toc should generate missing entry identities");
        let anonymous_store = notecraft_onestore::read(&anonymous_bytes)
            .expect("standalone TOC bytes should parse");
        let (_, generated_ids) = super::toc(&anonymous_store)
            .expect("generated TOC entry identities should be readable");
        assert_eq!(generated_ids.len(), notebook.entries.len());
        assert!(generated_ids.iter().all(Option::is_some));
        assert_ne!(generated_ids[0], generated_ids[1]);
        assert!(write(&notebook, &[], Guid::NIL).is_ok());

        // A partially supplied or oversized identity list is ambiguous and must fail.
        assert!(write(&notebook, &[Guid::new()], Guid::NIL).is_err());
        assert!(
            write(&notebook, &[Guid::new(), Guid::new(), Guid::new()], Guid::NIL).is_err()
        );
        let first_id = Guid::new();
        let second_id = Guid::new();
        assert!(write(&notebook, &[first_id, second_id], Guid::NIL).is_ok());
        assert!(write(&notebook, &[first_id, first_id], Guid::NIL).is_err());
        assert!(write(&notebook, &[Guid::NIL, second_id], Guid::NIL).is_err());
    }

    #[test]
    fn reads_legacy_private_toc_fields_from_older_experimental_exports() {
        let notebook_id = Guid::new();
        let section_id = Guid::new();
        let root_id = ExtendedGuid::from_guid(Guid::new(), 1);
        let mut builder = SpaceBuilder::new(root_id);

        let mut child_properties = PropertySet::default();
        child_properties
            .push(
                prop::FILE_IDENTITY_GUID,
                PropertyValue::Bytes(section_id.0.to_vec()),
            )
            .push(prop::NC_TOC_FILE_NAME, wz_bytes("Legacy.one"))
            .push(prop::NC_TOC_IS_GROUP, PropertyValue::U8(0))
            .push(prop::NC_TOC_ORDER, PropertyValue::U32(0))
            .push(prop::NOTEBOOK_COLOR, PropertyValue::U32(NO_COLOR));
        let child = builder.add(jcid::TOC_CONTAINER, child_properties);

        let mut root_properties = PropertySet::default();
        root_properties
            .push(prop::NC_TOC_ENTRIES, PropertyValue::Ids(vec![child]))
            .push(prop::NC_TOC_NAME, wz_bytes("Legacy notebook"))
            .push(
                prop::NOTEBOOK_COLOR,
                PropertyValue::U32(to_colorref(Color::NOTECRAFT)),
            );
        let root = builder.add(jcid::TOC_CONTAINER, root_properties);
        builder.root(role::CONTENT, root);

        let store = Store {
            kind: FileKind::Toc,
            file_id: notebook_id,
            ancestor: Guid::NIL,
            file_name: TOC_FILE_NAME.to_owned(),
            root: root_id,
            spaces: vec![builder.finish()],
            warnings: Vec::new(),
        };
        let (read, ids) = toc(&store).expect("legacy private TOC should remain readable");
        assert_eq!(read.name, "Legacy notebook");
        assert_eq!(
            read.entries,
            vec![TocEntry::Section {
                file_name: "Legacy.one".to_owned(),
                color: None,
            }]
        );
        assert_eq!(ids, vec![Some(section_id)]);
    }
}
