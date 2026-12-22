use base64::Engine;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::process::{Command, Stdio};

pub const DEFAULT_SHOTS_DIR: &str = "/www/wwwroot/ecox-shots";
pub const DEFAULT_SHOTS_BASE_URL: &str = "http://187.127.177.102/ecox-shots";

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SshConn {
    pub host: String,
    #[serde(default = "default_port")]
    pub port: u16,
    #[serde(default = "default_user")]
    pub user: String,
    #[serde(default)]
    pub password: String,
}

fn default_port() -> u16 {
    22
}

fn default_user() -> String {
    "root".into()
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShotsTarget {
    pub conn: SshConn,
    #[serde(default)]
    pub dir: String,
    #[serde(default)]
    pub base_url: String,
}

impl ShotsTarget {
    fn dir(&self) -> &str {
        if self.dir.trim().is_empty() {
            DEFAULT_SHOTS_DIR
        } else {
            self.dir.trim_end_matches('/')
        }
    }

    fn base_url(&self) -> &str {
        if self.base_url.trim().is_empty() {
            DEFAULT_SHOTS_BASE_URL
        } else {
            self.base_url.trim_end_matches('/')
        }
    }
}

fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 96
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
        && !name.starts_with('.')
}

fn valid_dir(dir: &str) -> bool {
    dir.starts_with('/')
        && dir
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '.' | '_' | '-'))
        && !dir.contains("..")
}

fn quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

fn run_ssh(conn: &SshConn, script: &str, input: Option<Vec<u8>>) -> Result<String, String> {
    if conn.host.trim().is_empty() || conn.user.trim().is_empty() {
        return Err("ssh host and user are required".into());
    }
    let mut child = Command::new("sshpass")
        .arg("-e")
        .arg("ssh")
        .arg("-p")
        .arg(conn.port.max(1).to_string())
        .arg("-o")
        .arg("StrictHostKeyChecking=accept-new")
        .arg("-o")
        .arg("ConnectTimeout=20")
        .arg("-o")
        .arg("PreferredAuthentications=password,keyboard-interactive,publickey")
        .arg(format!("{}@{}", conn.user, conn.host))
        .arg(script)
        .env("SSHPASS", &conn.password)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("could not run ssh: {e}"))?;

    if let Some(bytes) = input {
        let mut stdin = child.stdin.take().ok_or("ssh stdin unavailable")?;
        stdin
            .write_all(&bytes)
            .map_err(|e| format!("upload stream failed: {e}"))?;
    }
    drop(child.stdin.take());

    let output = child
        .wait_with_output()
        .map_err(|e| format!("ssh failed: {e}"))?;
    if !output.status.success() {
        let error = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "ssh exit {}: {}",
            output.status.code().unwrap_or(-1),
            error.trim()
        ));
    }
    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}

fn upload(target: &ShotsTarget, name: &str, bytes: &[u8]) -> Result<String, String> {
    if !valid_name(name) {
        return Err(format!("invalid screenshot name: {name}"));
    }
    if !valid_dir(target.dir()) {
        return Err(format!("invalid screenshots directory: {}", target.dir()));
    }
    let path = format!("{}/{}", target.dir(), name);
    let script = format!(
        "set -e; mkdir -p {}; cat > {}; chmod 644 {}; (chown www:www {} 2>/dev/null || chown www-data:www-data {} 2>/dev/null || true)",
        quote(target.dir()),
        quote(&path),
        quote(&path),
        quote(&path),
        quote(&path),
    );
    run_ssh(&target.conn, &script, Some(bytes.to_vec()))?;
    Ok(format!("{}/{}", target.base_url(), name))
}

#[tauri::command]
pub async fn remote_upload_file(
    target: ShotsTarget,
    path: String,
    name: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = std::fs::read(&path).map_err(|e| format!("could not read {path}: {e}"))?;
        upload(&target, &name, &bytes)
    })
    .await
    .map_err(|e| format!("upload task failed: {e}"))?
}

#[tauri::command]
pub async fn remote_upload_base64(
    target: ShotsTarget,
    name: String,
    data: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(data.as_bytes())
            .map_err(|e| format!("invalid image data: {e}"))?;
        upload(&target, &name, &bytes)
    })
    .await
    .map_err(|e| format!("upload task failed: {e}"))?
}

#[tauri::command]
pub async fn remote_delete_file(target: ShotsTarget, name: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        if !valid_name(&name) {
            return Err(format!("invalid screenshot name: {name}"));
        }
        if !valid_dir(target.dir()) {
            return Err(format!("invalid screenshots directory: {}", target.dir()));
        }
        let path = format!("{}/{}", target.dir(), name);
        run_ssh(&target.conn, &format!("rm -f {}", quote(&path)), None)?;
        Ok(())
    })
    .await
    .map_err(|e| format!("delete task failed: {e}"))?
}

#[tauri::command]
pub async fn remote_delete_all(target: ShotsTarget) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        if !valid_dir(target.dir()) {
            return Err(format!("invalid screenshots directory: {}", target.dir()));
        }
        let script = format!(
            "set -e; find {} -maxdepth 1 -type f \\( -name '*.png' -o -name '*.jpg' -o -name '*.jpeg' -o -name '*.webp' \\) -delete",
            quote(target.dir())
        );
        run_ssh(&target.conn, &script, None)?;
        Ok(())
    })
    .await
    .map_err(|e| format!("delete task failed: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_names_that_could_escape_the_directory() {
        assert!(!valid_name("../etc/passwd"));
        assert!(!valid_name("a b.png"));
        assert!(!valid_name(""));
        assert!(!valid_name(".hidden"));
        assert!(valid_name("ecox-1700000000-ab12cd.png"));
    }

    #[test]
    fn rejects_directories_with_parent_segments() {
        assert!(!valid_dir("/var/../etc"));
        assert!(!valid_dir("relative/dir"));
        assert!(!valid_dir("/var/www/$(id)"));
        assert!(valid_dir(DEFAULT_SHOTS_DIR));
    }

    #[test]
    fn target_defaults_to_the_direct_ip_shots_url() {
        let target = ShotsTarget {
            conn: SshConn {
                host: "127.0.0.1".into(),
                port: 22,
                user: "root".into(),
                password: String::new(),
            },
            dir: String::new(),
            base_url: String::new(),
        };
        assert_eq!(target.dir(), DEFAULT_SHOTS_DIR);
        assert_eq!(target.base_url(), "http://187.127.177.102/ecox-shots");
    }
}
