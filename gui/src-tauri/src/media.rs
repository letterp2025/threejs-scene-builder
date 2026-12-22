use serde_json::Value;
use std::{
    io::{BufRead, BufReader, Write},
    path::Path,
    process::{Child, ChildStdout, Command, Stdio},
    sync::{Arc, Mutex},
};

#[tauri::command]
pub async fn choose_movie_export(graph_file: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = Path::new(&graph_file);
        rfd::FileDialog::new()
            .add_filter("Silent H.264 video", &["mp4"])
            .set_directory(path.parent().unwrap_or(Path::new(".")))
            .set_file_name("render.mp4")
            .save_file()
            .map(|path| path.to_string_lossy().into_owned())
    })
    .await
    .map_err(|e| e.to_string())
}

struct Worker {
    child: Child,
    output: BufReader<ChildStdout>,
    session: String,
}

impl Worker {
    fn open(graph: String, session: String) -> std::io::Result<Self> {
        let mut command = Command::new("node");
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        let mut child = command
            .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .arg("cli/media/worker.js")
            .arg(graph)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()?;
        let output = BufReader::new(child.stdout.take().unwrap());
        Ok(Self {
            child,
            output,
            session,
        })
    }

    fn read(&mut self, frame: u32) -> Result<Value, String> {
        writeln!(self.child.stdin.as_mut().unwrap(), "{frame}").map_err(|e| e.to_string())?;
        let mut line = String::new();
        self.output
            .read_line(&mut line)
            .map_err(|e| e.to_string())?;
        let data: Value = serde_json::from_str(&line)
            .map_err(|e| format!("Video worker stopped at frame {frame}. {e}"))?;
        match data["error"].as_str() {
            Some(error) => Err(error.to_owned()),
            None => Ok(data),
        }
    }
}

impl Drop for Worker {
    fn drop(&mut self) {
        self.child.stdin.take();
        let _ = self.child.wait();
    }
}

#[derive(Default)]
pub struct Media(Arc<Mutex<Option<Worker>>>);

#[tauri::command]
pub async fn media_frame(
    state: tauri::State<'_, Media>,
    graph_file: String,
    session: String,
    frame: Option<u32>,
) -> Result<Value, String> {
    let media = state.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut active = media.lock().map_err(|e| e.to_string())?;
        let Some(frame) = frame else {
            if active.as_ref().is_some_and(|w| w.session == session) {
                *active = None;
            }
            return Ok(Value::Null);
        };
        if active.as_ref().is_none_or(|w| w.session != session) {
            *active = Some(Worker::open(graph_file, session).map_err(|e| e.to_string())?);
        }
        let result = active.as_mut().unwrap().read(frame);
        if result.is_err() {
            *active = None;
        }
        result
    })
    .await
    .map_err(|e| e.to_string())?
}
