use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Serialize, Clone)]
pub struct Agent {
    pub id: String,
    pub name: String,
    pub binary: String,
    pub available: bool,
}

const AGENTS: [(&str, &str, &str); 4] = [
    ("opencode", "OpenCode", "opencode"),
    ("codex", "Codex", "codex"),
    ("claude", "Claude Code", "claude"),
    ("gemini", "Gemini CLI", "gemini"),
];

fn home() -> PathBuf {
    std::env::var("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("/"))
}

pub fn search_path() -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = std::env::var("PATH")
        .map(|value| std::env::split_paths(&value).collect())
        .unwrap_or_default();

    let mut extra = vec![
        home().join(".local/bin"),
        home().join(".cargo/bin"),
        home().join(".opencode/bin"),
        PathBuf::from("/usr/local/bin"),
        PathBuf::from("/usr/bin"),
        PathBuf::from("/bin"),
    ];
    if let Ok(prefix) = std::env::var("HOMEBREW_PREFIX") {
        extra.push(PathBuf::from(prefix).join("bin"));
    }
    extra.push(PathBuf::from("/home/linuxbrew/.linuxbrew/bin"));

    for dir in extra {
        if !dirs.contains(&dir) {
            dirs.push(dir);
        }
    }
    dirs
}

pub fn shell_path() -> String {
    std::env::join_paths(search_path())
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_default()
}

fn is_executable(path: &Path) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        path.metadata()
            .map(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
            .unwrap_or(false)
    }
    #[cfg(not(unix))]
    {
        path.is_file()
    }
}

pub fn detect() -> Vec<Agent> {
    let dirs = search_path();
    AGENTS
        .iter()
        .map(|(id, name, binary)| Agent {
            id: id.to_string(),
            name: name.to_string(),
            binary: binary.to_string(),
            available: dirs.iter().any(|dir| is_executable(&dir.join(binary))),
        })
        .collect()
}
