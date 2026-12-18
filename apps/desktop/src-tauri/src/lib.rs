#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use serde_json::Value;
use std::path::PathBuf;
use std::process::Stdio;
use tauri::window::{Effect, EffectsBuilder};
use tauri::{AppHandle, Emitter, Manager, Theme};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use uuid::Uuid;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn resolve_engine_path() -> Result<PathBuf, String> {
    let exe_dir = std::env::current_exe()
        .map_err(|e| format!("Không xác định được thư mục ứng dụng: {e}"))?
        .parent()
        .map(|p| p.to_path_buf())
        .ok_or_else(|| "Không tìm thấy thư mục cha của file chạy.".to_string())?;

    let candidates = [
        exe_dir.join("porgan-engine.exe"),
        exe_dir.join("porgan-engine-x86_64-pc-windows-msvc.exe"),
        exe_dir.join("binaries").join("porgan-engine-x86_64-pc-windows-msvc.exe"),
        PathBuf::from("src-tauri/binaries/porgan-engine-x86_64-pc-windows-msvc.exe"),
        PathBuf::from("binaries/porgan-engine-x86_64-pc-windows-msvc.exe"),
    ];
    for c in &candidates {
        if c.is_file() {
            return Ok(c.clone());
        }
    }
    Err(format!(
        "Không tìm thấy porgan-engine.exe. Đã tìm tại: {}",
        candidates[0].display()
    ))
}

async fn run_engine_command(
    app: AppHandle,
    subcommand: &str,
    payload: Option<Value>,
) -> Result<Value, String> {
    let engine_path = resolve_engine_path()?;
    let mut temp_req_path: Option<PathBuf> = None;

    let mut cmd = Command::new(&engine_path);
    cmd.arg(subcommand);

    if let Some(json_val) = payload {
        let req_file = std::env::temp_dir().join(format!("porgan_req_{}.json", Uuid::new_v4()));
        let serialized = serde_json::to_string(&json_val)
            .map_err(|e| format!("Lỗi serialize JSON: {e}"))?;
        tokio::fs::write(&req_file, serialized.as_bytes())
            .await
            .map_err(|e| format!("Lỗi ghi file tạm request: {e}"))?;
        cmd.arg("--request").arg(&req_file);
        temp_req_path = Some(req_file);
    }

    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Không thể khởi chạy engine ({}): {e}", engine_path.display()))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Không đọc được stdout từ engine.".to_string())?;
    let mut reader = BufReader::new(stdout).lines();

    let mut final_result: Option<Value> = None;
    while let Ok(Some(line)) = reader.next_line().await {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
            let msg_type = val.get("type").and_then(|v| v.as_str()).unwrap_or("");
            if msg_type == "progress" {
                let _ = app.emit("engine-progress", &val);
            } else if msg_type == "result" {
                final_result = Some(val);
            }
        }
    }

    let status = child
        .wait()
        .await
        .map_err(|e| format!("Lỗi chờ tiến trình engine: {e}"))?;

    if let Some(p) = temp_req_path {
        let _ = tokio::fs::remove_file(p).await;
    }

    match final_result {
        Some(val) => {
            let ok = val.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
            if ok {
                Ok(val.get("data").cloned().unwrap_or(Value::Null))
            } else {
                let err_msg = val
                    .get("error")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Lỗi không xác định từ engine.");
                Err(err_msg.to_string())
            }
        }
        None => Err(format!(
            "Engine kết thúc với mã {} nhưng không trả về kết quả.",
            status.code().unwrap_or(-1)
        )),
    }
}

#[tauri::command]
async fn get_default_paths(app: AppHandle) -> Result<Value, String> {
    run_engine_command(app, "default-paths", None).await
}

#[tauri::command]
fn get_initial_arg() -> Option<String> {
    let arg = std::env::args().nth(1)?;
    let p = PathBuf::from(&arg);
    if p.exists() {
        Some(arg)
    } else {
        None
    }
}

#[tauri::command]
async fn inspect_project(
    app: AppHandle,
    path: String,
    group_vocals: bool,
    custom_buses: Option<Value>,
) -> Result<Value, String> {
    run_engine_command(
        app,
        "inspect-project",
        Some(serde_json::json!({
            "path": path,
            "group_vocals": group_vocals,
            "custom_buses": custom_buses,
        })),
    )
    .await
}

#[tauri::command]
async fn inspect_multitrack(
    app: AppHandle,
    inputs: Vec<String>,
    group_vocals: bool,
    custom_buses: Option<Value>,
) -> Result<Value, String> {
    run_engine_command(
        app,
        "inspect-multitrack",
        Some(serde_json::json!({
            "inputs": inputs,
            "group_vocals": group_vocals,
            "custom_buses": custom_buses,
        })),
    )
    .await
}

#[tauri::command]
async fn detect_bpm(app: AppHandle, wav_paths: Vec<String>) -> Result<Value, String> {
    run_engine_command(
        app,
        "detect-bpm",
        Some(serde_json::json!({ "wav_paths": wav_paths })),
    )
    .await
}

#[tauri::command]
async fn analyze_audio(
    app: AppHandle,
    wav_paths: Vec<String>,
    include_structure: Option<bool>,
    track_meta: Option<Value>,
    bpm_override: Option<f64>,
) -> Result<Value, String> {
    run_engine_command(
        app,
        "analyze-audio",
        Some(serde_json::json!({
            "wav_paths": wav_paths,
            "include_structure": include_structure.unwrap_or(false),
            "track_meta": track_meta,
            "bpm_override": bpm_override,
        })),
    )
    .await
}

#[tauri::command]
async fn detect_structure(app: AppHandle, payload: Value) -> Result<Value, String> {
    run_engine_command(app, "detect-structure", Some(payload)).await
}

#[tauri::command]
async fn analyze_gainstage(app: AppHandle, payload: Value) -> Result<Value, String> {
    run_engine_command(app, "analyze-gainstage", Some(payload)).await
}

#[tauri::command]
async fn run_gainstage(app: AppHandle, payload: Value) -> Result<Value, String> {
    run_engine_command(app, "run-gainstage", Some(payload)).await
}

#[tauri::command]
async fn run_organize(app: AppHandle, payload: Value) -> Result<Value, String> {
    run_engine_command(app, "organize", Some(payload)).await
}

#[tauri::command]
async fn run_create_multitrack(app: AppHandle, payload: Value) -> Result<Value, String> {
    run_engine_command(app, "create-multitrack", Some(payload)).await
}

#[tauri::command]
async fn get_ptsl_status(app: AppHandle) -> Result<Value, String> {
    run_engine_command(app, "ptsl-status", None).await
}

fn settings_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Không lấy được AppData dir: {e}"))?;
    Ok(dir.join("settings.json"))
}

#[tauri::command]
async fn load_settings(app: AppHandle) -> Result<Value, String> {
    let path = settings_file_path(&app)?;
    if !path.is_file() {
        return Ok(Value::Null);
    }
    let raw = tokio::fs::read_to_string(&path)
        .await
        .map_err(|e| format!("Lỗi đọc settings: {e}"))?;
    let val: Value = serde_json::from_str(&raw).unwrap_or(Value::Null);
    Ok(val)
}

#[tauri::command]
async fn save_settings(app: AppHandle, settings: Value) -> Result<(), String> {
    let path = settings_file_path(&app)?;
    if let Some(parent) = path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Lỗi tạo thư mục settings: {e}"))?;
    }
    let txt = serde_json::to_string_pretty(&settings)
        .map_err(|e| format!("Lỗi serialize settings: {e}"))?;
    tokio::fs::write(&path, txt.as_bytes())
        .await
        .map_err(|e| format!("Lỗi lưu settings: {e}"))?;
    Ok(())
}

#[tauri::command]
fn reveal_in_explorer(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err(format!("Đường dẫn không tồn tại: {path}"));
    }
    #[cfg(target_os = "windows")]
    {
        let mut cmd = std::process::Command::new("explorer.exe");
        if p.is_file() {
            cmd.arg("/select,").arg(&p);
        } else {
            cmd.arg(&p);
        }
        cmd.spawn()
            .map_err(|e| format!("Không thể mở Explorer: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn open_path_default(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err(format!("File không tồn tại: {path}"));
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &path])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Không thể mở file: {e}"))?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_theme(Some(Theme::Dark));
                #[cfg(target_os = "windows")]
                {
                    let effects = EffectsBuilder::new().effect(Effect::Mica).build();
                    let _ = window.set_effects(effects);
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_default_paths,
            get_initial_arg,
            inspect_project,
            inspect_multitrack,
            detect_bpm,
            analyze_audio,
            detect_structure,
            analyze_gainstage,
            run_gainstage,
            run_organize,
            run_create_multitrack,
            get_ptsl_status,
            load_settings,
            save_settings,
            reveal_in_explorer,
            open_path_default
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
