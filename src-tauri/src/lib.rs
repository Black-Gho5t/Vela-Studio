mod flutter_installer;
mod ast_parser;
mod git_engine;
mod search_engine;

use serde::{Deserialize, Serialize};
use std::process::Stdio;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{ChildStdin, Command as TokioCommand};

#[derive(Serialize, Deserialize)]
struct FileNode {
    id: String,
    name: String,
    path: String,
    #[serde(rename = "type")]
    node_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    children: Option<Vec<FileNode>>,
}

struct LspState {
    stdin: Arc<tokio::sync::Mutex<Option<ChildStdin>>>,
}

struct FlutterDaemonState {
    stdin: Arc<tokio::sync::Mutex<Option<ChildStdin>>>,
    child: Arc<tokio::sync::Mutex<Option<tokio::process::Child>>>,
}

struct TerminalState {
    writer: Arc<tokio::sync::Mutex<Option<Box<dyn std::io::Write + Send>>>>,
    pty_pair: Arc<tokio::sync::Mutex<Option<portable_pty::PtyPair>>>,
}

struct FsWatcherState {
    watcher: Arc<tokio::sync::Mutex<Option<notify::RecommendedWatcher>>>,
}


fn resolve_dart_path() -> String {
    if let Some(flutter_bin) = flutter_installer::get_flutter_bin() {
        // If flutter bin is found, dart is usually next to it in bin/cache/dart-sdk/bin
        // but flutter bin itself can invoke dart, or we just look up dart in the standard flutter cache:
        let mut path = std::path::PathBuf::from(flutter_bin);
        path.pop(); // remove 'flutter' or 'flutter.bat'
        path.push("cache");
        path.push("dart-sdk");
        path.push("bin");
        path.push(if cfg!(target_os = "windows") { "dart.exe" } else { "dart" });
        if path.exists() {
            return path.to_string_lossy().to_string();
        }
    }
    // Fallback to naive 'dart'
    "dart".to_string()
}

fn resolve_flutter_path() -> String {
    flutter_installer::get_flutter_bin().unwrap_or_else(|| "flutter".to_string())
}

#[tauri::command]
async fn start_lsp(app: AppHandle, state: State<'_, LspState>) -> Result<(), String> {
    let dart_path = resolve_dart_path();
    println!("💡 Resolved Dart Path: {}", dart_path);

    let mut tokio_cmd = if cfg!(target_os = "windows") && dart_path.to_lowercase().ends_with(".bat") {
        let mut c = TokioCommand::new("cmd");
        c.arg("/C").arg(&dart_path);
        c
    } else {
        TokioCommand::new(&dart_path)
    };

    let mut child = tokio_cmd
        .arg("language-server")
        .arg("--protocol=lsp")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to start Dart LSP: {}", e))?;

    let stdin = child.stdin.take().ok_or("Failed to open stdin")?;
    let stdout = child.stdout.take().ok_or("Failed to open stdout")?;
    let stderr = child.stderr.take().ok_or("Failed to open stderr")?;

    let mut state_stdin = state.stdin.lock().await;
    *state_stdin = Some(stdin);

    // Read stdout
    let app_handle = app.clone();
    tokio::spawn(async move {
        use tokio::io::AsyncReadExt;
        let mut reader = BufReader::new(stdout);
        loop {
            let mut line = String::new();
            let mut content_length = None;

            // Read headers until we hit empty line (\r\n)
            loop {
                line.clear();
                match reader.read_line(&mut line).await {
                    Ok(0) => return, // EOF
                    Ok(_) => {
                        let trimmed = line.trim();
                        if trimmed.is_empty() {
                            break; // End of headers
                        }
                        if trimmed.to_lowercase().starts_with("content-length:") {
                            if let Some(len_str) = trimmed.split(':').nth(1) {
                                if let Ok(len) = len_str.trim().parse::<usize>() {
                                    content_length = Some(len);
                                }
                            }
                        }
                    }
                    Err(e) => {
                        eprintln!("LSP Read Line Error: {}", e);
                        return;
                    }
                }
            }

            // Read body based on Content-Length
            if let Some(len) = content_length {
                let mut body_buf = vec![0u8; len];
                match reader.read_exact(&mut body_buf).await {
                    Ok(_) => {
                        match String::from_utf8(body_buf) {
                            Ok(msg) => {
                                let _ = app_handle.emit("lsp-stdout-message", msg);
                            }
                            Err(e) => {
                                eprintln!("LSP UTF-8 Decode Error: {}", e);
                            }
                        }
                    }
                    Err(e) => {
                        eprintln!("LSP Read Exact Error: {}", e);
                        return;
                    }
                }
            }
        }
    });

    // Read stderr line-by-line
    let app_handle = app.clone();
    tokio::spawn(async move {
        let mut reader = BufReader::new(stderr);
        let mut line = String::new();
        while let Ok(n) = reader.read_line(&mut line).await {
            if n == 0 {
                break;
            }
            let _ = app_handle.emit("lsp-stderr", line.clone());
            line.clear();
        }
    });

    Ok(())
}

#[tauri::command]
async fn send_lsp_message(state: State<'_, LspState>, message: String) -> Result<(), String> {
    let mut stdin_lock = state.stdin.lock().await;
    if let Some(stdin) = stdin_lock.as_mut() {
        let formatted = format!("Content-Length: {}\r\n\r\n{}", message.len(), message);
        stdin
            .write_all(formatted.as_bytes())
            .await
            .map_err(|e| e.to_string())?;
        stdin.flush().await.map_err(|e| e.to_string())?;
        Ok(())
    } else {
        Err("LSP not started".to_string())
    }
}

#[tauri::command]
async fn start_terminal(
    app: AppHandle,
    state: State<'_, TerminalState>,
    cols: u16,
    rows: u16,
    cwd: Option<String>,
) -> Result<(), String> {
    {
        let pair_lock = state.pty_pair.lock().await;
        if pair_lock.is_some() {
            return Ok(());
        }
    }

    use portable_pty::{native_pty_system, CommandBuilder, PtySize};
    use std::io::Read;

    let pty_system = native_pty_system();
    let pty_pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())?;

    let shell = if cfg!(target_os = "windows") {
        "powershell.exe".to_string()
    } else {
        std::env::var("SHELL").unwrap_or_else(|_| {
            if std::path::Path::new("/bin/bash").exists() {
                "/bin/bash".to_string()
            } else {
                "/bin/sh".to_string()
            }
        })
    };

    let mut cmd = CommandBuilder::new(&shell);
    if !cfg!(target_os = "windows") {
        cmd.arg("-l");
    }
    if let Some(dir) = cwd {
        cmd.cwd(dir);
    }

    let _child = pty_pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
    let reader = pty_pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pty_pair.master.take_writer().map_err(|e| e.to_string())?;

    let mut state_writer = state.writer.lock().await;
    *state_writer = Some(writer);

    let mut state_pair = state.pty_pair.lock().await;
    *state_pair = Some(pty_pair);

    let pty_pair_clone = state.pty_pair.clone();
    let writer_clone = state.writer.clone();

    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<Vec<u8>>();
    let app_handle_emit = app.clone();

    // Throttled IPC emitter at max 60 Hz (~16ms) to avoid saturating UI thread during high-output commands
    tokio::spawn(async move {
        let mut accumulator = Vec::new();
        let mut interval = tokio::time::interval(std::time::Duration::from_millis(16));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

        loop {
            tokio::select! {
                maybe_chunk = rx.recv() => {
                    match maybe_chunk {
                        Some(chunk) => {
                            accumulator.extend_from_slice(&chunk);
                            // If buffer exceeds 64KB, flush immediately to avoid latency spikes
                            if accumulator.len() >= 64 * 1024 {
                                let text = String::from_utf8_lossy(&accumulator).to_string();
                                accumulator.clear();
                                let _ = app_handle_emit.emit("terminal-stdout", text);
                            }
                        }
                        None => {
                            if !accumulator.is_empty() {
                                let text = String::from_utf8_lossy(&accumulator).to_string();
                                let _ = app_handle_emit.emit("terminal-stdout", text);
                            }
                            break;
                        }
                    }
                }
                _ = interval.tick() => {
                    if !accumulator.is_empty() {
                        let text = String::from_utf8_lossy(&accumulator).to_string();
                        accumulator.clear();
                        let _ = app_handle_emit.emit("terminal-stdout", text);
                    }
                }
            }
        }
    });

    tokio::task::spawn_blocking(move || {
        let mut reader = reader;
        let mut buffer = [0u8; 4096];
        while let Ok(n) = reader.read(&mut buffer) {
            if n == 0 {
                break;
            }
            if tx.send(buffer[..n].to_vec()).is_err() {
                break;
            }
        }
        drop(tx);
        if let Ok(mut pair) = pty_pair_clone.try_lock() {
            *pair = None;
        }
        if let Ok(mut w) = writer_clone.try_lock() {
            *w = None;
        }
    });

    Ok(())
}

#[tauri::command]
async fn write_terminal(state: State<'_, TerminalState>, data: String) -> Result<(), String> {
    use std::io::Write;
    let mut writer_lock = state.writer.lock().await;
    if let Some(writer) = writer_lock.as_mut() {
        writer
            .write_all(data.as_bytes())
            .map_err(|e| e.to_string())?;
        writer.flush().map_err(|e| e.to_string())?;
        Ok(())
    } else {
        Err("Terminal not started".to_string())
    }
}

#[tauri::command]
async fn resize_terminal(
    state: State<'_, TerminalState>,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    use portable_pty::PtySize;
    let pair_lock = state.pty_pair.lock().await;
    if let Some(pair) = pair_lock.as_ref() {
        pair.master
            .resize(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| e.to_string())?;
        Ok(())
    } else {
        Err("Terminal not started".to_string())
    }
}

#[tauri::command]
async fn get_git_branch(path: String) -> Result<String, String> {
    use std::process::Command;

    let expanded_path = if path.starts_with('~') {
        if let Some(home) = std::env::var("HOME")
            .ok()
            .or_else(|| std::env::var("USERPROFILE").ok())
        {
            path.replacen("~", &home, 1)
        } else {
            path.clone()
        }
    } else {
        path.clone()
    };

    let output = Command::new("git")
        .arg("-C")
        .arg(&expanded_path)
        .arg("rev-parse")
        .arg("--abbrev-ref")
        .arg("HEAD")
        .output()
        .map_err(|e| e.to_string())?;

    if output.status.success() {
        let branch = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if !branch.is_empty() {
            return Ok(branch);
        }
    }

    Err("Not a git repository".to_string())
}

#[tauri::command]
async fn get_git_branches(path: String) -> Result<Vec<String>, String> {
    use std::process::Command;

    let expanded_path = if path.starts_with('~') {
        if let Some(home) = std::env::var("HOME")
            .ok()
            .or_else(|| std::env::var("USERPROFILE").ok())
        {
            path.replacen("~", &home, 1)
        } else {
            path.clone()
        }
    } else {
        path.clone()
    };

    let output = Command::new("git")
        .arg("-C")
        .arg(&expanded_path)
        .arg("branch")
        .arg("--format=%(refname:short)")
        .output()
        .map_err(|e| e.to_string())?;

    if output.status.success() {
        let text = String::from_utf8_lossy(&output.stdout);
        let branches: Vec<String> = text
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect();
        return Ok(branches);
    }

    Err("Failed to get git branches".to_string())
}

#[tauri::command]
async fn switch_git_branch(path: String, branch: String) -> Result<String, String> {
    use std::process::Command;

    let expanded_path = if path.starts_with('~') {
        if let Some(home) = std::env::var("HOME")
            .ok()
            .or_else(|| std::env::var("USERPROFILE").ok())
        {
            path.replacen("~", &home, 1)
        } else {
            path.clone()
        }
    } else {
        path.clone()
    };

    let output = Command::new("git")
        .arg("-C")
        .arg(&expanded_path)
        .arg("checkout")
        .arg(&branch)
        .output()
        .map_err(|e| e.to_string())?;

    if output.status.success() {
        Ok(branch)
    } else {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        if err.is_empty() {
            Err("Failed to switch branch".to_string())
        } else {
            Err(err)
        }
    }
}

#[tauri::command]
async fn get_flutter_devices() -> Result<String, String> {
    let flutter_bin = resolve_flutter_path();
    let output = if cfg!(target_os = "windows") {
        std::process::Command::new("cmd")
            .args(["/C", &flutter_bin, "devices", "--machine"])
            .output()
    } else {
        std::process::Command::new(&flutter_bin)
            .args(["devices", "--machine"])
            .output()
            .or_else(|_| {
                let shell = std::env::var("SHELL").unwrap_or_else(|_| {
                    if std::path::Path::new("/bin/bash").exists() {
                        "/bin/bash".to_string()
                    } else {
                        "/bin/sh".to_string()
                    }
                });
                std::process::Command::new(shell)
                    .args(["-l", "-c", "flutter devices --machine"])
                    .output()
            })
    }
    .map_err(|e| e.to_string())?;

    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).to_string())
    }
}

#[tauri::command]
fn get_directory_tree(path: String) -> Result<Vec<FileNode>, String> {
    use std::fs;
    use std::path::Path;

    fn build_tree(dir: &Path) -> Result<Vec<FileNode>, String> {
        let mut nodes = Vec::new();
        let entries = match fs::read_dir(dir) {
            Ok(e) => e,
            Err(_) => return Ok(nodes), // Return empty if can't read
        };

        for entry in entries.flatten() {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();

            if name.starts_with('.') || name == "build" || name == "node_modules" {
                continue;
            }

            let is_dir = path.is_dir();
            let mut children = None;

            if is_dir {
                children = Some(build_tree(&path)?);
            }

            nodes.push(FileNode {
                id: path.to_string_lossy().to_string(),
                name,
                path: path.to_string_lossy().to_string(),
                node_type: if is_dir {
                    "directory".to_string()
                } else {
                    "file".to_string()
                },
                children,
            });
        }

        nodes.sort_by(|a, b| {
            if a.node_type == b.node_type {
                a.name.cmp(&b.name)
            } else if a.node_type == "directory" {
                std::cmp::Ordering::Less
            } else {
                std::cmp::Ordering::Greater
            }
        });

        Ok(nodes)
    }

    let expanded_path = if path.starts_with('~') {
        if let Some(home) = std::env::var("HOME")
            .ok()
            .or_else(|| std::env::var("USERPROFILE").ok())
        {
            path.replacen("~", &home, 1)
        } else {
            path.clone()
        }
    } else {
        path.clone()
    };

    build_tree(Path::new(&expanded_path))
}

#[tauri::command]
fn get_directory_children(path: String) -> Result<Vec<FileNode>, String> {
    use std::fs;
    use std::path::Path;

    let expanded_path = if path.starts_with('~') {
        if let Some(home) = std::env::var("HOME").ok().or_else(|| std::env::var("USERPROFILE").ok()) {
            path.replacen("~", &home, 1)
        } else {
            path.clone()
        }
    } else {
        path.clone()
    };

    let dir = Path::new(&expanded_path);
    if !dir.exists() || !dir.is_dir() {
        return Ok(Vec::new());
    }

    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
    let mut nodes = Vec::new();

    for entry in entries.flatten() {
        let entry_path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();

        if name.starts_with('.') || name == "build" || name == "node_modules" || name == ".dart_tool" {
            continue;
        }

        let is_dir = entry_path.is_dir();

        nodes.push(FileNode {
            id: entry_path.to_string_lossy().to_string(),
            name,
            path: entry_path.to_string_lossy().to_string(),
            node_type: if is_dir {
                "directory".to_string()
            } else {
                "file".to_string()
            },
            children: None,
        });
    }

    nodes.sort_by(|a, b| {
        if a.node_type == b.node_type {
            a.name.to_lowercase().cmp(&b.name.to_lowercase())
        } else if a.node_type == "directory" {
            std::cmp::Ordering::Less
        } else {
            std::cmp::Ordering::Greater
        }
    });

    Ok(nodes)
}

#[tauri::command]
async fn start_watching_workspace(
    app: AppHandle,
    state: State<'_, FsWatcherState>,
    path: String,
) -> Result<(), String> {
    use notify::{Config, Event, RecommendedWatcher, RecursiveMode, Watcher};

    let expanded_path = if path.starts_with('~') {
        if let Some(home) = std::env::var("HOME").ok().or_else(|| std::env::var("USERPROFILE").ok()) {
            path.replacen("~", &home, 1)
        } else {
            path.clone()
        }
    } else {
        path.clone()
    };

    let watch_path = std::path::PathBuf::from(&expanded_path);
    if !watch_path.exists() {
        return Err("Path does not exist".to_string());
    }

    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<notify::Event>();

    let mut watcher = RecommendedWatcher::new(
        move |res: Result<Event, notify::Error>| {
            if let Ok(event) = res {
                let _ = tx.send(event);
            }
        },
        Config::default(),
    )
    .map_err(|e| format!("Failed to create watcher: {}", e))?;

    watcher
        .watch(&watch_path, RecursiveMode::Recursive)
        .map_err(|e| format!("Failed to start watcher: {}", e))?;

    {
        let mut state_lock = state.watcher.lock().await;
        *state_lock = Some(watcher);
    }

    let app_handle = app.clone();
    tokio::spawn(async move {
        while let Some(event) = rx.recv().await {
            let paths: Vec<String> = event
                .paths
                .iter()
                .map(|p| p.to_string_lossy().to_string())
                .filter(|p| {
                    !p.contains("/.git/")
                        && !p.contains("\\.git\\")
                        && !p.contains("/build/")
                        && !p.contains("\\build\\")
                        && !p.contains("/.dart_tool/")
                        && !p.contains("\\.dart_tool\\")
                        && !p.contains("/node_modules/")
                        && !p.contains("\\node_modules\\")
                })
                .collect();

            if !paths.is_empty() {
                let action = match event.kind {
                    notify::EventKind::Create(_) => "create",
                    notify::EventKind::Remove(_) => "remove",
                    _ => "modify",
                };

                let _ = app_handle.emit(
                    "workspace-fs-change",
                    serde_json::json!({
                        "action": action,
                        "paths": paths,
                    }),
                );
            }
        }
    });

    Ok(())
}

#[tauri::command]
async fn stop_watching_workspace(state: State<'_, FsWatcherState>) -> Result<(), String> {
    let mut state_lock = state.watcher.lock().await;
    *state_lock = None;
    Ok(())
}


#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
async fn read_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
async fn save_file(path: String, content: String) -> Result<(), String> {
    if let Some(parent) = std::path::Path::new(&path).parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(&path, content).map_err(|e| e.to_string())
}

#[tauri::command]
async fn delete_file(path: String) -> Result<(), String> {
    let p = std::path::Path::new(&path);
    if p.exists() {
        if p.is_dir() {
            std::fs::remove_dir_all(p).map_err(|e| e.to_string())?;
        } else {
            std::fs::remove_file(p).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[derive(Serialize, Deserialize, Clone)]
struct FlutterSdkInfo {
    path: String,
    version: String,
    channel: String,
    label: String,
}

fn is_valid_flutter_project_name(name: &str) -> bool {
    !name.is_empty()
        && name.starts_with(|c: char| c.is_ascii_lowercase())
        && name
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}

fn capitalize_channel(channel: &str) -> String {
    let mut chars = channel.chars();
    match chars.next() {
        None => "Stable".to_string(),
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
    }
}

fn read_sdk_version_info(flutter_bin: &std::path::Path) -> (String, String) {
    // flutter_bin is typically <sdk_root>/bin/flutter
    if let Some(sdk_root) = flutter_bin.parent().and_then(|p| p.parent()) {
        let json_path = sdk_root.join("bin").join("cache").join("flutter.version.json");
        if let Ok(content) = std::fs::read_to_string(&json_path) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                let version = val
                    .get("frameworkVersion")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .trim()
                    .to_string();
                let channel = val
                    .get("channel")
                    .and_then(|v| v.as_str())
                    .unwrap_or("stable")
                    .trim()
                    .to_string();
                if !version.is_empty() {
                    return (version, channel);
                }
            }
        }

        let version_file = sdk_root.join("version");
        if let Ok(content) = std::fs::read_to_string(&version_file) {
            let version = content.trim().to_string();
            if !version.is_empty() {
                return (version, "stable".to_string());
            }
        }
    }

    // Fallback: ask flutter CLI directly
    if let Ok(output) = std::process::Command::new(flutter_bin)
        .args(["--version", "--machine"])
        .output()
    {
        if output.status.success() {
            if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&output.stdout) {
                let version = val
                    .get("frameworkVersion")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .trim()
                    .to_string();
                let channel = val
                    .get("channel")
                    .and_then(|v| v.as_str())
                    .unwrap_or("stable")
                    .trim()
                    .to_string();
                if !version.is_empty() {
                    return (version, channel);
                }
            }
        }
    }

    ("Local".to_string(), "stable".to_string())
}

static FLUTTER_SDK_CACHE: std::sync::OnceLock<std::sync::Mutex<Option<Vec<FlutterSdkInfo>>>> =
    std::sync::OnceLock::new();

fn detect_flutter_sdks_blocking() -> Vec<FlutterSdkInfo> {
    use std::collections::HashSet;
    use std::path::PathBuf;
    use std::process::Command;

    let bin_name = if cfg!(target_os = "windows") {
        "flutter.bat"
    } else {
        "flutter"
    };

    let mut candidates: Vec<PathBuf> = Vec::new();

    // Fast path: scan PATH and common SDK locations without spawning any subprocesses
    if let Some(path_var) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_var) {
            candidates.push(dir.join(bin_name));
        }
    }

    if let Ok(home) = std::env::var("HOME").or_else(|_| std::env::var("USERPROFILE")) {
        let home_path = PathBuf::from(home);
        candidates.push(home_path.join(".vela/flutter/bin").join(bin_name));
        candidates.push(home_path.join("flutter/bin").join(bin_name));
        candidates.push(home_path.join("development/flutter/bin").join(bin_name));

        let fvm_dir = home_path.join("fvm/versions");
        if let Ok(entries) = std::fs::read_dir(&fvm_dir) {
            for entry in entries.flatten() {
                candidates.push(entry.path().join("bin").join(bin_name));
            }
        }
    }

    if !cfg!(target_os = "windows") {
        candidates.push(PathBuf::from("/opt/homebrew/bin/flutter"));
        candidates.push(PathBuf::from("/usr/local/bin/flutter"));
    }

    let collect_sdks = |paths: Vec<PathBuf>| -> Vec<FlutterSdkInfo> {
        let mut seen: HashSet<PathBuf> = HashSet::new();
        let mut sdks: Vec<FlutterSdkInfo> = Vec::new();

        for candidate in paths {
            if !candidate.exists() {
                continue;
            }
            let canonical =
                std::fs::canonicalize(&candidate).unwrap_or_else(|_| candidate.clone());
            if !seen.insert(canonical.clone()) {
                continue;
            }

            let (version, channel) = read_sdk_version_info(&canonical);
            let label = format!("Flutter {} · {}", version, capitalize_channel(&channel));
            sdks.push(FlutterSdkInfo {
                path: canonical.to_string_lossy().to_string(),
                version,
                channel,
                label,
            });
        }
        sdks
    };

    let mut sdks = collect_sdks(candidates);

    // Slow fallback: only spawn login shell on Unix if fast filesystem scan found nothing
    if sdks.is_empty() && !cfg!(target_os = "windows") {
        let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string());
        if let Ok(output) = Command::new(&shell)
            .args(["-l", "-c", "which -a flutter 2>/dev/null"])
            .output()
        {
            if output.status.success() {
                let shell_candidates = String::from_utf8_lossy(&output.stdout)
                    .lines()
                    .map(str::trim)
                    .filter(|l| !l.is_empty())
                    .map(PathBuf::from)
                    .collect();
                sdks = collect_sdks(shell_candidates);
            }
        }
    }

    sdks
}

#[tauri::command]
async fn get_flutter_sdks(force_refresh: Option<bool>) -> Result<Vec<FlutterSdkInfo>, String> {
    let cache = FLUTTER_SDK_CACHE.get_or_init(|| std::sync::Mutex::new(None));
    if force_refresh != Some(true) {
        if let Ok(guard) = cache.lock() {
            if let Some(cached) = guard.as_ref() {
                return Ok(cached.clone());
            }
        }
    }

    let sdks = tokio::task::spawn_blocking(detect_flutter_sdks_blocking)
        .await
        .map_err(|e| format!("Failed to detect Flutter SDKs: {}", e))?;

    if let Ok(mut guard) = cache.lock() {
        *guard = Some(sdks.clone());
    }

    Ok(sdks)
}

fn apply_starter_kit(
    target_dir: &std::path::Path,
    project_name: &str,
    starter_kit: &str,
    flutter_bin: &str,
) -> Result<(), String> {
    let lib_dir = target_dir.join("lib");
    let app_title = project_name
        .split('_')
        .filter(|s| !s.is_empty())
        .map(capitalize_channel)
        .collect::<Vec<_>>()
        .join(" ");

    match starter_kit {
        "tabs" => {
            let content = format!(
                r#"import 'package:flutter/material.dart';

void main() {{
  runApp(const MyApp());
}}

class MyApp extends StatelessWidget {{
  const MyApp({{super.key}});

  @override
  Widget build(BuildContext context) {{
    return MaterialApp(
      title: '{app_title}',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.teal),
        useMaterial3: true,
      ),
      home: const MainTabsScreen(),
    );
  }}
}}

class MainTabsScreen extends StatefulWidget {{
  const MainTabsScreen({{super.key}});

  @override
  State<MainTabsScreen> createState() => _MainTabsScreenState();
}}

class _MainTabsScreenState extends State<MainTabsScreen> {{
  int _currentIndex = 0;

  static const _screens = <Widget>[
    _TabPage(title: 'Inicio', icon: Icons.home_rounded),
    _TabPage(title: 'Explorar', icon: Icons.explore_rounded),
    _TabPage(title: 'Perfil', icon: Icons.person_rounded),
  ];

  @override
  Widget build(BuildContext context) {{
    return Scaffold(
      appBar: AppBar(title: const Text('{app_title}')),
      body: _screens[_currentIndex],
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _currentIndex,
        onTap: (index) => setState(() => _currentIndex = index),
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home_rounded), label: 'Inicio'),
          BottomNavigationBarItem(icon: Icon(Icons.explore_rounded), label: 'Explorar'),
          BottomNavigationBarItem(icon: Icon(Icons.person_rounded), label: 'Perfil'),
        ],
      ),
    );
  }}
}}

class _TabPage extends StatelessWidget {{
  const _TabPage({{required this.title, required this.icon}});

  final String title;
  final IconData icon;

  @override
  Widget build(BuildContext context) {{
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 48),
          const SizedBox(height: 12),
          Text(title, style: Theme.of(context).textTheme.headlineSmall),
        ],
      ),
    );
  }}
}}
"#
            );
            std::fs::write(lib_dir.join("main.dart"), content)
                .map_err(|e| format!("Failed to write tabs template: {}", e))?;
        }
        "auth" => {
            let content = format!(
                r#"import 'package:flutter/material.dart';

void main() {{
  runApp(const MyApp());
}}

class MyApp extends StatelessWidget {{
  const MyApp({{super.key}});

  @override
  Widget build(BuildContext context) {{
    return MaterialApp(
      title: '{app_title}',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.teal),
        useMaterial3: true,
      ),
      home: const LoginScreen(),
    );
  }}
}}

class LoginScreen extends StatefulWidget {{
  const LoginScreen({{super.key}});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}}

class _LoginScreenState extends State<LoginScreen> {{
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  @override
  void dispose() {{
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }}

  void _handleSignIn() {{
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const HomeScreen()),
    );
  }}

  @override
  Widget build(BuildContext context) {{
    return Scaffold(
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 360),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  '{app_title}',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
                const SizedBox(height: 24),
                TextField(
                  controller: _emailController,
                  decoration: const InputDecoration(
                    labelText: 'Correo electrónico',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _passwordController,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Contraseña',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: _handleSignIn,
                  child: const Text('Iniciar sesión'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }}
}}

class HomeScreen extends StatelessWidget {{
  const HomeScreen({{super.key}});

  @override
  Widget build(BuildContext context) {{
    return Scaffold(
      appBar: AppBar(
        title: const Text('{app_title}'),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout_rounded),
            onPressed: () => Navigator.of(context).pushReplacement(
              MaterialPageRoute(builder: (_) => const LoginScreen()),
            ),
          ),
        ],
      ),
      body: const Center(child: Text('Bienvenido a {app_title}')),
    );
  }}
}}
"#
            );
            std::fs::write(lib_dir.join("main.dart"), content)
                .map_err(|e| format!("Failed to write auth template: {}", e))?;
        }
        "gorouter" => {
            let add_out = if cfg!(target_os = "windows") {
                std::process::Command::new("cmd")
                    .current_dir(target_dir)
                    .args(["/C", flutter_bin, "pub", "add", "go_router"])
                    .output()
            } else {
                std::process::Command::new(flutter_bin)
                    .current_dir(target_dir)
                    .args(["pub", "add", "go_router"])
                    .output()
            }
            .map_err(|e| format!("Failed to add go_router dependency: {}", e))?;

            if !add_out.status.success() {
                let err = String::from_utf8_lossy(&add_out.stderr);
                return Err(format!("Failed to add go_router: {}", err.trim()));
            }

            let router_dir = lib_dir.join("router");
            std::fs::create_dir_all(&router_dir)
                .map_err(|e| format!("Failed to create router directory: {}", e))?;

            let router_code = format!(
                r#"import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

final appRouter = GoRouter(
  initialLocation: '/',
  routes: [
    GoRoute(
      path: '/',
      builder: (context, state) => const HomeRouteScreen(),
    ),
    GoRoute(
      path: '/details',
      builder: (context, state) => const DetailsRouteScreen(),
    ),
  ],
);

class HomeRouteScreen extends StatelessWidget {{
  const HomeRouteScreen({{super.key}});

  @override
  Widget build(BuildContext context) {{
    return Scaffold(
      appBar: AppBar(title: const Text('{app_title}')),
      body: Center(
        child: FilledButton(
          onPressed: () => context.go('/details'),
          child: const Text('Ir a Detalles'),
        ),
      ),
    );
  }}
}}

class DetailsRouteScreen extends StatelessWidget {{
  const DetailsRouteScreen({{super.key}});

  @override
  Widget build(BuildContext context) {{
    return Scaffold(
      appBar: AppBar(title: const Text('Detalles')),
      body: Center(
        child: OutlinedButton(
          onPressed: () => context.go('/'),
          child: const Text('Volver al Inicio'),
        ),
      ),
    );
  }}
}}
"#
            );

            let main_code = format!(
                r#"import 'package:flutter/material.dart';
import 'router/app_router.dart';

void main() {{
  runApp(const MyApp());
}}

class MyApp extends StatelessWidget {{
  const MyApp({{super.key}});

  @override
  Widget build(BuildContext context) {{
    return MaterialApp.router(
      title: '{app_title}',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.teal),
        useMaterial3: true,
      ),
      routerConfig: appRouter,
    );
  }}
}}
"#
            );

            std::fs::write(router_dir.join("app_router.dart"), router_code)
                .map_err(|e| format!("Failed to write app_router.dart: {}", e))?;
            std::fs::write(lib_dir.join("main.dart"), main_code)
                .map_err(|e| format!("Failed to write main.dart: {}", e))?;
        }
        _ => {}
    }

    Ok(())
}

#[tauri::command]
async fn create_flutter_project(
    project_path: String,
    project_name: String,
    template: String,
    platforms: Option<Vec<String>>,
    org: Option<String>,
    description: Option<String>,
    android_language: Option<String>,
    ios_language: Option<String>,
    init_git: Option<bool>,
    include_tests: Option<bool>,
    flutter_bin: Option<String>,
    starter_kit: Option<String>,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        use std::process::Command;

        if !is_valid_flutter_project_name(&project_name) {
            return Err(
                "Nombre de proyecto inválido: usa solo minúsculas, números y guiones bajos, comenzando con una letra."
                    .to_string(),
            );
        }

        let expanded_path = if project_path.starts_with('~') {
            if let Some(home) = std::env::var("HOME")
                .ok()
                .or_else(|| std::env::var("USERPROFILE").ok())
            {
                project_path.replacen("~", &home, 1)
            } else {
                project_path.clone()
            }
        } else {
            project_path.clone()
        };

        let target_dir = std::path::Path::new(&expanded_path).join(&project_name);
        if target_dir.exists() {
            return Err(format!(
                "Ya existe una carpeta en {}",
                target_dir.display()
            ));
        }

        // Create target parent directory cross-platform
        std::fs::create_dir_all(&expanded_path)
            .map_err(|e| format!("Failed to create project directory: {}", e))?;

        let template_arg = match template.as_str() {
            "app" => "--template=app",
            "empty" => "--template=app",
            "module" => "--template=module",
            "package" => "--template=package",
            "plugin" => "--template=plugin",
            _ => "--template=app",
        };

        let supports_platforms = matches!(template.as_str(), "app" | "empty" | "plugin");
        let mut args: Vec<String> = vec!["create".to_string(), template_arg.to_string()];

        if template == "empty"
            || matches!(
                starter_kit.as_deref(),
                Some("blank" | "tabs" | "auth" | "gorouter")
            )
        {
            args.push("--empty".to_string());
        }

        // Avoid running `pub get` twice when gorouter will immediately run `flutter pub add go_router`
        if starter_kit.as_deref() == Some("gorouter") {
            args.push("--no-pub".to_string());
        }

        if supports_platforms {
            if let Some(list) = platforms {
                let valid: Vec<String> = list
                    .into_iter()
                    .filter(|p| {
                        matches!(
                            p.as_str(),
                            "ios" | "android" | "web" | "macos" | "windows" | "linux"
                        )
                    })
                    .collect();
                if !valid.is_empty() {
                    args.push(format!("--platforms={}", valid.join(",")));
                }
            }
            if let Some(lang) = android_language.as_deref() {
                if matches!(lang, "kotlin" | "java") {
                    args.push("--android-language".to_string());
                    args.push(lang.to_string());
                }
            }
            if let Some(lang) = ios_language.as_deref() {
                if matches!(lang, "swift" | "objc") {
                    args.push("--ios-language".to_string());
                    args.push(lang.to_string());
                }
            }
        }

        if let Some(org_val) = org.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            args.push("--org".to_string());
            args.push(org_val.to_string());
        }

        if let Some(desc_val) = description
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            args.push("--description".to_string());
            args.push(desc_val.to_string());
        }

        args.push("--project-name".to_string());
        args.push(project_name.clone());
        args.push(project_name.clone());

        let chosen_flutter_bin = flutter_bin
            .as_deref()
            .map(str::trim)
            .filter(|p| !p.is_empty() && std::path::Path::new(p).exists())
            .map(|p| p.to_string())
            .unwrap_or_else(resolve_flutter_path);

        let output = if cfg!(target_os = "windows") {
            let mut cmd = Command::new("cmd");
            cmd.current_dir(&expanded_path);
            cmd.arg("/C").arg(&chosen_flutter_bin);
            for arg in &args {
                cmd.arg(arg);
            }
            cmd.output()
        } else {
            // Linux / macOS: first try resolved flutter binary
            let mut cmd = Command::new(&chosen_flutter_bin);
            cmd.current_dir(&expanded_path);
            for arg in &args {
                cmd.arg(arg);
            }
            match cmd.output() {
                Ok(out) => Ok(out),
                Err(_) => {
                    // Fallback to user login shell passing args safely via "$@"
                    let shell = std::env::var("SHELL").unwrap_or_else(|_| {
                        if std::path::Path::new("/bin/bash").exists() {
                            "/bin/bash".to_string()
                        } else {
                            "/bin/sh".to_string()
                        }
                    });
                    let mut fallback = Command::new(&shell);
                    fallback
                        .current_dir(&expanded_path)
                        .arg("-l")
                        .arg("-c")
                        .arg("flutter \"$@\"")
                        .arg("--");
                    for arg in &args {
                        fallback.arg(arg);
                    }
                    fallback.output()
                }
            }
        }
        .map_err(|e| format!("Failed to execute flutter create: {}", e))?;

        if output.status.success() {
            if let Some(kit) = starter_kit.as_deref() {
                apply_starter_kit(&target_dir, &project_name, kit, &chosen_flutter_bin)?;
            }

            if include_tests == Some(false) {
                let test_dir = target_dir.join("test");
                if test_dir.exists() {
                    let _ = std::fs::remove_dir_all(&test_dir);
                }
            }

            if init_git == Some(true) {
                let _ = Command::new("git")
                    .current_dir(&target_dir)
                    .arg("init")
                    .output();
            }

            Ok(target_dir.to_string_lossy().to_string())
        } else {
            let err = String::from_utf8_lossy(&output.stderr).to_string();
            let out = String::from_utf8_lossy(&output.stdout).to_string();
            if !err.trim().is_empty() {
                Err(err)
            } else {
                Err(out)
            }
        }
    })
    .await
    .map_err(|e| format!("Project creation task failed: {}", e))?
}

#[tauri::command]
async fn check_flutter_installation() -> Result<bool, String> {
    Ok(flutter_installer::get_flutter_bin().is_some())
}

#[tauri::command]
async fn install_flutter_sdk(app: AppHandle) -> Result<String, String> {
    let app_handle = app.clone();
    flutter_installer::download_and_install_flutter(move |msg| {
        let _ = app_handle.emit("flutter-install-progress", msg);
    }).await
}

#[tauri::command]
async fn start_flutter_daemon(
    app: AppHandle, 
    state: State<'_, FlutterDaemonState>, 
    project_path: String, 
    device_id: Option<String>
) -> Result<(), String> {
    // 1. Kill any existing running process
    {
        let mut child_lock = state.child.lock().await;
        if let Some(mut existing) = child_lock.take() {
            let _ = existing.kill().await;
        }
    }
    {
        let mut stdin_lock = state.stdin.lock().await;
        *stdin_lock = None;
    }

    let flutter_bin = flutter_installer::get_flutter_bin().unwrap_or_else(|| "flutter".to_string());
    
    // Resolve PATH so Flutter toolchain finds system tools (clang, git, pod, etc.)
    let current_path = std::env::var("PATH").unwrap_or_default();
    let flutter_dir = std::path::Path::new(&flutter_bin)
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let extended_path = format!("{}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin", flutter_dir);
    let full_path = if current_path.is_empty() {
        extended_path
    } else {
        format!("{}:{}", extended_path, current_path)
    };

    let mut cmd = tokio::process::Command::new(&flutter_bin);
    cmd.env("PATH", full_path);
    cmd.arg("run").arg("--machine");
    if let Some(id) = device_id {
        if !id.is_empty() {
            cmd.arg("-d").arg(&id);
        }
    }
    cmd.current_dir(&project_path)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| format!("Error al arrancar Flutter: {}", e))?;
    
    let stdin = child.stdin.take().ok_or("Failed to open stdin")?;
    let stdout = child.stdout.take().ok_or("Failed to open stdout")?;
    let stderr = child.stderr.take();
    
    let mut state_stdin = state.stdin.lock().await;
    *state_stdin = Some(stdin);
    
    let app_handle = app.clone();
    tokio::spawn(async move {
        use tokio::io::AsyncBufReadExt;
        let reader = tokio::io::BufReader::new(stdout);
        let mut lines = reader.lines();
        while let Ok(Some(line)) = lines.next_line().await {
            let _ = app_handle.emit("flutter-daemon-msg", line);
        }
        // Emit stop event when stdout closes (process ended)
        let _ = app_handle.emit("flutter-daemon-msg", r#"[{"event":"app.stop","params":{"reason":"Process ended"}}]"#);
    });

    if let Some(stderr) = stderr {
        let app_handle_err = app.clone();
        tokio::spawn(async move {
            use tokio::io::AsyncBufReadExt;
            let reader = tokio::io::BufReader::new(stderr);
            let mut lines = reader.lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let _ = app_handle_err.emit("flutter-daemon-msg", line);
            }
        });
    }

    let mut state_child = state.child.lock().await;
    *state_child = Some(child);

    Ok(())
}

#[tauri::command]
async fn stop_flutter_daemon(
    app: AppHandle,
    state: State<'_, FlutterDaemonState>,
    app_id: Option<String>
) -> Result<(), String> {
    // 1. Try graceful stop via stdin
    {
        let mut stdin_lock = state.stdin.lock().await;
        if let Some(stdin) = stdin_lock.as_mut() {
            let msg = if let Some(id) = app_id.filter(|s| !s.is_empty()) {
                format!("[{{\"id\":9999,\"method\":\"app.stop\",\"params\":{{\"appId\":\"{}\"}}}}\n", id)
            } else {
                "[{\"id\":9999,\"method\":\"app.stop\",\"params\":{}}]\n".to_string()
            };
            let _ = stdin.write_all(msg.as_bytes()).await;
            let _ = stdin.flush().await;
        }
    }

    // 2. Kill the process if still alive after brief grace period
    tokio::time::sleep(tokio::time::Duration::from_millis(300)).await;
    {
        let mut child_lock = state.child.lock().await;
        if let Some(mut child) = child_lock.take() {
            let _ = child.kill().await;
        }
    }
    
    // 3. Clear stdin
    {
        let mut stdin_lock = state.stdin.lock().await;
        *stdin_lock = None;
    }

    let _ = app.emit("flutter-daemon-msg", r#"[{"event":"app.stop","params":{"reason":"Stopped by user"}}]"#);
    Ok(())
}

#[tauri::command]
async fn send_flutter_daemon_message(state: State<'_, FlutterDaemonState>, message: String) -> Result<(), String> {
    let mut stdin_lock = state.stdin.lock().await;
    if let Some(stdin) = stdin_lock.as_mut() {
        // Appending \n to ensure flutter daemon receives the command
        let msg_with_newline = format!("{}\n", message);
        stdin
            .write_all(msg_with_newline.as_bytes())
            .await
            .map_err(|e| e.to_string())?;
        stdin.flush().await.map_err(|e| e.to_string())?;
        Ok(())
    } else {
        Err("Flutter daemon not started".to_string())
    }
}

#[tauri::command]
async fn parse_dart_file(source_code: String) -> Result<String, String> {
    match ast_parser::parse_dart_to_widget_tree(&source_code) {
        Some(tree) => Ok(serde_json::to_string(&tree).unwrap()),
        None => Err("Failed to parse Dart code".to_string()),
    }
}

#[tauri::command]
async fn inject_widget(file_path: String, parent_id: String, new_widget_type: String, current_source: Option<String>) -> Result<(), String> {
    ast_parser::inject_widget_to_dart_file(&file_path, &parent_id, &new_widget_type, current_source.as_deref())
}

#[tauri::command]
async fn update_widget_property(file_path: String, node_id: String, property_key: String, property_value: String, current_source: Option<String>) -> Result<(), String> {
    ast_parser::update_widget_property(&file_path, &node_id, &property_key, &property_value, current_source.as_deref())
}

#[tauri::command]
async fn parse_flutter_theme_variables(source_code: String) -> Result<Vec<ast_parser::ColorVariableItem>, String> {
    Ok(ast_parser::extract_color_variables_from_dart(&source_code))
}

#[tauri::command]
async fn scan_flutter_theme_in_project(project_path: String) -> Result<ast_parser::ThemeScanResult, String> {
    Ok(ast_parser::scan_flutter_theme_in_project(&project_path))
}

#[tauri::command]
async fn generate_flutter_colors_code(variables: Vec<ast_parser::ColorVariableItem>) -> Result<String, String> {
    Ok(ast_parser::generate_flutter_colors_code(&variables))
}

#[tauri::command]
async fn update_theme_color_in_file(file_path: String, var_name: String, new_hex: String) -> Result<(), String> {
    ast_parser::update_theme_color_in_file(&file_path, &var_name, &new_hex)
}

#[tauri::command]
async fn patch_scaffold_body(
    file_path: String,
    body_code: String,
    current_source: Option<String>,
) -> Result<String, String> {
    let source = match current_source {
        Some(s) if !s.trim().is_empty() => s,
        _ => std::fs::read_to_string(&file_path)
            .map_err(|e| format!("Failed to read file: {}", e))?,
    };

    let patched = ast_parser::patch_scaffold_body_in_source(&source, &body_code)?;

    if let Some(parent) = std::path::Path::new(&file_path).parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(&file_path, &patched)
        .map_err(|e| format!("Failed to save patched file: {}", e))?;

    Ok(patched)
}

#[tauri::command]
async fn parse_dart_file_to_canvas(
    source_code: String,
) -> Result<ast_parser::CanvasSyncResult, String> {
    Ok(ast_parser::parse_dart_to_canvas_data(&source_code))
}

#[tauri::command]
async fn generate_flutter_screen(
    class_name: String,
    screen_title: String,
    layout_type: String,
) -> Result<String, String> {
    Ok(ast_parser::generate_flutter_screen_code(
        &class_name,
        &screen_title,
        &layout_type,
    ))
}

#[tauri::command]
async fn scan_project_screens(
    project_path: String,
) -> Result<Vec<ast_parser::DetectedScreen>, String> {
    ast_parser::scan_project_screens(&project_path)
}

#[tauri::command]
async fn get_git_status(path: String) -> Result<git_engine::GitRepoStatus, String> {
    git_engine::get_repo_status(&path)
}

#[tauri::command]
async fn get_git_log(path: String, limit: Option<usize>) -> Result<Vec<git_engine::GitCommitItem>, String> {
    git_engine::get_repo_log(&path, limit.unwrap_or(30))
}

#[tauri::command]
async fn git_stage_file(path: String, file_path: String) -> Result<(), String> {
    git_engine::stage_file(&path, &file_path)
}

#[tauri::command]
async fn git_unstage_file(path: String, file_path: String) -> Result<(), String> {
    git_engine::unstage_file(&path, &file_path)
}

#[tauri::command]
async fn git_stage_all(path: String) -> Result<(), String> {
    git_engine::stage_all(&path)
}

#[tauri::command]
async fn git_commit(path: String, message: String) -> Result<String, String> {
    git_engine::commit(&path, &message)
}

#[tauri::command]
async fn search_workspace(
    path: String,
    options: search_engine::SearchQueryOptions,
) -> Result<search_engine::SearchResponse, String> {
    search_engine::search_directory(&path, &options)
}

#[tauri::command]
async fn replace_in_workspace(
    path: String,
    options: search_engine::SearchQueryOptions,
    replacement: String,
) -> Result<usize, String> {
    search_engine::replace_in_files(&path, &options, &replacement)
}

#[tauri::command]
async fn replace_in_file(
    file_path: String,
    query: String,
    replacement: String,
    match_case: bool,
    whole_word: bool,
    is_regex: bool,
) -> Result<usize, String> {
    search_engine::replace_in_file(&file_path, &query, &replacement, match_case, whole_word, is_regex)
}

#[tauri::command]
fn is_macos() -> bool {
    cfg!(target_os = "macos")
}

use tauri::menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let close_folder_item = MenuItemBuilder::with_id("close-folder", "Close Folder")
                .accelerator("CmdOrCtrl+Shift+W")
                .build(app)?;

            let open_folder_item = MenuItemBuilder::with_id("open-folder", "Open Folder…")
                .accelerator("CmdOrCtrl+O")
                .build(app)?;

            let new_project_item = MenuItemBuilder::with_id("new-project", "New Flutter Project…")
                .accelerator("CmdOrCtrl+Shift+N")
                .build(app)?;

            let file_submenu = SubmenuBuilder::new(app, "File")
                .item(&new_project_item)
                .item(&open_folder_item)
                .separator()
                .item(&close_folder_item)
                .separator()
                .close_window()
                .build()?;

            let edit_submenu = SubmenuBuilder::new(app, "Edit")
                .undo()
                .redo()
                .separator()
                .cut()
                .copy()
                .paste()
                .select_all()
                .build()?;

            let mut menu_builder = MenuBuilder::new(app);

            #[cfg(target_os = "macos")]
            {
                let app_submenu = SubmenuBuilder::new(app, "Vela")
                    .about(None)
                    .separator()
                    .services()
                    .separator()
                    .hide()
                    .hide_others()
                    .show_all()
                    .separator()
                    .quit()
                    .build()?;
                menu_builder = menu_builder.item(&app_submenu);
            }

            let menu = menu_builder
                .item(&file_submenu)
                .item(&edit_submenu)
                .build()?;

            let _ = app.set_menu(menu);

            app.on_menu_event(move |app_handle, event| {
                if event.id() == "close-folder" {
                    let _ = app_handle.emit("menu-close-folder", ());
                } else if event.id() == "open-folder" {
                    let _ = app_handle.emit("menu-open-folder", ());
                } else if event.id() == "new-project" {
                    let _ = app_handle.emit("menu-new-project", ());
                }
            });

            Ok(())
        })
        .manage(LspState {
            stdin: Arc::new(tokio::sync::Mutex::new(None)),
        })
        .manage(FlutterDaemonState {
            stdin: Arc::new(tokio::sync::Mutex::new(None)),
            child: Arc::new(tokio::sync::Mutex::new(None)),
        })
        .manage(TerminalState {
            writer: Arc::new(tokio::sync::Mutex::new(None)),
            pty_pair: Arc::new(tokio::sync::Mutex::new(None)),
        })
        .manage(FsWatcherState {
            watcher: Arc::new(tokio::sync::Mutex::new(None)),
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            get_flutter_sdks,
            create_flutter_project,
            get_directory_tree,
            get_directory_children,
            start_watching_workspace,
            stop_watching_workspace,
            read_file,
            save_file,
            delete_file,
            start_lsp,
            send_lsp_message,
            get_flutter_devices,
            get_git_branch,
            get_git_branches,
            switch_git_branch,
            get_git_status,
            get_git_log,
            git_stage_file,
            git_unstage_file,
            git_stage_all,
            git_commit,
            search_workspace,
            replace_in_workspace,
            replace_in_file,
            start_terminal,
            write_terminal,
            resize_terminal,
            check_flutter_installation,
            install_flutter_sdk,
            start_flutter_daemon,
            stop_flutter_daemon,
            send_flutter_daemon_message,
            parse_dart_file,
            inject_widget,
            update_widget_property,
            parse_flutter_theme_variables,
            scan_flutter_theme_in_project,
            generate_flutter_colors_code,
            update_theme_color_in_file,
            patch_scaffold_body,
            parse_dart_file_to_canvas,
            generate_flutter_screen,
            scan_project_screens,
            is_macos
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod wizard_tests {
    use super::*;

    #[test]
    fn validates_flutter_project_names() {
        assert!(is_valid_flutter_project_name("mi_primera_app"));
        assert!(is_valid_flutter_project_name("app2"));
        assert!(!is_valid_flutter_project_name(""));
        assert!(!is_valid_flutter_project_name("MiApp"));
        assert!(!is_valid_flutter_project_name("mi app"));
        assert!(!is_valid_flutter_project_name("1app"));
        assert!(!is_valid_flutter_project_name("../escape"));
    }
}
