//! Brightdesk adapter from the strict export manifest to local OneNote notebook files.
//!
//! The revision-store and MS-ONE object mapping are vendored from Ideademic/NoteCraft
//! (MIT OR Apache-2.0, pinned in vendor-notecraft/third-party/ideademic-notecraft/SOURCE.md). This adapter
//! owns Brightdesk's mapping, staging, integrity and acceptance boundaries.

use std::collections::{HashMap, HashSet};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;

use chrono::{DateTime, Utc};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use notecraft_doc::page::{ImageElement as DocImageElement, ImageFormat, PageBackground};
use notecraft_doc::{
    Align, Color, ElementKind, Guid, Notebook, Outline, Page, PageElement, Paragraph, Point, Run,
    Section, SectionEntry, SectionGroup, Size, SourceInfo,
};
use notecraft_one::{NotebookFile, notebook_files, notebook_from_files};

use crate::export_protocol::{
    ExportAttachment, ExportBlock, ExportManifest, ExportPage, ExportSection, ExportSectionGroup,
};

const EXPORT_ROOT: &str = "__brightdesk_export";
const OUTPUT_DIRECTORY: &str = "output";
const MAX_OUTPUT_FILES: usize = 2_000;
const MAX_OUTPUT_FILE_BYTES: u64 = 32 * 1024 * 1024;
const MAX_TOTAL_OUTPUT_BYTES: u64 = 64 * 1024 * 1024;
const MAX_SECTIONS: usize = 500;
const MAX_GROUP_DEPTH: usize = 16;

#[derive(Clone, Copy, Debug)]
pub struct OneNoteWriterError {
    pub code: &'static str,
    pub message: &'static str,
}

impl OneNoteWriterError {
    const fn new(code: &'static str, message: &'static str) -> Self {
        Self { code, message }
    }
}

#[derive(Debug)]
struct OutputFile {
    relative_path: String,
    size_bytes: u64,
    sha256: String,
}

fn guid(value: &str) -> Result<Guid, OneNoteWriterError> {
    Guid::parse(value).ok_or_else(|| {
        OneNoteWriterError::new(
            "invalid_export_id",
            "A generated OneNote export identity is not a valid GUID.",
        )
    })
}

fn timestamp(value: &Option<String>, fallback: DateTime<Utc>) -> DateTime<Utc> {
    value
        .as_deref()
        .and_then(|text| DateTime::parse_from_rfc3339(text).ok())
        .map(|value| value.with_timezone(&Utc))
        .unwrap_or(fallback)
}

fn byte_offset_at_utf16(text: &str, target: usize) -> Option<usize> {
    if target == 0 {
        return Some(0);
    }
    let mut units = 0usize;
    for (byte_offset, character) in text.char_indices() {
        units = units.checked_add(character.len_utf16())?;
        if units == target {
            return Some(byte_offset + character.len_utf8());
        }
        if units > target {
            return None;
        }
    }
    (units == target).then_some(text.len())
}

fn text_range_utf16(text: &str, start: usize, end: usize) -> Result<&str, OneNoteWriterError> {
    let start_byte = byte_offset_at_utf16(text, start).ok_or_else(|| {
        OneNoteWriterError::new(
            "invalid_export_manifest",
            "A rich-text run starts inside a UTF-16 surrogate pair.",
        )
    })?;
    let end_byte = byte_offset_at_utf16(text, end).ok_or_else(|| {
        OneNoteWriterError::new(
            "invalid_export_manifest",
            "A rich-text run ends inside a UTF-16 surrogate pair.",
        )
    })?;
    text.get(start_byte..end_byte).ok_or_else(|| {
        OneNoteWriterError::new(
            "invalid_export_manifest",
            "A rich-text run is outside its paragraph text.",
        )
    })
}

fn map_alignment(value: &str) -> Align {
    match value {
        "center" => Align::Center,
        "right" => Align::Right,
        "justify" => Align::Justify,
        _ => Align::Left,
    }
}

fn paragraph_runs(block: &ExportBlock) -> Result<Vec<Run>, OneNoteWriterError> {
    if block.runs.is_empty() {
        return Ok(vec![Run::plain(&block.text)]);
    }

    let total = block.text.encode_utf16().count();
    let mut boundaries = vec![0usize, total];
    for run in &block.runs {
        boundaries.push(run.start);
        boundaries.push(run.end);
    }
    boundaries.sort_unstable();
    boundaries.dedup();

    let mut output = Vec::with_capacity(boundaries.len().saturating_sub(1));
    for pair in boundaries.windows(2) {
        let (start, end) = (pair[0], pair[1]);
        if end <= start {
            continue;
        }
        let text = text_range_utf16(&block.text, start, end)?;
        let style = block
            .runs
            .iter()
            .find(|run| run.start <= start && run.end >= end);

        let mut mapped = Run::plain(text);
        if let Some(run) = style {
            mapped.bold = run.bold;
            mapped.italic = run.italic;
            mapped.underline = run.underline;
            mapped.strike = run.strikethrough;
            mapped.link = run.link.clone();
        }
        output.push(mapped);
    }

    if output.is_empty() {
        output.push(Run::plain(&block.text));
    }
    Ok(output)
}

fn map_paragraph(block: &ExportBlock) -> Result<Paragraph, OneNoteWriterError> {
    if block.kind != "paragraph" {
        return Err(OneNoteWriterError::new(
            "unsupported_export_block",
            "The OneNote writer received an unsupported content block.",
        ));
    }
    Ok(Paragraph {
        runs: paragraph_runs(block)?,
        align: map_alignment(&block.alignment),
        ..Paragraph::default()
    }
    .sanitized())
}

fn ordered_pages(section: &ExportSection) -> Result<Vec<&ExportPage>, OneNoteWriterError> {
    let mut children: HashMap<Option<String>, Vec<&ExportPage>> = HashMap::new();
    for page in &section.pages {
        children
            .entry(page.parent_export_id.clone())
            .or_default()
            .push(page);
    }
    for siblings in children.values_mut() {
        siblings.sort_by_key(|page| page.order);
    }

    fn visit<'a>(
        parent: Option<String>,
        children: &HashMap<Option<String>, Vec<&'a ExportPage>>,
        output: &mut Vec<&'a ExportPage>,
        visited: &mut HashSet<String>,
    ) -> Result<(), OneNoteWriterError> {
        let Some(siblings) = children.get(&parent) else {
            return Ok(());
        };
        for page in siblings {
            if !visited.insert(page.export_id.clone()) {
                return Err(OneNoteWriterError::new(
                    "invalid_page_hierarchy",
                    "The Brightdesk page tree contains a repeated page or cycle.",
                ));
            }
            output.push(page);
            visit(Some(page.export_id.clone()), children, output, visited)?;
        }
        Ok(())
    }

    let mut output = Vec::with_capacity(section.pages.len());
    let mut visited = HashSet::new();
    visit(None, &children, &mut output, &mut visited)?;
    if output.len() != section.pages.len() {
        return Err(OneNoteWriterError::new(
            "invalid_page_hierarchy",
            "The Brightdesk page tree contains a page that cannot be placed under its parent.",
        ));
    }
    Ok(output)
}

fn attachment_bytes(
    staging_root: &Path,
    attachment: &ExportAttachment,
) -> Result<Vec<u8>, OneNoteWriterError> {
    let components: Vec<_> = Path::new(&attachment.relative_path).components().collect();
    if components.len() != 2
        || !matches!(components.first(), Some(Component::Normal(name)) if *name == "assets")
        || !matches!(components.get(1), Some(Component::Normal(_)))
        || attachment.relative_path.contains('\\')
    {
        return Err(OneNoteWriterError::new(
            "invalid_attachment_path",
            "An OneNote attachment does not use the fixed staged asset path.",
        ));
    }

    let root = staging_root.join(EXPORT_ROOT).join("assets");
    let root_metadata = fs::symlink_metadata(&root).map_err(|_| {
        OneNoteWriterError::new(
            "attachment_read_error",
            "The private OneNote attachment directory is missing.",
        )
    })?;
    if !root_metadata.is_dir() || root_metadata.file_type().is_symlink() {
        return Err(OneNoteWriterError::new(
            "invalid_attachment_path",
            "The private OneNote attachment directory is not a regular directory.",
        ));
    }

    let path = staging_root
        .join(EXPORT_ROOT)
        .join(&attachment.relative_path);
    let metadata = fs::symlink_metadata(&path).map_err(|_| {
        OneNoteWriterError::new(
            "attachment_read_error",
            "A staged OneNote attachment is missing.",
        )
    })?;
    if !metadata.is_file()
        || metadata.file_type().is_symlink()
        || metadata.len() != attachment.size_bytes
        || metadata.len() > 10 * 1024 * 1024
    {
        return Err(OneNoteWriterError::new(
            "attachment_size_mismatch",
            "A staged OneNote attachment has an invalid file type or size.",
        ));
    }

    let bytes = fs::read(&path).map_err(|_| {
        OneNoteWriterError::new(
            "attachment_read_error",
            "A staged OneNote attachment could not be read.",
        )
    })?;
    let digest = format!("{:x}", Sha256::digest(&bytes));
    if digest != attachment.sha256 {
        return Err(OneNoteWriterError::new(
            "attachment_hash_mismatch",
            "A staged OneNote attachment failed its SHA-256 integrity check.",
        ));
    }
    Ok(bytes)
}

fn build_section(
    source: &ExportSection,
    attachments_by_page: &HashMap<&str, Vec<&ExportAttachment>>,
    staging_root: &Path,
    fallback_time: DateTime<Utc>,
    warnings: &mut Vec<Value>,
) -> Result<Section, OneNoteWriterError> {
    let mut pages = Vec::with_capacity(source.pages.len());
    for page in ordered_pages(source)? {
        let mut paragraphs = Vec::with_capacity(page.blocks.len());
        for block in &page.blocks {
            if block
                .runs
                .iter()
                .any(|run| run.superscript || run.subscript)
            {
                warnings.push(json!({
                    "scope": "page",
                    "pageId": page.source_id,
                    "pageTitle": page.title,
                    "code": "script_formatting_not_supported",
                    "message": "Superscript or subscript formatting was reduced to plain baseline text by the current OneNote writer model."
                }));
            }
            paragraphs.push(map_paragraph(block)?);
        }

        let mut elements = Vec::new();
        if !paragraphs.is_empty() {
            let outline = Outline::with_paragraphs(Point::new(36.0, 48.0), paragraphs);
            elements.push(PageElement::new(ElementKind::Outline(outline)));
        }

        if let Some(page_attachments) = attachments_by_page.get(page.source_id.as_str()) {
            let mut next_y = 96.0_f32 + (page.blocks.len() as f32 * 22.0);
            for attachment in page_attachments {
                let bytes = attachment_bytes(staging_root, attachment)?;
                let image_format = ImageFormat::sniff(&bytes);
                let position = Point::new(36.0, next_y);
                let element = match image_format {
                    ImageFormat::Png | ImageFormat::Jpeg | ImageFormat::Gif | ImageFormat::Bmp => {
                        warnings.push(json!({
                            "scope": "page",
                            "pageId": page.source_id,
                            "pageTitle": page.title,
                            "code": "image_layout_approximated",
                            "message": "An attached image was exported as a OneNote picture using a default display size and position; Brightdesk does not currently store enough layout metadata to reproduce its original placement."
                        }));
                        PageElement::new(ElementKind::Image(DocImageElement {
                            pos: position,
                            size: Size::new(180.0, 120.0),
                            data: Arc::new(bytes),
                            format: image_format,
                            alt: attachment.file_name.clone(),
                            transform: Default::default(),
                        }))
                    }
                    ImageFormat::Other => {
                        if attachment.mime_type.starts_with("image/") {
                            warnings.push(json!({
                                "scope": "page",
                                "pageId": page.source_id,
                                "pageTitle": page.title,
                                "code": "image_exported_as_file",
                                "message": "This image format is not recognised by the current OneNote writer model; the original bytes were preserved as a file attachment."
                            }));
                        }
                        PageElement::new(ElementKind::EmbeddedFile {
                            name: attachment.file_name.clone(),
                            bytes: Arc::new(bytes),
                            pos: position,
                        })
                    }
                };
                elements.push(element);
                next_y += 48.0;
            }
        }

        let created = timestamp(&page.created_at, fallback_time);
        let modified = timestamp(&page.updated_at, fallback_time);
        pages.push(Page {
            id: guid(&page.export_id)?,
            title: page.title.clone(),
            created,
            modified,
            level: page.page_level.saturating_sub(1),
            background: PageBackground::default(),
            elements,
            ink: Vec::new(),
            versions: Vec::new(),
            hide_title: false,
        });
    }

    Ok(Section {
        id: guid(&source.export_id)?,
        name: source.title.clone(),
        color: Color::WHITE,
        pages,
        source: SourceInfo::default(),
        default_template: None,
    })
}

fn count_sections(entries: &[SectionEntry]) -> usize {
    entries
        .iter()
        .map(|entry| match entry {
            SectionEntry::Section(_) => 1,
            SectionEntry::Group(group) => count_sections(&group.entries),
        })
        .sum()
}

fn count_groups(entries: &[SectionEntry]) -> usize {
    entries
        .iter()
        .map(|entry| match entry {
            SectionEntry::Section(_) => 0,
            SectionEntry::Group(group) => 1 + count_groups(&group.entries),
        })
        .sum()
}

fn count_pages(entries: &[SectionEntry]) -> usize {
    entries
        .iter()
        .map(|entry| match entry {
            SectionEntry::Section(section) => section.pages.len(),
            SectionEntry::Group(group) => count_pages(&group.entries),
        })
        .sum()
}

fn collect_sections<'a>(entries: &'a [SectionEntry], output: &mut Vec<&'a Section>) {
    for entry in entries {
        match entry {
            SectionEntry::Section(section) => output.push(section),
            SectionEntry::Group(group) => collect_sections(&group.entries, output),
        }
    }
}

fn verify_entry_tree(
    expected: &[SectionEntry],
    actual: &[SectionEntry],
) -> Result<(), OneNoteWriterError> {
    if expected.len() != actual.len() {
        return Err(OneNoteWriterError::new(
            "writer_self_read_mismatch",
            "The generated OneNote notebook did not preserve its section-group tree length.",
        ));
    }

    for (expected_entry, actual_entry) in expected.iter().zip(actual) {
        match (expected_entry, actual_entry) {
            (SectionEntry::Section(expected_section), SectionEntry::Section(actual_section)) => {
                if expected_section.id != actual_section.id
                    || expected_section.name != actual_section.name
                {
                    return Err(OneNoteWriterError::new(
                        "writer_self_read_mismatch",
                        "The generated OneNote notebook did not preserve a section's identity, name or tab position.",
                    ));
                }
            }
            (SectionEntry::Group(expected_group), SectionEntry::Group(actual_group)) => {
                if expected_group.id != actual_group.id || expected_group.name != actual_group.name
                {
                    return Err(OneNoteWriterError::new(
                        "writer_self_read_mismatch",
                        "The generated OneNote notebook did not preserve a section group's identity, name or tab position.",
                    ));
                }
                verify_entry_tree(&expected_group.entries, &actual_group.entries)?;
            }
            _ => {
                return Err(OneNoteWriterError::new(
                    "writer_self_read_mismatch",
                    "The generated OneNote notebook changed a section into a group or a group into a section.",
                ));
            }
        }
    }
    Ok(())
}

fn page_element_content_matches(expected: &PageElement, actual: &PageElement) -> bool {
    match (&expected.kind, &actual.kind) {
        (ElementKind::Outline(left), ElementKind::Outline(right)) => left.blocks == right.blocks,
        (ElementKind::Image(left), ElementKind::Image(right)) => {
            left.data.as_ref() == right.data.as_ref()
                && left.format == right.format
                && left.alt == right.alt
        }
        (
            ElementKind::EmbeddedFile {
                name: left_name,
                bytes: left_bytes,
                ..
            },
            ElementKind::EmbeddedFile {
                name: right_name,
                bytes: right_bytes,
                ..
            },
        ) => left_name == right_name && left_bytes.as_ref() == right_bytes.as_ref(),
        _ => expected.kind == actual.kind,
    }
}

fn page_element_content_matches_all(expected: &[PageElement], actual: &[PageElement]) -> bool {
    expected.len() == actual.len()
        && expected
            .iter()
            .zip(actual)
            .all(|(left, right)| page_element_content_matches(left, right))
}

fn verify_internal_round_trip(
    expected: &Notebook,
    files: &[NotebookFile],
    notebook_title: &str,
) -> Result<(usize, usize), OneNoteWriterError> {
    let (parsed, skipped) = notebook_from_files(files, notebook_title).map_err(|_| {
        OneNoteWriterError::new(
            "writer_self_read_failed",
            "The generated OneNote files could not be read back by the vendored validation parser.",
        )
    })?;
    if skipped != 0 {
        return Err(OneNoteWriterError::new(
            "writer_self_read_incomplete",
            "The generated OneNote notebook contained a section that failed internal read-back validation.",
        ));
    }
    if expected.id != parsed.id || expected.name != parsed.name {
        return Err(OneNoteWriterError::new(
            "writer_self_read_mismatch",
            "The generated OneNote notebook did not preserve its notebook identity or name during internal read-back.",
        ));
    }
    verify_entry_tree(&expected.sections, &parsed.sections)?;
    let mut expected_sections = Vec::new();
    let mut parsed_sections = Vec::new();
    collect_sections(&expected.sections, &mut expected_sections);
    collect_sections(&parsed.sections, &mut parsed_sections);
    if expected_sections.len() != parsed_sections.len() {
        return Err(OneNoteWriterError::new(
            "writer_self_read_mismatch",
            "The generated OneNote notebook did not preserve its section count during internal read-back.",
        ));
    }
    let mut expected_pages = 0;
    let mut parsed_pages = 0;
    for (expected_section, parsed_section) in expected_sections.iter().zip(&parsed_sections) {
        if expected_section.pages.len() != parsed_section.pages.len() {
            return Err(OneNoteWriterError::new(
                "writer_self_read_mismatch",
                "The generated OneNote section did not preserve its page count during internal read-back.",
            ));
        }
        for (expected_page, parsed_page) in expected_section.pages.iter().zip(&parsed_section.pages)
        {
            if expected_page.id != parsed_page.id
                || expected_page.title != parsed_page.title
                || expected_page.level != parsed_page.level
                || expected_page.plain_text() != parsed_page.plain_text()
                || !page_element_content_matches_all(&expected_page.elements, &parsed_page.elements)
            {
                return Err(OneNoteWriterError::new(
                    "writer_self_read_mismatch",
                    "The generated OneNote section did not preserve page titles, hierarchy or text during internal read-back.",
                ));
            }
        }
        expected_pages += expected_section.pages.len();
        parsed_pages += parsed_section.pages.len();
    }
    if expected_pages != parsed_pages
        || count_sections(&expected.sections) != expected_sections.len()
        || count_groups(&expected.sections) != count_groups(&parsed.sections)
        || count_pages(&expected.sections) != expected_pages
    {
        return Err(OneNoteWriterError::new(
            "writer_self_read_mismatch",
            "The generated OneNote notebook failed its internal page and section consistency check.",
        ));
    }
    Ok((expected_sections.len(), expected_pages))
}

fn output_component_is_safe(component: &str) -> bool {
    if component.is_empty()
        || component == "."
        || component == ".."
        || component.ends_with('.')
        || component.ends_with(' ')
        || component.chars().any(|value| {
            value.is_control()
                || matches!(value, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
        })
    {
        return false;
    }
    let stem = component
        .split('.')
        .next()
        .unwrap_or_default()
        .trim_end_matches([' ', '.']);
    !matches!(
        stem.to_ascii_uppercase().as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    )
}

fn validate_generated_path(value: &str) -> Result<Vec<String>, OneNoteWriterError> {
    if value.is_empty() || value.starts_with('/') || value.contains('\\') {
        return Err(OneNoteWriterError::new(
            "invalid_output_path",
            "The OneNote writer produced an unsafe relative file path.",
        ));
    }
    let mut components = Vec::new();
    for component in value.split('/') {
        if !output_component_is_safe(component) {
            return Err(OneNoteWriterError::new(
                "invalid_output_path",
                "The OneNote writer produced an unsafe or non-portable file name.",
            ));
        }
        components.push(component.to_owned());
    }
    Ok(components)
}

fn ensure_output_directory(root: &Path) -> Result<PathBuf, OneNoteWriterError> {
    let output = root.join(EXPORT_ROOT).join(OUTPUT_DIRECTORY);
    let metadata = fs::symlink_metadata(&output).map_err(|_| {
        OneNoteWriterError::new(
            "output_directory_missing",
            "The private OneNote output directory is missing.",
        )
    })?;
    if !metadata.is_dir() || metadata.file_type().is_symlink() {
        return Err(OneNoteWriterError::new(
            "invalid_output_directory",
            "The private OneNote output directory is not a regular directory.",
        ));
    }
    let canonical_root = root.canonicalize().map_err(|_| {
        OneNoteWriterError::new(
            "invalid_staging_root",
            "The private OneNote staging root is unavailable.",
        )
    })?;
    let canonical_output = output.canonicalize().map_err(|_| {
        OneNoteWriterError::new(
            "invalid_output_directory",
            "The private OneNote output directory is unavailable.",
        )
    })?;
    if !canonical_output.starts_with(&canonical_root) {
        return Err(OneNoteWriterError::new(
            "invalid_output_directory",
            "The private OneNote output directory resolves outside the staging root.",
        ));
    }
    Ok(canonical_output)
}

fn write_output_files(
    output_root: &Path,
    files: &[NotebookFile],
) -> Result<Vec<OutputFile>, OneNoteWriterError> {
    if files.is_empty() || files.len() > MAX_OUTPUT_FILES {
        return Err(OneNoteWriterError::new(
            "output_file_limit",
            "The OneNote writer produced an empty or over-limit notebook file collection.",
        ));
    }
    let mut seen = HashSet::new();
    let mut total_bytes = 0u64;
    let mut output = Vec::with_capacity(files.len());

    for file in files {
        let components = validate_generated_path(&file.path)?;
        let key = file.path.to_ascii_lowercase();
        if !seen.insert(key) {
            return Err(OneNoteWriterError::new(
                "duplicate_output_path",
                "The OneNote writer produced duplicate case-insensitive file names.",
            ));
        }
        let size = u64::try_from(file.bytes.len()).map_err(|_| {
            OneNoteWriterError::new(
                "output_file_limit",
                "A generated OneNote file exceeds the supported size limit.",
            )
        })?;
        if size == 0 || size > MAX_OUTPUT_FILE_BYTES {
            return Err(OneNoteWriterError::new(
                "output_file_limit",
                "A generated OneNote file is empty or exceeds the 32 MiB per-file limit.",
            ));
        }
        total_bytes = total_bytes.saturating_add(size);
        if total_bytes > MAX_TOTAL_OUTPUT_BYTES {
            return Err(OneNoteWriterError::new(
                "output_file_limit",
                "The generated OneNote notebook exceeds the 64 MiB total output limit.",
            ));
        }

        let mut destination = output_root.to_path_buf();
        for component in components.iter().take(components.len().saturating_sub(1)) {
            destination.push(component);
            match fs::create_dir(&destination) {
                Ok(()) => {}
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                    let metadata = fs::symlink_metadata(&destination).map_err(|_| {
                        OneNoteWriterError::new(
                            "output_write_error",
                            "The OneNote output directory could not be inspected.",
                        )
                    })?;
                    if !metadata.is_dir() || metadata.file_type().is_symlink() {
                        return Err(OneNoteWriterError::new(
                            "invalid_output_path",
                            "A generated OneNote section-group path is not a regular directory.",
                        ));
                    }
                }
                Err(_) => {
                    return Err(OneNoteWriterError::new(
                        "output_write_error",
                        "The OneNote helper could not create a section-group directory.",
                    ));
                }
            }
        }
        destination.push(components.last().ok_or_else(|| {
            OneNoteWriterError::new(
                "invalid_output_path",
                "A generated OneNote file path is empty.",
            )
        })?);

        let mut writer = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&destination)
            .map_err(|_| {
                OneNoteWriterError::new(
                    "output_write_error",
                    "The OneNote helper could not create a new output file without overwriting existing data.",
                )
            })?;
        writer.write_all(&file.bytes).map_err(|_| {
            OneNoteWriterError::new(
                "output_write_error",
                "The OneNote helper could not write a generated file.",
            )
        })?;
        writer.sync_all().map_err(|_| {
            OneNoteWriterError::new(
                "output_write_error",
                "The OneNote helper could not flush a generated file.",
            )
        })?;

        output.push(OutputFile {
            relative_path: file.path.clone(),
            size_bytes: size,
            sha256: format!("{:x}", Sha256::digest(&file.bytes)),
        });
    }
    Ok(output)
}

pub fn write_notebook(
    manifest: &ExportManifest,
    staging_root: &Path,
) -> Result<Value, OneNoteWriterError> {
    if manifest.sections.len() > MAX_SECTIONS {
        return Err(OneNoteWriterError::new(
            "content_limit_exceeded",
            "The OneNote notebook exceeds the 500 section export limit.",
        ));
    }
    let fallback_time = Utc::now();
    let mut warnings: Vec<Value> = manifest
        .warnings
        .iter()
        .map(|warning| {
            json!({
                "scope": warning.scope,
                "pageId": warning.page_id,
                "pageTitle": warning.page_title,
                "sectionId": warning.section_id,
                "code": warning.code,
                "message": warning.message
            })
        })
        .collect();

    let mut attachments_by_page: HashMap<&str, Vec<&ExportAttachment>> = HashMap::new();
    for attachment in &manifest.attachments {
        attachments_by_page
            .entry(attachment.page_source_id.as_str())
            .or_default()
            .push(attachment);
    }

    let mut sections = Vec::with_capacity(manifest.sections.len());
    for section in &manifest.sections {
        sections.push(build_section(
            section,
            &attachments_by_page,
            staging_root,
            fallback_time,
            &mut warnings,
        )?);
    }

    // Construct each group subtree once, placing sections and child groups in tab order.
    fn build_level(
        groups: &[ExportSectionGroup],
        source_sections: &[ExportSection],
        mapped_sections: &[Section],
        parent_id: Option<&str>,
        depth: usize,
    ) -> Result<Vec<(usize, String, SectionEntry)>, OneNoteWriterError> {
        if depth > MAX_GROUP_DEPTH {
            return Err(OneNoteWriterError::new(
                "section_group_depth_exceeded",
                "The OneNote writer supports no more than 16 nested section-group levels.",
            ));
        }
        let mut result = Vec::new();
        for group in groups
            .iter()
            .filter(|group| group.parent_export_id.as_deref() == parent_id)
        {
            let nested = build_level(
                groups,
                source_sections,
                mapped_sections,
                Some(group.export_id.as_str()),
                depth + 1,
            )?;
            let entries = nested.into_iter().map(|(_, _, entry)| entry).collect();
            result.push((
                group.order,
                group.export_id.clone(),
                SectionEntry::Group(SectionGroup {
                    id: guid(&group.export_id)?,
                    name: group.title.clone(),
                    entries,
                }),
            ));
        }
        for (source, mapped) in source_sections.iter().zip(mapped_sections) {
            if source.group_id.as_deref() == parent_id {
                result.push((
                    source.order,
                    source.export_id.clone(),
                    SectionEntry::Section(mapped.clone()),
                ));
            }
        }
        result.sort_by(|left, right| left.0.cmp(&right.0).then(left.1.cmp(&right.1)));
        Ok(result)
    }

    let top_level = build_level(
        &manifest.section_groups,
        &manifest.sections,
        &sections,
        None,
        0,
    )?;

    let model = Notebook {
        id: guid(&manifest.notebook.export_id)?,
        name: manifest.notebook.title.clone(),
        color: Color::WHITE,
        sections: top_level.into_iter().map(|(_, _, entry)| entry).collect(),
        recycle_bin: Default::default(),
        history_disabled: false,
    };

    if count_sections(&model.sections) != manifest.sections.len()
        || count_groups(&model.sections) != manifest.section_groups.len()
        || count_pages(&model.sections) > 20_000
    {
        return Err(OneNoteWriterError::new(
            "invalid_export_manifest",
            "The mapped OneNote notebook does not match the manifest's group, section or page counts.",
        ));
    }

    let files = notebook_files(&model).map_err(|_| {
        OneNoteWriterError::new(
            "one_writer_failed",
            "The OneNote section or notebook table-of-contents writer could not create the notebook.",
        )
    })?;

    // This is an internal parser round-trip only. It is not Microsoft OneNote acceptance.
    if manifest
        .sections
        .iter()
        .flat_map(|section| section.pages.iter())
        .any(|page| page.created_at.is_none() || page.updated_at.is_none())
    {
        warnings.push(json!({
            "scope":"notebook",
            "code":"missing_page_timestamps_generated",
            "message":"A source page had no creation or update timestamp; the export used the export time for the missing value."
        }));
    }
    let (section_count, page_count) =
        verify_internal_round_trip(&model, &files, &manifest.notebook.title)?;

    let output_root = ensure_output_directory(staging_root)?;
    let outputs = write_output_files(&output_root, &files)?;
    let warnings_truncated = warnings.len() > 5_000;
    if warnings_truncated {
        warnings.truncate(5_000);
    }

    Ok(json!({
        "kind":"notebook",
        "writer":"Brightdesk Notes",
        "writerVersion":env!("CARGO_PKG_VERSION"),
        "sectionCount":section_count,
        "pageCount":page_count,
        "internalReadBack":"passed",
        "microsoftOneNoteAcceptance":"not_verified",
        "files":outputs.iter().map(|file| json!({
            "relativePath":file.relative_path,
            "sizeBytes":file.size_bytes,
            "sha256":file.sha256
        })).collect::<Vec<_>>(),
        "warnings":warnings,
        "warningsTruncated":warnings_truncated
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utf16_offsets_do_not_split_supplementary_unicode_characters() {
        let text = "A😀B";
        assert_eq!(text_range_utf16(text, 1, 3).unwrap(), "😀");
        assert_eq!(text_range_utf16(text, 3, 4).unwrap(), "B");
        assert!(text_range_utf16(text, 2, 3).is_err());
    }

    #[test]
    fn generated_paths_reject_traversal_and_windows_device_names() {
        for path in [
            "../outside.one",
            "A/../../outside.one",
            "CON.one",
            "folder/NUL",
        ] {
            assert!(validate_generated_path(path).is_err(), "{path}");
        }
        assert!(validate_generated_path("Projects/Plans.one").is_ok());
    }

    #[test]
    fn output_file_manifest_checks_case_insensitive_duplicates() {
        let files = vec![
            NotebookFile {
                path: "General.one".to_owned(),
                bytes: vec![1],
            },
            NotebookFile {
                path: "general.ONE".to_owned(),
                bytes: vec![2],
            },
        ];
        let path = std::env::temp_dir().join("brightdesk-notes-one-writer-test-output");
        let _ = fs::remove_dir_all(&path);
        fs::create_dir_all(&path).unwrap();
        assert!(write_output_files(&path, &files).is_err());
        let _ = fs::remove_dir_all(&path);
    }

    #[test]
    fn internal_read_back_compares_embedded_file_names_and_payload_bytes() {
        let expected = PageElement::new(ElementKind::EmbeddedFile {
            name: "agenda.txt".to_owned(),
            bytes: Arc::new(b"meeting agenda".to_vec()),
            pos: Point::new(36.0, 96.0),
        });
        let same_payload_at_a_different_position = PageElement::new(ElementKind::EmbeddedFile {
            name: "agenda.txt".to_owned(),
            bytes: Arc::new(b"meeting agenda".to_vec()),
            pos: Point::new(48.0, 120.0),
        });
        let changed_payload = PageElement::new(ElementKind::EmbeddedFile {
            name: "agenda.txt".to_owned(),
            bytes: Arc::new(b"changed agenda".to_vec()),
            pos: Point::new(36.0, 96.0),
        });

        assert!(page_element_content_matches(
            &expected,
            &same_payload_at_a_different_position
        ));
        assert!(!page_element_content_matches(&expected, &changed_payload));
    }

    #[test]
    fn internal_read_back_compares_section_group_names_order_and_nesting() {
        let section = Section {
            id: Guid::new(),
            name: "Planning".to_owned(),
            color: Color::WHITE,
            pages: Vec::new(),
            source: SourceInfo::default(),
            default_template: None,
        };
        let group = SectionGroup::new("Work");
        let expected = vec![SectionEntry::Group(SectionGroup {
            id: group.id,
            name: group.name.clone(),
            entries: vec![SectionEntry::Section(section.clone())],
        })];
        let actual = vec![SectionEntry::Group(SectionGroup {
            id: group.id,
            name: group.name.clone(),
            entries: vec![SectionEntry::Section(section)],
        })];

        assert!(verify_entry_tree(&expected, &actual).is_ok());

        let personal = SectionGroup::new("Personal");
        let expected_sibling_order = vec![
            SectionEntry::Group(group.clone()),
            SectionEntry::Group(personal.clone()),
        ];
        let reversed_sibling_order = vec![
            SectionEntry::Group(personal),
            SectionEntry::Group(group.clone()),
        ];
        assert!(verify_entry_tree(&expected_sibling_order, &reversed_sibling_order).is_err());

        let mismatched_group = vec![SectionEntry::Group(SectionGroup {
            id: group.id,
            name: "Projects".to_owned(),
            entries: actual.clone(),
        })];
        assert!(verify_entry_tree(&expected, &mismatched_group).is_err());

        let missing_group = vec![SectionEntry::Section(Section {
            id: Guid::new(),
            name: "Planning".to_owned(),
            color: Color::WHITE,
            pages: Vec::new(),
            source: SourceInfo::default(),
            default_template: None,
        })];
        assert!(verify_entry_tree(&expected, &missing_group).is_err());
    }

    #[test]
    fn writes_a_complete_one_section_and_notebook_toc_from_the_brightdesk_fixture() {
        let manifest_bytes = include_bytes!("../../tests/fixtures/onenote-export-manifest-v1.json");
        let mut manifest = crate::export_protocol::parse_export_manifest_bytes(manifest_bytes)
            .expect("Brightdesk fixture manifest should be valid");
        let attachment_export_id = "10000000-0000-4000-8000-000000000099";
        let attachment_source_id = "11111111-1111-4111-8111-111111111111";
        let attachment_bytes = b"Brightdesk test attachment payload";
        manifest.sections[0].pages[0]
            .attachment_ids
            .push(attachment_export_id.to_owned());
        manifest.attachments.push(ExportAttachment {
            export_id: attachment_export_id.to_owned(),
            source_id: attachment_source_id.to_owned(),
            page_source_id: "brightdesk-page-root".to_owned(),
            file_name: "agenda.txt".to_owned(),
            mime_type: "text/plain".to_owned(),
            size_bytes: attachment_bytes.len() as u64,
            sha256: format!("{:x}", Sha256::digest(attachment_bytes)),
            relative_path: format!("assets/{attachment_export_id}.txt"),
        });
        let staging_root = std::env::temp_dir().join(format!(
            "brightdesk-onenote-writer-{}",
            uuid::Uuid::new_v4()
        ));
        let export_root = staging_root.join(EXPORT_ROOT);
        let output_root = export_root.join(OUTPUT_DIRECTORY);
        fs::create_dir_all(export_root.join("assets")).unwrap();
        fs::create_dir_all(&output_root).unwrap();
        fs::write(
            export_root
                .join("assets")
                .join(format!("{attachment_export_id}.txt")),
            attachment_bytes,
        )
        .unwrap();

        let result = write_notebook(&manifest, &staging_root)
            .expect("Brightdesk manifest should produce a OneNote notebook");
        assert_eq!(result["kind"], "notebook");
        assert_eq!(result["internalReadBack"], "passed");
        assert_eq!(result["microsoftOneNoteAcceptance"], "not_verified");
        assert_eq!(result["sectionCount"], 1);
        assert_eq!(result["pageCount"], 2);

        let files = result["files"].as_array().expect("writer file manifest");
        assert!(files.iter().any(|file| {
            file["relativePath"]
                .as_str()
                .is_some_and(|value| value.ends_with(".one"))
        }));
        assert!(files.iter().any(|file| {
            file["relativePath"]
                .as_str()
                .is_some_and(|value| value.eq_ignore_ascii_case("Open Notebook.onetoc2"))
        }));

        for file in files {
            let relative = file["relativePath"].as_str().expect("relative output path");
            let bytes =
                fs::read(output_root.join(relative)).expect("generated OneNote output exists");
            assert_eq!(bytes.len() as u64, file["sizeBytes"].as_u64().unwrap());
            assert_eq!(
                format!("{:x}", Sha256::digest(&bytes)),
                file["sha256"].as_str().unwrap()
            );
        }

        // Read the generated files with the independent, pinned OneNote import parser.
        // This is separate from the writer crate's own read-back and catches format
        // differences between two implementations before Microsoft desktop acceptance.
        use onenote_parser::Parser;
        use typed_path::TypedPath;

        let toc_path = output_root.join("Open Notebook.onetoc2");
        let toc_path_text = toc_path.to_string_lossy();
        #[cfg(windows)]
        let toc_typed_path = TypedPath::windows(toc_path_text.as_bytes());
        #[cfg(not(windows))]
        let toc_typed_path = TypedPath::unix(toc_path_text.as_bytes());

        let parser = Parser::new();
        let parsed_notebook = parser
            .parse_notebook(toc_typed_path)
            .expect("independent OneNote parser should read generated .onetoc2 and its section");
        assert_eq!(
            parsed_notebook.file_identity().to_string(),
            manifest.notebook.export_id
        );
        assert_eq!(
            parsed_notebook.entries().len(),
            1,
            "{:?}",
            parsed_notebook.report()
        );
        let parsed_group = match parsed_notebook.entries().first() {
            Some(onenote_parser::section::SectionEntry::SectionGroup(group)) => group,
            Some(onenote_parser::section::SectionEntry::Section(_)) => {
                panic!("independent parser should preserve the Projects section group");
            }
            None => panic!("independent parser should return the Projects section group"),
        };
        assert_eq!(parsed_group.display_name(), "Projects");
        assert_eq!(
            parsed_group.file_identity().to_string(),
            manifest.section_groups[0].export_id
        );
        assert_eq!(parsed_group.entries().len(), 1);
        let parsed_group_section = match parsed_group.entries().first() {
            Some(onenote_parser::section::SectionEntry::Section(section)) => section,
            Some(onenote_parser::section::SectionEntry::SectionGroup(_)) => {
                panic!("the Planning section should be directly inside Projects");
            }
            None => panic!("the Projects group should contain the Planning section"),
        };
        assert_eq!(parsed_group_section.display_name(), "Planning");
        assert_eq!(
            parsed_group_section.file_identity().to_string(),
            manifest.sections[0].export_id
        );

        let section_file = files
            .iter()
            .find_map(|file| {
                let relative = file["relativePath"].as_str()?;
                relative
                    .to_ascii_lowercase()
                    .ends_with(".one")
                    .then_some(relative)
            })
            .expect("generated OneNote section path");
        let section_path = output_root.join(section_file);
        let section_path_text = section_path.to_string_lossy();
        #[cfg(windows)]
        let section_typed_path = TypedPath::windows(section_path_text.as_bytes());
        #[cfg(not(windows))]
        let section_typed_path = TypedPath::unix(section_path_text.as_bytes());

        let parsed_section = parser
            .parse_section(section_typed_path)
            .expect("independent OneNote parser should read generated .one section");
        assert_eq!(
            parsed_section.file_identity().to_string(),
            manifest.sections[0].export_id
        );
        let parsed_pages = parsed_section
            .page_series()
            .iter()
            .flat_map(|series| series.pages().iter())
            .collect::<Vec<_>>();
        assert_eq!(parsed_pages.len(), 2);
        let parsed_page_titles = parsed_pages
            .iter()
            .map(|page| page.title_text().unwrap_or("<missing>").to_owned())
            .collect::<Vec<_>>();
        assert_eq!(parsed_page_titles, ["Overview", "Design"]);

        // The parser reads files lazily; release every parsed view before removing
        // the staging tree so the test behaves the same on Windows and Unix.
        drop(parsed_page_titles);
        drop(parsed_pages);
        drop(parsed_section);
        drop(parsed_notebook);

        fs::remove_dir_all(&staging_root).unwrap();
    }
}
