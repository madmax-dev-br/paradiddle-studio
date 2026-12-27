#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod adb;
mod firestore;
mod icons;
mod local_install;
mod models;
mod mods;
mod rlrr;
mod ui;

use eframe::egui;
use models::DeepLinkAction;
use url::Url;

const APP_ICON_PNG: &[u8] = include_bytes!("../assets/icon.png");

fn parse_deeplink_action() -> Option<DeepLinkAction> {
    for arg in std::env::args().skip(1) {
        if arg.starts_with("paradiddle-studio://") {
            if let Ok(parsed) = Url::parse(&arg) {
                let host = parsed.host_str().unwrap_or("").to_lowercase();
                let mut song_id: Option<String> = None;
                let mut mod_id: Option<String> = None;
                let mut room_code: Option<String> = None;
                for (k, v) in parsed.query_pairs() {
                    let val = v.trim();
                    if val.is_empty() {
                        continue;
                    }
                    match k.as_ref() {
                        "songId" => song_id = Some(val.to_string()),
                        "modId" => mod_id = Some(val.to_string()),
                        "roomCode" => room_code = Some(val.to_uppercase()),
                        _ => {}
                    }
                }
                if host == "sync-room" || room_code.is_some() {
                    if let Some(code) = room_code {
                        return Some(DeepLinkAction::SyncRoom(code));
                    }
                }
                if host == "install-mod" || mod_id.is_some() {
                    if let Some(id) = mod_id {
                        return Some(DeepLinkAction::InstallMod(id));
                    }
                }
                if let Some(id) = song_id {
                    return Some(DeepLinkAction::InstallSong(id));
                }
            }
        }
    }
    None
}

#[cfg(windows)]
fn register_windows_protocol() {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let exe_str = exe.to_string_lossy();
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok((key, _)) = hkcu.create_subkey("Software\\Classes\\paradiddle-studio") {
        let _ = key.set_value("", &"URL:Paradiddle Studio Quest Sync Protocol");
        let _ = key.set_value("URL Protocol", &"");
        if let Ok((cmd_key, _)) = key.create_subkey("shell\\open\\command") {
            let _ = cmd_key.set_value("", &format!("\"{exe_str}\" \"%1\""));
        }
    }
}

fn load_window_icon() -> Option<egui::IconData> {
    let img = image::load_from_memory(APP_ICON_PNG).ok()?.to_rgba8();
    let (width, height) = img.dimensions();
    Some(egui::IconData {
        rgba: img.into_raw(),
        width,
        height,
    })
}

fn main() -> eframe::Result<()> {
    #[cfg(windows)]
    register_windows_protocol();

    let deeplink_action = parse_deeplink_action();

    let mut viewport = egui::ViewportBuilder::default()
        .with_title("Paradiddle Studio — Quest 2 / 3 Sync")
        .with_inner_size([1180.0, 760.0])
        .with_min_inner_size([880.0, 580.0])
        .with_drag_and_drop(true);

    if let Some(icon) = load_window_icon() {
        viewport = viewport.with_icon(icon);
    }

    let options = eframe::NativeOptions {
        viewport,
        ..Default::default()
    };

    eframe::run_native(
        "Paradiddle Studio — Quest 2 / 3 Sync",
        options,
        Box::new(move |cc| Ok(Box::new(ui::QuestSyncApp::new(cc, deeplink_action)))),
    )
}
