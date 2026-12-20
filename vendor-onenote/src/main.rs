mod export_protocol;
mod onenote_writer;
#[path = "../../vendor-notecraft/onepkg-package-adapter.rs"]
mod package;

use brightdesk_onenote_reader::{
    self as alternate_one_reader, Content as AlternateContent, List as AlternateList,
    Store as AlternateStore,
};
use onenote_parser::{
    Parser,
    contents::{
        Content, EmbeddedFile, Image, Ink, NoteTag, OutlineElement, OutlineItem, RichText, Table,
    },
    page::{Page, PageContent},
    section::{Section, SectionEntry},
    warn::Report,
};
use serde_json::{Value, json};
use std::{
    fs::{self, OpenOptions},
    io::{Cursor, Read, Write},
    path::{Path, PathBuf},
};
use time::format_description::well_known::Rfc3339;
use typed_path::TypedPath;
use uuid::Uuid;

const PROTOCOL_VERSION: u64 = 1;
const MAX_REQUEST_BYTES: usize = 8 * 1024;
const MAX_RESPONSE_BYTES: usize = 30 * 1024 * 1024;
const MAX_PAGES: usize = 50_000;
const MAX_BLOCKS: usize = 250_000;
const MAX_WARNINGS: usize = 10_000;
const MAX_TEXT_CHARS: usize = 1_000_000;
const MAX_TOTAL_TEXT_CHARS: usize = 4_000_000;
const MAX_TABLE_CELLS: usize = 100_000;
const MAX_RUNS_PER_PARAGRAPH: usize = 10_000;
const MAX_TOTAL_RUNS: usize = 100_000;
const MAX_GROUP_DEPTH: usize = 32;
const MAX_ATTACHMENTS: usize = 100;
const MAX_ATTACHMENT_BYTES: u64 = 10 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_BYTES: u64 = 20 * 1024 * 1024;
const MAX_INK_STROKES_PER_PAGE: usize = 500;
const MAX_INK_POINTS_PER_STROKE: usize = 5_000;
const MAX_TOTAL_INK_POINTS_PER_PAGE: usize = 100_000;
const INK_UNITS_PER_HALF_INCH: f32 = 1_270.0;
const INK_UNITS_TO_PIXELS_AT_96_DPI: f32 = 0.0378;
const RASTER_IMAGE_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "gif", "webp"];

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum Operation {
    InspectSection,
    InspectNotebook,
    ValidateExportManifest,
    ExportNotebook,
}

#[derive(Debug)]
struct Request {
    protocol_version: u64,
    operation: Operation,
    input_path: String,
}

#[derive(Debug)]
struct HelperError {
    protocol_version: u64,
    code: &'static str,
    message: &'static str,
}

impl HelperError {
    fn new(code: &'static str, message: &'static str) -> Self {
        Self {
            protocol_version: PROTOCOL_VERSION,
            code,
            message,
        }
    }

    fn for_protocol(protocol_version: u64, code: &'static str, message: &'static str) -> Self {
        Self {
            protocol_version,
            code,
            message,
        }
    }

    fn response(&self) -> Value {
        json!({
            "protocolVersion": self.protocol_version,
            "status": "error",
            "error": {
                "code": self.code,
                "message": self.message
            }
        })
    }
}

#[derive(Default)]
struct Counters {
    pages: usize,
    blocks: usize,
    text_chars: usize,
    table_cells: usize,
    text_runs: usize,
}

#[derive(Default)]
struct InkBudget {
    strokes: usize,
    points: usize,
}

struct OutputContext {
    warnings: Vec<Value>,
    counters: Counters,
    staging_root: PathBuf,
    output_directory: Option<PathBuf>,
    attachments: Vec<Value>,
    attachment_bytes: u64,
}

impl OutputContext {
    fn new(staging_root: PathBuf) -> Self {
        Self {
            warnings: Vec::new(),
            counters: Counters::default(),
            staging_root,
            output_directory: None,
            attachments: Vec::new(),
            attachment_bytes: 0,
        }
    }

    fn warning(
        &mut self,
        scope: &str,
        page_id: Option<&str>,
        page_title: Option<&str>,
        code: &str,
        message: &str,
    ) {
        if self.warnings.len() >= MAX_WARNINGS {
            return;
        }

        let mut warning = json!({
            "scope": scope,
            "code": code,
            "message": truncate_chars(message, 2_000)
        });
        if let Some(id) = page_id {
            warning["pageId"] = json!(truncate_chars(id, 128));
        }
        if let Some(title) = page_title {
            warning["pageTitle"] = json!(truncate_chars(title, 512));
        }
        self.warnings.push(warning);
    }

    fn ensure_output_directory(&mut self) -> Result<PathBuf, HelperError> {
        if let Some(directory) = self.output_directory.as_ref() {
            return Ok(directory.clone());
        }
        let directory = self.staging_root.join("__brightdesk_output");
        fs::create_dir(&directory).map_err(|_| {
            HelperError::new(
                "attachment_output_error",
                "The OneNote helper could not create its private attachment output folder.",
            )
        })?;
        self.output_directory = Some(directory.clone());
        Ok(directory)
    }

    #[allow(clippy::too_many_arguments)] // Each value is validated separately before use.
    fn add_attachment<R: Read>(
        &mut self,
        kind: &str,
        source_name: &str,
        extension: &str,
        declared_size: u64,
        mut reader: R,
        page_id: &str,
        page_title: &str,
    ) -> Result<Option<Value>, HelperError> {
        if self.attachments.len() >= MAX_ATTACHMENTS {
            self.warning(
                "attachment",
                Some(page_id),
                Some(page_title),
                "attachment_count_limit",
                "The OneNote attachment count limit was reached; additional files were not extracted.",
            );
            return Ok(None);
        }
        if declared_size == 0 || declared_size > MAX_ATTACHMENT_BYTES {
            self.warning(
                "attachment",
                Some(page_id),
                Some(page_title),
                "attachment_size_limit",
                "A OneNote attachment was empty or exceeded the 10 MiB per-file extraction limit.",
            );
            return Ok(None);
        }
        if self.attachment_bytes.saturating_add(declared_size) > MAX_TOTAL_ATTACHMENT_BYTES {
            self.warning(
                "attachment",
                Some(page_id),
                Some(page_title),
                "attachment_total_size_limit",
                "The OneNote attachments exceeded the 20 MiB total extraction limit.",
            );
            return Ok(None);
        }
        if extension.is_empty()
            || extension.len() > 10
            || !extension.bytes().all(|byte| byte.is_ascii_alphanumeric())
        {
            self.warning(
                "attachment",
                Some(page_id),
                Some(page_title),
                "attachment_extension_invalid",
                "A OneNote attachment had an unsupported filename extension and was not extracted.",
            );
            return Ok(None);
        }
        if kind == "image" && !RASTER_IMAGE_EXTENSIONS.contains(&extension) {
            self.warning(
                "attachment",
                Some(page_id),
                Some(page_title),
                "image_format_unsupported",
                "A OneNote image used a format that Brightdesk Notes cannot preview yet.",
            );
            return Ok(None);
        }

        let id = Uuid::new_v4().to_string();
        let output_name = format!("{}.{}", id, extension);
        let output_directory = self.ensure_output_directory()?;
        let output_path = output_directory.join(&output_name);
        let mut destination = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&output_path)
            .map_err(|_| {
                HelperError::new(
                    "attachment_output_error",
                    "The OneNote helper could not create a private attachment file.",
                )
            })?;

        let mut bytes_written = 0_u64;
        let mut buffer = [0_u8; 64 * 1024];
        loop {
            let count = reader.read(&mut buffer).map_err(|_| {
                HelperError::new(
                    "attachment_read_error",
                    "The OneNote parser could not read an embedded attachment.",
                )
            })?;
            if count == 0 {
                break;
            }
            let write_count = u64::try_from(count).map_err(|_| {
                HelperError::new(
                    "attachment_size_limit",
                    "The OneNote attachment exceeded the supported size limit.",
                )
            })?;
            let next_size = bytes_written.saturating_add(write_count);
            if next_size > declared_size || next_size > MAX_ATTACHMENT_BYTES {
                drop(destination);
                let _ = fs::remove_file(&output_path);
                self.warning(
                    "attachment",
                    Some(page_id),
                    Some(page_title),
                    "attachment_size_mismatch",
                    "An embedded OneNote attachment exceeded its declared size and was skipped.",
                );
                return Ok(None);
            }
            let chunk = buffer.get(..count).ok_or_else(|| {
                HelperError::new(
                    "attachment_read_error",
                    "The OneNote parser returned an invalid attachment read length.",
                )
            })?;
            destination.write_all(chunk).map_err(|_| {
                HelperError::new(
                    "attachment_write_error",
                    "The OneNote helper could not write an extracted attachment.",
                )
            })?;
            bytes_written = next_size;
        }
        destination.flush().map_err(|_| {
            HelperError::new(
                "attachment_write_error",
                "The OneNote helper could not finish writing an extracted attachment.",
            )
        })?;
        drop(destination);

        if bytes_written != declared_size {
            let _ = fs::remove_file(&output_path);
            self.warning(
                "attachment",
                Some(page_id),
                Some(page_title),
                "attachment_size_mismatch",
                "An embedded OneNote attachment was incomplete and was skipped.",
            );
            return Ok(None);
        }

        self.attachment_bytes = self.attachment_bytes.saturating_add(bytes_written);
        let display_name = safe_display_name(source_name, kind);
        let file_name = format!("brightdesk-{}-{}.{}", kind, id, extension);
        let relative_path = format!("__brightdesk_output/{}", output_name);
        let attachment = json!({
            "id": id,
            "kind": kind,
            "extension": extension,
            "fileName": file_name,
            "displayName": display_name,
            "sizeBytes": bytes_written,
            "relativePath": relative_path
        });
        self.attachments.push(attachment.clone());
        Ok(Some(attachment))
    }

    fn extract_image(
        &mut self,
        image: &Image,
        page_id: &str,
        page_title: &str,
    ) -> Result<Option<Value>, HelperError> {
        let display_name = image
            .image_filename()
            .or_else(|| image.alt_text())
            .or_else(|| image.text())
            .unwrap_or("OneNote image");

        if format!("{:?}", image.data_status()) == "Available"
            && let (Some(extension), Some(size), Some(reader)) = (
                safe_extension(image.extension()),
                image.size(),
                image.read(),
            )
            && RASTER_IMAGE_EXTENSIONS.contains(&extension.as_str())
            && let Some(attachment) = self.add_attachment(
                "image",
                display_name,
                &extension,
                size,
                reader,
                page_id,
                page_title,
            )?
        {
            return Ok(Some(attachment));
        }

        if let Some(picture) = image.web_picture()
            && format!("{:?}", picture.data_status()) == "Available"
            && let Some(extension) = safe_extension(picture.extension())
            && RASTER_IMAGE_EXTENSIONS.contains(&extension.as_str())
        {
            let size = picture.size();
            let reader = picture.read();
            if let Some(attachment) = self.add_attachment(
                "image",
                display_name,
                &extension,
                size,
                reader,
                page_id,
                page_title,
            )? {
                return Ok(Some(attachment));
            }
        }

        self.warning(
            "page",
            Some(page_id),
            Some(page_title),
            "image_not_extracted",
            "A OneNote image was unavailable or used an unsupported format; its descriptive text was retained.",
        );
        Ok(None)
    }

    fn extract_embedded_file(
        &mut self,
        file: &EmbeddedFile,
        page_id: &str,
        page_title: &str,
    ) -> Result<Option<Value>, HelperError> {
        if format!("{:?}", file.data_status()) != "Available" {
            self.warning(
                "page",
                Some(page_id),
                Some(page_title),
                "embedded_file_unavailable",
                "An embedded OneNote file was missing or invalid and could not be extracted.",
            );
            return Ok(None);
        }

        let display_name = file.filename();
        let extension = extension_from_name(display_name).unwrap_or_else(|| "bin".to_owned());
        self.add_attachment(
            "file",
            display_name,
            &extension,
            file.size(),
            file.read(),
            page_id,
            page_title,
        )
    }

    fn parser_report(&mut self, report: &Report, scope: &str) {
        for warning in report.warnings() {
            let (page_id, page_title) = warning
                .page()
                .map(|(id, title)| (Some(id.to_string()), Some(title.to_owned())))
                .unwrap_or((None, None));
            self.warning(
                if page_id.is_some() { "page" } else { scope },
                page_id.as_deref(),
                page_title.as_deref(),
                "parser_warning",
                warning.message(),
            );
        }
    }

    fn block_added(&mut self) -> Result<(), HelperError> {
        self.counters.blocks += 1;
        if self.counters.blocks > MAX_BLOCKS {
            return Err(HelperError::new(
                "content_limit_exceeded",
                "The OneNote document contains too many content blocks.",
            ));
        }
        Ok(())
    }

    fn bounded_text(&mut self, value: &str, page_id: &str, page_title: &str) -> String {
        let remaining = MAX_TOTAL_TEXT_CHARS.saturating_sub(self.counters.text_chars);
        let limit = MAX_TEXT_CHARS.min(remaining);
        let text = truncate_chars(value, limit);
        let actual = text.chars().count();
        self.counters.text_chars += actual;
        if actual < value.chars().count() {
            self.warning(
                "page",
                Some(page_id),
                Some(page_title),
                "text_truncated",
                "OneNote text exceeded the helper's per-item or total text limit and was truncated.",
            );
        }
        text
    }
}

fn safe_extension(value: Option<&str>) -> Option<String> {
    let value = value?.trim_start_matches('.').to_ascii_lowercase();
    if value.is_empty()
        || value.len() > 10
        || !value.bytes().all(|byte| byte.is_ascii_alphanumeric())
    {
        return None;
    }
    Some(value)
}

fn extension_from_name(value: &str) -> Option<String> {
    let name = value.rsplit(['/', '\\']).next()?;
    let (_, extension) = name.rsplit_once('.')?;
    safe_extension(Some(extension))
}

fn safe_display_name(value: &str, kind: &str) -> String {
    let leaf = value.rsplit(['/', '\\']).next().unwrap_or("");
    let cleaned: String = leaf
        .chars()
        .filter(|character| !character.is_control())
        .map(|character| {
            if ['<', '>', ':', '"', '|', '?', '*'].contains(&character) {
                '_'
            } else {
                character
            }
        })
        .take(200)
        .collect();
    let cleaned = cleaned.trim().trim_end_matches(['.', ' ']);
    if cleaned.is_empty() {
        format!("OneNote {} attachment", kind)
    } else {
        cleaned.to_owned()
    }
}

fn truncate_chars(value: &str, maximum: usize) -> String {
    value.chars().take(maximum).collect()
}

fn parse_request() -> Result<Request, HelperError> {
    let mut bytes = Vec::new();
    std::io::stdin()
        .take((MAX_REQUEST_BYTES + 1) as u64)
        .read_to_end(&mut bytes)
        .map_err(|_| {
            HelperError::new(
                "invalid_request",
                "The OneNote helper could not read its request.",
            )
        })?;
    parse_dispatch_request_bytes(&bytes)
}

fn parse_dispatch_request_bytes(bytes: &[u8]) -> Result<Request, HelperError> {
    if bytes.is_empty() || bytes.len() > MAX_REQUEST_BYTES {
        return Err(HelperError::new(
            "invalid_request",
            "The OneNote helper request is empty or exceeds its size limit.",
        ));
    }

    let value: Value = serde_json::from_slice(bytes).map_err(|_| {
        HelperError::new(
            "invalid_request",
            "The OneNote helper request is not valid JSON.",
        )
    })?;
    let protocol_version = value.get("protocolVersion").and_then(Value::as_u64);
    if protocol_version == Some(export_protocol::EXPORT_PROTOCOL_VERSION) {
        let export_request = export_protocol::parse_export_request_bytes(bytes)
            .map_err(|error| HelperError::for_protocol(2, error.code, error.message))?;
        let operation = match export_request.operation {
            export_protocol::ExportOperation::ValidateManifest => Operation::ValidateExportManifest,
            export_protocol::ExportOperation::ExportNotebook => Operation::ExportNotebook,
        };
        return Ok(Request {
            protocol_version: 2,
            operation,
            input_path: export_request.manifest_path,
        });
    }
    if protocol_version != Some(PROTOCOL_VERSION) {
        return Err(HelperError::new(
            "unsupported_protocol",
            "The OneNote helper protocol version is not supported.",
        ));
    }
    parse_request_bytes(bytes)
}

fn parse_request_bytes(bytes: &[u8]) -> Result<Request, HelperError> {
    if bytes.is_empty() || bytes.len() > MAX_REQUEST_BYTES {
        return Err(HelperError::new(
            "invalid_request",
            "The OneNote helper request is empty or exceeds its size limit.",
        ));
    }

    let value: Value = serde_json::from_slice(bytes).map_err(|_| {
        HelperError::new(
            "invalid_request",
            "The OneNote helper request is not valid JSON.",
        )
    })?;
    let object = value.as_object().ok_or_else(|| {
        HelperError::new(
            "invalid_request",
            "The OneNote helper request must be a JSON object.",
        )
    })?;
    if object.len() != 3 {
        return Err(HelperError::new(
            "invalid_request",
            "The OneNote helper request contains missing or unknown fields.",
        ));
    }
    if object.get("protocolVersion").and_then(Value::as_u64) != Some(PROTOCOL_VERSION) {
        return Err(HelperError::new(
            "unsupported_protocol",
            "The OneNote helper protocol version is not supported.",
        ));
    }

    let operation = match object.get("operation").and_then(Value::as_str) {
        Some("inspect-section") => Operation::InspectSection,
        Some("inspect-notebook") => Operation::InspectNotebook,
        _ => {
            return Err(HelperError::new(
                "unsupported_operation",
                "The requested OneNote helper operation is not supported.",
            ));
        }
    };
    let input_path = object
        .get("inputPath")
        .and_then(Value::as_str)
        .ok_or_else(|| {
            HelperError::new(
                "invalid_request",
                "The OneNote helper input path is missing.",
            )
        })?
        .to_owned();

    Ok(Request {
        protocol_version: PROTOCOL_VERSION,
        operation,
        input_path,
    })
}

fn validate_relative_input_path(value: &str, operation: Operation) -> Result<(), HelperError> {
    if value.is_empty()
        || value.len() > 1_024
        || value.starts_with('/')
        || value.starts_with('\\')
        || value.contains('\\')
        || value.contains(':')
        || value.contains('\0')
    {
        return Err(HelperError::new(
            "invalid_path",
            "The OneNote input path must be a safe relative path inside the staging folder.",
        ));
    }

    let components: Vec<&str> = value.split('/').collect();
    if components.is_empty()
        || components.iter().any(|component| {
            component.is_empty()
                || *component == "."
                || *component == ".."
                || component.ends_with(' ')
                || component.ends_with('.')
                || component.chars().any(|character| {
                    character.is_control()
                        || matches!(character, '<' | '>' | ':' | '"' | '|' | '?' | '*')
                })
        })
    {
        return Err(HelperError::new(
            "invalid_path",
            "The OneNote input path contains an invalid component.",
        ));
    }

    let extension = Path::new(value)
        .extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match operation {
        Operation::InspectSection if extension != "one" => Err(HelperError::new(
            "invalid_path",
            "The inspect-section operation requires a .one file.",
        )),
        Operation::InspectNotebook if !["onetoc2", "onepkg"].contains(&extension.as_str()) => {
            Err(HelperError::new(
                "invalid_path",
                "The inspect-notebook operation requires a .onetoc2 file or .onepkg package.",
            ))
        }
        Operation::ValidateExportManifest | Operation::ExportNotebook
            if value != export_protocol::EXPORT_MANIFEST_RELATIVE_PATH =>
        {
            Err(HelperError::for_protocol(
                2,
                "invalid_export_manifest_path",
                "The manifest validation operation requires the fixed private manifest path.",
            ))
        }
        _ => Ok(()),
    }
}

fn validate_staged_input(request: &Request) -> Result<PathBuf, HelperError> {
    validate_relative_input_path(&request.input_path, request.operation)?;
    let components: Vec<&str> = request.input_path.split('/').collect();

    let root = std::env::current_dir()
        .and_then(fs::canonicalize)
        .map_err(|_| {
            HelperError::new(
                "invalid_staging_root",
                "The OneNote staging folder is unavailable.",
            )
        })?;

    let mut candidate = root.clone();
    for (index, component) in components.iter().enumerate() {
        candidate.push(component);
        let metadata = fs::symlink_metadata(&candidate).map_err(|_| {
            HelperError::new(
                "missing_input",
                "A staged OneNote input file could not be found.",
            )
        })?;
        if metadata.file_type().is_symlink() {
            return Err(HelperError::new(
                "invalid_path",
                "Symbolic links are not allowed in the OneNote staging folder.",
            ));
        }
        let final_component = index + 1 == components.len();
        if final_component && !metadata.is_file() {
            return Err(HelperError::new(
                "invalid_path",
                "The staged OneNote input must be a regular file.",
            ));
        }
        if !final_component && !metadata.is_dir() {
            return Err(HelperError::new(
                "invalid_path",
                "The staged OneNote input path contains a non-directory component.",
            ));
        }
    }

    let canonical = fs::canonicalize(&candidate).map_err(|_| {
        HelperError::new(
            "invalid_path",
            "The staged OneNote input could not be resolved.",
        )
    })?;
    if matches!(
        request.operation,
        Operation::ValidateExportManifest | Operation::ExportNotebook
    ) {
        let metadata = fs::metadata(&canonical).map_err(|_| {
            HelperError::for_protocol(
                2,
                "missing_manifest",
                "The private export manifest could not be read.",
            )
        })?;
        if !metadata.is_file()
            || metadata.len() == 0
            || metadata.len() > export_protocol::MAX_EXPORT_MANIFEST_BYTES as u64
        {
            return Err(HelperError::for_protocol(
                2,
                "invalid_export_manifest_size",
                "The private export manifest is empty or exceeds its 20 MiB limit.",
            ));
        }
    }
    if !canonical.starts_with(&root) {
        return Err(HelperError::new(
            "invalid_path",
            "The staged OneNote input resolves outside its private folder.",
        ));
    }
    Ok(canonical)
}

fn format_time(value: time::UtcDateTime) -> Option<String> {
    value.format(&Rfc3339).ok()
}

fn parser_warning(
    context: &mut OutputContext,
    scope: &str,
    page_id: Option<&str>,
    page_title: Option<&str>,
    code: &str,
    description: &str,
) {
    context.warning(scope, page_id, page_title, code, description);
}

fn tag_values(tags: &[NoteTag]) -> Vec<Value> {
    tags.iter()
        .map(|tag| {
            let definition = tag.definition();
            json!({
                "label": definition.map(|value| truncate_chars(value.label(), 256)),
                "status": format!("{:?}", tag.item_status())
            })
        })
        .collect()
}

fn rich_text_block(
    rich_text: &RichText,
    page_id: &str,
    page_title: &str,
    context: &mut OutputContext,
) -> Result<Value, HelperError> {
    context.block_added()?;
    let text = context.bounded_text(rich_text.text(), page_id, page_title);

    let utf16_length = text.encode_utf16().count();
    let hyperlinks = rich_text.hyperlinks();
    let math_object_count = rich_text.math_inline_objects().len();
    if math_object_count > 0 {
        parser_warning(
            context,
            "page",
            Some(page_id),
            Some(page_title),
            "inline_math_not_reconstructed",
            "OneNote inline math tokens were detected, but the parser did not expose a complete formula string and reliable text positions. Paragraph text was retained; reconstruct the equation manually in Brightdesk Notes if needed.",
        );
    }
    let format_run =
        |start: usize, end: usize, style: Option<&onenote_parser::contents::ParagraphStyling>| {
            let link = hyperlinks
                .iter()
                .find(|hyperlink| {
                    (hyperlink.start() as usize) < end && (hyperlink.end() as usize) > start
                })
                .map(|hyperlink| truncate_chars(hyperlink.target(), 2_048));
            json!({
                "start": start,
                "end": end,
                "bold": style.map(|value| value.bold()).unwrap_or(false),
                "italic": style.map(|value| value.italic()).unwrap_or(false),
                "underline": style.map(|value| value.underline()).unwrap_or(false),
                "strikethrough": style.map(|value| value.strikethrough()).unwrap_or(false),
                "superscript": style.map(|value| value.superscript()).unwrap_or(false),
                "subscript": style.map(|value| value.subscript()).unwrap_or(false),
                "link": link
            })
        };

    let indices = rich_text.text_run_indices();
    let formatting = rich_text.text_run_formatting();
    let mut runs = Vec::new();
    let required_runs = indices
        .len()
        .max(if indices.is_empty() && utf16_length > 0 {
            1
        } else {
            0
        });
    let remaining_runs = MAX_TOTAL_RUNS.saturating_sub(context.counters.text_runs);
    if required_runs > MAX_RUNS_PER_PARAGRAPH || required_runs > remaining_runs {
        parser_warning(
            context,
            "page",
            Some(page_id),
            Some(page_title),
            "text_run_limit",
            "Inline formatting was omitted because the paragraph or import exceeded its text-run limit.",
        );
    } else if indices.is_empty() {
        if utf16_length > 0 {
            runs.push(format_run(0, utf16_length, formatting.first()));
        }
    } else {
        let mut start = 0usize;
        for (index, raw_end) in indices.iter().enumerate() {
            let end = (*raw_end as usize).min(utf16_length);
            if end < start {
                parser_warning(
                    context,
                    "page",
                    Some(page_id),
                    Some(page_title),
                    "invalid_text_runs",
                    "A paragraph contained invalid text-run offsets; the malformed run was skipped.",
                );
                continue;
            }
            if end > start {
                runs.push(format_run(
                    start,
                    end,
                    formatting.get(index).or_else(|| formatting.last()),
                ));
            }
            start = end;
        }
        if start < utf16_length {
            runs.push(format_run(start, utf16_length, formatting.last()));
        }
    }
    context.counters.text_runs += runs.len();

    Ok(json!({
        "kind": "paragraph",
        "text": text,
        "alignment": format!("{:?}", rich_text.paragraph_alignment()).to_ascii_lowercase(),
        "runs": runs,
        "tags": tag_values(rich_text.note_tags())
    }))
}

fn element_text(element: &OutlineElement, output: &mut String, remaining_chars: &mut usize) {
    for content in element.contents() {
        if *remaining_chars == 0 {
            break;
        }
        if let Content::RichText(rich_text) = content {
            if !output.is_empty() && *remaining_chars > 0 {
                output.push(' ');
                *remaining_chars -= 1;
            }
            if *remaining_chars == 0 {
                break;
            }
            let chunk = truncate_chars(rich_text.text(), *remaining_chars);
            let written = chunk.chars().count();
            output.push_str(&chunk);
            *remaining_chars = remaining_chars.saturating_sub(written);
        }
    }
}

fn table_block(
    table: &Table,
    page_id: &str,
    page_title: &str,
    context: &mut OutputContext,
) -> Result<Value, HelperError> {
    context.block_added()?;
    let declared_cells = (table.rows() as usize).saturating_mul(table.cols() as usize);
    if table.rows() > 5_000
        || table.cols() > 1_000
        || declared_cells > MAX_TABLE_CELLS.saturating_sub(context.counters.table_cells)
    {
        parser_warning(
            context,
            "page",
            Some(page_id),
            Some(page_title),
            "table_too_large",
            "A table exceeded the safe row, column or total-cell limit and was omitted.",
        );
        return Ok(json!({
            "kind": "unknown",
            "description": "An oversized OneNote table was not imported."
        }));
    }

    let mut rows = Vec::new();
    for row in table.contents().iter().take(5_000) {
        let mut cells = Vec::new();
        for cell in row.contents().iter().take(1_000) {
            context.counters.table_cells += 1;
            let mut text = String::new();
            let mut remaining_chars = MAX_TEXT_CHARS;
            for element in cell.contents() {
                element_text(element, &mut text, &mut remaining_chars);
                if !element.children().is_empty() {
                    parser_warning(
                        context,
                        "page",
                        Some(page_id),
                        Some(page_title),
                        "nested_table_content",
                        "Nested table content was flattened into the containing cell.",
                    );
                }
            }
            cells.push(context.bounded_text(&text, page_id, page_title));
        }
        rows.push(Value::Array(cells.into_iter().map(Value::String).collect()));
    }

    Ok(json!({
        "kind": "table",
        "rows": rows
    }))
}

fn unknown_content_block(
    description: &str,
    code: &str,
    page_id: &str,
    page_title: &str,
    context: &mut OutputContext,
) -> Result<Value, HelperError> {
    context.block_added()?;
    parser_warning(
        context,
        "page",
        Some(page_id),
        Some(page_title),
        code,
        description,
    );
    Ok(json!({
        "kind": "unknown",
        "description": truncate_chars(description, 1_000)
    }))
}

fn collect_ink_strokes(
    ink: &Ink,
    depth: usize,
    budget: &mut InkBudget,
    context: &mut OutputContext,
    page_id: &str,
    page_title: &str,
    output: &mut Vec<Value>,
) -> Result<(), HelperError> {
    if depth > 16 {
        context.warning(
            "page",
            Some(page_id),
            Some(page_title),
            "ink_depth_limit",
            "Nested OneNote handwriting exceeded the conversion depth limit.",
        );
        return Ok(());
    }

    // Each Ink object's offsets are measured from the OneNote page origin,
    // so nested child offsets are not accumulated with their parent's offsets.
    let offset_x = ink.offset_horizontal().unwrap_or(0.0) * INK_UNITS_PER_HALF_INCH;
    let offset_y = ink.offset_vertical().unwrap_or(0.0) * INK_UNITS_PER_HALF_INCH;
    if !offset_x.is_finite()
        || !offset_y.is_finite()
        || offset_x.abs() > 1_000_000_000.0
        || offset_y.abs() > 1_000_000_000.0
    {
        context.warning(
            "page",
            Some(page_id),
            Some(page_title),
            "ink_offset_invalid",
            "A OneNote handwriting group had invalid placement data and was skipped.",
        );
        return Ok(());
    }

    for stroke in ink.ink_strokes() {
        let point_count = stroke.path().len();
        if !(2..=MAX_INK_POINTS_PER_STROKE).contains(&point_count) {
            context.warning(
                "page",
                Some(page_id),
                Some(page_title),
                "ink_stroke_point_limit",
                "A OneNote handwriting stroke was skipped because its point count was outside the supported range.",
            );
            continue;
        }
        if budget.strokes >= MAX_INK_STROKES_PER_PAGE
            || budget.points.saturating_add(point_count) > MAX_TOTAL_INK_POINTS_PER_PAGE
        {
            context.warning(
                "page",
                Some(page_id),
                Some(page_title),
                "ink_page_limit",
                "The page reached the supported handwriting stroke or point limit; remaining strokes were skipped.",
            );
            return Ok(());
        }

        let mut points = Vec::with_capacity(point_count);
        let mut valid = true;
        for point in stroke.absolute_path() {
            let x = point.x() + offset_x;
            let y = point.y() + offset_y;
            if !x.is_finite()
                || !y.is_finite()
                || x.abs() > 1_000_000_000.0
                || y.abs() > 1_000_000_000.0
            {
                valid = false;
                break;
            }
            points.push(json!([x, y]));
        }
        if !valid || points.len() != point_count {
            context.warning(
                "page",
                Some(page_id),
                Some(page_title),
                "ink_coordinates_invalid",
                "A OneNote handwriting stroke with invalid coordinates was skipped.",
            );
            continue;
        }

        let packed_color = stroke.color().unwrap_or(0xff000000);
        let red = (packed_color >> 16) & 0xff;
        let green = (packed_color >> 8) & 0xff;
        let blue = packed_color & 0xff;
        let color = format!("#{red:02x}{green:02x}{blue:02x}");
        let raw_width = stroke.width() * INK_UNITS_TO_PIXELS_AT_96_DPI;
        let width = if raw_width.is_finite() && raw_width > 0.0 {
            raw_width.clamp(1.0, 20.0)
        } else {
            2.0
        };

        output.push(json!({
            "color": color,
            "width": width,
            "points": points
        }));
        budget.strokes += 1;
        budget.points += point_count;
    }

    for child in ink.child_groups() {
        collect_ink_strokes(
            child,
            depth + 1,
            budget,
            context,
            page_id,
            page_title,
            output,
        )?;
    }
    Ok(())
}

fn collect_outline_items(
    items: &[OutlineItem],
    page_id: &str,
    page_title: &str,
    context: &mut OutputContext,
    ink_budget: &mut InkBudget,
    depth: usize,
    blocks: &mut Vec<Value>,
) -> Result<(), HelperError> {
    if depth > 64 {
        parser_warning(
            context,
            "page",
            Some(page_id),
            Some(page_title),
            "outline_depth_limit",
            "Outline nesting exceeded the conversion limit.",
        );
        return Ok(());
    }

    for item in items {
        match item {
            OutlineItem::Group(group) => {
                collect_outline_items(
                    group.outlines(),
                    page_id,
                    page_title,
                    context,
                    ink_budget,
                    depth + 1,
                    blocks,
                )?;
            }
            OutlineItem::Element(element) => {
                for content in element.contents() {
                    match content {
                        Content::RichText(rich_text) => {
                            blocks.push(rich_text_block(rich_text, page_id, page_title, context)?);
                            if !rich_text.embedded_objects().is_empty() {
                                parser_warning(
                                    context,
                                    "page",
                                    Some(page_id),
                                    Some(page_title),
                                    "embedded_ink_not_extracted",
                                    "Embedded handwriting or ink layout was not converted in this import pass.",
                                );
                            }
                        }
                        Content::Table(table) => {
                            blocks.push(table_block(table, page_id, page_title, context)?);
                        }
                        Content::Image(image) => {
                            if let Some(attachment) =
                                context.extract_image(image, page_id, page_title)?
                            {
                                context.block_added()?;
                                blocks.push(json!({
                                    "kind": "image",
                                    "attachmentId": attachment.get("id").cloned().unwrap_or(Value::Null),
                                    "altText": image.alt_text().or_else(|| image.text()).unwrap_or("")
                                }));
                            } else {
                                let description = image
                                    .alt_text()
                                    .or_else(|| image.text())
                                    .unwrap_or("An embedded image was not extracted.");
                                blocks.push(unknown_content_block(
                                    description,
                                    "image_not_extracted",
                                    page_id,
                                    page_title,
                                    context,
                                )?);
                            }
                        }
                        Content::EmbeddedFile(file) => {
                            if let Some(attachment) =
                                context.extract_embedded_file(file, page_id, page_title)?
                            {
                                context.block_added()?;
                                blocks.push(json!({
                                    "kind": "embeddedFile",
                                    "attachmentId": attachment.get("id").cloned().unwrap_or(Value::Null),
                                    "displayName": safe_display_name(file.filename(), "file")
                                }));
                            } else {
                                let description = format!(
                                    "An embedded file was not extracted: {}",
                                    safe_display_name(file.filename(), "file")
                                );
                                blocks.push(unknown_content_block(
                                    &description,
                                    "embedded_file_not_extracted",
                                    page_id,
                                    page_title,
                                    context,
                                )?);
                            }
                        }
                        Content::Ink(ink) => {
                            let mut strokes = Vec::new();
                            collect_ink_strokes(
                                ink,
                                0,
                                ink_budget,
                                context,
                                page_id,
                                page_title,
                                &mut strokes,
                            )?;
                            if !strokes.is_empty() {
                                context.block_added()?;
                                blocks.push(json!({ "kind": "ink", "strokes": strokes }));
                            } else {
                                blocks.push(unknown_content_block(
                                    "A OneNote handwriting object contained no supported editable strokes.",
                                    "ink_not_extracted",
                                    page_id,
                                    page_title,
                                    context,
                                )?);
                            }
                        }
                        Content::Unknown => {
                            blocks.push(unknown_content_block(
                                "An unsupported OneNote content object was preserved as a warning.",
                                "unknown_content",
                                page_id,
                                page_title,
                                context,
                            )?);
                        }
                    }
                }

                if !element.children().is_empty() {
                    collect_outline_items(
                        element.children(),
                        page_id,
                        page_title,
                        context,
                        ink_budget,
                        depth + 1,
                        blocks,
                    )?;
                }
            }
        }
    }

    Ok(())
}

fn page_value(page: &Page, context: &mut OutputContext) -> Result<Value, HelperError> {
    context.counters.pages += 1;
    if context.counters.pages > MAX_PAGES {
        return Err(HelperError::new(
            "page_limit_exceeded",
            "The OneNote document contains too many pages.",
        ));
    }

    let page_id = page.link_target_id().to_owned();
    let page_title = truncate_chars(page.title_text().unwrap_or("Untitled page"), 512);
    let mut blocks = Vec::new();
    let mut ink_budget = InkBudget::default();

    for content in page.contents() {
        match content {
            PageContent::Outline(outline) => {
                collect_outline_items(
                    outline.items(),
                    &page_id,
                    &page_title,
                    context,
                    &mut ink_budget,
                    0,
                    &mut blocks,
                )?;
            }
            PageContent::Image(image) => {
                if let Some(attachment) = context.extract_image(image, &page_id, &page_title)? {
                    context.block_added()?;
                    blocks.push(json!({
                        "kind": "image",
                        "attachmentId": attachment.get("id").cloned().unwrap_or(Value::Null),
                        "altText": image.alt_text().or_else(|| image.text()).unwrap_or("")
                    }));
                } else {
                    let description = image
                        .alt_text()
                        .or_else(|| image.text())
                        .unwrap_or("An embedded image was not extracted.");
                    blocks.push(unknown_content_block(
                        description,
                        "image_not_extracted",
                        &page_id,
                        &page_title,
                        context,
                    )?);
                }
            }
            PageContent::EmbeddedFile(file) => {
                if let Some(attachment) =
                    context.extract_embedded_file(file, &page_id, &page_title)?
                {
                    context.block_added()?;
                    blocks.push(json!({
                        "kind": "embeddedFile",
                        "attachmentId": attachment.get("id").cloned().unwrap_or(Value::Null),
                        "displayName": safe_display_name(file.filename(), "file")
                    }));
                } else {
                    let description = format!(
                        "An embedded file was not extracted: {}",
                        safe_display_name(file.filename(), "file")
                    );
                    blocks.push(unknown_content_block(
                        &description,
                        "embedded_file_not_extracted",
                        &page_id,
                        &page_title,
                        context,
                    )?);
                }
            }
            PageContent::Ink(ink) => {
                let recognized = page
                    .ink_recognition()
                    .map(|value| value.text())
                    .unwrap_or_default();
                if !recognized.trim().is_empty() {
                    context.block_added()?;
                    let recognized = context.bounded_text(&recognized, &page_id, &page_title);
                    blocks.push(json!({
                        "kind": "paragraph",
                        "text": recognized,
                        "alignment": "left",
                        "runs": [],
                        "tags": []
                    }));
                }
                let mut strokes = Vec::new();
                collect_ink_strokes(
                    ink,
                    0,
                    &mut ink_budget,
                    context,
                    &page_id,
                    &page_title,
                    &mut strokes,
                )?;
                if !strokes.is_empty() {
                    context.block_added()?;
                    blocks.push(json!({ "kind": "ink", "strokes": strokes }));
                } else {
                    blocks.push(unknown_content_block(
                        "A handwriting drawing was not converted; recognised text, when available, was retained.",
                        "ink_not_extracted",
                        &page_id,
                        &page_title,
                        context,
                    )?);
                }
            }
            PageContent::Unknown => {
                blocks.push(unknown_content_block(
                    "An unsupported OneNote page object was preserved as a warning.",
                    "unknown_content",
                    &page_id,
                    &page_title,
                    context,
                )?);
            }
        }
    }

    Ok(json!({
        "id": page_id,
        "title": page_title,
        "level": page.level().max(0),
        "createdAt": format_time(page.created_time()),
        "updatedAt": format_time(page.updated_time()),
        "author": page.author().map(|value| truncate_chars(value, 256)),
        "blocks": blocks
    }))
}

fn section_value(section: &Section, context: &mut OutputContext) -> Result<Value, HelperError> {
    context.parser_report(section.report(), "section");
    let mut pages = Vec::new();

    for series in section.page_series() {
        for page in series.pages() {
            pages.push(page_value(page, context)?);
        }
    }

    Ok(json!({
        "kind": "section",
        "id": section.file_identity().to_string(),
        "title": truncate_chars(section.display_name(), 512),
        "pages": pages
    }))
}

fn validate_section_group_depth(depth: usize) -> Result<(), HelperError> {
    if depth >= MAX_GROUP_DEPTH {
        return Err(HelperError::new(
            "section_group_depth_exceeded",
            "The OneNote notebook has too many nested section groups.",
        ));
    }
    Ok(())
}

fn section_entries_value(
    entries: &[SectionEntry],
    context: &mut OutputContext,
    depth: usize,
) -> Result<Vec<Value>, HelperError> {
    validate_section_group_depth(depth)?;

    let mut output = Vec::new();
    for entry in entries {
        match entry {
            SectionEntry::Section(section) => {
                output.push(section_value(section, context)?);
            }
            SectionEntry::SectionGroup(group) => {
                let children = section_entries_value(group.entries(), context, depth + 1)?;
                output.push(json!({
                    "kind": "sectionGroup",
                    "id": group.file_identity().to_string(),
                    "title": truncate_chars(group.display_name(), 512),
                    "entries": children
                }));
            }
        }
    }
    Ok(output)
}

// Independent, read-only parser fallback for section files the primary reader cannot parse.
// It also understands the OneDrive/SharePoint revision-store envelope.
const ALTERNATE_READER_MAX_FILE_BYTES: u64 = 512 * 1024 * 1024;
const ALTERNATE_READER_MAX_PAGES: usize = 20_000;
const ALTERNATE_READER_MAX_BLOCKS_PER_PAGE: usize = 10_000;
const ALTERNATE_READER_MAX_TOTAL_BLOCKS: usize = 100_000;
const ALTERNATE_READER_MAX_TABLE_CELLS: usize = 100_000;
const ALTERNATE_READER_MAX_TEXT_BYTES: usize = 4 * 1024 * 1024;

fn read_alternate_store(path: &Path) -> Result<(Vec<u8>, AlternateStore), HelperError> {
    let metadata = fs::metadata(path).map_err(|_| {
        HelperError::new(
            "invalid_one_file",
            "The OneNote section could not be opened.",
        )
    })?;
    if !metadata.is_file() || metadata.len() > ALTERNATE_READER_MAX_FILE_BYTES {
        return Err(HelperError::new(
            "one_file_size_limit",
            "The OneNote section is not a regular file or exceeds the 512 MiB reader limit.",
        ));
    }
    let bytes = fs::read(path).map_err(|_| {
        HelperError::new("invalid_one_file", "The OneNote section could not be read.")
    })?;
    let store = alternate_one_reader::read(&bytes).map_err(|_| {
        HelperError::new(
            "invalid_one_file",
            "Neither OneNote reader could parse the selected section.",
        )
    })?;
    Ok((bytes, store))
}

fn append_alternate_text(target: &mut String, value: &str) {
    for character in value.chars() {
        if target.len() + character.len_utf8() > ALTERNATE_READER_MAX_TEXT_BYTES {
            break;
        }
        target.push(character);
    }
}

fn alternate_plain_text_into(content: &AlternateContent, depth: usize, output: &mut String) {
    if depth > 16 || output.len() >= ALTERNATE_READER_MAX_TEXT_BYTES {
        return;
    }
    match content {
        AlternateContent::Text { runs, .. } => {
            for run in runs {
                append_alternate_text(output, &run.text);
            }
        }
        AlternateContent::Picture { name, alt, .. } => {
            append_alternate_text(output, if alt.trim().is_empty() { name } else { alt });
        }
        AlternateContent::File { name, .. } => append_alternate_text(output, name),
        AlternateContent::Table { rows } => {
            for row in rows {
                for cell in row {
                    for item in cell {
                        alternate_plain_text_into(item, depth + 1, output);
                        append_alternate_text(output, " ");
                    }
                }
            }
        }
    }
}

fn supports_alternate_image_extension(extension: &str) -> bool {
    RASTER_IMAGE_EXTENSIONS.contains(&extension.to_ascii_lowercase().as_str())
}

#[allow(clippy::too_many_arguments)] // Each value is validated separately before use.
fn alternate_attachment(
    store: &AlternateStore,
    bytes: &[u8],
    reference: Option<&str>,
    kind: &str,
    name: &str,
    extension: &str,
    page_id: &str,
    page_title: &str,
    context: &mut OutputContext,
) -> Result<Option<Value>, HelperError> {
    let Some(reference) = reference else {
        return Ok(None);
    };
    let Some(data) = store.file_bytes(bytes, reference) else {
        return Ok(None);
    };
    let Some(extension) = safe_extension(Some(extension)) else {
        return Ok(None);
    };
    if kind == "image" && !supports_alternate_image_extension(&extension) {
        context.warning(
            "attachment",
            Some(page_id),
            Some(page_title),
            "image_format_unsupported",
            "The OneNote image uses a format that Brightdesk Notes cannot safely import; its page text and position remain, but the image itself was skipped.",
        );
        return Ok(None);
    }
    context.add_attachment(
        kind,
        name,
        &extension,
        data.len() as u64,
        Cursor::new(data),
        page_id,
        page_title,
    )
}

fn alternate_block(
    content: &AlternateContent,
    store: &AlternateStore,
    bytes: &[u8],
    page_id: &str,
    page_title: &str,
    context: &mut OutputContext,
) -> Result<Value, HelperError> {
    match content {
        AlternateContent::Text { runs, list, depth } => {
            context.block_added()?;
            let indent = " ".repeat((*depth).min(32) * 2);
            let marker = match list {
                Some(AlternateList::Bullet) => "• ",
                Some(AlternateList::Number) => "1. ",
                None => "",
            };
            let prefix = indent + marker;
            let mut value = prefix.clone();
            for run in runs {
                append_alternate_text(&mut value, &run.text);
            }
            let text = context.bounded_text(&value, page_id, page_title);
            let max_units = text.encode_utf16().count();
            let mut offset = prefix.encode_utf16().count();
            let mut formatted = Vec::new();
            for run in runs {
                let length = run.text.encode_utf16().count();
                if length == 0 {
                    continue;
                }
                let end = offset.saturating_add(length);
                if offset < max_units && end <= max_units {
                    formatted.push(json!({
                        "start": offset,
                        "end": end,
                        "bold": run.bold,
                        "italic": run.italic,
                        "underline": run.underline,
                        "strikethrough": run.strike,
                        "superscript": false,
                        "subscript": false,
                        "link": run.link.as_deref().map(|value| truncate_chars(value, 2_048))
                    }));
                }
                offset = end;
            }
            Ok(json!({
                "kind": "paragraph",
                "text": text,
                "alignment": "left",
                "runs": formatted,
                "tags": []
            }))
        }
        AlternateContent::Table { rows } => {
            context.block_added()?;
            let mut result = Vec::new();
            for row in rows.iter().take(5_000) {
                let mut cells = Vec::new();
                for cell in row.iter().take(1_000) {
                    context.counters.table_cells += 1;
                    if context.counters.table_cells > ALTERNATE_READER_MAX_TABLE_CELLS {
                        return Err(HelperError::new(
                            "table_cell_limit_exceeded",
                            "The OneNote table exceeded the supported cell limit.",
                        ));
                    }
                    let mut text = String::new();
                    for item in cell {
                        alternate_plain_text_into(item, 0, &mut text);
                    }
                    cells.push(Value::String(
                        context.bounded_text(&text, page_id, page_title),
                    ));
                }
                result.push(Value::Array(cells));
            }
            Ok(json!({ "kind": "table", "rows": result }))
        }
        AlternateContent::Picture {
            name,
            alt,
            file,
            ext,
            ..
        } => {
            if let Some(attachment) = alternate_attachment(
                store,
                bytes,
                file.as_deref(),
                "image",
                name,
                ext,
                page_id,
                page_title,
                context,
            )? {
                context.block_added()?;
                return Ok(json!({
                    "kind": "image",
                    "attachmentId": attachment.get("id").cloned().unwrap_or(Value::Null),
                    "altText": truncate_chars(alt, 1_000)
                }));
            }
            unknown_content_block(
                if alt.trim().is_empty() { name } else { alt },
                "image_not_extracted",
                page_id,
                page_title,
                context,
            )
        }
        AlternateContent::File { name, file, ext } => {
            if let Some(attachment) = alternate_attachment(
                store,
                bytes,
                file.as_deref(),
                "file",
                name,
                ext,
                page_id,
                page_title,
                context,
            )? {
                context.block_added()?;
                return Ok(json!({
                    "kind": "embeddedFile",
                    "attachmentId": attachment.get("id").cloned().unwrap_or(Value::Null),
                    "displayName": safe_display_name(name, "file")
                }));
            }
            unknown_content_block(
                &format!(
                    "An embedded file could not be extracted: {}",
                    safe_display_name(name, "file")
                ),
                "embedded_file_not_extracted",
                page_id,
                page_title,
                context,
            )
        }
    }
}

fn alternate_section_value(
    store: &AlternateStore,
    bytes: &[u8],
    title: &str,
    context: &mut OutputContext,
) -> Result<Value, HelperError> {
    let section = alternate_one_reader::section(store);
    if section.recovered {
        context.warning(
            "section",
            None,
            Some(title),
            "section_order_recovered",
            "The section did not declare its normal page order; pages were recovered by stored identities.",
        );
    }
    context.warning(
        "section",
        None,
        Some(title),
        "compatibility_fallback_limits",
        "The fallback preserves supported text, tables, attachments and handwriting. Original timestamps, author details, tags and exact page layout may not be available.",
    );

    let mut pages = Vec::new();
    for (index, page) in section.pages.iter().enumerate() {
        context.counters.pages += 1;
        if context.counters.pages > ALTERNATE_READER_MAX_PAGES {
            return Err(HelperError::new(
                "page_limit_exceeded",
                "The section exceeds the compatibility reader page limit.",
            ));
        }
        let id = format!("{}-page-{}", store.header.file, index + 1);
        let page_title = truncate_chars(
            if page.title.trim().is_empty() {
                "Untitled page"
            } else {
                &page.title
            },
            512,
        );
        let mut blocks = Vec::new();
        for block in page
            .blocks
            .iter()
            .take(ALTERNATE_READER_MAX_BLOCKS_PER_PAGE)
        {
            if context.counters.blocks >= ALTERNATE_READER_MAX_TOTAL_BLOCKS {
                break;
            }
            blocks.push(alternate_block(
                block,
                store,
                bytes,
                &id,
                &page_title,
                context,
            )?);
        }
        if page.blocks.len() > ALTERNATE_READER_MAX_BLOCKS_PER_PAGE
            || context.counters.blocks >= ALTERNATE_READER_MAX_TOTAL_BLOCKS
        {
            context.warning(
                "page",
                Some(&id),
                Some(&page_title),
                "block_limit_exceeded",
                "Additional page content was omitted after the compatibility reader block limit.",
            );
        }
        if !page.ink.strokes.is_empty() {
            let mut strokes = Vec::new();
            let mut points_total = 0usize;
            for stroke in page.ink.strokes.iter().take(MAX_INK_STROKES_PER_PAGE) {
                if stroke.points.len() < 2
                    || stroke.points.len() > MAX_INK_POINTS_PER_STROKE
                    || points_total.saturating_add(stroke.points.len())
                        > MAX_TOTAL_INK_POINTS_PER_PAGE
                {
                    context.warning(
                        "page",
                        Some(&id),
                        Some(&page_title),
                        "ink_stroke_limit",
                        "A handwriting stroke exceeded the supported point limits and was skipped.",
                    );
                    continue;
                }
                let mut points = Vec::new();
                let mut valid = true;
                for point in &stroke.points {
                    if !point.x.is_finite()
                        || !point.y.is_finite()
                        || point.x.abs() > 1_000_000_000.0
                        || point.y.abs() > 1_000_000_000.0
                    {
                        valid = false;
                        break;
                    }
                    points.push(json!([point.x, point.y]));
                }
                if !valid {
                    continue;
                }
                let (red, green, blue) = stroke.colour.unwrap_or((32, 32, 32));
                let raw_width = stroke.width * INK_UNITS_TO_PIXELS_AT_96_DPI;
                let width = if raw_width.is_finite() && raw_width > 0.0 {
                    raw_width.clamp(1.0, 20.0)
                } else {
                    2.0
                };
                strokes.push(json!({
                    "color": format!("#{red:02x}{green:02x}{blue:02x}"),
                    "width": width,
                    "points": points
                }));
                points_total += stroke.points.len();
            }
            if !strokes.is_empty() {
                if context.counters.blocks < ALTERNATE_READER_MAX_TOTAL_BLOCKS {
                    context.block_added()?;
                    blocks.push(json!({ "kind": "ink", "strokes": strokes }));
                } else {
                    context.warning(
                        "page",
                        Some(&id),
                        Some(&page_title),
                        "block_limit_exceeded",
                        "Handwriting was omitted because the import reached its content-block limit.",
                    );
                }
            }
        }
        if page.ink.unread > 0 || page.ink.cut_short {
            context.warning(
                "page",
                Some(&id),
                Some(&page_title),
                "ink_partially_read",
                "Some handwriting or drawing data could not be recovered completely.",
            );
        }
        pages.push(json!({
            "id": id,
            "title": page_title,
            "level": page.level.clamp(1, 3),
            "createdAt": null,
            "updatedAt": null,
            "author": null,
            "blocks": blocks
        }));
    }
    Ok(json!({
        "kind": "section",
        "id": store.header.file.to_string(),
        "title": truncate_chars(title, 512),
        "pages": pages
    }))
}

fn safe_alternate_section_path(root: &Path, name: &str) -> Result<PathBuf, HelperError> {
    let normalised = name.replace('\\', "/");
    let relative = Path::new(&normalised);
    if normalised.is_empty()
        || normalised.len() > 1_024
        || relative.is_absolute()
        || relative
            .components()
            .any(|component| !matches!(component, std::path::Component::Normal(_)))
    {
        return Err(HelperError::new(
            "unsafe_onenote_section_path",
            "The notebook index contains an unsafe section path.",
        ));
    }
    let canonical = root.join(relative).canonicalize().map_err(|_| {
        HelperError::new(
            "missing_onenote_section",
            "A section named by the notebook index could not be opened.",
        )
    })?;
    if !canonical.starts_with(root) || !canonical.is_file() {
        return Err(HelperError::new(
            "unsafe_onenote_section_path",
            "A notebook section path resolves outside the selected folder.",
        ));
    }
    Ok(canonical)
}

fn alternate_notebook_entries(
    toc_path: &Path,
    context: &mut OutputContext,
) -> Result<Vec<Value>, HelperError> {
    let root = toc_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .canonicalize()
        .map_err(|_| {
            HelperError::new(
                "invalid_notebook_folder",
                "The notebook folder could not be resolved.",
            )
        })?;
    let metadata = fs::metadata(toc_path).map_err(|_| {
        HelperError::new("invalid_onetoc2", "The notebook index could not be opened.")
    })?;
    if !metadata.is_file() || metadata.len() > ALTERNATE_READER_MAX_FILE_BYTES {
        return Err(HelperError::new(
            "invalid_onetoc2",
            "The notebook index is not a regular file or exceeds the reader limit.",
        ));
    }
    let bytes = fs::read(toc_path).map_err(|_| {
        HelperError::new("invalid_onetoc2", "The notebook index could not be read.")
    })?;
    let toc = alternate_one_reader::read_toc(&bytes).map_err(|_| {
        HelperError::new(
            "invalid_onetoc2",
            "Neither OneNote reader could parse the selected notebook index.",
        )
    })?;
    if toc.sections.is_empty() {
        return Err(HelperError::new(
            "empty_onenote_notebook",
            "The notebook index contains no direct section entries.",
        ));
    }
    if toc.sections.len() > 500 {
        context.warning(
            "notebook",
            None,
            None,
            "section_limit_exceeded",
            "The compatibility reader can import up to 500 direct sections from this notebook index.",
        );
    }
    if toc
        .sections
        .iter()
        .any(|entry| entry.filename.contains('\\') || entry.filename.contains('/'))
    {
        context.warning(
            "notebook",
            None,
            None,
            "section_groups_not_recovered",
            "Only direct section entries can be recovered by this fallback; nested section-group hierarchy may be unavailable.",
        );
    }

    let mut entries = Vec::new();
    for entry in toc.sections.iter().take(500) {
        let section_path = match safe_alternate_section_path(&root, &entry.filename) {
            Ok(path) => path,
            Err(_) => {
                context.warning(
                    "notebook",
                    None,
                    None,
                    "section_path_skipped",
                    "A section entry was skipped because its path was missing or unsafe.",
                );
                continue;
            }
        };
        match read_alternate_store(&section_path) {
            Ok((section_bytes, store)) => {
                let title = section_path
                    .file_stem()
                    .and_then(|value| value.to_str())
                    .map(|value| truncate_chars(value, 512))
                    .unwrap_or_else(|| "Imported section".to_owned());
                entries.push(alternate_section_value(
                    &store,
                    &section_bytes,
                    &title,
                    context,
                )?);
            }
            Err(_) => context.warning(
                "notebook",
                None,
                None,
                "section_reader_failed",
                "A section entry could not be read by the compatibility reader and was skipped.",
            ),
        }
    }
    if entries.is_empty() {
        return Err(HelperError::new(
            "empty_onenote_notebook",
            "No readable sections were found in the selected notebook.",
        ));
    }
    Ok(entries)
}

#[cfg(test)]
mod alternate_reader_tests {
    use super::*;

    #[test]
    fn alternate_reader_accepts_only_supported_raster_image_extensions() {
        assert!(supports_alternate_image_extension("png"));
        assert!(supports_alternate_image_extension("JPG"));
        assert!(!supports_alternate_image_extension("svg"));
        assert!(!supports_alternate_image_extension("emf"));
    }

    #[test]
    fn alternate_reader_rejects_empty_input() {
        assert!(alternate_one_reader::read(&[]).is_err());
    }

    #[test]
    fn alternate_reader_rejects_parent_paths() {
        assert!(safe_alternate_section_path(Path::new("/tmp"), "../outside.one").is_err());
    }
}

fn run_export_manifest_validation(request: &Request) -> Result<Value, HelperError> {
    let path = validate_staged_input(request)
        .map_err(|error| HelperError::for_protocol(2, error.code, error.message))?;
    let bytes = fs::read(&path).map_err(|_| {
        HelperError::for_protocol(
            2,
            "invalid_export_manifest",
            "The private export manifest could not be read.",
        )
    })?;
    let manifest = export_protocol::parse_export_manifest_bytes(&bytes)
        .map_err(|error| HelperError::for_protocol(2, error.code, error.message))?;
    let page_count = manifest
        .sections
        .iter()
        .map(|section| section.pages.len())
        .sum::<usize>();

    Ok(json!({
        "protocolVersion": 2,
        "status": "ok",
        "warnings": [],
        "result": {
            "kind": "export-manifest-validation",
            "schemaVersion": manifest.schema_version,
            "notebookTitle": manifest.notebook.title,
            "sectionGroups": manifest.section_groups.len(),
            "sections": manifest.sections.len(),
            "pages": page_count,
            "attachments": manifest.attachments.len(),
            "warnings": manifest.warnings.len()
        }
    }))
}

fn run_export_notebook(request: &Request) -> Result<Value, HelperError> {
    let manifest_path = validate_staged_input(request)
        .map_err(|error| HelperError::for_protocol(2, error.code, error.message))?;
    let manifest_bytes = fs::read(&manifest_path).map_err(|_| {
        HelperError::for_protocol(
            2,
            "invalid_export_manifest",
            "The private OneNote export manifest could not be read.",
        )
    })?;
    let manifest = export_protocol::parse_export_manifest_bytes(&manifest_bytes)
        .map_err(|error| HelperError::for_protocol(2, error.code, error.message))?;
    let staging_root = std::env::current_dir()
        .and_then(fs::canonicalize)
        .map_err(|_| {
            HelperError::for_protocol(
                2,
                "invalid_staging_root",
                "The private OneNote export staging folder is unavailable.",
            )
        })?;

    let result = onenote_writer::write_notebook(&manifest, &staging_root)
        .map_err(|error| HelperError::for_protocol(2, error.code, error.message))?;

    Ok(json!({
        "protocolVersion": 2,
        "status": "ok",
        "warnings": [],
        "result": result
    }))
}

fn run_request(request: Request) -> Result<Value, HelperError> {
    match request.operation {
        Operation::ValidateExportManifest => return run_export_manifest_validation(&request),
        Operation::ExportNotebook => return run_export_notebook(&request),
        Operation::InspectSection | Operation::InspectNotebook => {}
    }
    let path = validate_staged_input(&request)?;
    let path_text = path.to_str().ok_or_else(|| {
        HelperError::new(
            "invalid_path",
            "The staged OneNote path is not valid Unicode.",
        )
    })?;
    let typed_path = if cfg!(windows) {
        TypedPath::windows(path_text.as_bytes())
    } else {
        TypedPath::unix(path_text.as_bytes())
    };
    let parser = Parser::new();
    let staging_root = std::env::current_dir()
        .and_then(fs::canonicalize)
        .map_err(|_| {
            HelperError::new(
                "invalid_staging_root",
                "The OneNote staging folder is unavailable.",
            )
        })?;
    let mut context = OutputContext::new(staging_root);

    let result = match request.operation {
        Operation::InspectSection => match parser.parse_section(typed_path) {
            Ok(section) => {
                let entry = section_value(&section, &mut context)?;
                json!({"kind":"section","title":entry.get("title").cloned().unwrap_or(json!("Imported section")),"entries":[entry],"attachments":context.attachments.clone()})
            }
            Err(_) => {
                context.warning("section",None,None,"alternate_reader_fallback","The primary reader could not parse this section; the independent read-only compatibility reader was used.");
                let (bytes, store) = read_alternate_store(&path)?;
                let title = path
                    .file_stem()
                    .and_then(|v| v.to_str())
                    .map(|v| truncate_chars(v, 512))
                    .unwrap_or_else(|| "Imported section".to_owned());
                let entry = alternate_section_value(&store, &bytes, &title, &mut context)?;
                json!({"kind":"section","title":entry.get("title").cloned().unwrap_or(json!("Imported section")),"entries":[entry],"attachments":context.attachments.clone()})
            }
        },
        Operation::InspectNotebook => {
            // Extract .onepkg into private scratch, then parse its sole notebook index.
            let package_scratch =
                if path
                    .extension()
                    .is_some_and(|extension| extension.eq_ignore_ascii_case("onepkg"))
                {
                    let scratch = package::Scratch::new().map_err(|_| HelperError::new(
                    "onepkg_staging_error",
                    "A private temporary folder could not be created for the OneNote package.",
                ))?;
                    package::unpack(&path, &scratch.path).map_err(|_| HelperError::new(
                    "invalid_onepkg",
                    "The selected OneNote package is invalid, unsafe or exceeds the import limits.",
                ))?;
                    Some(scratch)
                } else {
                    None
                };
            let notebook_path = if let Some(scratch) = package_scratch.as_ref() {
                package::find_notebook_toc(&scratch.path).map_err(|_| HelperError::new(
                    "invalid_onepkg",
                    "The OneNote package must contain exactly one notebook index and at least one section file.",
                ))?
            } else {
                path.clone()
            };
            let notebook_path_text = notebook_path.to_str().ok_or_else(|| {
                HelperError::new(
                    "invalid_path",
                    "The staged OneNote notebook index is not valid Unicode.",
                )
            })?;
            let notebook_typed_path = if cfg!(windows) {
                TypedPath::windows(notebook_path_text.as_bytes())
            } else {
                TypedPath::unix(notebook_path_text.as_bytes())
            };
            let title = path
                .file_stem()
                .and_then(|v| v.to_str())
                .map(|v| truncate_chars(v, 512))
                .unwrap_or_else(|| "Imported notebook".to_owned());
            match parser.parse_notebook(notebook_typed_path) {
                Ok(notebook) => {
                    context.parser_report(notebook.report(), "notebook");
                    let entries = section_entries_value(notebook.entries(), &mut context, 0)?;
                    json!({"kind":"notebook","id":notebook.file_identity().to_string(),"title":title,"entries":entries,"attachments":context.attachments.clone()})
                }
                Err(_) => {
                    context.warning("notebook",None,None,"alternate_reader_fallback","The primary reader could not parse this notebook index; direct sections were recovered with the independent read-only reader.");
                    let entries = alternate_notebook_entries(&notebook_path, &mut context)?;
                    json!({"kind":"notebook","title":title,"entries":entries,"attachments":context.attachments.clone()})
                }
            }
        }
        Operation::ValidateExportManifest | Operation::ExportNotebook => {
            unreachable!("protocol-v2 export operations are handled before OneNote import parsing")
        }
    };

    Ok(json!({
        "protocolVersion": request.protocol_version,
        "status": "ok",
        "result": result,
        "warnings": context.warnings
    }))
}

fn emit(value: &Value) -> Result<(), HelperError> {
    let serialized = serde_json::to_vec(value).map_err(|_| {
        HelperError::new(
            "serialization_error",
            "The OneNote helper could not serialize its result.",
        )
    })?;
    if serialized.len() > MAX_RESPONSE_BYTES {
        return Err(HelperError::new(
            "response_too_large",
            "The parsed OneNote result exceeds the helper response limit.",
        ));
    }
    let mut stdout = std::io::stdout().lock();
    stdout
        .write_all(&serialized)
        .and_then(|_| stdout.write_all(b"\n"))
        .map_err(|_| {
            HelperError::new(
                "stdout_error",
                "The OneNote helper could not write its result.",
            )
        })
}

fn emit_error(error: &HelperError, exit_code: i32) -> ! {
    let response = error.response();
    let _ = emit(&response);
    std::process::exit(exit_code);
}

fn main() {
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let request = parse_request()?;
        run_request(request)
    }));

    match result {
        Ok(Ok(response)) => {
            if let Err(error) = emit(&response) {
                emit_error(&error, 2);
            }
        }
        Ok(Err(error)) => emit_error(&error, 2),
        Err(_) => emit_error(
            &HelperError::new(
                "helper_panic",
                "The OneNote helper stopped unexpectedly; no valid output was returned.",
            ),
            101,
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dispatches_version_two_manifest_validation_without_reinterpreting_it_as_import() {
        let bytes = br#"{"protocolVersion":2,"operation":"validate-export-manifest","manifestPath":"__brightdesk_export/request.json"}"#;
        let request = parse_dispatch_request_bytes(bytes)
            .expect("valid v2 manifest validation request should parse");

        assert_eq!(request.protocol_version, 2);
        assert_eq!(request.operation, Operation::ValidateExportManifest);
        assert_eq!(
            request.input_path,
            export_protocol::EXPORT_MANIFEST_RELATIVE_PATH
        );
    }

    #[test]
    fn dispatches_version_two_notebook_export_to_the_writer_operation() {
        let bytes = br#"{ "protocolVersion": 2, "operation": "export-notebook", "manifestPath": "__brightdesk_export/request.json" }"#;
        let request =
            parse_dispatch_request_bytes(bytes).expect("valid v2 export request should dispatch");
        assert_eq!(request.protocol_version, 2);
        assert_eq!(request.operation, Operation::ExportNotebook);
        assert_eq!(
            request.input_path,
            export_protocol::EXPORT_MANIFEST_RELATIVE_PATH
        );
    }

    #[test]
    fn accepts_a_valid_section_request() {
        let bytes =
            br#"{"protocolVersion":1,"operation":"inspect-section","inputPath":"General.one"}"#;
        let request = parse_request_bytes(bytes).expect("valid request should parse");
        assert_eq!(request.operation, Operation::InspectSection);
        assert_eq!(request.input_path, "General.one");
    }

    #[test]
    fn accepts_a_valid_notebook_request() {
        let bytes = br#"{"protocolVersion":1,"operation":"inspect-notebook","inputPath":"Research/Notebook.onetoc2"}"#;
        let request = parse_request_bytes(bytes).expect("valid request should parse");
        assert_eq!(request.operation, Operation::InspectNotebook);
        assert_eq!(request.input_path, "Research/Notebook.onetoc2");
    }

    #[test]
    fn rejects_an_unsupported_protocol_version() {
        let bytes =
            br#"{"protocolVersion":2,"operation":"inspect-section","inputPath":"General.one"}"#;
        assert_eq!(
            parse_request_bytes(bytes).unwrap_err().code,
            "unsupported_protocol"
        );
    }

    #[test]
    fn rejects_unknown_request_fields() {
        let bytes = br#"{"protocolVersion":1,"operation":"inspect-section","inputPath":"General.one","shell":true}"#;
        assert_eq!(
            parse_request_bytes(bytes).unwrap_err().code,
            "invalid_request"
        );
    }

    #[test]
    fn rejects_an_unsupported_operation() {
        let bytes =
            br#"{"protocolVersion":1,"operation":"parse-everything","inputPath":"General.one"}"#;
        assert_eq!(
            parse_request_bytes(bytes).unwrap_err().code,
            "unsupported_operation"
        );
    }

    #[test]
    fn rejects_request_bytes_over_the_limit() {
        let bytes = vec![b' '; MAX_REQUEST_BYTES + 1];
        assert_eq!(
            parse_request_bytes(&bytes).unwrap_err().code,
            "invalid_request"
        );
    }

    #[test]
    fn rejects_absolute_and_traversal_paths() {
        for path in [
            "/tmp/General.one",
            "../outside.one",
            "folder/../../outside.one",
            "C:/outside.one",
            "folder\\General.one",
            "folder//General.one",
        ] {
            assert!(
                validate_relative_input_path(path, Operation::InspectSection).is_err(),
                "{path}"
            );
        }
    }

    #[test]
    fn rejects_operation_and_extension_mismatches() {
        assert!(validate_relative_input_path("General.one", Operation::InspectNotebook).is_err());
        assert!(
            validate_relative_input_path("Notebook.onetoc2", Operation::InspectSection).is_err()
        );
    }

    #[test]
    fn accepts_nested_portable_notebook_paths() {
        assert!(
            validate_relative_input_path("Research/Notebook.onetoc2", Operation::InspectNotebook)
                .is_ok()
        );
        assert!(
            validate_relative_input_path("Research/Notebook.onepkg", Operation::InspectNotebook)
                .is_ok()
        );
    }

    #[test]
    fn rejects_portability_conflicts_in_path_components() {
        for path in [
            "bad\0name.one",
            "bad<name.one",
            "bad|name.one",
            "bad:name.one",
            "folder /name.one",
            "folder/name.one ",
            "folder/name..",
        ] {
            assert!(
                validate_relative_input_path(path, Operation::InspectSection).is_err(),
                "{path}"
            );
        }
    }

    #[test]
    fn preserves_windows_device_names_for_verbatim_staging_paths() {
        // Brightdesk stages Windows paths through the verbatim `\\?\` namespace,
        // so parser-supported OneNote names such as CON.one remain addressable.
        assert!(validate_relative_input_path("CON.one", Operation::InspectSection).is_ok());
        assert!(validate_relative_input_path("NUL.one", Operation::InspectSection).is_ok());
        assert!(
            validate_relative_input_path("Research/COM1.one", Operation::InspectSection).is_ok()
        );
    }

    #[test]
    fn enforces_the_same_section_group_depth_limit_as_the_node_validator() {
        assert!(validate_section_group_depth(MAX_GROUP_DEPTH - 1).is_ok());
        assert_eq!(
            validate_section_group_depth(MAX_GROUP_DEPTH)
                .unwrap_err()
                .code,
            "section_group_depth_exceeded"
        );
    }

    #[test]
    fn sanitises_one_note_attachment_display_names_without_using_them_as_paths() {
        assert_eq!(
            safe_display_name("../../Research/diagram.png", "image"),
            "diagram.png"
        );
        assert_eq!(
            safe_display_name("C:\\notes\\results.pdf", "file"),
            "results.pdf"
        );
        assert_eq!(
            safe_display_name("..\\\\", "file"),
            "OneNote file attachment"
        );
    }

    #[test]
    fn accepts_only_bounded_portable_attachment_extensions() {
        assert_eq!(safe_extension(Some(".PNG")), Some("png".to_owned()));
        assert_eq!(
            extension_from_name("../../image.jpeg"),
            Some("jpeg".to_owned())
        );
        assert_eq!(
            extension_from_name("C:\\notes\\report.pdf"),
            Some("pdf".to_owned())
        );
        assert_eq!(safe_extension(Some("../png")), None);
        assert_eq!(safe_extension(Some("verylongextension")), None);
    }

    #[test]
    fn preserves_a_bounded_versioned_error_envelope() {
        let response = HelperError::new("invalid_path", "The input path is invalid.").response();
        assert_eq!(response["protocolVersion"], PROTOCOL_VERSION);
        assert_eq!(response["status"], "error");
        assert_eq!(response["error"]["code"], "invalid_path");
    }

    #[test]
    fn enforces_per_item_and_total_text_budgets() {
        let mut context = OutputContext::new(std::env::temp_dir());
        for index in 0..4 {
            let source = "a".repeat(MAX_TEXT_CHARS + 1);
            let page_id = format!("page-{index}");
            let text = context.bounded_text(&source, &page_id, "Budget test");
            assert_eq!(text.chars().count(), MAX_TEXT_CHARS);
        }

        let remaining = context.bounded_text("remaining text", "page-5", "Budget test");
        assert!(remaining.is_empty());
        assert_eq!(context.counters.text_chars, MAX_TOTAL_TEXT_CHARS);
        assert_eq!(context.warnings.len(), 5);
    }

    #[test]
    fn rejects_nul_bytes_and_windows_reserved_path_characters() {
        assert!(validate_relative_input_path("bad\0name.one", Operation::InspectSection).is_err());
        assert!(validate_relative_input_path("bad<name.one", Operation::InspectSection).is_err());
        assert!(
            validate_relative_input_path("folder /name.one", Operation::InspectSection).is_err()
        );
        // The app accepts this name too: only a trailing space is not portable.
        assert!(
            validate_relative_input_path("folder/name .one", Operation::InspectSection).is_ok()
        );
    }
}
