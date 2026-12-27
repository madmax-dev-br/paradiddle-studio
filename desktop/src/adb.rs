use std::fs;
use std::io::{self, Cursor};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use directories::{BaseDirs, ProjectDirs, UserDirs};

use crate::models::{
    InstalledModEntry, QuestDevice, QuestStatus, UsbState, QUEST_REMOTE_LAYOUTS, QUEST_REMOTE_MODS,
    QUEST_REMOTE_PDFS, QUEST_REMOTE_SONGS,
};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn make_cmd(program: &Path) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

fn app_data_dir() -> PathBuf {
    if let Some(proj) = ProjectDirs::from("com", "ParadiddleStudio", "QuestSync") {
        return proj.data_local_dir().to_path_buf();
    }
    std::env::temp_dir().join("paradiddle-quest-sync")
}

pub fn managed_adb_dir() -> PathBuf {
    app_data_dir().join("platform-tools")
}

pub fn managed_adb_binary() -> PathBuf {
    managed_adb_dir().join(if cfg!(windows) { "adb.exe" } else { "adb" })
}

pub fn find_adb() -> Option<PathBuf> {
    let managed = managed_adb_binary();
    if managed.is_file() {
        return Some(managed);
    }

    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(base) = BaseDirs::new() {
        let home = base.home_dir();
        if cfg!(windows) {
            candidates.push(home.join("AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe"));
            candidates.push(PathBuf::from("C:\\Android\\platform-tools\\adb.exe"));
            candidates.push(PathBuf::from("C:\\platform-tools\\adb.exe"));
            candidates.push(PathBuf::from(
                "C:\\Program Files\\Meta Quest Developer Hub\\resources\\bin\\adb.exe",
            ));
            candidates.push(PathBuf::from(
                "C:\\Program Files\\Meta VR Developer Hub\\resources\\bin\\adb.exe",
            ));
        } else {
            candidates.push(home.join("Library/Android/sdk/platform-tools/adb"));
            candidates.push(PathBuf::from("/opt/homebrew/bin/adb"));
            candidates.push(PathBuf::from("/usr/local/bin/adb"));
            candidates.push(home.join("Android/Sdk/platform-tools/adb"));
            candidates.push(PathBuf::from(
                "/Applications/Meta VR Developer Hub.app/Contents/Resources/bin/adb",
            ));
            candidates.push(PathBuf::from(
                "/Applications/Meta Quest Developer Hub.app/Contents/Resources/bin/adb",
            ));
        }
    }

    for c in candidates {
        if c.is_file() {
            return Some(c);
        }
    }

    // Lookup in system PATH
    let which_bin = if cfg!(windows) { "where" } else { "which" };
    let mut cmd = Command::new(which_bin);
    cmd.arg("adb");
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    if let Ok(out) = cmd.output() {
        if out.status.success() {
            let stdout = String::from_utf8_lossy(&out.stdout);
            if let Some(first) = stdout.lines().map(str::trim).find(|l| !l.is_empty()) {
                let p = PathBuf::from(first);
                if p.is_file() {
                    return Some(p);
                }
            }
        }
    }

    None
}

pub fn download_official_adb<F: Fn(&str)>(on_log: F) -> Result<PathBuf, String> {
    let url = if cfg!(windows) {
        "https://dl.google.com/android/repository/platform-tools-latest-windows.zip"
    } else if cfg!(target_os = "macos") {
        "https://dl.google.com/android/repository/platform-tools-latest-darwin.zip"
    } else {
        "https://dl.google.com/android/repository/platform-tools-latest-linux.zip"
    };

    on_log("Baixando Android Platform-Tools oficial do Google...");
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| format!("Erro HTTP: {e}"))?;

    let resp = client
        .get(url)
        .send()
        .map_err(|e| format!("Falha ao baixar ADB oficial: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Falha ao baixar ADB oficial (HTTP {})", resp.status()));
    }
    let bytes = resp
        .bytes()
        .map_err(|e| format!("Erro ao ler download do ADB: {e}"))?;

    on_log("Extraindo ADB oficial...");
    let target_parent = app_data_dir();
    fs::create_dir_all(&target_parent).map_err(|e| format!("Erro ao criar pasta de dados: {e}"))?;
    let _ = fs::remove_dir_all(managed_adb_dir());

    let cursor = Cursor::new(bytes);
    let mut archive =
        zip::ZipArchive::new(cursor).map_err(|e| format!("ZIP do ADB corrompido: {e}"))?;

    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| format!("Erro ao ler entrada do ZIP: {e}"))?;
        let Some(rel_path) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            continue;
        };
        let out_path = target_parent.join(rel_path);
        if entry.is_dir() {
            fs::create_dir_all(&out_path).map_err(|e| format!("Erro mkdir: {e}"))?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent).map_err(|e| format!("Erro mkdir pai: {e}"))?;
            }
            let mut outfile = fs::File::create(&out_path).map_err(|e| format!("Erro create: {e}"))?;
            io::copy(&mut entry, &mut outfile).map_err(|e| format!("Erro ao extrair arquivo: {e}"))?;

            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                if let Some(mode) = entry.unix_mode() {
                    let _ = fs::set_permissions(&out_path, fs::Permissions::from_mode(mode));
                }
            }
        }
    }

    let bin = managed_adb_binary();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if bin.is_file() {
            let _ = fs::set_permissions(&bin, fs::Permissions::from_mode(0o755));
        }
    }

    if !bin.is_file() {
        return Err("Executável ADB não encontrado após extração.".to_string());
    }
    Ok(bin)
}

const DEFAULT_ADB_PORT: u16 = 5037;
// Meta VR / Quest Developer Hub runs its own ADB server on port 5038 (exclusively claiming USB on macOS/Windows).
const SECONDARY_ADB_PORTS: &[u16] = &[5038, 5039, 5040];

fn is_port_listening(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&addr, Duration::from_millis(80)).is_ok()
}

fn run_adb(adb: &Path, port: u16, args: &[&str]) -> Result<String, String> {
    let port_str = port.to_string();
    let mut full_args: Vec<&str> = Vec::with_capacity(args.len() + 2);
    full_args.push("-P");
    full_args.push(&port_str);
    full_args.extend_from_slice(args);

    let out = make_cmd(adb)
        .args(&full_args)
        .output()
        .map_err(|e| format!("Falha ao executar ADB: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).to_string();
    if !out.status.success() {
        let msg = if !stderr.trim().is_empty() {
            stderr.trim().to_string()
        } else {
            stdout.trim().to_string()
        };
        return Err(format!("ADB falhou: {msg}"));
    }
    Ok(stdout)
}

fn is_quest_hint(line_lower: &str, model_lower: &str) -> bool {
    let hay = format!("{line_lower} {model_lower}");
    hay.contains("quest")
        || hay.contains("oculus")
        || hay.contains("meta")
        || hay.contains("eureka")
        || hay.contains("panther")
        || hay.contains("hollywood")
        || hay.contains("seacliff")
        || hay.contains("monterey")
}

fn query_devices_on_port(adb: &Path, port: u16) -> Result<Vec<(QuestDevice, bool)>, String> {
    let stdout = run_adb(adb, port, &["devices", "-l"])?;
    let mut devices: Vec<(QuestDevice, bool)> = Vec::new();

    for line in stdout.lines().map(str::trim) {
        if line.is_empty() || line.starts_with('*') || line.starts_with("List of devices") {
            continue;
        }
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() < 2 {
            continue;
        }
        let serial = parts[0].to_string();
        let state = parts[1].to_string();
        if !matches!(
            state.as_str(),
            "device" | "unauthorized" | "offline" | "authorizing"
        ) {
            continue;
        }
        let mut model = parts
            .iter()
            .find_map(|p| p.strip_prefix("model:"))
            .map(|m| m.replace('_', " "))
            .unwrap_or_else(|| "Meta Quest".to_string());

        if state == "device" {
            if let Ok(prop) = run_adb(adb, port, &["-s", &serial, "shell", "getprop", "ro.product.model"]) {
                let clean = prop.trim();
                if !clean.is_empty() {
                    model = clean.to_string();
                }
            }
        }

        let quest_match = is_quest_hint(&line.to_lowercase(), &model.to_lowercase());
        devices.push((
            QuestDevice {
                serial,
                state,
                model,
            },
            quest_match,
        ));
    }

    Ok(devices)
}

pub fn detect_quest_status() -> QuestStatus {
    let Some(adb) = find_adb() else {
        return QuestStatus {
            adb_installed: false,
            adb_path: None,
            adb_port: DEFAULT_ADB_PORT,
            state: UsbState::NoAdb,
            active_device: None,
        };
    };

    // Build candidate ADB server ports:
    // 1. ANDROID_ADB_SERVER_PORT if explicitly configured in environment
    // 2. Standard 5037
    // 3. Any ALREADY-listening secondary port (e.g. 5038 used by Meta VR Developer Hub)
    let mut ports: Vec<u16> = Vec::new();
    if let Ok(env_port) = std::env::var("ANDROID_ADB_SERVER_PORT") {
        if let Ok(p) = env_port.trim().parse::<u16>() {
            if p > 0 {
                ports.push(p);
            }
        }
    }
    if !ports.contains(&DEFAULT_ADB_PORT) {
        ports.push(DEFAULT_ADB_PORT);
    }
    for &p in SECONDARY_ADB_PORTS {
        if !ports.contains(&p) && is_port_listening(p) {
            ports.push(p);
        }
    }

    let mut fallback_unauthorized: Option<(u16, QuestDevice)> = None;
    let mut last_error: Option<String> = None;

    for port in ports {
        match query_devices_on_port(&adb, port) {
            Ok(devices) => {
                // Prefer an authorized Quest/Meta device first, otherwise any authorized device
                let authorized = devices
                    .iter()
                    .find(|(d, is_q)| d.state == "device" && *is_q)
                    .or_else(|| devices.iter().find(|(d, _)| d.state == "device"))
                    .map(|(d, _)| d.clone());

                if let Some(dev) = authorized {
                    return QuestStatus {
                        adb_installed: true,
                        adb_path: Some(adb),
                        adb_port: port,
                        state: UsbState::Connected,
                        active_device: Some(dev),
                    };
                }

                if fallback_unauthorized.is_none() {
                    if let Some((dev, _)) = devices
                        .iter()
                        .find(|(d, _)| d.state == "unauthorized" || d.state == "authorizing")
                    {
                        fallback_unauthorized = Some((port, dev.clone()));
                    }
                }
            }
            Err(e) => {
                if last_error.is_none() {
                    last_error = Some(e);
                }
            }
        }
    }

    if let Some((port, dev)) = fallback_unauthorized {
        return QuestStatus {
            adb_installed: true,
            adb_path: Some(adb),
            adb_port: port,
            state: UsbState::Unauthorized,
            active_device: Some(dev),
        };
    }

    if let Some(e) = last_error {
        return QuestStatus {
            adb_installed: true,
            adb_path: Some(adb),
            adb_port: DEFAULT_ADB_PORT,
            state: UsbState::Error(e),
            active_device: None,
        };
    }

    QuestStatus {
        adb_installed: true,
        adb_path: Some(adb),
        adb_port: DEFAULT_ADB_PORT,
        state: UsbState::Disconnected,
        active_device: None,
    }
}

fn shell_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

pub fn list_quest_songs() -> Result<(bool, Vec<String>), String> {
    let info = detect_quest_status();
    let (Some(adb), Some(dev)) = (info.adb_path, info.active_device) else {
        return Ok((false, Vec::new()));
    };
    if info.state != UsbState::Connected {
        return Ok((false, Vec::new()));
    }
    let port = info.adb_port;

    let _ = run_adb(&adb, port, &["-s", &dev.serial, "shell", "mkdir", "-p", QUEST_REMOTE_SONGS]);
    let stdout = run_adb(&adb, port, &["-s", &dev.serial, "shell", "ls", "-1", QUEST_REMOTE_SONGS])?;

    let mut songs: Vec<String> = stdout
        .lines()
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.starts_with('.'))
        .map(str::to_string)
        .collect();
    songs.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()));
    Ok((true, songs))
}

pub fn delete_quest_song(folder_name: &str) -> Result<(), String> {
    if folder_name.is_empty() || folder_name.contains("..") || folder_name.contains('/') {
        return Err("Nome de pasta inválido.".to_string());
    }
    let info = detect_quest_status();
    let (Some(adb), Some(dev)) = (info.adb_path, info.active_device) else {
        return Err("Meta Quest 2 / 3 não conectado via USB.".to_string());
    };
    if info.state != UsbState::Connected {
        return Err("Meta Quest 2 / 3 não conectado via USB.".to_string());
    }
    let port = info.adb_port;

    let remote_target = format!("{QUEST_REMOTE_SONGS}/{folder_name}");
    let quoted = shell_quote(&remote_target);
    run_adb(&adb, port, &["-s", &dev.serial, "shell", "rm", "-rf", &quoted])?;
    Ok(())
}

pub fn push_folder_to_quest<F: Fn(&str)>(
    local_folder: &Path,
    folder_name: &str,
    on_log: F,
) -> Result<String, String> {
    let info = detect_quest_status();
    if info.state == UsbState::Unauthorized {
        return Err(
            "Coloque o Meta Quest 2 / 3 e aceite a mensagem 'Permitir depuração USB' no visor."
                .to_string(),
        );
    }
    let (Some(adb), Some(dev)) = (info.adb_path, info.active_device) else {
        return Err(
            "Nenhum Meta Quest 2 / 3 conectado via USB. Plugue o headset com Modo Desenvolvedor ativado (ou troque o destino para PCVR)."
                .to_string(),
        );
    };
    if info.state != UsbState::Connected {
        return Err("Nenhum Meta Quest 2 / 3 autorizado conectado via USB.".to_string());
    }
    let port = info.adb_port;

    let remote_target = format!("{QUEST_REMOTE_SONGS}/{folder_name}");
    on_log(&format!("Preparando {remote_target} no headset..."));
    run_adb(&adb, port, &["-s", &dev.serial, "shell", "mkdir", "-p", QUEST_REMOTE_SONGS])?;
    let quoted = shell_quote(&remote_target);
    let _ = run_adb(&adb, port, &["-s", &dev.serial, "shell", "rm", "-rf", &quoted]);

    on_log("Enviando arquivos via USB para o Meta Quest 2 / 3...");
    let local_str = local_folder.to_string_lossy();
    run_adb(&adb, port, &["-s", &dev.serial, "push", &local_str, QUEST_REMOTE_SONGS])?;
    Ok(remote_target)
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> io::Result<()> {
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let ty = entry.file_type()?;
        let from = entry.path();
        let to = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_recursive(&from, &to)?;
        } else {
            fs::copy(&from, &to)?;
        }
    }
    Ok(())
}

pub fn install_folder_to_pcvr(local_folder: &Path, folder_name: &str) -> Result<String, String> {
    install_folder_to_pcvr_subdir(local_folder, "Songs", folder_name)
}

fn pcvr_base_dir(subdir: &str) -> Result<PathBuf, String> {
    let docs_dir = UserDirs::new()
        .and_then(|u| u.document_dir().map(|p| p.to_path_buf()))
        .or_else(|| BaseDirs::new().map(|b| b.home_dir().join("Documents")))
        .ok_or_else(|| "Não foi possível localizar a pasta Documentos.".to_string())?;

    let base_dir = docs_dir.join("Paradiddle").join(subdir);
    fs::create_dir_all(&base_dir).map_err(|e| format!("Erro ao criar pasta PCVR: {e}"))?;
    Ok(base_dir)
}

pub fn install_folder_to_pcvr_subdir(
    local_folder: &Path,
    subdir: &str,
    folder_name: &str,
) -> Result<String, String> {
    let base_dir = pcvr_base_dir(subdir)?;
    let dest = base_dir.join(folder_name);
    let _ = fs::remove_dir_all(&dest);
    copy_dir_recursive(local_folder, &dest)
        .map_err(|e| format!("Erro ao copiar pasta para PCVR: {e}"))?;
    Ok(dest.to_string_lossy().to_string())
}

pub fn install_file_to_pcvr_subdir(
    local_file: &Path,
    subdir: &str,
    file_name: &str,
) -> Result<String, String> {
    let base_dir = pcvr_base_dir(subdir)?;
    let dest = base_dir.join(file_name);
    fs::copy(local_file, &dest).map_err(|e| format!("Erro ao copiar arquivo para PCVR: {e}"))?;
    Ok(dest.to_string_lossy().to_string())
}

pub fn push_folder_to_quest_subdir<F: Fn(&str)>(
    local_folder: &Path,
    remote_parent: &str,
    folder_name: &str,
    on_log: F,
) -> Result<String, String> {
    let info = detect_quest_status();
    if info.state == UsbState::Unauthorized {
        return Err(
            "Coloque o Meta Quest 2 / 3 e aceite a mensagem 'Permitir depuração USB' no visor."
                .to_string(),
        );
    }
    let (Some(adb), Some(dev)) = (info.adb_path, info.active_device) else {
        return Err(
            "Nenhum Meta Quest 2 / 3 conectado via USB. Plugue o headset com Modo Desenvolvedor ativado (ou troque o destino para PCVR)."
                .to_string(),
        );
    };
    if info.state != UsbState::Connected {
        return Err("Nenhum Meta Quest 2 / 3 autorizado conectado via USB.".to_string());
    }
    let port = info.adb_port;

    let remote_target = format!("{remote_parent}/{folder_name}");
    on_log(&format!("Preparando {remote_target} no headset..."));
    run_adb(&adb, port, &["-s", &dev.serial, "shell", "mkdir", "-p", remote_parent])?;
    let quoted = shell_quote(&remote_target);
    let _ = run_adb(&adb, port, &["-s", &dev.serial, "shell", "rm", "-rf", &quoted]);

    on_log(&format!("Enviando {folder_name} via USB para o Meta Quest..."));
    let local_str = local_folder.to_string_lossy();
    run_adb(&adb, port, &["-s", &dev.serial, "push", &local_str, remote_parent])?;
    Ok(remote_target)
}

pub fn push_file_to_quest_subdir<F: Fn(&str)>(
    local_file: &Path,
    remote_parent: &str,
    remote_file_name: &str,
    on_log: F,
) -> Result<String, String> {
    let info = detect_quest_status();
    if info.state == UsbState::Unauthorized {
        return Err(
            "Coloque o Meta Quest 2 / 3 e aceite a mensagem 'Permitir depuração USB' no visor."
                .to_string(),
        );
    }
    let (Some(adb), Some(dev)) = (info.adb_path, info.active_device) else {
        return Err(
            "Nenhum Meta Quest 2 / 3 conectado via USB. Plugue o headset com Modo Desenvolvedor ativado (ou troque o destino para PCVR)."
                .to_string(),
        );
    };
    if info.state != UsbState::Connected {
        return Err("Nenhum Meta Quest 2 / 3 autorizado conectado via USB.".to_string());
    }
    let port = info.adb_port;

    let remote_target = format!("{remote_parent}/{remote_file_name}");
    on_log(&format!("Enviando {remote_file_name} para {remote_parent}..."));
    run_adb(&adb, port, &["-s", &dev.serial, "shell", "mkdir", "-p", remote_parent])?;
    let local_str = local_file.to_string_lossy();
    run_adb(&adb, port, &["-s", &dev.serial, "push", &local_str, &remote_target])?;
    Ok(remote_target)
}

pub fn list_quest_installed_mods() -> Result<(bool, Vec<InstalledModEntry>), String> {
    let info = detect_quest_status();
    let (Some(adb), Some(dev)) = (info.adb_path, info.active_device) else {
        return Ok((false, Vec::new()));
    };
    if info.state != UsbState::Connected {
        return Ok((false, Vec::new()));
    }
    let port = info.adb_port;

    let mut entries: Vec<InstalledModEntry> = Vec::new();
    let roots = [
        ("Mod (.pak)", "Mods", QUEST_REMOTE_MODS),
        ("Layout de Kit", "DrumLayouts", QUEST_REMOTE_LAYOUTS),
        ("Partitura PDF", "PDFs", QUEST_REMOTE_PDFS),
    ];

    for (cat_label, subdir, remote_root) in roots {
        let _ = run_adb(&adb, port, &["-s", &dev.serial, "shell", "mkdir", "-p", remote_root]);
        if let Ok(stdout) = run_adb(&adb, port, &["-s", &dev.serial, "shell", "ls", "-1", remote_root]) {
            let mut names: Vec<String> = stdout
                .lines()
                .map(str::trim)
                .filter(|s| !s.is_empty() && !s.starts_with('.'))
                .map(str::to_string)
                .collect();
            names.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()));
            for name in names {
                entries.push(InstalledModEntry {
                    category_label: cat_label.to_string(),
                    remote_subdir: subdir.to_string(),
                    remote_path: format!("{remote_root}/{name}"),
                    name,
                });
            }
        }
    }

    Ok((true, entries))
}

pub fn delete_quest_mod_entry(remote_subdir: &str, entry_name: &str) -> Result<(), String> {
    let remote_root = match remote_subdir {
        "Mods" => QUEST_REMOTE_MODS,
        "DrumLayouts" => QUEST_REMOTE_LAYOUTS,
        "PDFs" => QUEST_REMOTE_PDFS,
        _ => return Err("Diretório de mod inválido.".to_string()),
    };
    if entry_name.is_empty() || entry_name.contains("..") || entry_name.contains('/') {
        return Err("Nome do item inválido.".to_string());
    }
    let info = detect_quest_status();
    let (Some(adb), Some(dev)) = (info.adb_path, info.active_device) else {
        return Err("Meta Quest 2 / 3 não conectado via USB.".to_string());
    };
    if info.state != UsbState::Connected {
        return Err("Meta Quest 2 / 3 não conectado via USB.".to_string());
    }
    let port = info.adb_port;

    let remote_target = format!("{remote_root}/{entry_name}");
    let quoted = shell_quote(&remote_target);
    run_adb(&adb, port, &["-s", &dev.serial, "shell", "rm", "-rf", &quoted])?;
    Ok(())
}
