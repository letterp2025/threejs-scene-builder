#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod media;
mod panels;

use base64::Engine;
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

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
async fn choose_png_export(graph_file: String, frame: u32) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let graph_path = Path::new(&graph_file);
        let graph_path = if graph_path.is_absolute() {
            graph_path.to_path_buf()
        } else {
            std::env::current_dir()
                .map_err(|error| error.to_string())?
                .join(graph_path)
        };
        let project_dir = graph_path
            .parent()
            .ok_or_else(|| "Could not determine the scene project folder".to_owned())?;
        let file_name = format!("frame-{frame:06}.png");
        let path = rfd::FileDialog::new()
            .add_filter("PNG image", &["png"])
            .set_directory(project_dir)
            .set_file_name(&file_name)
            .save_file();

        let Some(path) = path else {
            return Ok(None);
        };
        if !path
            .extension()
            .and_then(|extension| extension.to_str())
            .is_some_and(|extension| extension.eq_ignore_ascii_case("png"))
        {
            return Err("Choose a filename ending in .png".to_owned());
        }
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn write_png(path: String, data_url: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || write_png_file(&PathBuf::from(path), &data_url))
        .await
        .map_err(|error| error.to_string())?
}

fn write_png_file(output: &Path, data_url: &str) -> Result<String, String> {
    if !output
        .extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("png"))
    {
        return Err("Choose a filename ending in .png".to_owned());
    }
    let encoded = data_url
        .strip_prefix("data:image/png;base64,")
        .ok_or_else(|| "PNG capture returned an unsupported image format".to_owned())?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .map_err(|error| format!("Could not decode captured PNG: {error}"))?;
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("Captured data is not a valid PNG file".to_owned());
    }

    fs::write(output, bytes)
        .map_err(|error| format!("Could not save PNG to {}: {error}", output.display()))?;
    Ok(output.to_string_lossy().into_owned())
}

#[tauri::command]
async fn scene(args: Vec<String>) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        match args.first().map(String::as_str) {
            Some(
                "list" | "read" | "new" | "set" | "settings" | "playback" | "add" | "animate"
                | "output" | "remove" | "unpack" | "connect" | "disconnect" | "snapshot" | "export"
                | "suggest" | "highlight-create" | "highlight-update" | "highlight-remove"
                | "composition-settings" | "composition-output" | "composition-ungroup",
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
        .manage(media::Media::default())
        .on_window_event(|window, event| {
            use tauri::Manager;
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .invoke_handler(|invoke| {
            if invoke.message.webview_ref().label() != "main" {
                invoke
                    .resolver
                    .reject("Use the main editor for file operations");
                return true;
            }
            let handler: fn(tauri::ipc::Invoke<tauri::Wry>) -> bool = tauri::generate_handler![
                panels::panel_window,
                choose,
                choose_png_export,
                media::choose_movie_export,
                media::media_frame,
                write_png,
                scene,
                initial_graph
            ];
            handler(invoke)
        })
        .run(tauri::generate_context!())
        .expect("Could not start Scene Builder");
}

#[cfg(test)]
mod tests {
    use super::{scene, write_png_file};
    use base64::Engine;
    use std::{
        fs,
        path::PathBuf,
        time::{SystemTime, UNIX_EPOCH},
    };

    fn temporary_output() -> (PathBuf, PathBuf) {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock is after Unix epoch")
            .as_nanos();
        let directory = std::env::temp_dir().join(format!("scene-builder-export-{unique}"));
        fs::create_dir(&directory).expect("create temporary export directory");
        (directory.clone(), directory.join("frame-000000.png"))
    }

    #[test]
    fn desktop_opens_a_scene_with_suggestions_and_edits_highlights() {
        let (directory, _) = temporary_output();
        let file = directory.join("scene.graph.json");
        let run = |op: &str, params: &[&str]| {
            let mut args = vec![op.to_owned(), file.to_string_lossy().into_owned()];
            args.extend(params.iter().map(|value| value.to_string()));
            tauri::async_runtime::block_on(scene(args))
                .unwrap_or_else(|error| panic!("{op} failed: {error}"))
        };
        run("new", &[]);
        run("add", &["base", "NODE-background"]);
        run("output", &["base.layer"]);
        run("suggest", &[]);
        run("highlight-create", &["intro", "Intro", "Start here", "base"]);
        let opened = run("read", &[]);
        assert_eq!(opened["graph"]["highlights"][0]["members"][0], "base");
        assert!(run("suggest", &[])["suggestions"].is_array());
        assert!(run("playback", &[])["plan"]["operations"].is_array());
        let updated = run("highlight-update", &["intro", "Base", "Background", "base"]);
        assert_eq!(updated["graph"]["highlights"][0]["name"], "Base");
        let removed = run("highlight-remove", &["intro"]);
        assert_eq!(removed["graph"]["highlights"], serde_json::json!([]));
        fs::remove_dir_all(directory).expect("remove temporary scene");
    }

    #[test]
    fn desktop_rejects_unknown_graph_operations() {
        let result = tauri::async_runtime::block_on(scene(vec!["unknown".to_owned()]));
        assert_eq!(result.unwrap_err(), "Unsupported graph operation");
    }

    #[test]
    fn writes_captured_png_bytes_to_the_chosen_path() {
        const CAPTURE: &str = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6xsAAAAASUVORK5CYII=";
        let (directory, output) = temporary_output();

        let saved = write_png_file(&output, CAPTURE).expect("write PNG");
        let expected = base64::engine::general_purpose::STANDARD
            .decode(CAPTURE.trim_start_matches("data:image/png;base64,"))
            .expect("decode fixture");
        assert_eq!(saved, output.to_string_lossy());
        assert_eq!(fs::read(&output).expect("read PNG"), expected);

        fs::remove_dir_all(directory).expect("remove temporary export directory");
    }

    #[test]
    fn rejects_non_png_data_without_creating_a_file() {
        let (directory, output) = temporary_output();

        assert!(write_png_file(&output, "data:image/jpeg;base64,Zm9v").is_err());
        assert!(!output.exists());

        fs::remove_dir_all(directory).expect("remove temporary export directory");
    }
}
