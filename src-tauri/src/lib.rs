mod discord;
mod files;
mod lrclib;
mod media;
mod oauth;
mod secure;
mod views;

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, WindowEvent};

struct AppState {
    close_to_tray: AtomicBool,
}

/// The frontend owns preferences; it tells us whether closing should hide to the tray.
#[tauri::command]
fn set_close_to_tray(state: tauri::State<AppState>, enabled: bool) {
    state.close_to_tray.store(enabled, Ordering::Relaxed);
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(any(target_os = "macos", windows, target_os = "linux"))]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            show_main(app);
        }));
    }

    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .manage(AppState { close_to_tray: AtomicBool::new(false) })
        .invoke_handler(tauri::generate_handler![
            set_close_to_tray,
            secure::secure_get,
            secure::secure_set,
            secure::secure_delete,
            oauth::oauth_listen,
            oauth::oauth_cancel,
            media::media_supported,
            media::media_snapshot,
            media::media_control,
            views::overlay_open,
            views::overlay_close,
            views::overlay_lock,
            views::wallpaper_supported,
            views::wallpaper_start,
            views::wallpaper_stop,
            files::save_png,
            lrclib::lrclib_publish,
            discord::discord_set,
            discord::discord_clear,
        ])
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Show SONET", true, None::<&str>)?;
            let mini = MenuItem::with_id(app, "mini", "Mini-player", true, None::<&str>)?;
            let floating = MenuItem::with_id(app, "floating", "Floating lyrics", true, None::<&str>)?;
            let lock = MenuItem::with_id(app, "floating-lock", "Lock / unlock floating lyrics", true, None::<&str>)?;
            let wallpaper = MenuItem::with_id(app, "wallpaper", "Live wallpaper", cfg!(windows), None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let quit = MenuItem::with_id(app, "quit", "Quit SONET", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &mini, &sep, &floating, &lock, &wallpaper, &sep2, &quit])?;

            let mut tray = TrayIconBuilder::with_id("sonet-tray")
                .tooltip("SONET — Music, Made Visible.")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "mini" => {
                        show_main(app);
                        let _ = app.emit("sonet://toggle-mini", ());
                    }
                    // The main window owns these settings; it decides what to do.
                    "floating" | "floating-lock" | "wallpaper" => {
                        let _ = app.emit("sonet://tray", event.id.as_ref().to_string());
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            // Debug builds only: SONET_SMOKE=overlay opens the floating lyrics on start (native smoke test).
            #[cfg(debug_assertions)]
            if std::env::var("SONET_SMOKE").as_deref() == Ok("overlay") {
                let h = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(5));
                    let _ = h.clone().run_on_main_thread(move || {
                        if let Err(e) = views::overlay_open(h, None, false) {
                            eprintln!("smoke: overlay_open failed: {e}");
                        }
                    });
                });
            }

            // The window starts hidden so the frontend can fade in without a white
            // flash. Safety net: show it anyway if the frontend never signals ready.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(4));
                if let Some(w) = handle.get_webview_window("main") {
                    if !w.is_visible().unwrap_or(true) {
                        let _ = w.show();
                    }
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() != "main" {
                    return;
                }
                let state = window.state::<AppState>();
                if state.close_to_tray.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    // Closing SONET closes its floating lyrics and wallpaper too.
                    let app = window.app_handle();
                    views::overlay_close(app.clone());
                    views::cleanup(app);
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building SONET")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                views::cleanup(app);
            }
        });
}
