use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use tauri::ipc::Channel;
use tauri::{AppHandle, Emitter};

pub const RING_CAPACITY: usize = 256 * 1024;

pub struct RingBuffer {
    data: Vec<u8>,
}

impl RingBuffer {
    pub fn new() -> Self {
        Self { data: Vec::new() }
    }

    pub fn push(&mut self, bytes: &[u8]) {
        self.data.extend_from_slice(bytes);
        if self.data.len() > RING_CAPACITY {
            let mut cut = self.data.len() - RING_CAPACITY;
            while cut < self.data.len() && (self.data[cut] & 0xC0) == 0x80 {
                cut += 1;
            }
            self.data.drain(..cut);
        }
    }

    pub fn snapshot(&self) -> String {
        String::from_utf8_lossy(&self.data).to_string()
    }
}

impl Default for RingBuffer {
    fn default() -> Self {
        Self::new()
    }
}

fn decode_utf8(bytes: &[u8]) -> (String, Vec<u8>) {
    match std::str::from_utf8(bytes) {
        Ok(text) => (text.to_string(), Vec::new()),
        Err(error) if error.error_len().is_some() => {
            (String::from_utf8_lossy(bytes).to_string(), Vec::new())
        }
        Err(error) => {
            let valid = error.valid_up_to();
            (
                String::from_utf8_lossy(&bytes[..valid]).to_string(),
                bytes[valid..].to_vec(),
            )
        }
    }
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SshSpec {
    pub command: String,
    #[serde(default)]
    pub password: String,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionSpec {
    pub cwd: String,
    #[serde(default)]
    pub shell: Option<String>,
    #[serde(default)]
    pub command: Option<String>,
    #[serde(default)]
    pub ssh: Option<SshSpec>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AttachResult {
    pub snapshot: String,
    pub running: bool,
}

struct Stream {
    buffer: RingBuffer,
    channel: Option<Channel<String>>,
    active: bool,
    exited: bool,
}

struct Session {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
    stream: Arc<Mutex<Stream>>,
    pid: Option<u32>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity {
    pub id: String,
    pub running: bool,
    pub busy: bool,
}

/// True when the pty foreground process group is not the shell itself,
/// which means a command or agent owns the terminal.
#[cfg(target_os = "linux")]
fn foreground_busy(pid: Option<u32>) -> bool {
    let Some(pid) = pid else {
        return false;
    };
    let Ok(stat) = std::fs::read_to_string(format!("/proc/{pid}/stat")) else {
        return false;
    };
    let Some((_, rest)) = stat.rsplit_once(')') else {
        return false;
    };
    let fields: Vec<&str> = rest.split_whitespace().collect();
    if fields.len() < 6 {
        return false;
    }
    let pgrp = fields[2].parse::<i32>().unwrap_or(0);
    let tpgid = fields[5].parse::<i32>().unwrap_or(0);
    tpgid > 0 && tpgid != pgrp
}

#[cfg(not(target_os = "linux"))]
fn foreground_busy(_pid: Option<u32>) -> bool {
    false
}

#[cfg(target_os = "linux")]
fn session_pids(session_id: u32) -> Vec<i32> {
    let mut pids = Vec::new();
    let Ok(entries) = std::fs::read_dir("/proc") else {
        return pids;
    };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(pid) = name.to_str().and_then(|value| value.parse::<i32>().ok()) else {
            continue;
        };
        let Ok(stat) = std::fs::read_to_string(entry.path().join("stat")) else {
            continue;
        };
        let Some((_, rest)) = stat.rsplit_once(')') else {
            continue;
        };
        let fields: Vec<&str> = rest.split_whitespace().collect();
        if fields.len() > 3 && fields[3].parse::<u32>().ok() == Some(session_id) {
            pids.push(pid);
        }
    }
    pids
}

fn kill_session(session_id: u32) {
    #[cfg(target_os = "linux")]
    {
        let self_pid = std::process::id();
        if session_id == self_pid {
            return;
        }
        unsafe {
            libc::kill(-(session_id as i32), libc::SIGKILL);
        }
        for pid in session_pids(session_id) {
            if pid as u32 == self_pid {
                continue;
            }
            unsafe {
                libc::kill(pid, libc::SIGKILL);
            }
        }
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = session_id;
    }
}

impl Session {
    fn terminate(&mut self) {
        if let Some(pid) = self.child.process_id() {
            kill_session(pid);
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[derive(Default)]
pub struct PtyManager {
    sessions: Mutex<HashMap<String, Session>>,
}

fn default_shell() -> String {
    std::env::var("SHELL")
        .ok()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "/bin/bash".into())
}

fn home_dir() -> String {
    std::env::var("HOME").unwrap_or_else(|_| "/".into())
}

impl PtyManager {
    pub fn create(
        &self,
        app: &AppHandle,
        id: String,
        spec: SessionSpec,
        cols: u16,
        rows: u16,
        channel: Channel<String>,
    ) -> Result<(), String> {
        self.close(&id);

        let pair = native_pty_system()
            .openpty(PtySize {
                rows: rows.max(1),
                cols: cols.max(1),
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("could not open pty: {e}"))?;

        let shell = spec
            .shell
            .clone()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(default_shell);

        let mut cmd = if let Some(ssh) = spec.ssh.clone() {
            // sshpass reads the password from SSHPASS so it never shows in ps.
            // The whole user command runs through sh so quotes, pipes and flags work.
            let mut ssh_cmd = CommandBuilder::new("sshpass");
            ssh_cmd.arg("-e");
            ssh_cmd.arg("sh");
            ssh_cmd.arg("-c");
            ssh_cmd.arg(ssh.command);
            ssh_cmd.env("SSHPASS", ssh.password);
            ssh_cmd.cwd(home_dir());
            ssh_cmd
        } else {
            let mut local = CommandBuilder::new(&shell);
            local.cwd(&spec.cwd);
            local
        };
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        cmd.env("PATH", crate::agents::shell_path());

        let child = pair
            .slave
            .spawn_command(cmd)
            .map_err(|e| format!("could not start {shell}: {e}"))?;
        let pid = child.process_id();
        drop(pair.slave);

        let mut reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| format!("could not read pty: {e}"))?;
        let mut writer = pair
            .master
            .take_writer()
            .map_err(|e| format!("could not write pty: {e}"))?;

        let stream = Arc::new(Mutex::new(Stream {
            buffer: RingBuffer::new(),
            channel: Some(channel),
            active: true,
            exited: false,
        }));

        let reader_stream = Arc::clone(&stream);
        let exit_handle = app.clone();
        let exit_id = id.clone();
        std::thread::spawn(move || {
            let mut buf = [0u8; 16384];
            let mut pending: Vec<u8> = Vec::new();
            loop {
                match reader.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => {
                        let chunk = &buf[..n];
                        pending.extend_from_slice(chunk);
                        let (text, carry) = decode_utf8(&pending);
                        pending = carry;
                        let mut guard = match reader_stream.lock() {
                            Ok(g) => g,
                            Err(_) => break,
                        };
                        guard.buffer.push(chunk);
                        if let Some(channel) = &guard.channel {
                            let _ = channel.send(text);
                        }
                    }
                    Err(_) => break,
                }
            }
            let still_current = match reader_stream.lock() {
                Ok(mut guard) => {
                    guard.exited = true;
                    guard.active
                }
                Err(_) => false,
            };
            if still_current {
                let _ = exit_handle.emit("terminal-exit", exit_id);
            }
        });

        if let Some(command) = spec.command.as_deref().filter(|c| !c.trim().is_empty()) {
            let _ = writer.write_all(format!("{}\r", command.trim()).as_bytes());
            let _ = writer.flush();
        }

        self.sessions.lock().map_err(|_| "state poisoned".to_string())?.insert(
            id,
            Session {
                master: pair.master,
                writer,
                child,
                stream,
                pid,
            },
        );
        Ok(())
    }

    pub fn activity(&self) -> Vec<Activity> {
        let Ok(sessions) = self.sessions.lock() else {
            return Vec::new();
        };
        sessions
            .iter()
            .map(|(id, session)| {
                let (running, busy) = match session.stream.lock() {
                    Ok(stream) => (
                        !stream.exited,
                        !stream.exited && foreground_busy(session.pid),
                    ),
                    Err(_) => (false, false),
                };
                Activity {
                    id: id.clone(),
                    running,
                    busy,
                }
            })
            .collect()
    }

    pub fn attach(&self, id: &str, channel: Channel<String>) -> Result<AttachResult, String> {
        let sessions = self.sessions.lock().map_err(|_| "state poisoned".to_string())?;
        let session = sessions.get(id).ok_or_else(|| "session not running".to_string())?;
        let mut stream = session.stream.lock().map_err(|_| "state poisoned".to_string())?;
        let snapshot = stream.buffer.snapshot();
        let running = !stream.exited;
        stream.channel = Some(channel);
        Ok(AttachResult { snapshot, running })
    }

    pub fn detach(&self, id: &str) {
        let Ok(sessions) = self.sessions.lock() else {
            return;
        };
        let Some(session) = sessions.get(id) else {
            return;
        };
        let Ok(mut stream) = session.stream.lock() else {
            return;
        };
        stream.channel = None;
    }

    pub fn write(&self, id: &str, data: &str) -> Result<(), String> {
        let mut sessions = self.sessions.lock().map_err(|_| "state poisoned".to_string())?;
        let session = sessions.get_mut(id).ok_or_else(|| "session not running".to_string())?;
        session
            .writer
            .write_all(data.as_bytes())
            .and_then(|_| session.writer.flush())
            .map_err(|e| format!("write failed: {e}"))
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) -> Result<(), String> {
        let sessions = self.sessions.lock().map_err(|_| "state poisoned".to_string())?;
        let session = sessions.get(id).ok_or_else(|| "session not running".to_string())?;
        session
            .master
            .resize(PtySize {
                rows: rows.max(1),
                cols: cols.max(1),
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("resize failed: {e}"))
    }

    pub fn close(&self, id: &str) {
        let mut sessions = match self.sessions.lock() {
            Ok(s) => s,
            Err(_) => return,
        };
        if let Some(mut session) = sessions.remove(id) {
            if let Ok(mut stream) = session.stream.lock() {
                stream.active = false;
                stream.exited = true;
                stream.channel = None;
            }
            session.terminate();
        }
    }

    pub fn close_all(&self) {
        let mut sessions = match self.sessions.lock() {
            Ok(s) => s,
            Err(_) => return,
        };
        for (_, mut session) in sessions.drain() {
            if let Ok(mut stream) = session.stream.lock() {
                stream.active = false;
                stream.exited = true;
                stream.channel = None;
            }
            session.terminate();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ring_keeps_newest_bytes() {
        let mut ring = RingBuffer::new();
        ring.push(&vec![b'a'; RING_CAPACITY]);
        ring.push(b"tail");
        let snapshot = ring.snapshot();
        assert!(snapshot.ends_with("tail"));
        assert_eq!(ring.data.len(), RING_CAPACITY);
    }

    #[test]
    fn decoder_waits_for_split_multibyte_input() {
        let euro = "€".as_bytes();
        let (first, mut carry) = decode_utf8(&euro[..2]);
        assert_eq!(first, "");
        assert_eq!(carry.len(), 2);
        carry.extend_from_slice(&euro[2..]);
        let (second, carry) = decode_utf8(&carry);
        assert_eq!(second, "€");
        assert!(carry.is_empty());
    }

    #[test]
    fn decoder_replaces_invalid_bytes() {
        let (text, carry) = decode_utf8(&[0xff, b'a']);
        assert!(text.contains('a'));
        assert!(carry.is_empty());
    }

    #[test]
    fn ring_trim_lands_inside_multibyte_char() {
        let mut ring = RingBuffer::new();
        ring.push("€".as_bytes());
        ring.push(&vec![b'A'; RING_CAPACITY - 1]);
        let snapshot = ring.snapshot();
        assert!(ring.data.len() <= RING_CAPACITY);
        assert!(ring.data.len() >= RING_CAPACITY - 3);
        assert!(!snapshot.contains('\u{FFFD}'));
        assert!(snapshot.starts_with('A'));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn foreground_process_marks_session_busy() {
        use std::time::Duration;
        let pair = native_pty_system()
            .openpty(PtySize {
                rows: 24,
                cols: 80,
                pixel_width: 0,
                pixel_height: 0,
            })
            .unwrap();
        let mut writer = pair.master.take_writer().unwrap();
        let mut child = pair
            .slave
            .spawn_command(CommandBuilder::new("/bin/sh"))
            .unwrap();
        let pid = child.process_id();

        let wait_for = |expected: bool| {
            for _ in 0..60 {
                if foreground_busy(pid) == expected {
                    return true;
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            false
        };

        assert!(wait_for(false), "idle shell should not be busy");
        writer.write_all(b"sleep 3\n").unwrap();
        writer.flush().unwrap();
        assert!(wait_for(true), "a running child should mark the session busy");

        let _ = child.kill();
        let _ = child.wait();
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn kill_session_stops_hup_ignoring_child() {
        use std::time::Duration;
        let pair = native_pty_system()
            .openpty(PtySize {
                rows: 24,
                cols: 80,
                pixel_width: 0,
                pixel_height: 0,
            })
            .unwrap();
        let mut cmd = CommandBuilder::new("/bin/sh");
        cmd.arg("-c");
        cmd.arg("trap '' HUP; sleep 30");
        let mut child = pair.slave.spawn_command(cmd).unwrap();
        let pid = child.process_id().unwrap();
        assert!(!session_pids(pid).is_empty());
        kill_session(pid);
        let _ = child.wait();
        for _ in 0..40 {
            if session_pids(pid).is_empty() {
                break;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        assert!(session_pids(pid).is_empty());
    }

    #[test]
    fn snapshot_stays_valid_utf8() {
        let mut ring = RingBuffer::new();
        ring.push(&vec![0x41; RING_CAPACITY - 1]);
        ring.push("€".as_bytes());
        ring.push(b"ok");
        let snapshot = ring.snapshot();
        assert!(snapshot.contains('€'));
        assert!(snapshot.ends_with("ok"));
    }
}
