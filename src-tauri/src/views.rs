//! Extra windows that show lyrics outside the main app.
//!
//! * **Floating lyrics**: a small transparent bar that stays above other
//!   windows. When locked, clicks pass straight through it.
//! * **Live wallpaper** (Windows): a full-screen window placed behind the
//!   desktop icons, in the same layer as the wallpaper.
//!
//! Both windows load the normal frontend. An initialisation script tells the
//! page which view to render, and the main window feeds them state with
//! Tauri events.
//!
//! Every command here is `async`. Tauri runs synchronous commands on the main
//! thread, and creating a webview there deadlocks on Windows (WebView2 needs
//! that thread's message loop), which also stalls all later IPC.

use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const OVERLAY: &str = "overlay";
pub const WALLPAPER: &str = "wallpaper";

fn view_script(view: &str) -> String {
    format!("window.__SONET_VIEW__ = {};", serde_json::to_string(view).unwrap_or_default())
}

/* ------------------------------------------------------------------ */
/* Floating lyrics                                                      */
/* ------------------------------------------------------------------ */

#[derive(serde::Deserialize)]
pub struct Geometry {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

#[tauri::command]
pub async fn overlay_open(app: AppHandle, geometry: Option<Geometry>, locked: bool) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(OVERLAY) {
        let _ = w.show();
        let _ = w.set_ignore_cursor_events(locked);
        return Ok(());
    }
    let w = WebviewWindowBuilder::new(&app, OVERLAY, WebviewUrl::App("index.html".into()))
        .initialization_script(view_script(OVERLAY))
        .title("SONET Lyrics")
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(true)
        .focused(false)
        .visible(false)
        .min_inner_size(320.0, 72.0)
        .build()
        .map_err(|e| e.to_string())?;

    place_overlay(&app, &w, geometry);
    w.set_ignore_cursor_events(locked).map_err(|e| e.to_string())?;
    w.show().map_err(|e| e.to_string())?;
    Ok(())
}

/// Use the saved spot if it's still on a screen, else bottom-centre of the primary monitor.
fn place_overlay(app: &AppHandle, w: &WebviewWindow, geometry: Option<Geometry>) {
    let monitors = app.available_monitors().unwrap_or_default();
    if let Some(g) = geometry {
        let visible = monitors.iter().any(|m| {
            let p = m.position();
            let s = m.size();
            g.x + 40 >= p.x && g.y + 20 >= p.y && g.x + 40 <= p.x + s.width as i32 && g.y + 20 <= p.y + s.height as i32
        });
        if visible && g.width >= 200 && g.height >= 60 {
            let _ = w.set_size(PhysicalSize::new(g.width, g.height));
            let _ = w.set_position(PhysicalPosition::new(g.x, g.y));
            return;
        }
    }
    let Some(m) = app.primary_monitor().ok().flatten().or_else(|| monitors.into_iter().next()) else {
        return;
    };
    let scale = m.scale_factor();
    let width = (900.0 * scale) as u32;
    let height = (128.0 * scale) as u32;
    let width = width.min(m.size().width.saturating_sub(40));
    let x = m.position().x + (m.size().width as i32 - width as i32) / 2;
    let y = m.position().y + m.size().height as i32 - height as i32 - (110.0 * scale) as i32;
    let _ = w.set_size(PhysicalSize::new(width, height));
    let _ = w.set_position(PhysicalPosition::new(x, y));
}

#[tauri::command]
pub async fn overlay_close(app: AppHandle) {
    close_overlay(&app);
}

pub fn close_overlay(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(OVERLAY) {
        let _ = w.close();
    }
}

/// Locked = click-through. Unlocked = the bar can be dragged and resized.
#[tauri::command]
pub async fn overlay_lock(app: AppHandle, locked: bool) -> Result<(), String> {
    let w = app.get_webview_window(OVERLAY).ok_or("Floating lyrics aren't open.")?;
    w.set_ignore_cursor_events(locked).map_err(|e| e.to_string())?;
    if !locked {
        let _ = w.set_focus();
    }
    Ok(())
}

/* ------------------------------------------------------------------ */
/* Live wallpaper                                                       */
/* ------------------------------------------------------------------ */

#[tauri::command]
pub fn wallpaper_supported() -> bool {
    cfg!(windows)
}

#[tauri::command]
pub async fn wallpaper_start(app: AppHandle) -> Result<(), String> {
    if !cfg!(windows) {
        return Err("Live wallpaper is available on Windows.".into());
    }
    if app.get_webview_window(WALLPAPER).is_some() {
        return Ok(());
    }
    let m = app
        .primary_monitor()
        .ok()
        .flatten()
        .ok_or("No display found.")?;
    let w = WebviewWindowBuilder::new(&app, WALLPAPER, WebviewUrl::App("index.html".into()))
        .initialization_script(view_script(WALLPAPER))
        .title("SONET Wallpaper")
        .decorations(false)
        .shadow(false)
        .skip_taskbar(true)
        .resizable(false)
        .focused(false)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    let _ = w.set_size(*m.size());
    let _ = w.set_position(*m.position());

    #[cfg(windows)]
    {
        let hwnd = w.hwnd().map_err(|e| e.to_string())?;
        if let Err(e) = desktop::attach(hwnd.0 as isize, m.size().width as i32, m.size().height as i32) {
            let _ = w.close();
            return Err(e);
        }
    }
    w.show().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn wallpaper_stop(app: AppHandle) {
    stop_wallpaper(&app);
}

pub fn stop_wallpaper(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(WALLPAPER) {
        #[cfg(windows)]
        if let Ok(h) = w.hwnd() {
            desktop::detach(h.0 as isize);
        }
        let _ = w.close();
        #[cfg(windows)]
        desktop::refresh_wallpaper();
    }
}

/// Called on exit so the desktop never keeps a frozen frame of SONET.
pub fn cleanup(app: &AppHandle) {
    stop_wallpaper(app);
}

#[cfg(windows)]
mod desktop {
    //! Parent a window into the desktop's wallpaper layer (the technique used
    //! by Wallpaper Engine and Lively). Handles both the classic layout and the
    //! one introduced in Windows 11 24H2, where WorkerW lives inside Progman.

    use windows::core::{w, BOOL, PCWSTR};
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowExW, FindWindowW, SendMessageTimeoutW, SetParent, SetWindowPos, SystemParametersInfoW,
        HWND_BOTTOM, SMTO_NORMAL, SPI_GETDESKWALLPAPER, SPI_SETDESKWALLPAPER, SWP_NOACTIVATE, SWP_SHOWWINDOW,
        SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS,
    };

    fn hwnd(v: isize) -> HWND {
        HWND(v as *mut core::ffi::c_void)
    }

    unsafe extern "system" fn find_worker(top: HWND, out: LPARAM) -> BOOL {
        let defview = FindWindowExW(Some(top), None, w!("SHELLDLL_DefView"), PCWSTR::null()).unwrap_or_default();
        if !defview.is_invalid() {
            // The WorkerW that follows this window is the wallpaper layer.
            if let Ok(worker) = FindWindowExW(None, Some(top), w!("WorkerW"), PCWSTR::null()) {
                *(out.0 as *mut HWND) = worker;
            }
        }
        BOOL(1)
    }

    pub fn attach(target: isize, width: i32, height: i32) -> Result<(), String> {
        unsafe {
            let progman = FindWindowW(w!("Progman"), PCWSTR::null()).map_err(|_| "Couldn't find the Windows desktop.".to_string())?;
            // Ask Explorer to create the wallpaper worker window.
            let mut _res = 0usize;
            SendMessageTimeoutW(progman, 0x052C, WPARAM(0xD), LPARAM(0x1), SMTO_NORMAL, 1000, Some(&mut _res as *mut usize));
            SendMessageTimeoutW(progman, 0x052C, WPARAM(0), LPARAM(0), SMTO_NORMAL, 1000, Some(&mut _res as *mut usize));

            let me = hwnd(target);

            // Windows 11 24H2+: WorkerW is a child of Progman, beneath SHELLDLL_DefView.
            let inner_worker = FindWindowExW(Some(progman), None, w!("WorkerW"), PCWSTR::null()).unwrap_or_default();
            let defview = FindWindowExW(Some(progman), None, w!("SHELLDLL_DefView"), PCWSTR::null()).unwrap_or_default();
            if !inner_worker.is_invalid() && !defview.is_invalid() {
                SetParent(me, Some(progman)).map_err(|e| e.message().to_string())?;
                // Directly below the icons, above Windows' own wallpaper.
                SetWindowPos(me, Some(defview), 0, 0, width, height, SWP_NOACTIVATE | SWP_SHOWWINDOW)
                    .map_err(|e| e.message().to_string())?;
                return Ok(());
            }

            // Classic layout: a top-level WorkerW sits behind the one holding the icons.
            let mut worker = HWND::default();
            let _ = EnumWindows(Some(find_worker), LPARAM(&mut worker as *mut HWND as isize));
            if worker.is_invalid() {
                return Err("Windows didn't expose its wallpaper layer.".into());
            }
            SetParent(me, Some(worker)).map_err(|e| e.message().to_string())?;
            SetWindowPos(me, Some(HWND_BOTTOM), 0, 0, width, height, SWP_NOACTIVATE | SWP_SHOWWINDOW)
                .map_err(|e| e.message().to_string())?;
            Ok(())
        }
    }

    pub fn detach(target: isize) {
        unsafe {
            let _ = SetParent(hwnd(target), None);
        }
    }

    /// Re-apply the current wallpaper so Explorer repaints the layer we used.
    pub fn refresh_wallpaper() {
        unsafe {
            let mut buf = [0u16; 1024];
            if SystemParametersInfoW(
                SPI_GETDESKWALLPAPER,
                buf.len() as u32,
                Some(buf.as_mut_ptr() as *mut core::ffi::c_void),
                SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
            )
            .is_ok()
            {
                let _ = SystemParametersInfoW(
                    SPI_SETDESKWALLPAPER,
                    0,
                    Some(buf.as_mut_ptr() as *mut core::ffi::c_void),
                    SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
                );
            }
        }
    }
}
