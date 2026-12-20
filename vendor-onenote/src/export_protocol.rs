//! Versioned OneNote export protocol and bounded manifest contract.
//!
//! Protocol v1 remains the only request format dispatched by main.rs.
//! Protocol v2 has a strict request envelope and a typed manifest parser;
//! dispatch and binary serialization remain disabled until the writer is ready.

use serde::Deserialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use time::{OffsetDateTime, format_description::well_known::Rfc3339};
use uuid::Uuid;

pub const EXPORT_PROTOCOL_VERSION: u64 = 2;
pub const MAX_EXPORT_REQUEST_BYTES: usize = 4 * 1024;
pub const MAX_EXPORT_MANIFEST_BYTES: usize = 20 * 1024 * 1024;
pub const EXPORT_MANIFEST_RELATIVE_PATH: &str = "__brightdesk_export/request.json";

const MAX_GROUPS: usize = 500;
const MAX_SECTIONS: usize = 500;
const MAX_PAGES: usize = 20_000;
const MAX_BLOCKS: usize = 250_000;
const MAX_WARNINGS: usize = 5_000;
const MAX_ATTACHMENTS: usize = 100;
const MAX_ATTACHMENTS_PER_PAGE: usize = 20;
const MAX_PAGE_TEXT_BYTES: usize = 1_048_576;
const MAX_TOTAL_TEXT_BYTES: usize = 4 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES: u64 = 10 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_BYTES: u64 = 20 * 1024 * 1024;
const MAX_TITLE_CHARS: usize = 200;
const MAX_SOURCE_ID_CHARS: usize = 128;
const MAX_RUNS_PER_PARAGRAPH: usize = 10_000;
const MAX_GROUP_DEPTH: usize = 16;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ExportOperation {
    ValidateManifest,
    ExportNotebook,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ExportRequest {
    pub protocol_version: u64,
    pub operation: ExportOperation,
    pub manifest_path: String,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct ExportProtocolError {
    pub code: &'static str,
    pub message: &'static str,
}

impl ExportProtocolError {
    const fn new(code: &'static str, message: &'static str) -> Self {
        Self { code, message }
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportManifest {
    pub schema_version: u64,
    pub format_profile: ExportFormatProfile,
    pub notebook: ExportNotebook,
    pub section_groups: Vec<ExportSectionGroup>,
    pub sections: Vec<ExportSection>,
    pub attachments: Vec<ExportAttachment>,
    pub warnings: Vec<ExportWarning>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportFormatProfile {
    pub id: String,
    pub ms_onestore_revision: String,
    pub ms_one_revision: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportNotebook {
    pub source_id: String,
    pub export_id: String,
    pub title: String,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportSectionGroup {
    pub source_id: Option<String>,
    pub export_id: String,
    pub title: String,
    pub parent_export_id: Option<String>,
    pub order: usize,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportSection {
    pub source_id: String,
    pub export_id: String,
    pub title: String,
    pub group_id: Option<String>,
    pub order: usize,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
    pub pages: Vec<ExportPage>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportPage {
    pub source_id: String,
    pub export_id: String,
    pub title: String,
    pub page_level: u8,
    pub parent_export_id: Option<String>,
    pub order: usize,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
    pub blocks: Vec<ExportBlock>,
    pub attachment_ids: Vec<String>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportBlock {
    pub kind: String,
    pub text: String,
    pub alignment: String,
    pub runs: Vec<ExportTextRun>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportTextRun {
    pub start: usize,
    pub end: usize,
    pub bold: bool,
    pub italic: bool,
    pub underline: bool,
    pub strikethrough: bool,
    pub superscript: bool,
    pub subscript: bool,
    pub link: Option<String>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportAttachment {
    pub export_id: String,
    pub source_id: String,
    pub page_source_id: String,
    pub file_name: String,
    pub mime_type: String,
    pub size_bytes: u64,
    pub sha256: String,
    pub relative_path: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExportWarning {
    pub scope: String,
    pub page_id: Option<String>,
    pub page_title: Option<String>,
    pub section_id: Option<String>,
    pub code: String,
    pub message: String,
}

pub fn parse_export_request_bytes(bytes: &[u8]) -> Result<ExportRequest, ExportProtocolError> {
    if bytes.is_empty() || bytes.len() > MAX_EXPORT_REQUEST_BYTES {
        return Err(ExportProtocolError::new(
            "invalid_export_request",
            "The OneNote export request is empty or exceeds its size limit.",
        ));
    }

    let value: Value = serde_json::from_slice(bytes).map_err(|_| {
        ExportProtocolError::new(
            "invalid_export_request",
            "The OneNote export request is not valid JSON.",
        )
    })?;
    let object = value.as_object().ok_or_else(|| {
        ExportProtocolError::new(
            "invalid_export_request",
            "The OneNote export request must be a JSON object.",
        )
    })?;

    if object.len() != 3 {
        return Err(ExportProtocolError::new(
            "invalid_export_request",
            "The OneNote export request contains missing or unknown fields.",
        ));
    }

    if object.get("protocolVersion").and_then(Value::as_u64) != Some(EXPORT_PROTOCOL_VERSION) {
        return Err(ExportProtocolError::new(
            "unsupported_export_protocol",
            "The OneNote export protocol version is not supported.",
        ));
    }

    let operation = match object.get("operation").and_then(Value::as_str) {
        Some("validate-export-manifest") => ExportOperation::ValidateManifest,
        Some("export-notebook") => ExportOperation::ExportNotebook,
        _ => {
            return Err(ExportProtocolError::new(
                "unsupported_export_operation",
                "The requested OneNote export operation is not supported.",
            ));
        }
    };

    let manifest_path = object
        .get("manifestPath")
        .and_then(Value::as_str)
        .ok_or_else(|| {
            ExportProtocolError::new(
                "invalid_export_manifest_path",
                "The OneNote export manifest path is missing.",
            )
        })?;

    if manifest_path != EXPORT_MANIFEST_RELATIVE_PATH {
        return Err(ExportProtocolError::new(
            "invalid_export_manifest_path",
            "The OneNote export manifest must use the fixed private staging path.",
        ));
    }

    Ok(ExportRequest {
        protocol_version: EXPORT_PROTOCOL_VERSION,
        operation,
        manifest_path: manifest_path.to_owned(),
    })
}

pub fn parse_export_manifest_bytes(bytes: &[u8]) -> Result<ExportManifest, ExportProtocolError> {
    if bytes.is_empty() || bytes.len() > MAX_EXPORT_MANIFEST_BYTES {
        return Err(ExportProtocolError::new(
            "invalid_export_manifest",
            "The OneNote export manifest is empty or exceeds its size limit.",
        ));
    }

    let manifest: ExportManifest = serde_json::from_slice(bytes).map_err(|_| {
        ExportProtocolError::new(
            "invalid_export_manifest",
            "The OneNote export manifest does not match the supported typed schema.",
        )
    })?;
    validate_export_manifest(&manifest)?;
    Ok(manifest)
}

fn valid_uuid_v4(value: &str) -> bool {
    Uuid::parse_str(value)
        .map(|id| id.get_version_num() == 4)
        .unwrap_or(false)
}

fn valid_text(value: &str, maximum: usize, allow_empty: bool) -> bool {
    value.chars().count() <= maximum
        && (allow_empty || !value.trim().is_empty())
        && !value.chars().any(|character| {
            character.is_control() && character != '\n' && character != '\r' && character != '\t'
        })
}

fn register_export_id(ids: &mut HashSet<String>, value: &str) -> Result<(), ExportProtocolError> {
    if !valid_uuid_v4(value)
        || value != value.to_ascii_lowercase()
        || !ids.insert(value.to_ascii_lowercase())
    {
        return Err(ExportProtocolError::new(
            "invalid_export_manifest",
            "The manifest contains an invalid or duplicate export UUID.",
        ));
    }
    Ok(())
}

fn validate_source_id(value: &str) -> Result<(), ExportProtocolError> {
    if !valid_text(value, MAX_SOURCE_ID_CHARS, false) {
        return Err(ExportProtocolError::new(
            "invalid_export_manifest",
            "A source identifier is empty, invalid or too long.",
        ));
    }
    Ok(())
}

fn register_source_id(ids: &mut HashSet<String>, value: &str) -> Result<(), ExportProtocolError> {
    validate_source_id(value)?;
    if !ids.insert(value.to_lowercase()) {
        return Err(ExportProtocolError::new(
            "invalid_export_manifest",
            "The manifest contains a duplicate source ID.",
        ));
    }
    Ok(())
}

fn validate_timestamp(value: &Option<String>) -> Result<(), ExportProtocolError> {
    if let Some(timestamp) = value {
        let parsed = OffsetDateTime::parse(timestamp, &Rfc3339).map_err(|_| {
            ExportProtocolError::new(
                "invalid_export_manifest",
                "A notebook, section or page timestamp is not valid RFC 3339 text.",
            )
        })?;
        if timestamp.len() > 40 || !timestamp.ends_with('Z') || parsed.offset().whole_seconds() != 0
        {
            return Err(ExportProtocolError::new(
                "invalid_export_manifest",
                "A notebook, section or page timestamp must be normalised UTC text.",
            ));
        }
    }
    Ok(())
}

fn valid_sha256(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn valid_mime_type(value: &str) -> bool {
    if value.len() > 127 || value.is_empty() {
        return false;
    }
    let Some((kind, subtype)) = value.split_once('/') else {
        return false;
    };
    !kind.is_empty()
        && !subtype.is_empty()
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b".+-/".contains(&byte))
}

fn valid_link(value: &str) -> bool {
    value.len() <= 2_048
        && (value.starts_with("https://")
            || value.starts_with("http://")
            || value.starts_with("mailto:"))
}

pub fn validate_export_manifest(manifest: &ExportManifest) -> Result<(), ExportProtocolError> {
    if manifest.schema_version != 1
        || manifest.format_profile.id != "microsoft-onenote-desktop"
        || manifest.format_profile.ms_onestore_revision != "13.3"
        || manifest.format_profile.ms_one_revision != "3.4"
        || !valid_text(&manifest.notebook.title, MAX_TITLE_CHARS, false)
        || manifest.section_groups.len() > MAX_GROUPS
        || manifest.sections.is_empty()
        || manifest.sections.len() > MAX_SECTIONS
        || manifest.attachments.len() > MAX_ATTACHMENTS
        || manifest.warnings.len() > MAX_WARNINGS
    {
        return Err(ExportProtocolError::new(
            "invalid_export_manifest",
            "The OneNote export manifest has an unsupported profile or invalid collection limits.",
        ));
    }

    let mut source_ids = HashSet::new();
    register_source_id(&mut source_ids, &manifest.notebook.source_id)?;
    validate_timestamp(&manifest.notebook.created_at)?;
    validate_timestamp(&manifest.notebook.updated_at)?;

    let mut export_ids = HashSet::new();
    register_export_id(&mut export_ids, &manifest.notebook.export_id)?;

    let mut group_ids = HashSet::new();
    let mut group_parents = HashMap::new();
    for group in &manifest.section_groups {
        register_export_id(&mut export_ids, &group.export_id)?;
        if !valid_text(&group.title, MAX_TITLE_CHARS, false) {
            return Err(ExportProtocolError::new(
                "invalid_export_manifest",
                "A section-group title is invalid or exceeds its limit.",
            ));
        }
        if let Some(source_id) = group.source_id.as_deref() {
            register_source_id(&mut source_ids, source_id)?;
        }
        group_ids.insert(group.export_id.clone());
        group_parents.insert(group.export_id.clone(), group.parent_export_id.clone());
    }

    for group in &manifest.section_groups {
        let mut current = group.parent_export_id.clone();
        let mut seen = HashSet::new();
        let mut depth = 1_usize;
        while let Some(parent_id) = current {
            if !group_ids.contains(&parent_id)
                || !seen.insert(parent_id.clone())
                || depth >= MAX_GROUP_DEPTH
            {
                return Err(ExportProtocolError::new(
                    "invalid_export_manifest",
                    "The section-group parent graph is missing, cyclic or too deep.",
                ));
            }
            current = group_parents.get(&parent_id).cloned().flatten();
            depth += 1;
        }
    }

    let mut page_count = 0_usize;
    let mut block_count = 0_usize;
    let mut total_text_bytes = 0_usize;
    let mut page_levels: HashMap<String, (String, u8, Option<String>, String)> = HashMap::new();
    let mut page_sources = HashSet::new();

    for section in &manifest.sections {
        register_source_id(&mut source_ids, &section.source_id)?;
        register_export_id(&mut export_ids, &section.export_id)?;
        if !valid_text(&section.title, MAX_TITLE_CHARS, false) || section.pages.is_empty() {
            return Err(ExportProtocolError::new(
                "invalid_export_manifest",
                "A section title or page collection is invalid.",
            ));
        }
        validate_timestamp(&section.created_at)?;
        validate_timestamp(&section.updated_at)?;
        if let Some(group_id) = section.group_id.as_deref()
            && !group_ids.contains(group_id)
        {
            return Err(ExportProtocolError::new(
                "invalid_export_manifest",
                "A section refers to a missing section group.",
            ));
        }

        for page in &section.pages {
            page_count += 1;
            if page_count > MAX_PAGES {
                return Err(ExportProtocolError::new(
                    "content_limit_exceeded",
                    "The notebook exceeds the 20,000 page export limit.",
                ));
            }
            register_source_id(&mut source_ids, &page.source_id)?;
            register_export_id(&mut export_ids, &page.export_id)?;
            if !valid_text(&page.title, MAX_TITLE_CHARS, false)
                || !(1..=3).contains(&page.page_level)
                || page.blocks.len() > MAX_BLOCKS
                || page.attachment_ids.len() > MAX_ATTACHMENTS_PER_PAGE
                || !page_sources.insert(page.source_id.clone())
            {
                return Err(ExportProtocolError::new(
                    "invalid_export_manifest",
                    "A page title, depth, identity or content collection is invalid.",
                ));
            }
            validate_timestamp(&page.created_at)?;
            validate_timestamp(&page.updated_at)?;

            if page.page_level == 1 && page.parent_export_id.is_some()
                || page.page_level > 1 && page.parent_export_id.is_none()
            {
                return Err(ExportProtocolError::new(
                    "invalid_page_hierarchy",
                    "A page parent reference does not match its declared OneNote page level.",
                ));
            }

            page_levels.insert(
                page.export_id.clone(),
                (
                    section.export_id.clone(),
                    page.page_level,
                    page.parent_export_id.clone(),
                    page.source_id.clone(),
                ),
            );

            for block in &page.blocks {
                block_count += 1;
                total_text_bytes = total_text_bytes.saturating_add(block.text.len());
                let utf16_length = block.text.encode_utf16().count();
                if block.kind != "paragraph"
                    || block.text.len() > MAX_PAGE_TEXT_BYTES
                    || !valid_text(&block.text, MAX_PAGE_TEXT_BYTES, true)
                    || !["left", "center", "right", "justify"].contains(&block.alignment.as_str())
                    || block.runs.len() > MAX_RUNS_PER_PARAGRAPH
                {
                    return Err(ExportProtocolError::new(
                        "invalid_export_manifest",
                        "A page block is unsupported or exceeds its text/run limits.",
                    ));
                }
                let mut previous_end = 0_usize;
                for run in &block.runs {
                    if run.start >= run.end
                        || run.end > utf16_length
                        || run.start < previous_end
                        || run.link.as_deref().is_some_and(|link| !valid_link(link))
                    {
                        return Err(ExportProtocolError::new(
                            "invalid_export_manifest",
                            "A rich-text run has invalid offsets or an unsafe link.",
                        ));
                    }
                    previous_end = run.end;
                }
            }
        }
    }

    if block_count > MAX_BLOCKS || total_text_bytes > MAX_TOTAL_TEXT_BYTES {
        return Err(ExportProtocolError::new(
            "content_limit_exceeded",
            "The notebook text or content-block count exceeds its export limit.",
        ));
    }

    for (child_section, page_level, parent_id, _) in page_levels.values() {
        if let Some(parent_id) = parent_id {
            let Some((parent_section, parent_level, _, _)) = page_levels.get(parent_id) else {
                return Err(ExportProtocolError::new(
                    "invalid_page_hierarchy",
                    "A page refers to a missing or cross-section parent.",
                ));
            };
            if child_section != parent_section || *parent_level + 1 != *page_level {
                return Err(ExportProtocolError::new(
                    "invalid_page_hierarchy",
                    "A page parent is in another section or has an inconsistent depth.",
                ));
            }
        }
    }

    let mut attachment_ids = HashSet::new();
    let mut attachment_sources = HashSet::new();
    let mut total_attachment_bytes = 0_u64;
    let mut attachment_page_map = HashMap::new();

    for attachment in &manifest.attachments {
        register_export_id(&mut export_ids, &attachment.export_id)?;
        register_source_id(&mut source_ids, &attachment.source_id)?;
        if !valid_uuid_v4(&attachment.source_id)
            || attachment.source_id != attachment.source_id.to_ascii_lowercase()
            || !attachment_sources.insert(attachment.source_id.clone())
            || !attachment_ids.insert(attachment.export_id.clone())
            || !valid_text(&attachment.file_name, 255, false)
            || attachment.file_name.contains('/')
            || attachment.file_name.contains('\\')
            || attachment.file_name == "."
            || attachment.file_name == ".."
            || !valid_mime_type(&attachment.mime_type)
            || attachment.size_bytes > MAX_ATTACHMENT_BYTES
            || !valid_sha256(&attachment.sha256)
        {
            return Err(ExportProtocolError::new(
                "invalid_attachment_metadata",
                "An attachment identity, filename, MIME type, size or checksum is invalid.",
            ));
        }
        total_attachment_bytes = total_attachment_bytes.saturating_add(attachment.size_bytes);
        if total_attachment_bytes > MAX_TOTAL_ATTACHMENT_BYTES {
            return Err(ExportProtocolError::new(
                "content_limit_exceeded",
                "The notebook attachments exceed the 20 MiB total export limit.",
            ));
        }
        let expected_prefix = format!("assets/{}.", attachment.export_id);
        if !attachment.relative_path.starts_with(&expected_prefix) {
            return Err(ExportProtocolError::new(
                "invalid_attachment_path",
                "An attachment path is not a generated asset path.",
            ));
        }
        let extension = attachment
            .relative_path
            .strip_prefix(&expected_prefix)
            .unwrap_or_default();
        if extension.is_empty()
            || extension.len() > 10
            || !extension.bytes().all(|byte| byte.is_ascii_alphanumeric())
        {
            return Err(ExportProtocolError::new(
                "invalid_attachment_path",
                "An attachment path has an invalid generated extension.",
            ));
        }
        if !page_sources.contains(&attachment.page_source_id) {
            return Err(ExportProtocolError::new(
                "invalid_attachment_reference",
                "An attachment refers to a missing source page.",
            ));
        }
        attachment_page_map.insert(
            attachment.export_id.clone(),
            attachment.page_source_id.clone(),
        );
    }

    let mut used_attachments = HashSet::new();
    for section in &manifest.sections {
        for page in &section.pages {
            let mut references = HashSet::new();
            for attachment_id in &page.attachment_ids {
                if !references.insert(attachment_id)
                    || attachment_page_map.get(attachment_id) != Some(&page.source_id)
                    || !used_attachments.insert(attachment_id.clone())
                {
                    return Err(ExportProtocolError::new(
                        "invalid_attachment_reference",
                        "A page attachment reference is missing, duplicated or assigned to another page.",
                    ));
                }
            }
        }
    }
    if used_attachments.len() != manifest.attachments.len() {
        return Err(ExportProtocolError::new(
            "invalid_attachment_reference",
            "The export manifest contains an attachment that is not referenced by a page.",
        ));
    }

    for warning in &manifest.warnings {
        if !["notebook", "section", "page"].contains(&warning.scope.as_str())
            || !valid_text(&warning.code, 128, false)
            || !valid_text(&warning.message, 2_000, false)
            || warning
                .page_id
                .as_deref()
                .is_some_and(|value| value.len() > MAX_SOURCE_ID_CHARS)
            || warning
                .page_title
                .as_deref()
                .is_some_and(|value| value.len() > MAX_TITLE_CHARS)
            || warning
                .section_id
                .as_deref()
                .is_some_and(|value| value.len() > MAX_SOURCE_ID_CHARS)
        {
            return Err(ExportProtocolError::new(
                "invalid_export_manifest",
                "The OneNote export warning list contains an invalid record.",
            ));
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const VALID_REQUEST: &[u8] = br#"{"protocolVersion":2,"operation":"validate-export-manifest","manifestPath":"__brightdesk_export/request.json"}"#;

    const VALID_MANIFEST: &[u8] =
        include_bytes!("../../tests/fixtures/onenote-export-manifest-v1.json");

    #[test]
    fn accepts_the_version_two_manifest_validation_envelope() {
        let request =
            parse_export_request_bytes(VALID_REQUEST).expect("valid v2 request should parse");

        assert_eq!(request.protocol_version, EXPORT_PROTOCOL_VERSION);
        assert_eq!(request.operation, ExportOperation::ValidateManifest);
        assert_eq!(request.manifest_path, EXPORT_MANIFEST_RELATIVE_PATH);
    }

    #[test]
    fn rejects_protocol_v1_without_reinterpreting_it_as_an_export_request() {
        let bytes = br#"{"protocolVersion":1,"operation":"validate-export-manifest","manifestPath":"__brightdesk_export/request.json"}"#;

        assert_eq!(
            parse_export_request_bytes(bytes).unwrap_err().code,
            "unsupported_export_protocol"
        );
    }

    #[test]
    fn accepts_the_version_two_notebook_export_envelope() {
        let bytes = br#"{ "protocolVersion": 2, "operation": "export-notebook", "manifestPath": "__brightdesk_export/request.json" }"#;
        let request =
            parse_export_request_bytes(bytes).expect("valid v2 export request should parse");
        assert_eq!(request.operation, ExportOperation::ExportNotebook);
        assert_eq!(request.manifest_path, EXPORT_MANIFEST_RELATIVE_PATH);
    }

    #[test]
    fn rejects_unknown_operations() {
        let bytes = br#"{"protocolVersion":2,"operation":"write-arbitrary-file","manifestPath":"__brightdesk_export/request.json"}"#;

        assert_eq!(
            parse_export_request_bytes(bytes).unwrap_err().code,
            "unsupported_export_operation"
        );
    }

    #[test]
    fn rejects_unknown_or_missing_fields() {
        let unknown = br#"{"protocolVersion":2,"operation":"validate-export-manifest","manifestPath":"__brightdesk_export/request.json","outputPath":"../../outside"}"#;
        let missing = br#"{"protocolVersion":2,"operation":"validate-export-manifest"}"#;

        for bytes in [unknown.as_slice(), missing.as_slice()] {
            assert_eq!(
                parse_export_request_bytes(bytes).unwrap_err().code,
                "invalid_export_request"
            );
        }
    }

    #[test]
    fn rejects_any_manifest_path_other_than_the_fixed_private_path() {
        for path in [
            "../request.json",
            "/tmp/request.json",
            "__brightdesk_export/../../outside.json",
            "__brightdesk_export/other.json",
        ] {
            let request = format!(
                r#"{{"protocolVersion":2,"operation":"export-notebook","manifestPath":"{path}"}}"#
            );

            assert_eq!(
                parse_export_request_bytes(request.as_bytes())
                    .unwrap_err()
                    .code,
                "invalid_export_manifest_path",
                "{path}"
            );
        }
    }

    #[test]
    fn rejects_empty_oversize_and_invalid_json_requests() {
        assert_eq!(
            parse_export_request_bytes(&[]).unwrap_err().code,
            "invalid_export_request"
        );
        let oversized = vec![b' '; MAX_EXPORT_REQUEST_BYTES + 1];
        assert_eq!(
            parse_export_request_bytes(&oversized).unwrap_err().code,
            "invalid_export_request"
        );
        assert_eq!(
            parse_export_request_bytes(b"{").unwrap_err().code,
            "invalid_export_request"
        );
    }

    #[test]
    fn parses_a_valid_typed_export_manifest() {
        let manifest = parse_export_manifest_bytes(VALID_MANIFEST)
            .expect("the typed notebook export manifest should parse");
        assert_eq!(manifest.notebook.title, "Research notebook");
        assert_eq!(manifest.sections[0].pages[0].page_level, 1);
    }

    #[test]
    fn rejects_unknown_manifest_fields() {
        let value: Value = serde_json::from_slice(VALID_MANIFEST).unwrap();
        let mut object = value.as_object().unwrap().clone();
        object.insert(
            "destinationPath".to_owned(),
            Value::String("../../outside".to_owned()),
        );
        let bytes = serde_json::to_vec(&Value::Object(object)).unwrap();

        assert_eq!(
            parse_export_manifest_bytes(&bytes).unwrap_err().code,
            "invalid_export_manifest"
        );
    }

    #[test]
    fn rejects_page_levels_above_one_note_limit() {
        let value: Value = serde_json::from_slice(VALID_MANIFEST).unwrap();
        let mut value = value;
        value["sections"][0]["pages"][0]["pageLevel"] = Value::from(4);
        let bytes = serde_json::to_vec(&value).unwrap();

        assert_eq!(
            parse_export_manifest_bytes(&bytes).unwrap_err().code,
            "invalid_export_manifest"
        );
    }

    #[test]
    fn rejects_parent_depth_mismatches() {
        let value: Value = serde_json::from_slice(VALID_MANIFEST).unwrap();
        let mut value = value;
        value["sections"][0]["pages"][0]["pageLevel"] = Value::from(2);
        value["sections"][0]["pages"][0]["parentExportId"] =
            Value::String("10000000-0000-4000-8000-000000000099".to_owned());
        let bytes = serde_json::to_vec(&value).unwrap();

        assert_eq!(
            parse_export_manifest_bytes(&bytes).unwrap_err().code,
            "invalid_page_hierarchy"
        );
    }

    #[test]
    fn rejects_unsafe_attachment_relative_paths() {
        let value: Value = serde_json::from_slice(VALID_MANIFEST).unwrap();
        let mut value = value;
        let attachment = serde_json::json!({
            "exportId":"10000000-0000-4000-8000-0000000000aa",
            "sourceId":"11111111-1111-4111-8111-111111111111",
            "pageSourceId":"brightdesk-page-root",
            "fileName":"image.png",
            "mimeType":"image/png",
            "sizeBytes":4,
            "sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "relativePath":"../../image.png"
        });
        value["attachments"] = serde_json::json!([attachment]);
        value["sections"][0]["pages"][0]["attachmentIds"] =
            serde_json::json!(["10000000-0000-4000-8000-0000000000aa"]);
        let bytes = serde_json::to_vec(&value).unwrap();

        assert_eq!(
            parse_export_manifest_bytes(&bytes).unwrap_err().code,
            "invalid_attachment_path"
        );
    }

    #[test]
    fn rejects_duplicate_source_ids_across_notebook_and_section() {
        let value: Value = serde_json::from_slice(VALID_MANIFEST).unwrap();
        let mut value = value;
        value["sections"][0]["sourceId"] = value["notebook"]["sourceId"].clone();
        let bytes = serde_json::to_vec(&value).unwrap();

        assert_eq!(
            parse_export_manifest_bytes(&bytes).unwrap_err().code,
            "invalid_export_manifest"
        );
    }

    #[test]
    fn rejects_non_utc_or_malformed_timestamps() {
        for timestamp in ["tomorrow", "2026-12-01T10:00:00+10:00"] {
            let value: Value = serde_json::from_slice(VALID_MANIFEST).unwrap();
            let mut value = value;
            value["notebook"]["createdAt"] = Value::String(timestamp.to_owned());
            let bytes = serde_json::to_vec(&value).unwrap();

            assert_eq!(
                parse_export_manifest_bytes(&bytes).unwrap_err().code,
                "invalid_export_manifest",
                "{timestamp}"
            );
        }
    }

    #[test]
    fn rejects_missing_or_cross_page_attachment_references() {
        let value: Value = serde_json::from_slice(VALID_MANIFEST).unwrap();
        let mut value = value;
        value["sections"][0]["pages"][0]["attachmentIds"] =
            serde_json::json!(["10000000-0000-4000-8000-000000000099"]);
        let bytes = serde_json::to_vec(&value).unwrap();

        assert_eq!(
            parse_export_manifest_bytes(&bytes).unwrap_err().code,
            "invalid_attachment_reference"
        );
    }
}
