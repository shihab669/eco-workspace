use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn store_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("no app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("could not create app data dir: {e}"))?;
    Ok(dir.join("workspace.json"))
}

pub fn save(app: &AppHandle, snapshot: &Value) -> Result<(), String> {
    let path = store_path(app)?;
    let temp = path.with_extension("json.tmp");
    let body = serde_json::to_vec_pretty(snapshot).map_err(|e| format!("encode failed: {e}"))?;
    fs::write(&temp, body).map_err(|e| format!("write failed: {e}"))?;
    fs::rename(&temp, &path).map_err(|e| format!("rename failed: {e}"))?;
    // The snapshot can hold SSH passwords, so keep it owner-only.
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

pub fn load(app: &AppHandle) -> Option<Value> {
    let path = store_path(app).ok()?;
    let body = fs::read_to_string(path).ok()?;
    serde_json::from_str(&body).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalid_json_is_rejected() {
        let parsed: Result<Value, _> = serde_json::from_str("{not json");
        assert!(parsed.is_err());
    }
}
