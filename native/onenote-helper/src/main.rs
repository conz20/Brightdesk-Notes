use onenote_parser::{
    Parser,
    contents::{Content, NoteTag, OutlineElement, OutlineItem, RichText, Table},
    page::{Page, PageContent},
    section::{Section, SectionEntry},
    warn::Report,
};
use serde_json::{Value, json};
use std::{
    fs,
    io::{Read, Write},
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

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum Operation {
    InspectSection,
    InspectNotebook,
}

#[derive(Debug)]
struct Request {
    operation: Operation,
    input_path: String,
}

#[derive(Debug)]
struct HelperError {
    code: &'static str,
    message: &'static str,
}

impl HelperError {
    fn new(code: &'static str, message: &'static str) -> Self {
        Self { code, message }
    }

    fn response(&self) -> Value {
        json!({
            "protocolVersion": PROTOCOL_VERSION,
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

struct OutputContext {
    warnings: Vec<Value>,
    counters: Counters,
}

impl OutputContext {
    fn new() -> Self {
        Self {
            warnings: Vec::new(),
            counters: Counters::default(),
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

fn truncate_chars(value: &str, maximum: usize) -> String {
    value.chars().take(maximum).collect()
}

fn parse_request() -> Result<Request, HelperError> {
    let mut bytes = Vec::new();
    std::io::stdin()
        .take((MAX_REQUEST_BYTES + 1) as u64)
        .read_to_end(&mut bytes)
        .map_err(|_| HelperError::new("invalid_request", "The OneNote helper could not read its request."))?;
    parse_request_bytes(&bytes)
}

fn parse_request_bytes(bytes: &[u8]) -> Result<Request, HelperError> {
    if bytes.is_empty() || bytes.len() > MAX_REQUEST_BYTES {
        return Err(HelperError::new(
            "invalid_request",
            "The OneNote helper request is empty or exceeds its size limit.",
        ));
    }

    let value: Value = serde_json::from_slice(&bytes)
        .map_err(|_| HelperError::new("invalid_request", "The OneNote helper request is not valid JSON."))?;
    let object = value
        .as_object()
        .ok_or_else(|| HelperError::new("invalid_request", "The OneNote helper request must be a JSON object."))?;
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
        .ok_or_else(|| HelperError::new("invalid_request", "The OneNote helper input path is missing."))?
        .to_owned();

    Ok(Request {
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
        Operation::InspectNotebook if extension != "onetoc2" => Err(HelperError::new(
            "invalid_path",
            "The inspect-notebook operation requires a .onetoc2 file.",
        )),
        _ => Ok(()),
    }
}

fn validate_staged_input(request: &Request) -> Result<PathBuf, HelperError> {
    validate_relative_input_path(&request.input_path, request.operation)?;
    let components: Vec<&str> = request.input_path.split('/').collect();

    let root = std::env::current_dir()
        .and_then(|path| fs::canonicalize(path))
        .map_err(|_| HelperError::new("invalid_staging_root", "The OneNote staging folder is unavailable."))?;

    let mut candidate = root.clone();
    for (index, component) in components.iter().enumerate() {
        candidate.push(component);
        let metadata = fs::symlink_metadata(&candidate)
            .map_err(|_| HelperError::new("missing_input", "A staged OneNote input file could not be found."))?;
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

    let canonical = fs::canonicalize(&candidate)
        .map_err(|_| HelperError::new("invalid_path", "The staged OneNote input could not be resolved."))?;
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
    let format_run = |start: usize, end: usize, style: Option<&onenote_parser::contents::ParagraphStyling>| {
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
    let required_runs = indices.len().max(if indices.is_empty() && utf16_length > 0 { 1 } else { 0 });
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
                runs.push(format_run(start, end, formatting.get(index).or_else(|| formatting.last())));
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

fn collect_outline_items(
    items: &[OutlineItem],
    page_id: &str,
    page_title: &str,
    context: &mut OutputContext,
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
                        Content::EmbeddedFile(file) => {
                            let description = format!(
                                "An embedded file was not extracted: {}",
                                truncate_chars(file.filename(), 300)
                            );
                            blocks.push(unknown_content_block(
                                &description,
                                "embedded_file_not_extracted",
                                page_id,
                                page_title,
                                context,
                            )?);
                        }
                        Content::Ink(_) => {
                            blocks.push(unknown_content_block(
                                "A handwriting drawing was not converted in this import pass.",
                                "ink_not_extracted",
                                page_id,
                                page_title,
                                context,
                            )?);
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
                        depth + 1,
                        blocks,
                    )?;
                }
            }
        }
    }

    Ok(())
}

fn page_value(
    page: &Page,
    context: &mut OutputContext,
) -> Result<Value, HelperError> {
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

    for content in page.contents() {
        match content {
            PageContent::Outline(outline) => {
                collect_outline_items(
                    outline.items(),
                    &page_id,
                    &page_title,
                    context,
                    0,
                    &mut blocks,
                )?;
            }
            PageContent::Image(image) => {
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
            PageContent::EmbeddedFile(file) => {
                let description = format!(
                    "An embedded file was not extracted: {}",
                    truncate_chars(file.filename(), 300)
                );
                blocks.push(unknown_content_block(
                    &description,
                    "embedded_file_not_extracted",
                    &page_id,
                    &page_title,
                    context,
                )?);
            }
            PageContent::Ink(_) => {
                let recognized = page.ink_recognition().map(|value| value.text()).unwrap_or_default();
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
                blocks.push(unknown_content_block(
                    "A handwriting drawing was not converted; recognised text, when available, was retained.",
                    "ink_not_extracted",
                    &page_id,
                    &page_title,
                    context,
                )?);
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


fn section_value(
    section: &Section,
    context: &mut OutputContext,
) -> Result<Value, HelperError> {
    context.parser_report(section.report(), "section");
    let mut pages = Vec::new();

    for series in section.page_series() {
        for page in series.pages() {
            pages.push(page_value(page, context)?);
        }
    }

    Ok(json!({
        "kind": "section",
        "id": Uuid::new_v4().to_string(),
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
                    "id": Uuid::new_v4().to_string(),
                    "title": truncate_chars(group.display_name(), 512),
                    "entries": children
                }));
            }
        }
    }
    Ok(output)
}

fn run_request(request: Request) -> Result<Value, HelperError> {
    let path = validate_staged_input(&request)?;
    let path_text = path
        .to_str()
        .ok_or_else(|| HelperError::new("invalid_path", "The staged OneNote path is not valid Unicode."))?;
    let typed_path = if cfg!(windows) {
        TypedPath::windows(path_text.as_bytes())
    } else {
        TypedPath::unix(path_text.as_bytes())
    };
    let parser = Parser::new();
    let mut context = OutputContext::new();

    let result = match request.operation {
        Operation::InspectSection => {
            let section = parser
                .parse_section(typed_path)
                .map_err(|_| HelperError::new("invalid_one_file", "The selected file could not be parsed as a OneNote section."))?;
            let entry = section_value(&section, &mut context)?;
            json!({
                "kind": "section",
                "title": entry.get("title").cloned().unwrap_or(json!("Imported section")),
                "entries": [entry],
                "attachments": []
            })
        }
        Operation::InspectNotebook => {
            let notebook = parser
                .parse_notebook(typed_path)
                .map_err(|_| HelperError::new("invalid_onetoc2", "The selected file could not be parsed as a OneNote notebook."))?;
            context.parser_report(notebook.report(), "notebook");
            let entries = section_entries_value(notebook.entries(), &mut context, 0)?;
            let title = path
                .file_stem()
                .and_then(|value| value.to_str())
                .map(|value| truncate_chars(value, 512))
                .unwrap_or_else(|| "Imported notebook".to_owned());
            json!({
                "kind": "notebook",
                "title": title,
                "entries": entries,
                "attachments": []
            })
        }
    };

    Ok(json!({
        "protocolVersion": PROTOCOL_VERSION,
        "status": "ok",
        "result": result,
        "warnings": context.warnings
    }))
}

fn emit(value: &Value) -> Result<(), HelperError> {
    let serialized = serde_json::to_vec(value)
        .map_err(|_| HelperError::new("serialization_error", "The OneNote helper could not serialize its result."))?;
    if serialized.len() > MAX_RESPONSE_BYTES {
        return Err(HelperError::new(
            "response_too_large",
            "The parsed OneNote result exceeds the helper response limit.",
        ));
    }
    let mut stdout = std::io::stdout().lock();
    stdout.write_all(&serialized)
        .and_then(|_| stdout.write_all(b"\n"))
        .map_err(|_| HelperError::new("stdout_error", "The OneNote helper could not write its result."))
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
                "parser_panic",
                "The OneNote parser stopped unexpectedly; no page content was imported.",
            ),
            101,
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_a_valid_section_request() {
        let bytes = br#"{"protocolVersion":1,"operation":"inspect-section","inputPath":"General.one"}"#;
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
        let bytes = br#"{"protocolVersion":2,"operation":"inspect-section","inputPath":"General.one"}"#;
        assert_eq!(parse_request_bytes(bytes).unwrap_err().code, "unsupported_protocol");
    }

    #[test]
    fn rejects_unknown_request_fields() {
        let bytes = br#"{"protocolVersion":1,"operation":"inspect-section","inputPath":"General.one","shell":true}"#;
        assert_eq!(parse_request_bytes(bytes).unwrap_err().code, "invalid_request");
    }

    #[test]
    fn rejects_an_unsupported_operation() {
        let bytes = br#"{"protocolVersion":1,"operation":"parse-everything","inputPath":"General.one"}"#;
        assert_eq!(parse_request_bytes(bytes).unwrap_err().code, "unsupported_operation");
    }

    #[test]
    fn rejects_request_bytes_over_the_limit() {
        let bytes = vec![b' '; MAX_REQUEST_BYTES + 1];
        assert_eq!(parse_request_bytes(&bytes).unwrap_err().code, "invalid_request");
    }

    #[test]
    fn rejects_absolute_and_traversal_paths() {
        for path in ["/tmp/General.one", "../outside.one", "folder/../../outside.one", "C:/outside.one", "folder\\General.one", "folder//General.one"] {
            assert!(validate_relative_input_path(path, Operation::InspectSection).is_err(), "{path}");
        }
    }

    #[test]
    fn rejects_operation_and_extension_mismatches() {
        assert!(validate_relative_input_path("General.one", Operation::InspectNotebook).is_err());
        assert!(validate_relative_input_path("Notebook.onetoc2", Operation::InspectSection).is_err());
    }

    #[test]
    fn accepts_nested_portable_notebook_paths() {
        assert!(validate_relative_input_path("Research/Notebook.onetoc2", Operation::InspectNotebook).is_ok());
    }

    #[test]
    fn rejects_portability_conflicts_in_path_components() {
        for path in [
            "bad\0name.one",
            "bad<name.one",
            "bad|name.one",
            "bad:name.one",
            "folder/name .one",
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
        assert!(validate_relative_input_path("Research/COM1.one", Operation::InspectSection).is_ok());
    }

    #[test]
    fn enforces_the_same_section_group_depth_limit_as_the_node_validator() {
        assert!(validate_section_group_depth(MAX_GROUP_DEPTH - 1).is_ok());
        assert_eq!(
            validate_section_group_depth(MAX_GROUP_DEPTH).unwrap_err().code,
            "section_group_depth_exceeded"
        );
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
        let mut context = OutputContext::new();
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
        assert!(validate_relative_input_path("bad\\0name.one", Operation::InspectSection).is_err());
        assert!(validate_relative_input_path("bad<name.one", Operation::InspectSection).is_err());
        assert!(validate_relative_input_path("folder/name .one", Operation::InspectSection).is_err());
    }

}
