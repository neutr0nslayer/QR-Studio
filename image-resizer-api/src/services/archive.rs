use std::collections::HashSet;
use std::fs::File;
use std::io::{Read, Write};
use std::path::Path;

use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

/// Builds a ZIP archive at `zip_path` containing each `(safe_entry_name, source_file_path)`.
pub fn create_batch_zip(entries: &[(String, std::path::PathBuf)], zip_path: &Path) -> Result<(), String> {
    let file = File::create(zip_path).map_err(|_| "Failed to create temporary ZIP archive.".to_string())?;
    let mut writer = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    let mut used_names: HashSet<String> = HashSet::new();

    for (raw_name, src_path) in entries {
        let mut entry_name = raw_name.clone();
        let mut counter = 2usize;
        while used_names.contains(&entry_name) {
            if let Some((stem, ext)) = raw_name.rsplit_once('.') {
                entry_name = format!("{}-{}.{}", stem, counter, ext);
            } else {
                entry_name = format!("{}-{}", raw_name, counter);
            }
            counter += 1;
        }
        used_names.insert(entry_name.clone());

        writer
            .start_file(entry_name, options)
            .map_err(|_| "Failed to add file to ZIP archive.".to_string())?;

        let mut src = File::open(src_path).map_err(|_| "Failed to read processed image for ZIP.".to_string())?;
        let mut buf = Vec::new();
        src.read_to_end(&mut buf)
            .map_err(|_| "Failed to read processed image bytes.".to_string())?;
        writer
            .write_all(&buf)
            .map_err(|_| "Failed to write bytes to ZIP archive.".to_string())?;
    }

    writer
        .finish()
        .map_err(|_| "Failed to finalize ZIP archive.".to_string())?;
    Ok(())
}
