use serde_json::{json, Value};
use tauri::{
    Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};

// Match the title bar to a work area in physical pixels, including monitors
// with negative desktop coordinates. Leave room for native borders and title.
fn fit_bounds(
    [x, y, width, height]: [i32; 4],
    [left, top, right, bottom]: [i32; 4],
    scale: f64,
) -> Option<[i32; 4]> {
    if !(left - 16..right).contains(&x) || !(top - 16..bottom).contains(&y) {
        return None;
    }
    let max_w = right - left - (24.0 * scale) as i32;
    let max_h = bottom - top - (56.0 * scale) as i32;
    let min_w = (320.0 * scale).ceil() as i32;
    let min_h = (220.0 * scale).ceil() as i32;
    if max_w < min_w || max_h < min_h || width <= 0 || height <= 0 {
        return None;
    }
    let w = width.clamp(min_w, max_w);
    let h = height.clamp(min_h, max_h);
    let px = x.clamp(left, right - w - (18.0 * scale) as i32);
    let py = y.clamp(top, bottom - h - (48.0 * scale) as i32);
    Some([px, py, w, h])
}

fn restore(window: &WebviewWindow, bounds: &Value) -> tauri::Result<()> {
    let Ok(saved) = serde_json::from_value::<[i32; 4]>(bounds.clone()) else {
        return Ok(());
    };
    for monitor in window.available_monitors()? {
        let area = monitor.work_area();
        let left = area.position.x;
        let top = area.position.y;
        let right = left + area.size.width as i32;
        let bottom = top + area.size.height as i32;
        if let Some([x, y, w, h]) =
            fit_bounds(saved, [left, top, right, bottom], monitor.scale_factor())
        {
            window.set_position(PhysicalPosition::new(x, y))?;
            window.set_size(PhysicalSize::new(w as u32, h as u32))?;
            break;
        }
    }
    Ok(())
}

#[test]
fn recover_missing_or_rescaled_monitors() {
    let primary = [0, 0, 1920, 1040];
    let left = [-1920, 0, 0, 1040];
    let saved = [-1500, 80, 800, 640];
    assert_eq!(fit_bounds(saved, primary, 1.0), None);
    assert_eq!(fit_bounds(saved, left, 1.0), Some(saved));
    assert_eq!(
        fit_bounds([1900, 960, 320, 220], primary, 2.0),
        Some([1244, 504, 640, 440])
    );
    assert_eq!(
        fit_bounds([500, 120, 4800, 2400], primary, 1.0),
        Some([6, 8, 1896, 984])
    );
}

#[tauri::command]
pub async fn panel_window(
    window: WebviewWindow,
    action: String,
    panel: String,
    token: String,
    bounds: Option<Value>,
) -> Result<(), String> {
    if window.label() != "main"
        || token.len() != 36
        || !token.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
    {
        return Err("Invalid panel request".into());
    }
    let (title, width, height) = match panel.as_str() {
        "viewer" => ("Preview", 880., 620.),
        "network" => ("Scene graph", 840., 480.),
        "sidebar" => ("Sidebar", 380., 660.),
        _ => return Err("Unknown panel".into()),
    };
    let label = format!("panel-{token}");
    if action != "open" {
        let Some(child) = window.get_webview_window(&label) else {
            return if action == "close" {
                Ok(())
            } else {
                Err("Panel closed".into())
            };
        };
        return match action.as_str() {
            "show" => child.show().and_then(|_| child.set_focus()),
            "close" => child.destroy(),
            _ => return Err("Unknown panel action".into()),
        }
        .map_err(|e| e.to_string());
    }

    let config = json!({ "id": panel, "token": token });
    let child = WebviewWindowBuilder::new(
        window.app_handle(),
        &label,
        WebviewUrl::App("index.html".into()),
    )
    .title(format!("{title} — Scene Builder"))
    .visible(false)
    .inner_size(width, height)
    .min_inner_size(320., 220.)
    .center()
    .initialization_script(format!("window.__SCENE_PANEL__ = {config};"))
    .build()
    .map_err(|e| e.to_string())?;
    if let Some(rect) = bounds {
        if restore(&child, &rect).is_err() {
            let _ = child.center();
        }
    }

    child.on_window_event(move |event| {
        let mut detail = config.clone();
        match event {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                detail["action"] = json!("dock");
            }
            WindowEvent::Destroyed => detail["action"] = json!("closed"),
            WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
                let Some(view) = window.get_webview_window(&label) else {
                    return;
                };
                if !view.is_visible().unwrap_or(false)
                    || view.is_minimized().unwrap_or(true)
                    || view.is_maximized().unwrap_or(true)
                {
                    return;
                }
                let (Ok(pos), Ok(size)) = (view.outer_position(), view.inner_size()) else {
                    return;
                };
                detail["action"] = json!("bounds");
                detail["bounds"] = json!([pos.x, pos.y, size.width, size.height]);
            }
            _ => return,
        }
        let _ = window.eval(format!(
            "window.dispatchEvent(new CustomEvent('scene-panel', {{detail:{detail}}}))"
        ));
    });
    Ok(())
}
