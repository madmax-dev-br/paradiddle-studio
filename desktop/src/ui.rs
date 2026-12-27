use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

use eframe::egui::{
    self, Align, Color32, ColorImage, CornerRadius, CursorIcon, FontData, FontDefinitions,
    FontFamily, FontId, Frame, Layout, Margin, Pos2, Rect, RichText, Sense, Stroke, TextureHandle,
    TextureOptions, Vec2,
};

use crate::adb::{
    delete_quest_mod_entry, delete_quest_song, detect_quest_status, download_official_adb,
    list_quest_installed_mods, list_quest_songs,
};
use crate::firestore::{decode_cover_rgba, fetch_community_songs, install_community_song};
use crate::icons::{paint_brand_mark, paint_icon, rgba, Icon};
use crate::local_install::install_local_path;
use crate::models::{
    AppTab, CommunityMod, CommunitySong, DeepLinkAction, InstalledModEntry, LogBanner, LogKind,
    ModCategory, QuestStatus, TargetMode, UsbState, WorkerEvent, QUEST_REMOTE_SONGS,
    STUDIO_WEB_URL,
};
use crate::mods::{
    fetch_all_mods, install_local_mod_path, install_mod_by_id, official_studio_mods,
    sync_room_by_code,
};

// Embedded Official Website Fonts (Inter + JetBrains Mono, SIL OFL)
const INTER_REGULAR: &[u8] = include_bytes!("../assets/fonts/Inter-400.ttf");
const INTER_SEMIBOLD: &[u8] = include_bytes!("../assets/fonts/Inter-600.ttf");
const INTER_BOLD: &[u8] = include_bytes!("../assets/fonts/Inter-700.ttf");
const JETBRAINS_MONO: &[u8] = include_bytes!("../assets/fonts/JetBrainsMono-400.ttf");

// Embedded Official Mod Cover Artwork (zero-latency 0ms rendering)
const COVER_MOD_COURSE_PT: &[u8] = include_bytes!("../assets/mod_covers/course-pt.jpg");
const COVER_MOD_COURSE_EN: &[u8] = include_bytes!("../assets/mod_covers/course-en.jpg");
const COVER_MOD_MULTIPLAYER: &[u8] = include_bytes!("../assets/mod_covers/multiplayer.jpg");
const COVER_MOD_LAYOUT_ROCK: &[u8] = include_bytes!("../assets/mod_covers/layout-rock.jpg");
const COVER_MOD_LAYOUT_METAL: &[u8] = include_bytes!("../assets/mod_covers/layout-metal.jpg");
const COVER_MOD_LAYOUT_BEGINNER: &[u8] = include_bytes!("../assets/mod_covers/layout-beginner.jpg");

// Exact Paradiddle Studio Web Palette (#09090b / #0d0d10 / #111114 / #18181c / #ff4d2e)
const BG_ROOT: Color32 = Color32::from_rgb(9, 9, 11); // #09090b
const BG_SIDEBAR: Color32 = Color32::from_rgb(13, 13, 16); // #0d0d10
const BG_SURFACE: Color32 = Color32::from_rgb(17, 17, 20); // #111114
const BG_ELEVATED: Color32 = Color32::from_rgb(24, 24, 28); // #18181c
const BG_HOVER: Color32 = Color32::from_rgb(34, 34, 40); // #222228

const BORDER_HAIRLINE: Color32 = rgba(255, 255, 255, 16); // white/[0.06]
const BORDER_SUBTLE: Color32 = rgba(255, 255, 255, 22); // white/[0.08]
const BORDER_MED: Color32 = rgba(255, 255, 255, 34); // white/[0.13]
const BORDER_HOVER: Color32 = rgba(255, 255, 255, 76); // white/30

const TEXT_PRIMARY: Color32 = Color32::from_rgb(244, 244, 245); // zinc-100
const TEXT_ZINC_200: Color32 = Color32::from_rgb(228, 228, 231); // zinc-200
const TEXT_ZINC_300: Color32 = Color32::from_rgb(212, 212, 216); // zinc-300
const TEXT_SECONDARY: Color32 = Color32::from_rgb(161, 161, 170); // zinc-400
const TEXT_MUTED: Color32 = Color32::from_rgb(113, 113, 122); // zinc-500
const TEXT_DIM: Color32 = Color32::from_rgb(82, 82, 91); // zinc-600

const ACCENT: Color32 = Color32::from_rgb(255, 77, 46); // #ff4d2e
const ACCENT_LIGHT: Color32 = Color32::from_rgb(255, 100, 72); // #ff6448
const ACCENT_HOVER: Color32 = Color32::from_rgb(255, 94, 66); // #ff5e42

const EMERALD_300: Color32 = Color32::from_rgb(110, 231, 183);
const EMERALD_400: Color32 = Color32::from_rgb(52, 211, 153);
const SKY_300: Color32 = Color32::from_rgb(125, 211, 252);
const AMBER_300: Color32 = Color32::from_rgb(252, 211, 77);
const AMBER_400: Color32 = Color32::from_rgb(251, 191, 36);
const ROSE_300: Color32 = Color32::from_rgb(253, 164, 175);
const ROSE_500: Color32 = Color32::from_rgb(244, 63, 94);

const GENRE_FILTERS: &[&str] = &[
    "Todos",
    "Rock",
    "Metal",
    "Pop",
    "Funk",
    "Jazz",
    "Eletrônica",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum InstalledSubTab {
    Songs,
    Mods,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum SortMode {
    Relevant,
    Recent,
    Rating,
    Downloads,
    Comments,
}

impl SortMode {
    fn label(self) -> &'static str {
        match self {
            SortMode::Relevant => "Mais relevantes",
            SortMode::Recent => "Mais recentes",
            SortMode::Rating => "Melhor avaliadas",
            SortMode::Downloads => "Mais baixadas",
            SortMode::Comments => "Mais comentadas",
        }
    }
}

fn font_regular(size: f32) -> FontId {
    FontId::new(size, FontFamily::Proportional)
}

fn font_semibold(size: f32) -> FontId {
    FontId::new(size, FontFamily::Name("semibold".into()))
}

fn font_bold(size: f32) -> FontId {
    FontId::new(size, FontFamily::Name("bold".into()))
}

fn font_mono(size: f32) -> FontId {
    FontId::new(size, FontFamily::Monospace)
}

fn rt_reg(text: impl Into<String>, size: f32, color: Color32) -> RichText {
    RichText::new(text).font(font_regular(size)).color(color)
}

fn rt_semi(text: impl Into<String>, size: f32, color: Color32) -> RichText {
    RichText::new(text).font(font_semibold(size)).color(color)
}

fn rt_bold(text: impl Into<String>, size: f32, color: Color32) -> RichText {
    RichText::new(text).font(font_bold(size)).color(color)
}

fn rt_mono(text: impl Into<String>, size: f32, color: Color32) -> RichText {
    RichText::new(text).font(font_mono(size)).color(color)
}

pub struct QuestSyncApp {
    tab: AppTab,
    sidebar_collapsed: bool,
    target_mode: TargetMode,
    quest_status: QuestStatus,

    search_query: String,
    selected_genre: String,
    sort_mode: SortMode,
    installed_search: String,

    community_songs: Vec<CommunitySong>,
    community_loading: bool,
    community_error: Option<String>,
    cover_textures: HashMap<String, TextureHandle>,
    installing_song_ids: HashSet<String>,

    mods_list: Vec<CommunityMod>,
    mods_loading: bool,
    mods_error: Option<String>,
    mods_search: String,
    mods_category: Option<ModCategory>,
    mod_cover_textures: HashMap<String, TextureHandle>,
    installing_mod_ids: HashSet<String>,
    room_code_input: String,
    room_sync_busy: bool,

    installed_subtab: InstalledSubTab,
    installed_songs: Vec<String>,
    installed_mods: Vec<InstalledModEntry>,
    installed_connected: bool,
    installed_loading: bool,
    installed_error: Option<String>,
    confirm_delete_folder: Option<String>,
    confirm_delete_mod: Option<(String, String)>,

    adb_installing: bool,
    local_busy: bool,
    log_banner: Option<LogBanner>,

    last_usb_poll: Instant,
    usb_poll_in_flight: bool,

    tx: Sender<WorkerEvent>,
    rx: Receiver<WorkerEvent>,
}

impl QuestSyncApp {
    pub fn new(cc: &eframe::CreationContext<'_>, initial_deeplink: Option<DeepLinkAction>) -> Self {
        setup_studio_fonts(&cc.egui_ctx);
        apply_matte_studio_style(&cc.egui_ctx);

        let (tx, rx) = mpsc::channel();
        let mut app = Self {
            tab: AppTab::Community,
            sidebar_collapsed: false,
            target_mode: TargetMode::Quest,
            quest_status: QuestStatus::default(),
            search_query: String::new(),
            selected_genre: "Todos".to_string(),
            sort_mode: SortMode::Relevant,
            installed_search: String::new(),
            community_songs: Vec::new(),
            community_loading: false,
            community_error: None,
            cover_textures: HashMap::new(),
            installing_song_ids: HashSet::new(),
            mods_list: official_studio_mods(),
            mods_loading: false,
            mods_error: None,
            mods_search: String::new(),
            mods_category: None,
            mod_cover_textures: load_official_mod_covers(&cc.egui_ctx),
            installing_mod_ids: HashSet::new(),
            room_code_input: String::new(),
            room_sync_busy: false,
            installed_subtab: InstalledSubTab::Songs,
            installed_songs: Vec::new(),
            installed_mods: Vec::new(),
            installed_connected: false,
            installed_loading: false,
            installed_error: None,
            confirm_delete_folder: None,
            confirm_delete_mod: None,
            adb_installing: false,
            local_busy: false,
            log_banner: None,
            last_usb_poll: Instant::now() - Duration::from_secs(10),
            usb_poll_in_flight: false,
            tx,
            rx,
        };

        app.trigger_usb_refresh(&cc.egui_ctx);
        app.trigger_community_refresh(&cc.egui_ctx);
        app.trigger_mods_refresh(&cc.egui_ctx);

        if let Some(action) = initial_deeplink {
            match action {
                DeepLinkAction::InstallSong(song_id) => {
                    app.log_banner = Some(LogBanner {
                        message: format!(
                            "Instalando música {song_id} recebida do Paradiddle Studio Web..."
                        ),
                        kind: LogKind::Info,
                    });
                    app.trigger_install_community_song(&cc.egui_ctx, song_id);
                }
                DeepLinkAction::InstallMod(mod_id) => {
                    app.tab = AppTab::Mods;
                    app.log_banner = Some(LogBanner {
                        message: format!(
                            "Instalando mod {mod_id} recebido do Paradiddle Studio Web..."
                        ),
                        kind: LogKind::Info,
                    });
                    app.trigger_install_mod(&cc.egui_ctx, mod_id);
                }
                DeepLinkAction::SyncRoom(code) => {
                    app.tab = AppTab::Mods;
                    app.room_code_input = code.clone();
                    app.log_banner = Some(LogBanner {
                        message: format!(
                            "Sincronizando sala multiplayer {code} no seu headset..."
                        ),
                        kind: LogKind::Info,
                    });
                    app.trigger_sync_room(&cc.egui_ctx, code);
                }
            }
        }

        app
    }

    fn trigger_usb_refresh(&mut self, ctx: &egui::Context) {
        if self.usb_poll_in_flight {
            return;
        }
        self.usb_poll_in_flight = true;
        self.last_usb_poll = Instant::now();
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let status = detect_quest_status();
            let _ = tx.send(WorkerEvent::UsbStatus(status));
            ctx.request_repaint();
        });
    }

    fn trigger_community_refresh(&mut self, ctx: &egui::Context) {
        if self.community_loading {
            return;
        }
        self.community_loading = true;
        self.community_error = None;
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let res = fetch_community_songs();
            let covers_to_decode: Vec<(String, String)> = match &res {
                Ok(songs) => songs
                    .iter()
                    .filter(|s| !s.cover_data_url.is_empty())
                    .map(|s| (s.id.clone(), s.cover_data_url.clone()))
                    .collect(),
                Err(_) => Vec::new(),
            };
            let _ = tx.send(WorkerEvent::CommunityLoaded(res));
            ctx.request_repaint();

            for (song_id, data_url) in covers_to_decode {
                if let Some((width, height, rgba)) = decode_cover_rgba(&data_url, 320) {
                    let _ = tx.send(WorkerEvent::CoverDecoded {
                        song_id,
                        width,
                        height,
                        rgba,
                    });
                    ctx.request_repaint();
                }
            }
        });
    }

    fn trigger_installed_refresh(&mut self, ctx: &egui::Context) {
        if self.installed_loading {
            return;
        }
        self.installed_loading = true;
        self.installed_error = None;
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let res_songs = list_quest_songs();
            let _ = tx.send(WorkerEvent::InstalledSongsLoaded(res_songs));
            let res_mods = list_quest_installed_mods();
            let _ = tx.send(WorkerEvent::InstalledModsLoaded(res_mods));
            ctx.request_repaint();
        });
    }

    fn trigger_mods_refresh(&mut self, ctx: &egui::Context) {
        if self.mods_loading {
            return;
        }
        self.mods_loading = true;
        self.mods_error = None;
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let res = fetch_all_mods();
            let covers_to_decode: Vec<(String, String)> = match &res {
                Ok(items) => items
                    .iter()
                    .filter(|m| !m.cover_data_url.is_empty())
                    .map(|m| (m.id.clone(), m.cover_data_url.clone()))
                    .collect(),
                Err(_) => Vec::new(),
            };
            let _ = tx.send(WorkerEvent::ModsLoaded(res));
            ctx.request_repaint();

            for (mod_id, data_url) in covers_to_decode {
                if let Some((width, height, rgba)) = decode_cover_rgba(&data_url, 320) {
                    let _ = tx.send(WorkerEvent::ModCoverDecoded {
                        mod_id,
                        width,
                        height,
                        rgba,
                    });
                    ctx.request_repaint();
                }
            }
        });
    }

    fn trigger_install_mod(&mut self, ctx: &egui::Context, mod_id: String) {
        if self.installing_mod_ids.contains(&mod_id) {
            return;
        }
        self.installing_mod_ids.insert(mod_id.clone());
        let mode = self.target_mode;
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let res = install_mod_by_id(&mod_id, mode, |msg| {
                let _ = tx.send(WorkerEvent::StatusLog(LogKind::Info, msg.to_string()));
                ctx.request_repaint();
            });
            let _ = tx.send(WorkerEvent::ModInstallFinished {
                mod_id: Some(mod_id),
                result: res,
            });
            ctx.request_repaint();
        });
    }

    fn trigger_install_local_mod(&mut self, ctx: &egui::Context, path: PathBuf) {
        if self.local_busy {
            return;
        }
        self.local_busy = true;
        let mode = self.target_mode;
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let res = install_local_mod_path(&path, None, mode, &|msg| {
                let _ = tx.send(WorkerEvent::StatusLog(LogKind::Info, msg.to_string()));
                ctx.request_repaint();
            });
            let _ = tx.send(WorkerEvent::ModInstallFinished {
                mod_id: None,
                result: res,
            });
            ctx.request_repaint();
        });
    }

    fn trigger_sync_room(&mut self, ctx: &egui::Context, room_code: String) {
        if self.room_sync_busy {
            return;
        }
        self.room_sync_busy = true;
        let mode = self.target_mode;
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let res = sync_room_by_code(&room_code, mode, |msg| {
                let _ = tx.send(WorkerEvent::StatusLog(LogKind::Info, msg.to_string()));
                ctx.request_repaint();
            });
            let _ = tx.send(WorkerEvent::RoomSyncFinished(res));
            ctx.request_repaint();
        });
    }

    fn trigger_delete_quest_mod(&mut self, ctx: &egui::Context, subdir: String, name: String) {
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        self.log_banner = Some(LogBanner {
            message: format!("Removendo \"{name}\" ({subdir}/) do Meta Quest..."),
            kind: LogKind::Info,
        });
        thread::spawn(move || {
            let res = delete_quest_mod_entry(&subdir, &name).map(|()| format!("{subdir}/{name}"));
            let _ = tx.send(WorkerEvent::ModDeleted(res));
            ctx.request_repaint();
        });
    }

    fn trigger_install_adb(&mut self, ctx: &egui::Context) {
        if self.adb_installing {
            return;
        }
        self.adb_installing = true;
        self.log_banner = Some(LogBanner {
            message: "Baixando Android Platform-Tools oficial do Google...".to_string(),
            kind: LogKind::Info,
        });
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let res = download_official_adb(|msg| {
                let _ = tx.send(WorkerEvent::StatusLog(LogKind::Info, msg.to_string()));
                ctx.request_repaint();
            })
            .map(|_| ());
            let _ = tx.send(WorkerEvent::AdbInstallFinished(res));
            ctx.request_repaint();
        });
    }

    fn trigger_install_community_song(&mut self, ctx: &egui::Context, song_id: String) {
        if self.installing_song_ids.contains(&song_id) {
            return;
        }
        self.installing_song_ids.insert(song_id.clone());
        let mode = self.target_mode;
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let res = install_community_song(&song_id, mode, |msg| {
                let _ = tx.send(WorkerEvent::StatusLog(LogKind::Info, msg.to_string()));
                ctx.request_repaint();
            })
            .map(|(folder, path)| format!("Instalado com sucesso: {folder} → {path}"));
            let _ = tx.send(WorkerEvent::InstallFinished {
                song_id: Some(song_id),
                result: res,
            });
            ctx.request_repaint();
        });
    }

    fn trigger_install_local(&mut self, ctx: &egui::Context, path: PathBuf) {
        if self.local_busy {
            return;
        }
        self.local_busy = true;
        let mode = self.target_mode;
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        thread::spawn(move || {
            let res = install_local_path(&path, mode, |msg| {
                let _ = tx.send(WorkerEvent::StatusLog(LogKind::Info, msg.to_string()));
                ctx.request_repaint();
            })
            .map(|(folder, dest)| format!("Enviado com sucesso: {folder} → {dest}"));
            let _ = tx.send(WorkerEvent::InstallFinished {
                song_id: None,
                result: res,
            });
            ctx.request_repaint();
        });
    }

    fn trigger_delete_quest_song(&mut self, ctx: &egui::Context, folder: String) {
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        self.log_banner = Some(LogBanner {
            message: format!("Removendo \"{folder}\" do Meta Quest..."),
            kind: LogKind::Info,
        });
        thread::spawn(move || {
            let res = delete_quest_song(&folder).map(|()| folder);
            let _ = tx.send(WorkerEvent::SongDeleted(res));
            ctx.request_repaint();
        });
    }

    fn process_worker_events(&mut self, ctx: &egui::Context) {
        while let Ok(ev) = self.rx.try_recv() {
            match ev {
                WorkerEvent::UsbStatus(st) => {
                    self.usb_poll_in_flight = false;
                    let was_connected = self.quest_status.state == UsbState::Connected;
                    let now_connected = st.state == UsbState::Connected;
                    self.quest_status = st;
                    if !was_connected && now_connected {
                        self.trigger_installed_refresh(ctx);
                    }
                }
                WorkerEvent::CommunityLoaded(res) => {
                    self.community_loading = false;
                    match res {
                        Ok(songs) => {
                            self.community_songs = songs;
                            self.community_error = None;
                        }
                        Err(e) => {
                            self.community_error = Some(e);
                        }
                    }
                }
                WorkerEvent::ModsLoaded(res) => {
                    self.mods_loading = false;
                    match res {
                        Ok(items) => {
                            self.mods_list = items;
                            self.mods_error = None;
                        }
                        Err(e) => {
                            self.mods_error = Some(e);
                        }
                    }
                }
                WorkerEvent::CoverDecoded {
                    song_id,
                    width,
                    height,
                    rgba,
                } => {
                    let img = ColorImage::from_rgba_unmultiplied([width, height], &rgba);
                    let tex = ctx.load_texture(format!("cover_{song_id}"), img, TextureOptions::LINEAR);
                    self.cover_textures.insert(song_id, tex);
                }
                WorkerEvent::ModCoverDecoded {
                    mod_id,
                    width,
                    height,
                    rgba,
                } => {
                    let img = ColorImage::from_rgba_unmultiplied([width, height], &rgba);
                    let tex = ctx.load_texture(format!("mod_cover_{mod_id}"), img, TextureOptions::LINEAR);
                    self.mod_cover_textures.insert(mod_id, tex);
                }
                WorkerEvent::InstalledSongsLoaded(res) => {
                    self.installed_loading = false;
                    match res {
                        Ok((connected, songs)) => {
                            self.installed_connected = connected;
                            self.installed_songs = songs;
                            self.installed_error = None;
                        }
                        Err(e) => {
                            self.installed_error = Some(e);
                        }
                    }
                }
                WorkerEvent::InstalledModsLoaded(res) => {
                    if let Ok((connected, mods)) = res {
                        self.installed_connected = connected;
                        self.installed_mods = mods;
                    }
                }
                WorkerEvent::StatusLog(kind, message) => {
                    self.log_banner = Some(LogBanner { message, kind });
                }
                WorkerEvent::InstallFinished { song_id, result } => {
                    if let Some(id) = song_id {
                        self.installing_song_ids.remove(&id);
                    } else {
                        self.local_busy = false;
                    }
                    match result {
                        Ok(msg) => {
                            self.log_banner = Some(LogBanner {
                                message: msg,
                                kind: LogKind::Success,
                            });
                            if self.quest_status.state == UsbState::Connected {
                                self.trigger_installed_refresh(ctx);
                            }
                        }
                        Err(err) => {
                            self.log_banner = Some(LogBanner {
                                message: format!("Erro: {err}"),
                                kind: LogKind::Error,
                            });
                        }
                    }
                }
                WorkerEvent::ModInstallFinished { mod_id, result } => {
                    if let Some(id) = mod_id {
                        self.installing_mod_ids.remove(&id);
                    } else {
                        self.local_busy = false;
                    }
                    match result {
                        Ok(msg) => {
                            self.log_banner = Some(LogBanner {
                                message: msg,
                                kind: LogKind::Success,
                            });
                            if self.quest_status.state == UsbState::Connected {
                                self.trigger_installed_refresh(ctx);
                            }
                        }
                        Err(err) => {
                            self.log_banner = Some(LogBanner {
                                message: format!("Erro ao instalar mod: {err}"),
                                kind: LogKind::Error,
                            });
                        }
                    }
                }
                WorkerEvent::RoomSyncFinished(result) => {
                    self.room_sync_busy = false;
                    match result {
                        Ok(msg) => {
                            self.log_banner = Some(LogBanner {
                                message: msg,
                                kind: LogKind::Success,
                            });
                            if self.quest_status.state == UsbState::Connected {
                                self.trigger_installed_refresh(ctx);
                            }
                        }
                        Err(err) => {
                            self.log_banner = Some(LogBanner {
                                message: format!("Erro ao sincronizar sala: {err}"),
                                kind: LogKind::Error,
                            });
                        }
                    }
                }
                WorkerEvent::AdbInstallFinished(res) => {
                    self.adb_installing = false;
                    match res {
                        Ok(()) => {
                            self.log_banner = Some(LogBanner {
                                message: "ADB oficial instalado com sucesso!".to_string(),
                                kind: LogKind::Success,
                            });
                            self.trigger_usb_refresh(ctx);
                        }
                        Err(e) => {
                            self.log_banner = Some(LogBanner {
                                message: format!("Erro ao baixar ADB: {e}"),
                                kind: LogKind::Error,
                            });
                        }
                    }
                }
                WorkerEvent::SongDeleted(res) => {
                    self.confirm_delete_folder = None;
                    match res {
                        Ok(folder) => {
                            self.log_banner = Some(LogBanner {
                                message: format!("Removida do Meta Quest: {folder}"),
                                kind: LogKind::Success,
                            });
                            self.trigger_installed_refresh(ctx);
                        }
                        Err(e) => {
                            self.log_banner = Some(LogBanner {
                                message: format!("Erro ao remover: {e}"),
                                kind: LogKind::Error,
                            });
                        }
                    }
                }
                WorkerEvent::ModDeleted(res) => {
                    self.confirm_delete_mod = None;
                    match res {
                        Ok(path) => {
                            self.log_banner = Some(LogBanner {
                                message: format!("Removido do Meta Quest: {path}"),
                                kind: LogKind::Success,
                            });
                            self.trigger_installed_refresh(ctx);
                        }
                        Err(e) => {
                            self.log_banner = Some(LogBanner {
                                message: format!("Erro ao remover mod: {e}"),
                                kind: LogKind::Error,
                            });
                        }
                    }
                }
            }
        }
    }

    /// Collapsible left sidebar — identical layout & geometry to Paradiddle Studio Web (`App.tsx`).
    fn render_sidebar(&mut self, ctx: &egui::Context) {
        let width = if self.sidebar_collapsed { 60.0 } else { 222.0 };

        egui::SidePanel::left("studio_sidebar")
            .resizable(false)
            .exact_width(width)
            .frame(Frame::new().fill(BG_SIDEBAR).inner_margin(Margin::ZERO))
            .show(ctx, |ui| {
                // Crisp 1px right border
                let panel_rect = ui.max_rect();
                ui.painter().line_segment(
                    [panel_rect.right_top(), panel_rect.right_bottom()],
                    Stroke::new(1.0_f32, BORDER_SUBTLE),
                );

                // ---- Top Brand Header (h=48px) ----
                let header_rect = Rect::from_min_size(panel_rect.min, Vec2::new(width, 50.0));
                ui.allocate_new_ui(egui::UiBuilder::new().max_rect(header_rect), |ui| {
                    Frame::new()
                        .inner_margin(Margin::symmetric(if self.sidebar_collapsed { 10 } else { 14 }, 12))
                        .show(ui, |ui| {
                            ui.horizontal_centered(|ui| {
                                if !self.sidebar_collapsed {
                                    let (mark_rect, _) = ui.allocate_exact_size(Vec2::splat(20.0), Sense::hover());
                                    paint_brand_mark(ui.painter(), mark_rect, TEXT_PRIMARY, ACCENT);
                                    ui.add_space(2.0);
                                    ui.label(rt_semi("Paradiddle", 13.5, TEXT_PRIMARY));
                                    ui.add_space(-3.0);
                                    ui.label(rt_reg("Studio", 13.5, TEXT_MUTED));
                                }

                                ui.with_layout(
                                    if self.sidebar_collapsed {
                                        Layout::centered_and_justified(egui::Direction::LeftToRight)
                                    } else {
                                        Layout::right_to_left(Align::Center)
                                    },
                                    |ui| {
                                        let icon = if self.sidebar_collapsed {
                                            Icon::PanelOpen
                                        } else {
                                            Icon::PanelClose
                                        };
                                        let resp = icon_square_button(
                                            ui,
                                            icon,
                                            28.0,
                                            Color32::TRANSPARENT,
                                            rgba(255, 255, 255, 16),
                                            TEXT_SECONDARY,
                                            TEXT_PRIMARY,
                                        )
                                        .on_hover_text(if self.sidebar_collapsed {
                                            "Expandir menu lateral"
                                        } else {
                                            "Recolher menu lateral"
                                        });
                                        if resp.clicked() {
                                            self.sidebar_collapsed = !self.sidebar_collapsed;
                                        }
                                    },
                                );
                            });
                        });
                });
                ui.painter().line_segment(
                    [
                        Pos2::new(panel_rect.left(), header_rect.bottom()),
                        Pos2::new(panel_rect.right(), header_rect.bottom()),
                    ],
                    Stroke::new(1.0_f32, BORDER_HAIRLINE),
                );

                // ---- Navigation Items ----
                let nav_top = header_rect.bottom() + 10.0;
                let footer_h = if self.sidebar_collapsed { 112.0 } else { 206.0 };
                let nav_rect = Rect::from_min_max(
                    Pos2::new(panel_rect.left(), nav_top),
                    Pos2::new(panel_rect.right() - 1.0, (panel_rect.bottom() - footer_h).max(nav_top + 120.0)),
                );

                ui.allocate_new_ui(egui::UiBuilder::new().max_rect(nav_rect), |ui| {
                    Frame::new().inner_margin(Margin::symmetric(8, 0)).show(ui, |ui| {
                        ui.spacing_mut().item_spacing.y = 4.0;

                        let total_installed = self.installed_songs.len() + self.installed_mods.len();
                        let installed_badge = if self.installed_connected && total_installed > 0 {
                            Some(total_installed.to_string())
                        } else {
                            None
                        };

                        let items: [(AppTab, &str, Icon, Option<String>); 4] = [
                            (AppTab::Community, "Comunidade", Icon::Compass, None),
                            (AppTab::Mods, "Mods & Salas", Icon::Package, None),
                            (AppTab::LocalDrop, "Enviar Arquivo", Icon::Upload, None),
                            (AppTab::Installed, "No Meta Quest", Icon::HardDrive, installed_badge),
                        ];

                        for (tab_id, label, icon, badge) in items {
                            let active = self.tab == tab_id;
                            if sidebar_nav_item(ui, label, icon, active, self.sidebar_collapsed, badge.as_deref())
                                .clicked()
                            {
                                self.tab = tab_id;
                                if tab_id == AppTab::Installed {
                                    self.trigger_installed_refresh(ctx);
                                } else if tab_id == AppTab::Mods && self.mods_list.is_empty() {
                                    self.trigger_mods_refresh(ctx);
                                }
                            }
                        }
                    });
                });

                // ---- Bottom Docked USB & Target Footer ----
                let footer_top = (panel_rect.bottom() - footer_h).max(nav_top + 120.0);
                ui.painter().line_segment(
                    [
                        Pos2::new(panel_rect.left(), footer_top),
                        Pos2::new(panel_rect.right(), footer_top),
                    ],
                    Stroke::new(1.0_f32, BORDER_HAIRLINE),
                );

                let footer_rect = Rect::from_min_max(
                    Pos2::new(panel_rect.left(), footer_top),
                    Pos2::new(panel_rect.right() - 1.0, panel_rect.bottom()),
                );

                ui.allocate_new_ui(egui::UiBuilder::new().max_rect(footer_rect), |ui| {
                    Frame::new().inner_margin(Margin::same(10)).show(ui, |ui| {
                        ui.spacing_mut().item_spacing.y = 8.0;

                        let (dot_color, short_title, short_sub) = match &self.quest_status.state {
                            UsbState::Checking => (TEXT_MUTED, "Verificando USB...".to_string(), "Aguarde".to_string()),
                            UsbState::NoAdb => (ROSE_500, "ADB ausente".to_string(), "Baixe em 1 clique".to_string()),
                            UsbState::Connected => {
                                let model = self
                                    .quest_status
                                    .active_device
                                    .as_ref()
                                    .map(|d| d.model.clone())
                                    .unwrap_or_else(|| "Meta Quest".to_string());
                                (EMERALD_400, model, "Conectado via USB-C".to_string())
                            }
                            UsbState::Unauthorized => (
                                AMBER_400,
                                "Autorizar Quest".to_string(),
                                "Aceite no visor VR".to_string(),
                            ),
                            UsbState::Disconnected => (
                                TEXT_MUTED,
                                "Quest desconectado".to_string(),
                                "Plugue via cabo USB-C".to_string(),
                            ),
                            UsbState::Error(_) => (ROSE_500, "Erro USB".to_string(), "Clique em verificar".to_string()),
                        };

                        if self.sidebar_collapsed {
                            ui.vertical_centered(|ui| {
                                let (dot_r, resp) = ui.allocate_exact_size(Vec2::splat(34.0), Sense::click());
                                let fill = if resp.hovered() { BG_HOVER } else { BG_SURFACE };
                                ui.painter().rect_filled(dot_r, CornerRadius::same(8), fill);
                                ui.painter().rect_stroke(
                                    dot_r,
                                    CornerRadius::same(8),
                                    Stroke::new(1.0_f32, BORDER_SUBTLE),
                                    egui::StrokeKind::Inside,
                                );
                                if self.quest_status.state == UsbState::Connected {
                                    ui.painter().circle_filled(
                                        dot_r.center(),
                                        8.0,
                                        rgba(52, 211, 153, 45),
                                    );
                                }
                                ui.painter().circle_filled(dot_r.center(), 4.5, dot_color);
                                if resp.on_hover_text(format!("{short_title} — {short_sub}")).clicked() {
                                    self.trigger_usb_refresh(ctx);
                                }

                                let web_r = icon_square_button(
                                    ui,
                                    Icon::ExternalLink,
                                    34.0,
                                    BG_SURFACE,
                                    BG_HOVER,
                                    TEXT_SECONDARY,
                                    TEXT_PRIMARY,
                                )
                                .on_hover_text("Abrir Paradiddle Studio Web");
                                if web_r.clicked() {
                                    let _ = open::that(STUDIO_WEB_URL);
                                }
                            });
                        } else {
                            // Compact Headset Status Card
                            Frame::new()
                                .fill(BG_SURFACE)
                                .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
                                .corner_radius(CornerRadius::same(9))
                                .inner_margin(Margin::same(10))
                                .show(ui, |ui| {
                                    ui.set_width(ui.available_width());
                                    ui.spacing_mut().item_spacing.y = 6.0;

                                    ui.horizontal(|ui| {
                                        let (dot_rect, _) =
                                            ui.allocate_exact_size(Vec2::splat(14.0), Sense::hover());
                                        if self.quest_status.state == UsbState::Connected {
                                            ui.painter().circle_filled(
                                                dot_rect.center(),
                                                6.5,
                                                rgba(52, 211, 153, 50),
                                            );
                                        }
                                        ui.painter().circle_filled(dot_rect.center(), 4.0, dot_color);

                                        ui.vertical(|ui| {
                                            ui.spacing_mut().item_spacing.y = 1.0;
                                            ui.add(
                                                egui::Label::new(rt_semi(&short_title, 11.5, TEXT_PRIMARY))
                                                    .truncate(),
                                            );
                                            ui.add(
                                                egui::Label::new(rt_reg(&short_sub, 10.5, TEXT_MUTED))
                                                    .truncate(),
                                            );
                                        });

                                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                                            let r = icon_square_button(
                                                ui,
                                                Icon::Refresh,
                                                22.0,
                                                Color32::TRANSPARENT,
                                                rgba(255, 255, 255, 16),
                                                TEXT_MUTED,
                                                TEXT_PRIMARY,
                                            )
                                            .on_hover_text("Verificar conexão USB agora");
                                            if r.clicked() {
                                                self.trigger_usb_refresh(ctx);
                                            }
                                        });
                                    });

                                    if !self.quest_status.adb_installed {
                                        let lbl = if self.adb_installing {
                                            "Baixando ADB..."
                                        } else {
                                            "Baixar ADB Oficial"
                                        };
                                        if ui
                                            .add_enabled(
                                                !self.adb_installing,
                                                accent_button(lbl).min_size(Vec2::new(ui.available_width(), 26.0)),
                                            )
                                            .clicked()
                                        {
                                            self.trigger_install_adb(ctx);
                                        }
                                    }
                                });

                            // Destination Segmented Switch (Quest USB | PCVR)
                            Frame::new()
                                .fill(BG_ROOT)
                                .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
                                .corner_radius(CornerRadius::same(7))
                                .inner_margin(Margin::same(3))
                                .show(ui, |ui| {
                                    let full_w = ui.available_width();
                                    let half_w = ((full_w - 4.0) * 0.5).max(40.0);
                                    ui.horizontal(|ui| {
                                        ui.spacing_mut().item_spacing.x = 4.0;
                                        for (mode, label) in [
                                            (TargetMode::Quest, "Quest USB"),
                                            (TargetMode::Pcvr, "PCVR"),
                                        ] {
                                            let active = self.target_mode == mode;
                                            let btn = egui::Button::new(if active {
                                                rt_semi(label, 11.0, BG_ROOT)
                                            } else {
                                                rt_reg(label, 11.0, TEXT_SECONDARY)
                                            })
                                            .fill(if active { TEXT_PRIMARY } else { Color32::TRANSPARENT })
                                            .stroke(Stroke::NONE)
                                            .corner_radius(CornerRadius::same(5))
                                            .min_size(Vec2::new(half_w, 24.0));
                                            if ui
                                                .add(btn)
                                                .on_hover_cursor(CursorIcon::PointingHand)
                                                .clicked()
                                            {
                                                self.target_mode = mode;
                                            }
                                        }
                                    });
                                });

                            // Open Web Studio link button
                            let web_btn = studio_icon_text_button(
                                ui,
                                "Abrir Studio Web",
                                Icon::ExternalLink,
                                ui.available_width(),
                                30.0,
                                BG_SURFACE,
                                BG_ELEVATED,
                                BORDER_SUBTLE,
                                TEXT_SECONDARY,
                                TEXT_PRIMARY,
                            );
                            if web_btn.clicked() {
                                let _ = open::that(STUDIO_WEB_URL);
                            }
                        }
                    });
                });
            });
    }

    fn render_log_toast(&mut self, ui: &mut egui::Ui) {
        let Some(banner) = self.log_banner.clone() else {
            return;
        };

        let (bg, border, icon, icon_col, text_col) = match banner.kind {
            LogKind::Info => (BG_SURFACE, BORDER_MED, Icon::Usb, ACCENT_LIGHT, TEXT_ZINC_200),
            LogKind::Success => (
                rgba(16, 185, 129, 26),
                rgba(52, 211, 153, 75),
                Icon::Check,
                EMERALD_300,
                EMERALD_300,
            ),
            LogKind::Error => (
                rgba(244, 63, 94, 28),
                rgba(244, 63, 94, 85),
                Icon::Alert,
                ROSE_300,
                ROSE_300,
            ),
        };

        Frame::new()
            .fill(bg)
            .stroke(Stroke::new(1.0_f32, border))
            .corner_radius(CornerRadius::same(9))
            .inner_margin(Margin::symmetric(14, 9))
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    let (ir, _) = ui.allocate_exact_size(Vec2::splat(15.0), Sense::hover());
                    paint_icon(ui.painter(), ir, icon, icon_col);
                    ui.add_space(4.0);
                    ui.add(egui::Label::new(rt_mono(&banner.message, 11.5, text_col)).wrap());
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        let close = egui::Button::new(rt_semi("×", 14.0, text_col))
                            .fill(Color32::TRANSPARENT)
                            .stroke(Stroke::NONE);
                        if ui.add(close).on_hover_cursor(CursorIcon::PointingHand).clicked() {
                            self.log_banner = None;
                        }
                    });
                });
            });
        ui.add_space(14.0);
    }

    fn render_editorial_header(
        &self,
        ui: &mut egui::Ui,
        content_w: f32,
        eyebrow: &str,
        title: &str,
        subtitle: &str,
        right_w: f32,
        right_content: impl FnOnce(&mut egui::Ui),
    ) {
        let left_w = (content_w - right_w - 20.0).max(260.0);
        ui.allocate_ui_with_layout(
            Vec2::new(content_w, 0.0),
            Layout::left_to_right(Align::Max),
            |ui| {
                ui.allocate_ui_with_layout(
                    Vec2::new(left_w, 0.0),
                    Layout::top_down(Align::LEFT),
                    |ui| {
                        ui.set_max_width(left_w);
                        ui.spacing_mut().item_spacing.y = 5.0;
                        ui.horizontal(|ui| {
                            let (dot_r, _) =
                                ui.allocate_exact_size(Vec2::splat(8.0), Sense::hover());
                            ui.painter().circle_filled(dot_r.center(), 3.2, ACCENT);
                            ui.label(rt_mono(eyebrow, 10.0, TEXT_MUTED));
                        });
                        ui.label(rt_bold(title, 23.0, TEXT_PRIMARY));
                        ui.add(egui::Label::new(rt_reg(subtitle, 12.5, TEXT_SECONDARY)).wrap());
                    },
                );

                ui.with_layout(Layout::right_to_left(Align::Max), |ui| {
                    right_content(ui);
                });
            },
        );

        ui.add_space(14.0);
        let (sep_rect, _) = ui.allocate_exact_size(Vec2::new(content_w, 1.0), Sense::hover());
        ui.painter().line_segment(
            [sep_rect.left_center(), sep_rect.right_center()],
            Stroke::new(1.0_f32, BORDER_SUBTLE),
        );
        ui.add_space(16.0);
    }

    fn filtered_and_sorted_songs(&self) -> Vec<CommunitySong> {
        let q = self.search_query.trim().to_lowercase();
        let mut list: Vec<CommunitySong> = self
            .community_songs
            .iter()
            .filter(|s| {
                if self.selected_genre != "Todos" && s.genre != self.selected_genre {
                    return false;
                }
                if q.is_empty() {
                    return true;
                }
                s.title.to_lowercase().contains(&q)
                    || s.artist.to_lowercase().contains(&q)
                    || s.album.to_lowercase().contains(&q)
                    || s.genre.to_lowercase().contains(&q)
                    || s.author_name.to_lowercase().contains(&q)
            })
            .cloned()
            .collect();

        match self.sort_mode {
            SortMode::Relevant => list.sort_by(|a, b| {
                let sa = relevance_score(a);
                let sb = relevance_score(b);
                sb.partial_cmp(&sa).unwrap_or(std::cmp::Ordering::Equal)
            }),
            SortMode::Recent => list.sort_by(|a, b| b.created_at_ms.cmp(&a.created_at_ms)),
            SortMode::Rating => list.sort_by(|a, b| {
                b.rating_avg
                    .partial_cmp(&a.rating_avg)
                    .unwrap_or(std::cmp::Ordering::Equal)
                    .then_with(|| b.rating_count.cmp(&a.rating_count))
            }),
            SortMode::Downloads => list.sort_by(|a, b| b.downloads.cmp(&a.downloads)),
            SortMode::Comments => list.sort_by(|a, b| b.comment_count.cmp(&a.comment_count)),
        }
        list
    }

    fn render_community_tab(&mut self, ui: &mut egui::Ui, ctx: &egui::Context, content_w: f32) {
        let total_songs = self.community_songs.len();
        let total_downloads: u64 = self.community_songs.iter().map(|s| s.downloads).sum();
        let mut trigger_adb = false;

        self.render_editorial_header(
            ui,
            content_w,
            "COMUNIDADE · INSTALAÇÃO DIRETA VIA USB NO META QUEST 2 / 3 / 3S",
            "Partituras da Comunidade",
            "Escolha qualquer música abaixo para enviar o pacote completo (song.ogg, preview.ogg, capa e dificuldades) direto para o Paradiddle VR.",
            210.0,
            |ui| {
                ui.vertical(|ui| {
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if !self.quest_status.adb_installed {
                            let lbl = if self.adb_installing {
                                "Baixando ADB..."
                            } else {
                                "Baixar ADB Oficial (1 clique)"
                            };
                            if ui
                                .add_enabled(!self.adb_installing, accent_button(lbl))
                                .clicked()
                            {
                                trigger_adb = true;
                            }
                        }
                    });
                    ui.add_space(4.0);
                    ui.horizontal(|ui| {
                        ui.spacing_mut().item_spacing.x = 5.0;
                        ui.label(rt_mono(total_songs.to_string(), 11.5, TEXT_ZINC_200));
                        ui.label(rt_mono(
                            if total_songs == 1 { "música" } else { "músicas" },
                            11.5,
                            TEXT_MUTED,
                        ));
                        ui.label(rt_mono("·", 11.5, TEXT_DIM));
                        ui.label(rt_mono(total_downloads.to_string(), 11.5, TEXT_ZINC_200));
                        ui.label(rt_mono("downloads", 11.5, TEXT_MUTED));
                    });
                });
            },
        );

        if trigger_adb {
            self.trigger_install_adb(ctx);
        }

        // ---- Filter & Search Toolbar (strictly bounded to content_w, zero right clipping) ----
        ui.allocate_ui_with_layout(
            Vec2::new(content_w, 32.0),
            Layout::left_to_right(Align::Center),
            |ui| {
                // Search Input Box with vector Search Icon
                let search_w = (content_w - 205.0).clamp(220.0, 420.0);
                Frame::new()
                    .fill(BG_SURFACE)
                    .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
                    .corner_radius(CornerRadius::same(7))
                    .inner_margin(Margin::symmetric(10, 6))
                    .show(ui, |ui| {
                        ui.set_width(search_w);
                        ui.horizontal(|ui| {
                            let (sr, _) = ui.allocate_exact_size(Vec2::splat(14.0), Sense::hover());
                            paint_icon(ui.painter(), sr, Icon::Search, TEXT_MUTED);
                            ui.add(
                                egui::TextEdit::singleline(&mut self.search_query)
                                    .frame(false)
                                    .font(font_regular(12.0))
                                    .text_color(TEXT_PRIMARY)
                                    .hint_text(rt_reg(
                                        "Buscar por música, banda, álbum ou criador...",
                                        12.0,
                                        TEXT_DIM,
                                    ))
                                    .desired_width(ui.available_width()),
                            );
                        });
                    });

                // Sort Dropdown + Refresh Icon Button aligned cleanly to the right edge
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    ui.spacing_mut().item_spacing.x = 8.0;
                    let ref_resp = icon_square_button(
                        ui,
                        Icon::Refresh,
                        30.0,
                        BG_SURFACE,
                        BG_ELEVATED,
                        TEXT_SECONDARY,
                        TEXT_PRIMARY,
                    )
                    .on_hover_text("Atualizar catálogo da comunidade");
                    if ref_resp.clicked() && !self.community_loading {
                        self.trigger_community_refresh(ctx);
                    }

                    egui::ComboBox::from_id_salt("community_sort_combo")
                        .selected_text(rt_reg(self.sort_mode.label(), 11.5, TEXT_ZINC_200))
                        .width(142.0)
                        .height(30.0)
                        .show_ui(ui, |ui| {
                            for mode in [
                                SortMode::Relevant,
                                SortMode::Recent,
                                SortMode::Rating,
                                SortMode::Downloads,
                                SortMode::Comments,
                            ] {
                                ui.selectable_value(&mut self.sort_mode, mode, mode.label());
                            }
                        });
                });
            },
        );

        ui.add_space(10.0);

        // Genre Filter Pills row (clean horizontal pills matching CommunityView.tsx)
        ui.horizontal_wrapped(|ui| {
            ui.spacing_mut().item_spacing = Vec2::new(6.0, 6.0);
            for genre in GENRE_FILTERS {
                let active = self.selected_genre == *genre;
                let btn = egui::Button::new(if active {
                    rt_semi(*genre, 11.5, BG_ROOT)
                } else {
                    rt_reg(*genre, 11.5, TEXT_SECONDARY)
                })
                .fill(if active { TEXT_PRIMARY } else { BG_SURFACE })
                .stroke(if active {
                    Stroke::NONE
                } else {
                    Stroke::new(1.0_f32, BORDER_SUBTLE)
                })
                .corner_radius(CornerRadius::same(6))
                .min_size(Vec2::new(0.0, 27.0));

                if ui.add(btn).on_hover_cursor(CursorIcon::PointingHand).clicked() {
                    self.selected_genre = (*genre).to_string();
                }
            }
        });

        ui.add_space(16.0);

        if let Some(err) = &self.community_error {
            Frame::new()
                .fill(rgba(244, 63, 94, 24))
                .stroke(Stroke::new(1.0_f32, rgba(244, 63, 94, 75)))
                .corner_radius(CornerRadius::same(10))
                .inner_margin(Margin::symmetric(16, 12))
                .show(ui, |ui| {
                    ui.set_width(content_w - 32.0);
                    ui.label(rt_reg(format!("Erro ao carregar comunidade: {err}"), 12.0, ROSE_300));
                });
            return;
        }

        if self.community_loading && self.community_songs.is_empty() {
            empty_state_card(
                ui,
                content_w,
                Icon::Disc,
                "Carregando catálogo da comunidade...",
                "Buscando as partituras mais recentes do Paradiddle Studio.",
            );
            return;
        }

        let filtered = self.filtered_and_sorted_songs();
        if filtered.is_empty() {
            empty_state_card(
                ui,
                content_w,
                Icon::Search,
                "Nenhuma música encontrada com esse filtro",
                "Tente limpar a busca ou escolher outro gênero musical.",
            );
            return;
        }

        // ---- Responsive Community Grid (pixel-exact inside content_w, zero right overflow) ----
        let gap = 16.0;
        let cols = ((content_w + gap) / 260.0).floor().clamp(1.0, 4.0) as usize;
        let card_w = ((content_w - gap * (cols.saturating_sub(1) as f32)) / (cols as f32)).floor();

        let mut song_to_install: Option<String> = None;

        for row in filtered.chunks(cols) {
            ui.horizontal(|ui| {
                ui.spacing_mut().item_spacing.x = gap;
                for song in row {
                    let is_installing = self.installing_song_ids.contains(&song.id);
                    if self.render_song_card(ui, song, card_w, is_installing) {
                        song_to_install = Some(song.id.clone());
                    }
                }
            });
            ui.add_space(gap);
        }

        if let Some(id) = song_to_install {
            self.trigger_install_community_song(ctx, id);
        }
    }

    /// Renders a single Community Song Card matching `CommunityView.tsx` pixel-for-pixel.
    /// Returns `true` if the user clicked the install button.
    fn render_song_card(
        &self,
        ui: &mut egui::Ui,
        song: &CommunitySong,
        card_w: f32,
        is_installing: bool,
    ) -> bool {
        let mut clicked_install = false;
        let card_id = ui.make_persistent_id(("song_card_hover", &song.id));
        let was_hovered = ui.ctx().data(|d| d.get_temp::<bool>(card_id).unwrap_or(false));

        let border_col = if was_hovered { BORDER_HOVER } else { BORDER_SUBTLE };

        let card_resp = Frame::new()
            .fill(BG_SURFACE)
            .stroke(Stroke::new(1.0_f32, border_col))
            .corner_radius(CornerRadius::same(12))
            .inner_margin(Margin::ZERO)
            .show(ui, |ui| {
                ui.set_width(card_w - 2.0);
                ui.vertical(|ui| {
                    ui.spacing_mut().item_spacing.y = 0.0;

                    // ---- 1. Square Album Cover with Top-Rounded Corners & Corner Badges ----
                    let cover_w = card_w - 2.0;
                    let (cover_rect, _) = ui.allocate_exact_size(Vec2::splat(cover_w), Sense::hover());
                    let top_radius = CornerRadius {
                        nw: 11,
                        ne: 11,
                        sw: 0,
                        se: 0,
                    };

                    if let Some(tex) = self.cover_textures.get(&song.id) {
                        egui::Image::from_texture(tex)
                            .fit_to_exact_size(Vec2::splat(cover_w))
                            .corner_radius(top_radius)
                            .paint_at(ui, cover_rect);
                    } else {
                        draw_studio_vinyl_cover(ui.painter(), cover_rect, top_radius);
                    }

                    // Subtle bottom edge divider under cover
                    ui.painter().line_segment(
                        [cover_rect.left_bottom(), cover_rect.right_bottom()],
                        Stroke::new(1.0_f32, BORDER_HAIRLINE),
                    );

                    // Top-left floating Genre badge + Top-right Audio badge (OGG / Stems)
                    let badge_pad = 9.0;
                    paint_floating_badge(
                        ui.painter(),
                        Pos2::new(cover_rect.left() + badge_pad, cover_rect.top() + badge_pad),
                        &song.genre,
                        font_regular(10.0),
                        TEXT_ZINC_200,
                        rgba(0, 0, 0, 196),
                        rgba(255, 255, 255, 28),
                        Align::LEFT,
                    );

                    if song.media.song_url.is_some() {
                        let audio_lbl = if song.media.drums_url.is_some() {
                            "Stems"
                        } else {
                            "OGG"
                        };
                        paint_floating_badge(
                            ui.painter(),
                            Pos2::new(cover_rect.right() - badge_pad, cover_rect.top() + badge_pad),
                            audio_lbl,
                            font_mono(10.0),
                            EMERALD_300,
                            rgba(0, 0, 0, 196),
                            rgba(52, 211, 153, 82),
                            Align::RIGHT,
                        );
                    }

                    // ---- 2. Clean Single Text Block + Badges + Metrics + Action ----
                    Frame::new().inner_margin(Margin::same(13)).show(ui, |ui| {
                        let inner_w = cover_w - 26.0;
                        ui.set_width(inner_w);
                        ui.spacing_mut().item_spacing.y = 6.0;

                        // Title
                        ui.add(
                            egui::Label::new(rt_semi(&song.title, 13.5, TEXT_PRIMARY))
                                .truncate(),
                        );

                        // Artist · Album
                        ui.horizontal(|ui| {
                            ui.spacing_mut().item_spacing.x = 4.0;
                            if song.album.is_empty() {
                                ui.add(
                                    egui::Label::new(rt_reg(&song.artist, 11.5, TEXT_SECONDARY))
                                        .truncate(),
                                );
                            } else {
                                ui.add(
                                    egui::Label::new(rt_reg(
                                        format!("{} · {}", song.artist, song.album),
                                        11.5,
                                        TEXT_SECONDARY,
                                    ))
                                    .truncate(),
                                );
                            }
                        });

                        // Difficulty Badges (Easy / Medium / Hard / Expert — exact website palette)
                        ui.horizontal_wrapped(|ui| {
                            ui.spacing_mut().item_spacing = Vec2::new(4.0, 4.0);
                            for diff in &song.difficulties {
                                let (bg, border, fg) = difficulty_badge_colors(diff);
                                Frame::new()
                                    .fill(bg)
                                    .stroke(Stroke::new(1.0_f32, border))
                                    .corner_radius(CornerRadius::same(4))
                                    .inner_margin(Margin::symmetric(5, 2))
                                    .show(ui, |ui| {
                                        ui.label(rt_mono(diff, 9.5, fg));
                                    });
                            }
                        });

                        // Author Row with circular initial avatar
                        ui.horizontal(|ui| {
                            ui.spacing_mut().item_spacing.x = 6.0;
                            let (av_rect, _) =
                                ui.allocate_exact_size(Vec2::splat(16.0), Sense::hover());
                            ui.painter().circle_filled(av_rect.center(), 8.0, BG_HOVER);
                            ui.painter().circle_stroke(
                                av_rect.center(),
                                8.0,
                                Stroke::new(1.0_f32, BORDER_SUBTLE),
                            );
                            let initial = song
                                .author_name
                                .chars()
                                .next()
                                .unwrap_or('P')
                                .to_uppercase()
                                .to_string();
                            ui.painter().text(
                                av_rect.center(),
                                egui::Align2::CENTER_CENTER,
                                initial,
                                font_semibold(8.5),
                                TEXT_ZINC_300,
                            );
                            ui.add(
                                egui::Label::new(rt_reg(&song.author_name, 11.0, TEXT_MUTED))
                                    .truncate(),
                            );
                        });

                        // Subtle divider + Community Metrics Row (Stars · Comments · Downloads)
                        let sep1 = ui.available_rect_before_wrap();
                        ui.painter().line_segment(
                            [
                                Pos2::new(sep1.left(), sep1.top() + 2.0),
                                Pos2::new(sep1.right(), sep1.top() + 2.0),
                            ],
                            Stroke::new(1.0_f32, BORDER_HAIRLINE),
                        );
                        ui.add_space(4.0);

                        ui.horizontal(|ui| {
                            // Rating star + score
                            let (sr, _) = ui.allocate_exact_size(Vec2::splat(13.0), Sense::hover());
                            if song.rating_count > 0 {
                                paint_icon(ui.painter(), sr, Icon::StarFilled, AMBER_400);
                                ui.label(rt_mono(format!("{:.1}", song.rating_avg), 11.0, TEXT_ZINC_200));
                                ui.label(rt_mono(format!("({})", song.rating_count), 10.5, TEXT_MUTED));
                            } else {
                                paint_icon(ui.painter(), sr, Icon::StarOutline, TEXT_DIM);
                                ui.label(rt_mono("—", 11.0, TEXT_MUTED));
                            }

                            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                                ui.spacing_mut().item_spacing.x = 4.0;
                                ui.label(rt_mono(song.downloads.to_string(), 11.0, TEXT_SECONDARY));
                                let (dr, _) = ui.allocate_exact_size(Vec2::splat(12.0), Sense::hover());
                                paint_icon(ui.painter(), dr, Icon::Download, TEXT_MUTED);

                                ui.add_space(6.0);

                                ui.label(rt_mono(song.comment_count.to_string(), 11.0, TEXT_SECONDARY));
                                let (mr, _) = ui.allocate_exact_size(Vec2::splat(12.0), Sense::hover());
                                paint_icon(ui.painter(), mr, Icon::Message, TEXT_MUTED);
                            });
                        });

                        // Subtle divider + Utility Action Button
                        let sep2 = ui.available_rect_before_wrap();
                        ui.painter().line_segment(
                            [
                                Pos2::new(sep2.left(), sep2.top() + 2.0),
                                Pos2::new(sep2.right(), sep2.top() + 2.0),
                            ],
                            Stroke::new(1.0_f32, BORDER_HAIRLINE),
                        );
                        ui.add_space(4.0);

                        let btn_label = if is_installing {
                            "Enviando..."
                        } else if self.target_mode == TargetMode::Pcvr {
                            "Instalar no PCVR"
                        } else {
                            "Enviar para Quest 2 / 3"
                        };

                        let (bg_idle, bg_hov, border_btn, fg_idle, fg_hov) = if is_installing {
                            (BG_ELEVATED, BG_ELEVATED, BORDER_SUBTLE, TEXT_MUTED, TEXT_MUTED)
                        } else if self.quest_status.state == UsbState::Connected
                            || self.target_mode == TargetMode::Pcvr
                        {
                            (ACCENT, ACCENT_HOVER, ACCENT, Color32::WHITE, Color32::WHITE)
                        } else {
                            (BG_ELEVATED, BG_HOVER, BORDER_MED, TEXT_ZINC_200, TEXT_PRIMARY)
                        };

                        let btn_resp = studio_icon_text_button(
                            ui,
                            btn_label,
                            Icon::Usb,
                            inner_w,
                            31.0,
                            bg_idle,
                            bg_hov,
                            border_btn,
                            fg_idle,
                            fg_hov,
                        );
                        if !is_installing && btn_resp.clicked() {
                            clicked_install = true;
                        }
                    });
                });
            });

        let now_hovered = card_resp.response.hovered()
            || ui
                .ctx()
                .pointer_hover_pos()
                .map_or(false, |pos| card_resp.response.rect.contains(pos));
        ui.ctx().data_mut(|d| d.insert_temp(card_id, now_hovered));

        clicked_install
    }

    fn render_local_drop_tab(&mut self, ui: &mut egui::Ui, ctx: &egui::Context, content_w: f32) {
        self.render_editorial_header(
            ui,
            content_w,
            "INSTALAÇÃO LOCAL · ARRASTE E SOLTE OU SELECIONE ARQUIVOS",
            "Enviar ZIP, Pasta ou .rlrr",
            "Instale qualquer música exportada do Paradiddle Studio (ou pacote de terceiros) diretamente no seu headset ou PCVR.",
            210.0,
            |ui| {
                let dest_path = if self.target_mode == TargetMode::Pcvr {
                    "Documents/Paradiddle/Songs"
                } else {
                    QUEST_REMOTE_SONGS
                };
                Frame::new()
                    .fill(BG_SURFACE)
                    .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
                    .corner_radius(CornerRadius::same(6))
                    .inner_margin(Margin::symmetric(10, 5))
                    .show(ui, |ui| {
                        ui.label(rt_mono(dest_path, 11.0, TEXT_SECONDARY));
                    });
            },
        );

        let is_hovering = ctx.input(|i| !i.raw.hovered_files.is_empty());
        let border_color = if is_hovering { ACCENT } else { BORDER_MED };
        let fill_color = if is_hovering {
            rgba(255, 77, 46, 22)
        } else {
            BG_SURFACE
        };

        Frame::new()
            .fill(fill_color)
            .stroke(Stroke::new(1.5_f32, border_color))
            .corner_radius(CornerRadius::same(12))
            .inner_margin(Margin::symmetric(32, 42))
            .show(ui, |ui| {
                ui.set_width(content_w - 64.0);
                ui.vertical_centered(|ui| {
                    // Circular upload icon badge
                    let (badge_rect, _) = ui.allocate_exact_size(Vec2::splat(56.0), Sense::hover());
                    ui.painter().circle_filled(
                        badge_rect.center(),
                        28.0,
                        if is_hovering { rgba(255, 77, 46, 40) } else { BG_ELEVATED },
                    );
                    ui.painter().circle_stroke(
                        badge_rect.center(),
                        28.0,
                        Stroke::new(1.0_f32, if is_hovering { ACCENT } else { BORDER_MED }),
                    );
                    paint_icon(
                        ui.painter(),
                        Rect::from_center_size(badge_rect.center(), Vec2::splat(24.0)),
                        Icon::Upload,
                        if is_hovering { ACCENT_LIGHT } else { TEXT_ZINC_200 },
                    );

                    ui.add_space(14.0);
                    ui.label(rt_bold(
                        if is_hovering {
                            "Solte o arquivo agora para instalar"
                        } else {
                            "Arraste um .zip, pasta da música ou .rlrr aqui"
                        },
                        16.0,
                        TEXT_PRIMARY,
                    ));
                    ui.add_space(6.0);
                    ui.label(rt_reg(
                        format!(
                            "Compatível com pacotes completos do Paradiddle Studio (song.ogg, drums.ogg, preview.ogg, capa e 4 dificuldades) — destino atual: {}.",
                            self.target_mode.label()
                        ),
                        12.0,
                        TEXT_SECONDARY,
                    ));

                    ui.add_space(22.0);
                    ui.horizontal(|ui| {
                        let btns_w = 172.0 + 10.0 + 178.0;
                        let pad_x = ((ui.available_width() - btns_w) * 0.5).max(0.0);
                        ui.add_space(pad_x);

                        let pick_file = primary_button(if self.local_busy {
                            "Enviando..."
                        } else {
                            "Escolher Arquivo"
                        })
                        .min_size(Vec2::new(172.0, 34.0));
                        if ui
                            .add_enabled(!self.local_busy, pick_file)
                            .on_hover_cursor(CursorIcon::PointingHand)
                            .clicked()
                        {
                            if let Some(path) = rfd::FileDialog::new()
                                .add_filter("Paradiddle (.zip, .pak, .rlrr, .pdf, .json)", &["zip", "pak", "rlrr", "pdf", "json"])
                                .pick_file()
                            {
                                self.trigger_install_local(ctx, path);
                            }
                        }

                        ui.add_space(10.0);

                        let pick_folder = studio_icon_text_button(
                            ui,
                            "Escolher Pasta",
                            Icon::Folder,
                            178.0,
                            34.0,
                            BG_ELEVATED,
                            BG_HOVER,
                            BORDER_MED,
                            TEXT_ZINC_200,
                            TEXT_PRIMARY,
                        );
                        if !self.local_busy && pick_folder.clicked() {
                            if let Some(path) = rfd::FileDialog::new().pick_folder() {
                                self.trigger_install_local(ctx, path);
                            }
                        }
                    });
                });
            });

        ui.add_space(18.0);

        // 3-step quick guide cards matching DesktopAppView.tsx (strict vertical stack inside each card)
        let steps = [
            (
                "01",
                "Conecte via USB-C",
                "Plugue o Meta Quest 2, Quest 3 ou Quest 3S com o Modo Desenvolvedor ativado.",
            ),
            (
                "02",
                "Aceite a Depuração USB",
                "Coloque o headset e confirme \"Sempre permitir deste computador\".",
            ),
            (
                "03",
                "Toque no Paradiddle VR",
                "Abra Custom Songs no jogo — todas as dificuldades e stems já estarão prontos.",
            ),
        ];

        let gap = 14.0;
        let col_w = ((content_w - gap * 2.0) / 3.0).floor().max(180.0);
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = gap;
            for (num, heading, desc) in steps {
                Frame::new()
                    .fill(BG_SURFACE)
                    .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
                    .corner_radius(CornerRadius::same(10))
                    .inner_margin(Margin::same(16))
                    .show(ui, |ui| {
                        ui.set_width(col_w - 34.0);
                        ui.set_min_height(92.0);
                        ui.vertical(|ui| {
                            ui.spacing_mut().item_spacing.y = 5.0;
                            ui.label(rt_mono(num, 10.5, ACCENT_LIGHT));
                            ui.label(rt_semi(heading, 13.0, TEXT_PRIMARY));
                            ui.add(egui::Label::new(rt_reg(desc, 11.5, TEXT_MUTED)).wrap());
                        });
                    });
            }
        });
    }

    fn render_mods_tab(&mut self, ui: &mut egui::Ui, ctx: &egui::Context, content_w: f32) {
        let mut pick_local_mod = false;
        self.render_editorial_header(
            ui,
            content_w,
            "MODS, CURSOS VR (PT/EN), MULTIPLAYER 6 JOG. & SALAS · QUEST 2 / 3 / PCVR",
            "Mods & Sincronizador de Salas",
            "Instale o Curso VR 8 Semanas (PT-BR e EN), layouts de bateria, mods .pak, PDFs ou baixe o Kit UE 5.4 do Mod Multiplayer Customizável (6 jogadores · 10 cenários).",
            210.0,
            |ui| {
                let btn = studio_icon_text_button(
                    ui,
                    "Instalar .pak / .pdf local",
                    Icon::Upload,
                    195.0,
                    32.0,
                    BG_SURFACE,
                    BG_ELEVATED,
                    BORDER_MED,
                    TEXT_ZINC_200,
                    TEXT_PRIMARY,
                );
                if !self.local_busy && btn.clicked() {
                    pick_local_mod = true;
                }
            },
        );

        if pick_local_mod {
            if let Some(path) = rfd::FileDialog::new()
                .add_filter(
                    "Mods Paradiddle (.pak, .zip, .pdf, .json, .rlrr)",
                    &["pak", "zip", "pdf", "json", "rlrr"],
                )
                .pick_file()
            {
                self.trigger_install_local_mod(ctx, path);
            }
        }

        // ---- Multiplayer Room Sync Bar ----
        Frame::new()
            .fill(BG_SURFACE)
            .stroke(Stroke::new(1.0_f32, BORDER_MED))
            .corner_radius(CornerRadius::same(11))
            .inner_margin(Margin::symmetric(16, 13))
            .show(ui, |ui| {
                ui.set_width(content_w - 34.0);
                ui.horizontal(|ui| {
                    let (icon_r, _) = ui.allocate_exact_size(Vec2::splat(34.0), Sense::hover());
                    ui.painter().rect_filled(icon_r, CornerRadius::same(8), rgba(255, 77, 46, 30));
                    ui.painter().rect_stroke(
                        icon_r,
                        CornerRadius::same(8),
                        Stroke::new(1.0_f32, rgba(255, 77, 46, 90)),
                        egui::StrokeKind::Inside,
                    );
                    paint_icon(
                        ui.painter(),
                        Rect::from_center_size(icon_r.center(), Vec2::splat(16.0)),
                        Icon::Users,
                        ACCENT_LIGHT,
                    );

                    ui.add_space(6.0);
                    ui.vertical(|ui| {
                        ui.spacing_mut().item_spacing.y = 2.0;
                        ui.label(rt_semi("Sincronizar Sala Multiplayer no Headset", 12.5, TEXT_PRIMARY));
                        ui.label(rt_reg(
                            "Cole o código de 6 dígitos da sala do site para baixar e instalar automaticamente todas as músicas e mods dela.",
                            11.0,
                            TEXT_MUTED,
                        ));
                    });

                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        ui.spacing_mut().item_spacing.x = 8.0;
                        let lbl = if self.room_sync_busy {
                            "Sincronizando..."
                        } else {
                            "Sincronizar Sala"
                        };
                        let sync_btn = accent_button(lbl).min_size(Vec2::new(136.0, 30.0));
                        if ui
                            .add_enabled(!self.room_sync_busy && self.room_code_input.trim().len() >= 4, sync_btn)
                            .on_hover_cursor(CursorIcon::PointingHand)
                            .clicked()
                        {
                            let code = self.room_code_input.trim().to_uppercase();
                            self.trigger_sync_room(ctx, code);
                        }

                        Frame::new()
                            .fill(BG_ROOT)
                            .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
                            .corner_radius(CornerRadius::same(7))
                            .inner_margin(Margin::symmetric(10, 6))
                            .show(ui, |ui| {
                                ui.set_width(115.0);
                                ui.add(
                                    egui::TextEdit::singleline(&mut self.room_code_input)
                                        .frame(false)
                                        .font(font_mono(12.5))
                                        .text_color(TEXT_PRIMARY)
                                        .hint_text(rt_mono("EX: ABC123", 11.5, TEXT_DIM))
                                        .desired_width(105.0),
                                );
                            });
                    });
                });
            });

        ui.add_space(16.0);

        // ---- Mods Search + Refresh ----
        ui.allocate_ui_with_layout(
            Vec2::new(content_w, 32.0),
            Layout::left_to_right(Align::Center),
            |ui| {
                let search_w = (content_w - 60.0).clamp(220.0, 420.0);
                Frame::new()
                    .fill(BG_SURFACE)
                    .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
                    .corner_radius(CornerRadius::same(7))
                    .inner_margin(Margin::symmetric(10, 6))
                    .show(ui, |ui| {
                        ui.set_width(search_w);
                        ui.horizontal(|ui| {
                            let (sr, _) = ui.allocate_exact_size(Vec2::splat(14.0), Sense::hover());
                            paint_icon(ui.painter(), sr, Icon::Search, TEXT_MUTED);
                            ui.add(
                                egui::TextEdit::singleline(&mut self.mods_search)
                                    .frame(false)
                                    .font(font_regular(12.0))
                                    .text_color(TEXT_PRIMARY)
                                    .hint_text(rt_reg(
                                        "Buscar mods, curso VR, layouts ou PDFs...",
                                        12.0,
                                        TEXT_DIM,
                                    ))
                                    .desired_width(ui.available_width()),
                            );
                        });
                    });

                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    let ref_resp = icon_square_button(
                        ui,
                        Icon::Refresh,
                        30.0,
                        BG_SURFACE,
                        BG_ELEVATED,
                        TEXT_SECONDARY,
                        TEXT_PRIMARY,
                    )
                    .on_hover_text("Atualizar lista de mods");
                    if ref_resp.clicked() && !self.mods_loading {
                        self.trigger_mods_refresh(ctx);
                    }
                });
            },
        );

        ui.add_space(10.0);

        // ---- Category Pills ----
        let cat_options: [(Option<ModCategory>, &str); 7] = [
            (None, "Todos"),
            (Some(ModCategory::CoursePack), "Curso VR"),
            (Some(ModCategory::DrumLayout), "Layouts de Kit"),
            (Some(ModCategory::PakEnv), "Ambientes (.pak)"),
            (Some(ModCategory::PakDrum), "Baterias (.pak)"),
            (Some(ModCategory::PakSticks), "Baquetas"),
            (Some(ModCategory::PdfPack), "Partituras PDF"),
        ];
        ui.horizontal_wrapped(|ui| {
            ui.spacing_mut().item_spacing = Vec2::new(6.0, 6.0);
            for (cat_opt, lbl) in cat_options {
                let active = self.mods_category == cat_opt;
                let btn = egui::Button::new(if active {
                    rt_semi(lbl, 11.5, BG_ROOT)
                } else {
                    rt_reg(lbl, 11.5, TEXT_SECONDARY)
                })
                .fill(if active { TEXT_PRIMARY } else { BG_SURFACE })
                .stroke(if active {
                    Stroke::NONE
                } else {
                    Stroke::new(1.0_f32, BORDER_SUBTLE)
                })
                .corner_radius(CornerRadius::same(6))
                .min_size(Vec2::new(0.0, 27.0));
                if ui.add(btn).on_hover_cursor(CursorIcon::PointingHand).clicked() {
                    self.mods_category = cat_opt;
                }
            }
        });

        ui.add_space(16.0);

        if let Some(err) = &self.mods_error {
            empty_state_card(ui, content_w, Icon::Alert, "Erro ao carregar mods", err);
            return;
        }

        let q = self.mods_search.trim().to_lowercase();
        let filtered: Vec<CommunityMod> = self
            .mods_list
            .iter()
            .filter(|m| {
                if let Some(cat) = self.mods_category {
                    if m.category != cat {
                        return false;
                    }
                }
                if q.is_empty() {
                    return true;
                }
                m.title.to_lowercase().contains(&q)
                    || m.summary.to_lowercase().contains(&q)
                    || m.author_name.to_lowercase().contains(&q)
            })
            .cloned()
            .collect();

        if filtered.is_empty() {
            if self.mods_loading {
                empty_state_card(
                    ui,
                    content_w,
                    Icon::Package,
                    "Carregando mods...",
                    "Buscando catálogo oficial e da comunidade.",
                );
            } else {
                empty_state_card(
                    ui,
                    content_w,
                    Icon::Package,
                    "Nenhum mod encontrado",
                    "Tente limpar a busca ou escolher outra categoria.",
                );
            }
            return;
        }

        let gap = 16.0;
        let cols = ((content_w + gap) / 300.0).floor().clamp(1.0, 3.0) as usize;
        let card_w = ((content_w - gap * (cols.saturating_sub(1) as f32)) / (cols as f32)).floor();

        let mut mod_to_install: Option<String> = None;

        for row in filtered.chunks(cols) {
            ui.horizontal(|ui| {
                ui.spacing_mut().item_spacing.x = gap;
                for m in row {
                    let busy = self.installing_mod_ids.contains(&m.id);
                    if self.render_mod_card(ui, m, card_w, busy) {
                        mod_to_install = Some(m.id.clone());
                    }
                }
            });
            ui.add_space(gap);
        }

        if let Some(id) = mod_to_install {
            self.trigger_install_mod(ctx, id);
        }
    }

    fn render_mod_card(
        &self,
        ui: &mut egui::Ui,
        m: &CommunityMod,
        card_w: f32,
        is_installing: bool,
    ) -> bool {
        let mut clicked = false;
        let card_id = ui.make_persistent_id(("mod_card_hover", &m.id));
        let was_hovered = ui.ctx().data(|d| d.get_temp::<bool>(card_id).unwrap_or(false));
        let border_col = if was_hovered { BORDER_HOVER } else { BORDER_SUBTLE };

        let card_resp = Frame::new()
            .fill(BG_SURFACE)
            .stroke(Stroke::new(1.0_f32, border_col))
            .corner_radius(CornerRadius::same(12))
            .inner_margin(Margin::ZERO)
            .show(ui, |ui| {
                ui.set_width(card_w - 2.0);
                ui.vertical(|ui| {
                    ui.spacing_mut().item_spacing.y = 0.0;
                    let cover_w = card_w - 2.0;
                    let cover_h = 112.0;
                    let (cover_rect, _) =
                        ui.allocate_exact_size(Vec2::new(cover_w, cover_h), Sense::hover());
                    let top_radius = CornerRadius {
                        nw: 11,
                        ne: 11,
                        sw: 0,
                        se: 0,
                    };

                    if let Some(tex) = self.mod_cover_textures.get(&m.id) {
                        egui::Image::from_texture(tex)
                            .fit_to_exact_size(Vec2::new(cover_w, cover_h))
                            .corner_radius(top_radius)
                            .paint_at(ui, cover_rect);
                    } else {
                        ui.painter().rect_filled(cover_rect, top_radius, BG_ELEVATED);
                        paint_icon(
                            ui.painter(),
                            Rect::from_center_size(cover_rect.center(), Vec2::splat(34.0)),
                            Icon::Package,
                            if m.is_official { ACCENT_LIGHT } else { TEXT_MUTED },
                        );
                    }

                    ui.painter().line_segment(
                        [cover_rect.left_bottom(), cover_rect.right_bottom()],
                        Stroke::new(1.0_f32, BORDER_HAIRLINE),
                    );

                    let cat_badge = if m.id == "official_multiplayer_vr_mod" {
                        "Multiplayer VR (.pak)"
                    } else {
                        m.category.label()
                    };
                    paint_floating_badge(
                        ui.painter(),
                        Pos2::new(cover_rect.left() + 9.0, cover_rect.top() + 9.0),
                        cat_badge,
                        font_regular(10.0),
                        TEXT_ZINC_200,
                        rgba(0, 0, 0, 196),
                        rgba(255, 255, 255, 28),
                        Align::LEFT,
                    );

                    if m.is_official {
                        paint_floating_badge(
                            ui.painter(),
                            Pos2::new(cover_rect.right() - 9.0, cover_rect.top() + 9.0),
                            "OFICIAL",
                            font_mono(9.5),
                            ACCENT_LIGHT,
                            rgba(0, 0, 0, 196),
                            rgba(255, 77, 46, 110),
                            Align::RIGHT,
                        );
                    }

                    Frame::new().inner_margin(Margin::same(13)).show(ui, |ui| {
                        let inner_w = cover_w - 26.0;
                        ui.set_width(inner_w);
                        ui.spacing_mut().item_spacing.y = 6.0;

                        ui.add(egui::Label::new(rt_semi(&m.title, 13.0, TEXT_PRIMARY)).wrap());
                        ui.add(egui::Label::new(rt_reg(&m.summary, 11.2, TEXT_SECONDARY)).wrap());

                        ui.horizontal(|ui| {
                            ui.label(rt_mono(
                                format!("→ {}", m.category.target_folder_hint()),
                                10.0,
                                EMERALD_300,
                            ));
                            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                                ui.label(rt_mono(format!("v{}", m.version), 10.0, TEXT_MUTED));
                            });
                        });

                        let is_mp_kit = m.id == "official_multiplayer_vr_mod";
                        let btn_label = if is_installing {
                            if is_mp_kit {
                                "Baixando Kit..."
                            } else {
                                "Instalando..."
                            }
                        } else if is_mp_kit {
                            "Baixar Kit UE 5.4 (.pak)"
                        } else if self.target_mode == TargetMode::Pcvr {
                            "Instalar no PCVR"
                        } else {
                            "Instalar no Quest 2 / 3"
                        };

                        let (bg_idle, bg_hov, border_btn, fg_idle, fg_hov) = if is_installing {
                            (BG_ELEVATED, BG_ELEVATED, BORDER_SUBTLE, TEXT_MUTED, TEXT_MUTED)
                        } else if is_mp_kit
                            || self.quest_status.state == UsbState::Connected
                            || self.target_mode == TargetMode::Pcvr
                        {
                            (ACCENT, ACCENT_HOVER, ACCENT, Color32::WHITE, Color32::WHITE)
                        } else {
                            (BG_ELEVATED, BG_HOVER, BORDER_MED, TEXT_ZINC_200, TEXT_PRIMARY)
                        };

                        let btn_resp = studio_icon_text_button(
                            ui,
                            btn_label,
                            if is_mp_kit { Icon::Download } else { Icon::Usb },
                            inner_w,
                            31.0,
                            bg_idle,
                            bg_hov,
                            border_btn,
                            fg_idle,
                            fg_hov,
                        );
                        if !is_installing && btn_resp.clicked() {
                            clicked = true;
                        }

                        if is_mp_kit {
                            let web_btn = studio_icon_text_button(
                                ui,
                                "Configurar 10 Cenários (Site)",
                                Icon::ExternalLink,
                                inner_w,
                                28.0,
                                BG_ELEVATED,
                                BG_HOVER,
                                BORDER_MED,
                                TEXT_ZINC_200,
                                TEXT_PRIMARY,
                            );
                            if web_btn.clicked() {
                                let _ = open::that(format!(
                                    "{STUDIO_WEB_URL}#/mods/official_multiplayer_vr_mod"
                                ));
                            }
                        }
                    });
                });
            });

        let now_hovered = card_resp.response.hovered()
            || ui
                .ctx()
                .pointer_hover_pos()
                .map_or(false, |pos| card_resp.response.rect.contains(pos));
        ui.ctx().data_mut(|d| d.insert_temp(card_id, now_hovered));

        clicked
    }

    fn render_installed_tab(&mut self, ui: &mut egui::Ui, ctx: &egui::Context, content_w: f32) {
        let mut refresh_clicked = false;
        self.render_editorial_header(
            ui,
            content_w,
            "ARMAZENAMENTO DO HEADSET · /SDCARD/PARADIDDLE/",
            "Conteúdo no Meta Quest",
            "Gerencie músicas (Songs/), mods (.pak), layouts de bateria (DrumLayouts/) e partituras (PDFs/) instalados no headset.",
            150.0,
            |ui| {
                ui.horizontal(|ui| {
                    let lbl = if self.installed_loading {
                        "Lendo Quest..."
                    } else {
                        "Atualizar lista"
                    };
                    let r = studio_icon_text_button(
                        ui,
                        lbl,
                        Icon::Refresh,
                        130.0,
                        30.0,
                        BG_SURFACE,
                        BG_ELEVATED,
                        BORDER_SUBTLE,
                        TEXT_ZINC_200,
                        TEXT_PRIMARY,
                    );
                    if !self.installed_loading && r.clicked() {
                        refresh_clicked = true;
                    }
                });
            },
        );
        if refresh_clicked {
            self.trigger_installed_refresh(ctx);
        }

        if let Some(err) = &self.installed_error {
            empty_state_card(ui, content_w, Icon::Alert, "Erro ao ler o headset", err);
            return;
        }
        if self.installed_loading && self.installed_songs.is_empty() && self.installed_mods.is_empty() {
            empty_state_card(
                ui,
                content_w,
                Icon::HardDrive,
                "Lendo arquivos no Meta Quest...",
                "Consultando /sdcard/Paradiddle via ADB.",
            );
            return;
        }
        if !self.installed_connected {
            empty_state_card(
                ui,
                content_w,
                Icon::Usb,
                "Nenhum Meta Quest conectado via USB",
                "Plugue seu Quest 2, Quest 3 ou Quest 3S via USB-C e clique em \"Atualizar lista\".",
            );
            return;
        }

        // Sub-tab switcher: Músicas vs Mods / Layouts / PDFs
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 8.0;
            for (st, label) in [
                (
                    InstalledSubTab::Songs,
                    format!("Músicas ({})", self.installed_songs.len()),
                ),
                (
                    InstalledSubTab::Mods,
                    format!("Mods, Layouts & PDFs ({})", self.installed_mods.len()),
                ),
            ] {
                let active = self.installed_subtab == st;
                let btn = egui::Button::new(if active {
                    rt_semi(&label, 11.5, BG_ROOT)
                } else {
                    rt_reg(&label, 11.5, TEXT_SECONDARY)
                })
                .fill(if active { TEXT_PRIMARY } else { BG_SURFACE })
                .stroke(if active {
                    Stroke::NONE
                } else {
                    Stroke::new(1.0_f32, BORDER_SUBTLE)
                })
                .corner_radius(CornerRadius::same(7))
                .min_size(Vec2::new(0.0, 29.0));
                if ui.add(btn).on_hover_cursor(CursorIcon::PointingHand).clicked() {
                    self.installed_subtab = st;
                }
            }
        });
        ui.add_space(12.0);

        if self.installed_subtab == InstalledSubTab::Mods {
            if self.installed_mods.is_empty() {
                empty_state_card(
                    ui,
                    content_w,
                    Icon::Package,
                    "Nenhum mod, layout ou PDF instalado ainda",
                    "Instale mods ou layouts pela aba Mods & Salas ou arraste arquivos .pak/.pdf/.json para esta janela.",
                );
                return;
            }
            let mods_snapshot = self.installed_mods.clone();
            let mut delete_mod_now: Option<(String, String)> = None;
            for entry in mods_snapshot {
                let is_confirming = self.confirm_delete_mod.as_ref()
                    == Some(&(entry.remote_subdir.clone(), entry.name.clone()));
                let stroke_col = if is_confirming {
                    rgba(244, 63, 94, 130)
                } else {
                    BORDER_SUBTLE
                };
                Frame::new()
                    .fill(BG_SURFACE)
                    .stroke(Stroke::new(1.0_f32, stroke_col))
                    .corner_radius(CornerRadius::same(10))
                    .inner_margin(Margin::symmetric(14, 11))
                    .show(ui, |ui| {
                        ui.set_width(content_w - 30.0);
                        ui.horizontal(|ui| {
                            let (icon_r, _) = ui.allocate_exact_size(Vec2::splat(34.0), Sense::hover());
                            ui.painter().rect_filled(icon_r, CornerRadius::same(8), BG_ELEVATED);
                            paint_icon(
                                ui.painter(),
                                Rect::from_center_size(icon_r.center(), Vec2::splat(16.0)),
                                Icon::Package,
                                ACCENT_LIGHT,
                            );
                            ui.add_space(6.0);
                            ui.vertical(|ui| {
                                ui.spacing_mut().item_spacing.y = 2.0;
                                ui.horizontal(|ui| {
                                    ui.label(rt_semi(&entry.name, 13.0, TEXT_PRIMARY));
                                    ui.label(rt_mono(
                                        format!("[{}]", entry.category_label),
                                        10.0,
                                        SKY_300,
                                    ));
                                });
                                ui.label(rt_mono(&entry.remote_path, 10.5, TEXT_MUTED));
                            });
                            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                                if is_confirming {
                                    if ui.add(ghost_button("Cancelar")).clicked() {
                                        self.confirm_delete_mod = None;
                                    }
                                    let confirm_btn = egui::Button::new(rt_semi(
                                        "Confirmar remoção",
                                        11.5,
                                        Color32::WHITE,
                                    ))
                                    .fill(ROSE_500)
                                    .stroke(Stroke::NONE)
                                    .corner_radius(CornerRadius::same(6))
                                    .min_size(Vec2::new(0.0, 28.0));
                                    if ui.add(confirm_btn).clicked() {
                                        delete_mod_now =
                                            Some((entry.remote_subdir.clone(), entry.name.clone()));
                                    }
                                } else {
                                    let rm = studio_icon_text_button(
                                        ui,
                                        "Remover",
                                        Icon::Trash,
                                        96.0,
                                        28.0,
                                        BG_ELEVATED,
                                        rgba(244, 63, 94, 42),
                                        BORDER_SUBTLE,
                                        TEXT_SECONDARY,
                                        ROSE_300,
                                    );
                                    if rm.clicked() {
                                        self.confirm_delete_mod =
                                            Some((entry.remote_subdir.clone(), entry.name.clone()));
                                    }
                                }
                            });
                        });
                    });
                ui.add_space(8.0);
            }
            if let Some((subdir, name)) = delete_mod_now {
                self.trigger_delete_quest_mod(ctx, subdir, name);
            }
            return;
        }

        if self.installed_songs.is_empty() {
            empty_state_card(
                ui,
                content_w,
                Icon::Disc,
                "Nenhuma música instalada ainda",
                "Envie músicas pela aba Comunidade ou arraste um .zip para esta janela.",
            );
            return;
        }

        // Quick filter bar for installed songs
        ui.allocate_ui_with_layout(
            Vec2::new(content_w, 32.0),
            Layout::left_to_right(Align::Center),
            |ui| {
                Frame::new()
                    .fill(BG_SURFACE)
                    .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
                    .corner_radius(CornerRadius::same(7))
                    .inner_margin(Margin::symmetric(10, 6))
                    .show(ui, |ui| {
                        ui.set_width(340.0_f32.min(content_w - 160.0).max(180.0));
                        ui.horizontal(|ui| {
                            let (sr, _) = ui.allocate_exact_size(Vec2::splat(14.0), Sense::hover());
                            paint_icon(ui.painter(), sr, Icon::Search, TEXT_MUTED);
                            ui.add(
                                egui::TextEdit::singleline(&mut self.installed_search)
                                    .frame(false)
                                    .font(font_regular(12.0))
                                    .text_color(TEXT_PRIMARY)
                                    .hint_text(rt_reg("Filtrar músicas instaladas...", 12.0, TEXT_DIM))
                                    .desired_width(ui.available_width()),
                            );
                        });
                    });

                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    ui.label(rt_mono(
                        format!(
                            "{} {}",
                            self.installed_songs.len(),
                            if self.installed_songs.len() == 1 {
                                "pasta instalada"
                            } else {
                                "pastas instaladas"
                            }
                        ),
                        11.0,
                        TEXT_MUTED,
                    ));
                });
            },
        );

        ui.add_space(12.0);

        let q = self.installed_search.trim().to_lowercase();
        let songs_snapshot: Vec<String> = self
            .installed_songs
            .iter()
            .filter(|f| q.is_empty() || f.to_lowercase().contains(&q))
            .cloned()
            .collect();

        let mut delete_now: Option<String> = None;

        for folder in songs_snapshot {
            let is_confirming = self.confirm_delete_folder.as_deref() == Some(folder.as_str());
            let stroke_col = if is_confirming {
                rgba(244, 63, 94, 130)
            } else {
                BORDER_SUBTLE
            };

            Frame::new()
                .fill(BG_SURFACE)
                .stroke(Stroke::new(1.0_f32, stroke_col))
                .corner_radius(CornerRadius::same(10))
                .inner_margin(Margin::symmetric(14, 11))
                .show(ui, |ui| {
                    ui.set_width(content_w - 30.0);
                    ui.horizontal(|ui| {
                        let (icon_r, _) = ui.allocate_exact_size(Vec2::splat(34.0), Sense::hover());
                        ui.painter().rect_filled(icon_r, CornerRadius::same(8), BG_ELEVATED);
                        ui.painter().rect_stroke(
                            icon_r,
                            CornerRadius::same(8),
                            Stroke::new(1.0_f32, BORDER_HAIRLINE),
                            egui::StrokeKind::Inside,
                        );
                        paint_icon(
                            ui.painter(),
                            Rect::from_center_size(icon_r.center(), Vec2::splat(16.0)),
                            Icon::Disc,
                            TEXT_SECONDARY,
                        );

                        ui.add_space(6.0);
                        ui.vertical(|ui| {
                            ui.spacing_mut().item_spacing.y = 2.0;
                            ui.label(rt_semi(&folder, 13.0, TEXT_PRIMARY));
                            ui.label(rt_mono(
                                format!("{QUEST_REMOTE_SONGS}/{folder}"),
                                10.5,
                                TEXT_MUTED,
                            ));
                        });

                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            if is_confirming {
                                if ui
                                    .add(ghost_button("Cancelar"))
                                    .on_hover_cursor(CursorIcon::PointingHand)
                                    .clicked()
                                {
                                    self.confirm_delete_folder = None;
                                }
                                let confirm_btn = egui::Button::new(rt_semi(
                                    "Confirmar remoção",
                                    11.5,
                                    Color32::WHITE,
                                ))
                                .fill(ROSE_500)
                                .stroke(Stroke::NONE)
                                .corner_radius(CornerRadius::same(6))
                                .min_size(Vec2::new(0.0, 28.0));
                                if ui
                                    .add(confirm_btn)
                                    .on_hover_cursor(CursorIcon::PointingHand)
                                    .clicked()
                                {
                                    delete_now = Some(folder.clone());
                                }
                            } else {
                                let rm_resp = studio_icon_text_button(
                                    ui,
                                    "Remover",
                                    Icon::Trash,
                                    96.0,
                                    28.0,
                                    BG_ELEVATED,
                                    rgba(244, 63, 94, 42),
                                    BORDER_SUBTLE,
                                    TEXT_SECONDARY,
                                    ROSE_300,
                                );
                                if rm_resp.clicked() {
                                    self.confirm_delete_folder = Some(folder.clone());
                                }
                            }
                        });
                    });
                });
            ui.add_space(8.0);
        }

        if let Some(folder) = delete_now {
            self.trigger_delete_quest_song(ctx, folder);
        }
    }
}

impl eframe::App for QuestSyncApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        self.process_worker_events(ctx);

        if self.last_usb_poll.elapsed() >= Duration::from_millis(3500) {
            self.trigger_usb_refresh(ctx);
        }
        ctx.request_repaint_after(Duration::from_millis(1200));

        // Global drag & drop support anywhere in the app window
        let dropped: Vec<PathBuf> = ctx.input(|i| {
            i.raw
                .dropped_files
                .iter()
                .filter_map(|f| f.path.clone())
                .collect()
        });
        if let Some(first_path) = dropped.into_iter().next() {
            self.tab = AppTab::LocalDrop;
            self.trigger_install_local(ctx, first_path);
        }

        // Left collapsible sidebar matching Paradiddle Studio Web
        self.render_sidebar(ctx);

        // Main scrollable workspace matching Paradiddle Studio Web (#09090b)
        egui::CentralPanel::default()
            .frame(Frame::new().fill(BG_ROOT).inner_margin(Margin::ZERO))
            .show(ctx, |ui| {
                let panel_w = ui.available_width();
                let content_w = (panel_w - 64.0).max(480.0);
                egui::ScrollArea::vertical()
                    .auto_shrink([false, false])
                    .show(ui, |ui| {
                        Frame::new()
                            .inner_margin(Margin::symmetric(28, 24))
                            .show(ui, |ui| {
                                ui.set_width(content_w);
                                ui.set_max_width(content_w);
                                self.render_log_toast(ui);
                                match self.tab {
                                    AppTab::Community => self.render_community_tab(ui, ctx, content_w),
                                    AppTab::Mods => self.render_mods_tab(ui, ctx, content_w),
                                    AppTab::LocalDrop => self.render_local_drop_tab(ui, ctx, content_w),
                                    AppTab::Installed => self.render_installed_tab(ui, ctx, content_w),
                                }
                            });
                    });
            });
    }
}

fn load_official_mod_covers(ctx: &egui::Context) -> HashMap<String, TextureHandle> {
    let entries: [(&str, &[u8]); 6] = [
        ("official_course_vr_bundle", COVER_MOD_COURSE_PT),
        ("official_course_vr_bundle_en", COVER_MOD_COURSE_EN),
        ("official_multiplayer_vr_mod", COVER_MOD_MULTIPLAYER),
        ("official_layout_rock_studio", COVER_MOD_LAYOUT_ROCK),
        ("official_layout_metal_pro", COVER_MOD_LAYOUT_METAL),
        ("official_layout_beginner_academy", COVER_MOD_LAYOUT_BEGINNER),
    ];
    let mut map = HashMap::new();
    for (id, bytes) in entries {
        if let Ok(img) = image::load_from_memory(bytes) {
            let rgba = img.to_rgba8();
            let (w, h) = rgba.dimensions();
            let color_img = ColorImage::from_rgba_unmultiplied(
                [w as usize, h as usize],
                rgba.as_raw(),
            );
            let tex = ctx.load_texture(
                format!("mod_cover_{id}"),
                color_img,
                TextureOptions::LINEAR,
            );
            map.insert(id.to_string(), tex);
        }
    }
    map
}

fn setup_studio_fonts(ctx: &egui::Context) {
    let mut fonts = FontDefinitions::default();

    fonts.font_data.insert(
        "inter_regular".to_owned(),
        Arc::new(FontData::from_static(INTER_REGULAR)),
    );
    fonts.font_data.insert(
        "inter_semibold".to_owned(),
        Arc::new(FontData::from_static(INTER_SEMIBOLD)),
    );
    fonts.font_data.insert(
        "inter_bold".to_owned(),
        Arc::new(FontData::from_static(INTER_BOLD)),
    );
    fonts.font_data.insert(
        "jetbrains_mono".to_owned(),
        Arc::new(FontData::from_static(JETBRAINS_MONO)),
    );

    if let Some(fam) = fonts.families.get_mut(&FontFamily::Proportional) {
        fam.insert(0, "inter_regular".to_owned());
    }
    if let Some(fam) = fonts.families.get_mut(&FontFamily::Monospace) {
        fam.insert(0, "jetbrains_mono".to_owned());
    }
    fonts.families.insert(
        FontFamily::Name("semibold".into()),
        vec!["inter_semibold".to_owned(), "inter_regular".to_owned()],
    );
    fonts.families.insert(
        FontFamily::Name("bold".into()),
        vec!["inter_bold".to_owned(), "inter_semibold".to_owned()],
    );

    ctx.set_fonts(fonts);
}

fn apply_matte_studio_style(ctx: &egui::Context) {
    let mut style = (*ctx.style()).clone();
    style.spacing.scroll = egui::style::ScrollStyle::thin();
    style.spacing.button_padding = Vec2::new(10.0, 5.0);
    style.spacing.combo_height = 220.0;

    let mut visuals = egui::Visuals::dark();
    visuals.panel_fill = BG_ROOT;
    visuals.window_fill = BG_SURFACE;
    visuals.extreme_bg_color = BG_ROOT;
    visuals.faint_bg_color = BG_SURFACE;
    visuals.popup_shadow = egui::epaint::Shadow {
        offset: [0, 8],
        blur: 24,
        spread: 0,
        color: rgba(0, 0, 0, 150),
    };
    visuals.window_corner_radius = CornerRadius::same(10);
    visuals.window_stroke = Stroke::new(1.0_f32, BORDER_MED);

    visuals.widgets.noninteractive.bg_fill = BG_SURFACE;
    visuals.widgets.noninteractive.weak_bg_fill = BG_SURFACE;
    visuals.widgets.noninteractive.bg_stroke = Stroke::new(1.0_f32, BORDER_SUBTLE);
    visuals.widgets.noninteractive.fg_stroke = Stroke::new(1.0_f32, TEXT_PRIMARY);

    visuals.widgets.inactive.bg_fill = BG_SURFACE;
    visuals.widgets.inactive.weak_bg_fill = BG_SURFACE;
    visuals.widgets.inactive.bg_stroke = Stroke::new(1.0_f32, BORDER_SUBTLE);
    visuals.widgets.inactive.fg_stroke = Stroke::new(1.0_f32, TEXT_ZINC_200);
    visuals.widgets.inactive.corner_radius = CornerRadius::same(7);

    visuals.widgets.hovered.bg_fill = BG_ELEVATED;
    visuals.widgets.hovered.weak_bg_fill = BG_ELEVATED;
    visuals.widgets.hovered.bg_stroke = Stroke::new(1.0_f32, BORDER_MED);
    visuals.widgets.hovered.fg_stroke = Stroke::new(1.0_f32, TEXT_PRIMARY);
    visuals.widgets.hovered.corner_radius = CornerRadius::same(7);
    visuals.widgets.hovered.expansion = 0.0;

    visuals.widgets.active.bg_fill = BG_HOVER;
    visuals.widgets.active.weak_bg_fill = BG_HOVER;
    visuals.widgets.active.bg_stroke = Stroke::new(1.0_f32, BORDER_HOVER);
    visuals.widgets.active.fg_stroke = Stroke::new(1.0_f32, TEXT_PRIMARY);
    visuals.widgets.active.corner_radius = CornerRadius::same(7);
    visuals.widgets.active.expansion = 0.0;

    visuals.widgets.open.bg_fill = BG_ELEVATED;
    visuals.widgets.open.weak_bg_fill = BG_ELEVATED;
    visuals.widgets.open.bg_stroke = Stroke::new(1.0_f32, BORDER_MED);
    visuals.widgets.open.fg_stroke = Stroke::new(1.0_f32, TEXT_PRIMARY);
    visuals.widgets.open.corner_radius = CornerRadius::same(7);

    visuals.selection.bg_fill = rgba(255, 77, 46, 65);
    visuals.selection.stroke = Stroke::new(1.0_f32, ACCENT);

    style.visuals = visuals;
    ctx.set_style(style);
}

fn relevance_score(s: &CommunitySong) -> f64 {
    let rating_sig = s.rating_avg * ((s.rating_count as f64) + 1.0).log10() * 20.0;
    let dl_sig = ((s.downloads as f64) + 1.0).log10() * 16.0;
    let cmt_sig = ((s.comment_count as f64) * 3.0).min(25.0);
    let audio_boost = if s.media.song_url.is_some() { 4.0 } else { 0.0 };
    rating_sig + dl_sig + cmt_sig + audio_boost
}

fn difficulty_badge_colors(diff: &str) -> (Color32, Color32, Color32) {
    match diff {
        "Easy" => (rgba(16, 185, 129, 32), rgba(52, 211, 153, 68), EMERALD_300),
        "Medium" => (rgba(14, 165, 233, 32), rgba(56, 189, 248, 68), SKY_300),
        "Hard" => (rgba(245, 158, 11, 32), rgba(251, 191, 36, 68), AMBER_300),
        _ => (rgba(244, 63, 94, 32), rgba(251, 113, 133, 68), ROSE_300),
    }
}

fn sidebar_nav_item(
    ui: &mut egui::Ui,
    label: &str,
    icon: Icon,
    active: bool,
    collapsed: bool,
    badge: Option<&str>,
) -> egui::Response {
    let h = if collapsed { 38.0 } else { 36.0 };
    let desired = Vec2::new(ui.available_width(), h);
    let (rect, resp) = ui.allocate_exact_size(desired, Sense::click());
    let hovered = resp.hovered();

    let bg = if active {
        rgba(255, 255, 255, 23)
    } else if hovered {
        rgba(255, 255, 255, 11)
    } else {
        Color32::TRANSPARENT
    };

    if bg != Color32::TRANSPARENT {
        ui.painter().rect_filled(rect, CornerRadius::same(8), bg);
    }

    // Signature #ff4d2e vertical active indicator bar on the left edge
    if active {
        let ind = Rect::from_center_size(
            Pos2::new(rect.left() + 1.5, rect.center().y),
            Vec2::new(3.0, 20.0),
        );
        ui.painter().rect_filled(
            ind,
            CornerRadius {
                nw: 0,
                sw: 0,
                ne: 3,
                se: 3,
            },
            ACCENT,
        );
    }

    let icon_col = if active {
        ACCENT_LIGHT
    } else if hovered {
        TEXT_PRIMARY
    } else {
        TEXT_SECONDARY
    };
    let text_col = if active || hovered {
        TEXT_PRIMARY
    } else {
        TEXT_SECONDARY
    };

    if collapsed {
        let ir = Rect::from_center_size(rect.center(), Vec2::splat(18.0));
        paint_icon(ui.painter(), ir, icon, icon_col);
        resp.on_hover_cursor(CursorIcon::PointingHand).on_hover_text(label)
    } else {
        let ir = Rect::from_center_size(
            Pos2::new(rect.left() + 20.0, rect.center().y),
            Vec2::splat(17.0),
        );
        paint_icon(ui.painter(), ir, icon, icon_col);
        ui.painter().text(
            Pos2::new(rect.left() + 38.0, rect.center().y),
            egui::Align2::LEFT_CENTER,
            label,
            if active { font_semibold(12.5) } else { font_regular(12.5) },
            text_col,
        );

        if let Some(b) = badge {
            let pill_pos = Pos2::new(rect.right() - 10.0, rect.center().y);
            let galley = ui.painter().layout_no_wrap(b.to_string(), font_mono(10.0), TEXT_ZINC_300);
            let pw = galley.size().x + 10.0;
            let pr = Rect::from_center_size(
                Pos2::new(pill_pos.x - pw * 0.5, pill_pos.y),
                Vec2::new(pw, 17.0),
            );
            ui.painter().rect_filled(pr, CornerRadius::same(9), BG_ELEVATED);
            ui.painter().rect_stroke(
                pr,
                CornerRadius::same(9),
                Stroke::new(1.0_f32, BORDER_SUBTLE),
                egui::StrokeKind::Inside,
            );
            ui.painter().galley(
                Pos2::new(pr.center().x - galley.size().x * 0.5, pr.center().y - galley.size().y * 0.5),
                galley,
                TEXT_ZINC_300,
            );
        }

        resp.on_hover_cursor(CursorIcon::PointingHand)
    }
}

#[allow(clippy::too_many_arguments)]
fn studio_icon_text_button(
    ui: &mut egui::Ui,
    label: &str,
    icon: Icon,
    width: f32,
    height: f32,
    bg_idle: Color32,
    bg_hover: Color32,
    border: Color32,
    fg_idle: Color32,
    fg_hover: Color32,
) -> egui::Response {
    let (rect, resp) = ui.allocate_exact_size(Vec2::new(width, height), Sense::click());
    let hovered = resp.hovered();
    let fill = if hovered { bg_hover } else { bg_idle };
    let fg = if hovered { fg_hover } else { fg_idle };

    ui.painter().rect_filled(rect, CornerRadius::same(7), fill);
    ui.painter().rect_stroke(
        rect,
        CornerRadius::same(7),
        Stroke::new(1.0_f32, border),
        egui::StrokeKind::Inside,
    );

    let galley = ui.painter().layout_no_wrap(label.to_string(), font_semibold(11.5), fg);
    let icon_sz = 13.5;
    let gap = 6.0;
    let total_w = icon_sz + gap + galley.size().x;
    let start_x = rect.center().x - total_w * 0.5;

    let ir = Rect::from_center_size(
        Pos2::new(start_x + icon_sz * 0.5, rect.center().y),
        Vec2::splat(icon_sz),
    );
    paint_icon(ui.painter(), ir, icon, fg);
    ui.painter().galley(
        Pos2::new(start_x + icon_sz + gap, rect.center().y - galley.size().y * 0.5),
        galley,
        fg,
    );

    resp.on_hover_cursor(CursorIcon::PointingHand)
}

fn icon_square_button(
    ui: &mut egui::Ui,
    icon: Icon,
    size: f32,
    bg_idle: Color32,
    bg_hover: Color32,
    fg_idle: Color32,
    fg_hover: Color32,
) -> egui::Response {
    let (rect, resp) = ui.allocate_exact_size(Vec2::splat(size), Sense::click());
    let hovered = resp.hovered();
    let fill = if hovered { bg_hover } else { bg_idle };
    let fg = if hovered { fg_hover } else { fg_idle };
    if fill != Color32::TRANSPARENT {
        ui.painter().rect_filled(rect, CornerRadius::same(6), fill);
    }
    if bg_idle != Color32::TRANSPARENT {
        ui.painter().rect_stroke(
            rect,
            CornerRadius::same(6),
            Stroke::new(1.0_f32, if hovered { BORDER_MED } else { BORDER_SUBTLE }),
            egui::StrokeKind::Inside,
        );
    }
    paint_icon(
        ui.painter(),
        Rect::from_center_size(rect.center(), Vec2::splat(size * 0.52)),
        icon,
        fg,
    );
    resp.on_hover_cursor(CursorIcon::PointingHand)
}

fn primary_button(label: &str) -> egui::Button<'_> {
    egui::Button::new(rt_semi(label, 12.0, BG_ROOT))
        .fill(TEXT_PRIMARY)
        .stroke(Stroke::NONE)
        .corner_radius(CornerRadius::same(7))
        .min_size(Vec2::new(0.0, 30.0))
}

fn accent_button(label: &str) -> egui::Button<'_> {
    egui::Button::new(rt_semi(label, 11.5, Color32::WHITE))
        .fill(ACCENT)
        .stroke(Stroke::NONE)
        .corner_radius(CornerRadius::same(7))
        .min_size(Vec2::new(0.0, 29.0))
}

fn ghost_button(label: &str) -> egui::Button<'_> {
    egui::Button::new(rt_reg(label, 11.5, TEXT_ZINC_200))
        .fill(BG_ELEVATED)
        .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
        .corner_radius(CornerRadius::same(6))
        .min_size(Vec2::new(0.0, 28.0))
}

fn empty_state_card(ui: &mut egui::Ui, content_w: f32, icon: Icon, title: &str, subtitle: &str) {
    Frame::new()
        .fill(BG_SURFACE)
        .stroke(Stroke::new(1.0_f32, BORDER_SUBTLE))
        .corner_radius(CornerRadius::same(12))
        .inner_margin(Margin::symmetric(28, 42))
        .show(ui, |ui| {
            ui.set_width(content_w - 58.0);
            ui.vertical_centered(|ui| {
                let (ir, _) = ui.allocate_exact_size(Vec2::splat(30.0), Sense::hover());
                paint_icon(ui.painter(), ir, icon, TEXT_MUTED);
                ui.add_space(10.0);
                ui.label(rt_semi(title, 14.0, TEXT_ZINC_200));
                ui.add_space(4.0);
                ui.label(rt_reg(subtitle, 12.0, TEXT_MUTED));
            });
        });
}

#[allow(clippy::too_many_arguments)]
fn paint_floating_badge(
    painter: &egui::Painter,
    anchor: Pos2,
    text: &str,
    font: FontId,
    fg: Color32,
    bg: Color32,
    border: Color32,
    align: Align,
) {
    let galley = painter.layout_no_wrap(text.to_string(), font, fg);
    let pad_x = 7.0;
    let pad_y = 3.0;
    let w = galley.size().x + pad_x * 2.0;
    let h = galley.size().y + pad_y * 2.0;
    let min_x = match align {
        Align::RIGHT => anchor.x - w,
        Align::Center => anchor.x - w * 0.5,
        _ => anchor.x,
    };
    let rect = Rect::from_min_size(Pos2::new(min_x, anchor.y), Vec2::new(w, h));
    painter.rect_filled(rect, CornerRadius::same(5), bg);
    painter.rect_stroke(rect, CornerRadius::same(5), Stroke::new(1.0_f32, border), egui::StrokeKind::Inside);
    painter.galley(Pos2::new(rect.left() + pad_x, rect.top() + pad_y), galley, fg);
}

fn draw_studio_vinyl_cover(painter: &egui::Painter, rect: Rect, radius: CornerRadius) {
    painter.rect_filled(rect, radius, BG_SIDEBAR);
    let c = rect.center();
    let r = rect.width().min(rect.height()) * 0.34;
    painter.circle_filled(c, r, Color32::from_rgb(18, 18, 22));
    painter.circle_stroke(c, r, Stroke::new(1.5_f32, BORDER_MED));
    painter.circle_stroke(c, r * 0.72, Stroke::new(1.0_f32, BORDER_SUBTLE));
    painter.circle_stroke(c, r * 0.50, Stroke::new(1.0_f32, BORDER_HAIRLINE));
    painter.circle_filled(c, r * 0.25, ACCENT);
    painter.circle_filled(c, r * 0.08, BG_ROOT);
}
