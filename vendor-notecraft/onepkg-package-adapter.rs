// Adapted from AlienTechSoftware/NoteCraft crates/import/src/package.rs.
// Upstream revision reviewed: 930c6b3326ac4c809aac272b7b4426acacdc661f.
// Original MIT notice: vendor-notecraft/LICENSES/NOTECRAFT-IMPORT-MIT.txt; see THIRD_PARTY_NOTICES.md.
//! Bounded extraction of local OneNote CAB packages.
//! The source algorithm is adapted under MIT; Brightdesk-specific path and size guards apply.

use std::collections::HashSet;
use std::fs;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

pub const MAX_FILES: usize = 10_000;
pub const MAX_FILE_BYTES: u64 = 128 * 1024 * 1024;
pub const MAX_TOTAL_BYTES: u64 = 256 * 1024 * 1024;
pub const MAX_PATH_DEPTH: usize = 32;
pub const MAX_ENTRIES: usize = 20_000;

static SCRATCH_COUNT: AtomicU64 = AtomicU64::new(0);

pub struct Scratch {
    pub path: PathBuf,
}

impl Scratch {
    pub fn new() -> Result<Scratch, String> {
        let base = std::env::temp_dir();
        fs::create_dir_all(&base).map_err(|_| "temporary folder unavailable".to_owned())?;
        loop {
            let sequence = SCRATCH_COUNT.fetch_add(1, Ordering::Relaxed);
            let path = base.join(format!(
                "brightdesk-onepkg-{}-{sequence}",
                std::process::id()
            ));
            match fs::create_dir(&path) {
                Ok(()) => {
                    #[cfg(unix)]
                    {
                        use std::os::unix::fs::PermissionsExt;
                        if fs::set_permissions(&path, fs::Permissions::from_mode(0o700)).is_err() {
                            let _ = fs::remove_dir(&path);
                            return Err(
                                "private temporary folder permissions could not be set".to_owned()
                            );
                        }
                    }
                    return Ok(Scratch { path });
                }
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(_) => return Err("private temporary folder could not be created".to_owned()),
            }
        }
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

pub fn safe_name(name: &str) -> Option<PathBuf> {
    if name.is_empty() || name.len() > 1_024 || name.starts_with('/') || name.starts_with('\\') {
        return None;
    }
    let parts: Vec<&str> = name.split(['/', '\\']).collect();
    if parts.is_empty() || parts.len() > MAX_PATH_DEPTH {
        return None;
    }
    let mut output = PathBuf::new();
    for part in parts {
        if part.is_empty()
            || part == "."
            || part == ".."
            || part.len() > 255
            || part.ends_with(' ')
            || part.ends_with('.')
            || part.contains(':')
            || part.chars().any(char::is_control)
            || part
                .chars()
                .any(|c| matches!(c, '<' | '>' | '"' | '|' | '?' | '*'))
        {
            return None;
        }
        let stem = part.split('.').next().unwrap_or("").to_ascii_uppercase();
        if matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
            || (stem.len() == 4
                && (stem.starts_with("COM") || stem.starts_with("LPT"))
                && stem
                    .as_bytes()
                    .get(3)
                    .is_some_and(|b| (b'1'..=b'9').contains(b)))
        {
            return None;
        }
        let component = Path::new(part);
        if component.components().count() != 1
            || !matches!(component.components().next(), Some(Component::Normal(_)))
        {
            return None;
        }
        output.push(part);
    }
    Some(output)
}

fn portable_key(path: &Path) -> String {
    path.components()
        .filter_map(|part| part.as_os_str().to_str())
        .collect::<Vec<_>>()
        .join("/")
        .to_lowercase()
}

pub fn unpack(package: &Path, into: &Path) -> Result<usize, String> {
    let package_metadata = fs::symlink_metadata(package)
        .map_err(|_| "selected OneNote package could not be opened".to_owned())?;
    if !package_metadata.is_file() || package_metadata.file_type().is_symlink() {
        return Err("selected OneNote package must be a regular file".to_owned());
    }
    let root_metadata = fs::symlink_metadata(into)
        .map_err(|_| "private extraction folder is unavailable".to_owned())?;
    if !root_metadata.is_dir() || root_metadata.file_type().is_symlink() {
        return Err("package extraction folder is not a regular directory".to_owned());
    }
    if fs::read_dir(into)
        .map_err(|_| "package extraction folder could not be read".to_owned())?
        .next()
        .is_some()
    {
        return Err("package extraction folder must be empty".to_owned());
    }

    let file =
        fs::File::open(package).map_err(|_| "OneNote package could not be read".to_owned())?;
    let mut cabinet = cab::Cabinet::new(file)
        .map_err(|_| "selected file is not a readable OneNote CAB package".to_owned())?;
    let entries: Vec<(String, u64)> = cabinet
        .folder_entries()
        .flat_map(|folder| {
            folder.file_entries().map(|entry| {
                (
                    entry.name().to_owned(),
                    u64::from(entry.uncompressed_size()),
                )
            })
        })
        .collect();
    if entries.is_empty() || entries.len() > MAX_FILES {
        return Err("OneNote package is empty or exceeds the file-count limit".to_owned());
    }

    let mut total_bytes = 0_u64;
    let mut planned = Vec::with_capacity(entries.len());
    let mut file_keys = HashSet::with_capacity(entries.len());
    let mut directory_keys = HashSet::new();
    for (name, size) in entries {
        if size > MAX_FILE_BYTES {
            return Err("a OneNote package member exceeds the per-file size limit".to_owned());
        }
        total_bytes = total_bytes
            .checked_add(size)
            .ok_or_else(|| "OneNote package size is invalid".to_owned())?;
        if total_bytes > MAX_TOTAL_BYTES {
            return Err("OneNote package exceeds the total extracted-size limit".to_owned());
        }
        let relative = safe_name(&name)
            .ok_or_else(|| "OneNote package contains an unsafe or non-portable path".to_owned())?;
        let key = portable_key(&relative);
        if !file_keys.insert(key.clone()) {
            return Err("OneNote package contains duplicate or case-colliding paths".to_owned());
        }
        let components: Vec<_> = key.split('/').collect();
        for index in 1..components.len() {
            directory_keys.insert(components[..index].join("/"));
        }
        planned.push((name, relative, size));
    }
    if file_keys.iter().any(|key| directory_keys.contains(key)) {
        return Err("OneNote package contains a file/directory path collision".to_owned());
    }

    let file_count = planned.len();
    for (name, relative, declared_size) in planned {
        let target = into.join(&relative);
        let parent = target
            .parent()
            .ok_or_else(|| "OneNote package destination path is invalid".to_owned())?;
        fs::create_dir_all(parent)
            .map_err(|_| "OneNote package folder could not be created".to_owned())?;
        let mut output = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&target)
            .map_err(|_| {
                "OneNote package file could not be created without overwriting".to_owned()
            })?;
        let reader = cabinet
            .read_file(&name)
            .map_err(|_| "OneNote package member could not be decompressed".to_owned())?;
        let mut limited = reader.take(declared_size.saturating_add(1));
        let mut buffer = [0_u8; 64 * 1024];
        let mut written = 0_u64;
        loop {
            let count = limited
                .read(&mut buffer)
                .map_err(|_| "OneNote package member could not be decompressed".to_owned())?;
            if count == 0 {
                break;
            }
            written = written
                .checked_add(
                    u64::try_from(count)
                        .map_err(|_| "OneNote package member is too large".to_owned())?,
                )
                .ok_or_else(|| "OneNote package member is too large".to_owned())?;
            if written > declared_size || written > MAX_FILE_BYTES {
                return Err("OneNote package member exceeded its declared size".to_owned());
            }
            output
                .write_all(&buffer[..count])
                .map_err(|_| "OneNote package member could not be written".to_owned())?;
        }
        if written != declared_size {
            return Err("OneNote package member was incomplete".to_owned());
        }
        output
            .flush()
            .map_err(|_| "OneNote package member could not be finalised".to_owned())?;
    }
    Ok(file_count)
}

pub fn find_notebook_toc(root: &Path) -> Result<PathBuf, String> {
    fn walk(
        directory: &Path,
        depth: usize,
        entries_seen: &mut usize,
        toc_files: &mut Vec<PathBuf>,
        section_count: &mut usize,
    ) -> Result<(), String> {
        if depth > MAX_PATH_DEPTH {
            return Err("OneNote package folder nesting exceeds the import limit".to_owned());
        }
        let mut entries = fs::read_dir(directory)
            .map_err(|_| "extracted OneNote package folder could not be read".to_owned())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|_| "extracted OneNote package entry could not be read".to_owned())?;
        entries.sort_by_key(|entry| entry.file_name());
        for entry in entries {
            *entries_seen += 1;
            if *entries_seen > MAX_ENTRIES {
                return Err("OneNote package contains too many directory entries".to_owned());
            }
            let metadata = fs::symlink_metadata(entry.path())
                .map_err(|_| "extracted OneNote package entry could not be inspected".to_owned())?;
            if metadata.file_type().is_symlink() {
                return Err("symbolic links are not allowed in a OneNote package".to_owned());
            }
            if metadata.is_dir() {
                walk(
                    &entry.path(),
                    depth + 1,
                    entries_seen,
                    toc_files,
                    section_count,
                )?;
            } else if metadata.is_file() {
                match entry
                    .path()
                    .extension()
                    .and_then(|extension| extension.to_str())
                {
                    Some(extension) if extension.eq_ignore_ascii_case("onetoc2") => {
                        toc_files.push(entry.path())
                    }
                    Some(extension) if extension.eq_ignore_ascii_case("one") => *section_count += 1,
                    _ => {}
                }
            } else {
                return Err("OneNote package contains a special file".to_owned());
            }
        }
        Ok(())
    }

    let mut toc_files = Vec::new();
    let mut section_count = 0;
    let mut entries_seen = 0;
    walk(
        root,
        0,
        &mut entries_seen,
        &mut toc_files,
        &mut section_count,
    )?;
    if toc_files.len() != 1 || section_count == 0 {
        return Err(
            "OneNote package must contain exactly one index and at least one section".to_owned(),
        );
    }
    toc_files
        .pop()
        .ok_or_else(|| "OneNote package index is missing".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn temporary_directory() -> PathBuf {
        let path = std::env::temp_dir().join(format!(
            "brightdesk-onepkg-test-{}-{}",
            std::process::id(),
            SCRATCH_COUNT.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir(&path).expect("test temporary directory");
        path
    }

    #[test]
    fn accepts_safe_nested_paths_and_rejects_traversal_and_platform_names() {
        assert_eq!(
            safe_name("Research/Section.one"),
            Some(PathBuf::from("Research").join("Section.one"))
        );
        assert!(safe_name("..\\escape.one").is_none());
        assert!(safe_name("/absolute.one").is_none());
        assert!(safe_name("C:\\outside.one").is_none());
        assert!(safe_name("folder/../outside.one").is_none());
        assert!(safe_name("folder/CON.one").is_none());
        assert!(safe_name("folder /name.one").is_none());
        assert!(safe_name("folder/name.one ").is_none());
        // Windows only strips spaces at the end of a name, so OneNote can create this one.
        assert!(safe_name("folder/name .one").is_some());
    }

    #[test]
    fn scratch_folders_are_unique_and_removed_when_dropped() {
        let first = Scratch::new().expect("first scratch");
        let second = Scratch::new().expect("second scratch");
        assert_ne!(first.path, second.path);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(&first.path)
                    .expect("scratch metadata")
                    .permissions()
                    .mode()
                    & 0o777,
                0o700
            );
        }
        let first_path = first.path.clone();
        drop(first);
        assert!(!first_path.exists());
        drop(second);
    }

    #[test]
    fn rejects_junk_cabinets_without_creating_extraction_files() {
        let directory = temporary_directory();
        let package = directory.join("junk.onepkg");
        fs::write(&package, b"not a CAB").expect("write junk package");
        let scratch = Scratch::new().expect("scratch");
        assert!(unpack(&package, &scratch.path).is_err());
        assert_eq!(fs::read_dir(&scratch.path).expect("scratch").count(), 0);
        drop(scratch);
        fs::remove_dir_all(directory).expect("remove test directory");
    }

    #[test]
    fn extracts_a_small_safe_cabinet_and_finds_its_notebook_index() {
        let directory = temporary_directory();
        let package_path = directory.join("notebook.onepkg");
        let mut builder = cab::CabinetBuilder::new();
        let folder = builder.add_folder(cab::CompressionType::None);
        folder.add_file("Notebook.onetoc2");
        folder.add_file("Research\\Section.one");
        let mut writer = builder
            .build(fs::File::create(&package_path).expect("package file"))
            .expect("cabinet");
        let mut index = 0;
        let payloads: [&[u8]; 2] = [b"notebook-index", b"section-file"];
        while let Some(mut file) = writer.next_file().expect("next file") {
            file.write_all(payloads[index]).expect("write CAB member");
            index += 1;
        }
        writer.finish().expect("finish CAB");
        assert_eq!(index, 2);
        let scratch = Scratch::new().expect("scratch");
        assert_eq!(unpack(&package_path, &scratch.path), Ok(2));
        let toc = find_notebook_toc(&scratch.path).expect("notebook index");
        assert!(toc.ends_with("Notebook.onetoc2"));
        assert_eq!(fs::read(toc).expect("toc"), b"notebook-index");
        assert!(scratch.path.join("Research").join("Section.one").is_file());
        drop(scratch);
        fs::remove_dir_all(directory).expect("remove test directory");
    }

    #[test]
    fn rejects_hostile_cabinet_member_paths_before_writing_anything() {
        let directory = temporary_directory();
        let package_path = directory.join("hostile.onepkg");
        let mut builder = cab::CabinetBuilder::new();
        builder
            .add_folder(cab::CompressionType::None)
            .add_file("..\\escaped.one");
        let mut writer = builder
            .build(fs::File::create(&package_path).expect("package file"))
            .expect("cabinet");
        while let Some(mut file) = writer.next_file().expect("next file") {
            file.write_all(b"escape attempt").expect("write CAB member");
        }
        writer.finish().expect("finish CAB");
        let scratch = Scratch::new().expect("scratch");
        assert!(unpack(&package_path, &scratch.path).is_err());
        assert_eq!(fs::read_dir(&scratch.path).expect("scratch").count(), 0);
        drop(scratch);
        fs::remove_dir_all(directory).expect("remove test directory");
    }
}
