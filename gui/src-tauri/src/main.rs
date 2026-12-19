#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::Value;
use std::{path::Path, process::Command};

#[tauri::command]
fn initial_graph() -> Option<String> {
    std::env::args()
        .nth(1)
        .filter(|path| path.ends_with(".json"))
}

#[tauri::command]
async fn choose(create: bool) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dialog = rfd::FileDialog::new().add_filter("Scene graph", &["json"]);
        let file = if create {
            dialog.set_file_name("scene.graph.json").save_file()
        } else {
            dialog.pick_file()
        };
        file.map(|path| path.to_string_lossy().into_owned())
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn scene(args: Vec<String>) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        match args.first().map(String::as_str) {
            Some(
                "list" | "read" | "new" | "set" | "settings" | "playback" | "add" | "animate"
                | "output" | "remove" | "connect" | "disconnect" | "snapshot",
            ) => (),
            _ => return Err("Unsupported graph operation".to_owned()),
        }
        // This development client shares the CLI and local dependencies in its checkout.
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        let mut command = Command::new("node");
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        let output = command
            .current_dir(root)
            .arg("cli/main.js")
            .args(args)
            .output()
            .map_err(|e| format!("Could not run Node.js. {e}"))?;
        if !output.status.success() {
            let error = String::from_utf8_lossy(&output.stderr);
            return Err(serde_json::from_str::<Value>(&error)
                .ok()
                .and_then(|v| v["error"].as_str().map(String::from))
                .unwrap_or_else(|| error.into_owned()));
        }
        serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![choose, scene, initial_graph])
        .run(tauri::generate_context!())
        .expect("Could not start Scene Builder");
}
