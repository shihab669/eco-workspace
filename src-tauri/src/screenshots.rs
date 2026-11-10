use serde::Serialize;
use std::path::PathBuf;
use std::time::SystemTime;
use tauri::{AppHandle, Manager};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Screenshot {
    pub path: String,
    pub name: String,
}

fn is_image(path: &PathBuf) -> bool {
    matches!(
        path.extension()
            .and_then(|value| value.to_str())
            .map(|value| value.to_ascii_lowercase())
            .as_deref(),
        Some("png" | "jpg" | "jpeg" | "webp")
    )
}

pub fn delete(app: &AppHandle, path: &str) -> Result<(), String> {
    let candidate = std::fs::canonicalize(path).map_err(|e| format!("not a file: {e}"))?;
    let mut roots = Vec::new();
    if let Ok(pictures) = app.path().picture_dir() {
        roots.push(pictures.join("Screenshots"));
    }
    if let Ok(data) = app.path().app_data_dir() {
        roots.push(data.join("screenshots"));
    }
    let allowed = roots.iter().any(|root| {
        std::fs::canonicalize(root)
            .map(|resolved| candidate.starts_with(&resolved))
            .unwrap_or(false)
    });
    if !allowed || !is_image(&candidate) {
        return Err("refusing to delete a file outside the screenshot folders".into());
    }
    std::fs::remove_file(&candidate).map_err(|e| format!("delete failed: {e}"))
}

pub fn list(app: &AppHandle, limit: usize) -> Vec<Screenshot> {
    let mut roots: Vec<PathBuf> = Vec::new();
    if let Ok(pictures) = app.path().picture_dir() {
        roots.push(pictures.join("Screenshots"));
    }
    if let Ok(data) = app.path().app_data_dir() {
        roots.push(data.join("screenshots"));
    }

    let mut found: Vec<(SystemTime, Screenshot)> = Vec::new();
    for root in roots {
        let Ok(entries) = std::fs::read_dir(&root) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !is_image(&path) {
                continue;
            }
            let modified = entry
                .metadata()
                .and_then(|meta| meta.modified())
                .unwrap_or(SystemTime::UNIX_EPOCH);
            let name = path
                .file_name()
                .map(|value| value.to_string_lossy().to_string())
                .unwrap_or_default();
            found.push((
                modified,
                Screenshot {
                    path: path.to_string_lossy().to_string(),
                    name,
                },
            ));
        }
    }

    found.sort_by(|left, right| right.0.cmp(&left.0));
    let mut seen = std::collections::HashSet::new();
    found
        .into_iter()
        .filter(|(_, shot)| seen.insert(shot.path.clone()))
        .take(limit)
        .map(|(_, shot)| shot)
        .collect()
}
