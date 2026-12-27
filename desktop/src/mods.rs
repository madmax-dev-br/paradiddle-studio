use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};

use crate::adb::{
    install_file_to_pcvr_subdir, install_folder_to_pcvr_subdir, push_file_to_quest_subdir,
    push_folder_to_quest_subdir,
};
use crate::firestore::{
    decode_fs_doc, f64_field, firestore_base, http_client, i64_field, install_community_song,
    opt_str_field, str_field,
};
use crate::models::{
    CommunityMod, ModCategory, TargetMode, FIREBASE_PROJECT, QUEST_REMOTE_LAYOUTS,
    QUEST_REMOTE_MODS, QUEST_REMOTE_PDFS, QUEST_REMOTE_SONGS,
};
use crate::rlrr::sanitize_folder_name;

const MAX_MOD_ZIP_BYTES: u64 = 180 * 1024 * 1024;
const MAX_MOD_ZIP_ENTRIES: usize = 500;

fn record_mod_download_url() -> String {
    format!("https://southamerica-east1-{FIREBASE_PROJECT}.cloudfunctions.net/recordModDownload")
}

fn parse_iso_timestamp_ms(iso: &str) -> i64 {
    // Lexicographical sort proxy from RFC3339 string (YYYY-MM-DDTHH:MM:SS...) -> monotonic integer
    let digits: String = iso.chars().filter(|c| c.is_ascii_digit()).take(14).collect();
    digits.parse::<i64>().unwrap_or(0)
}

fn parse_mod_doc(map: &serde_json::Map<String, Value>) -> CommunityMod {
    let platforms: Vec<String> = map
        .get("platforms")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect::<Vec<_>>()
        })
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| vec!["quest".to_string(), "pcvr".to_string()]);

    let mod_ver = str_field(map, "modVersion");
    let fallback_ver = str_field(map, "version");
    let version = if !mod_ver.is_empty() {
        mod_ver
    } else if !fallback_ver.is_empty() {
        fallback_ver
    } else {
        "1.0.0".to_string()
    };

    let size_bytes = i64_field(map, "fileSizeBytes", -1);
    let file_size = if size_bytes >= 0 {
        size_bytes as u64
    } else {
        i64_field(map, "fileSize", 0).max(0) as u64
    };

    let created_raw = str_field(map, "createdAt");

    CommunityMod {
        id: str_field(map, "id"),
        title: {
            let t = str_field(map, "title");
            if t.is_empty() { "Mod sem título".to_string() } else { t }
        },
        summary: str_field(map, "summary"),
        description: str_field(map, "description"),
        category: ModCategory::from_str_id(&str_field(map, "category")),
        version,
        author_name: {
            let a = str_field(map, "authorName");
            if a.is_empty() { "Comunidade".to_string() } else { a }
        },
        platforms,
        cover_data_url: str_field(map, "coverDataUrl"),
        file_url: opt_str_field(map, "fileUrl"),
        file_name: {
            let f = str_field(map, "fileName");
            if f.is_empty() { "mod.zip".to_string() } else { f }
        },
        file_size,
        downloads: i64_field(map, "downloads", 0).max(0) as u64,
        rating_avg: f64_field(map, "ratingAvg", 0.0),
        rating_count: i64_field(map, "ratingCount", 0).max(0) as u64,
        is_official: map
            .get("isOfficial")
            .and_then(Value::as_bool)
            .unwrap_or(false),
        mod_kind: str_field(map, "modKind"),
        created_at_ms: parse_iso_timestamp_ms(&created_raw),
    }
}

/// Fetches ALL published mods (official + community) 100% live from Cloud Firestore (`/mods`).
pub fn fetch_all_mods() -> Result<Vec<CommunityMod>, String> {
    let client = http_client(30)?;
    let url = format!("{}/mods?pageSize=80", firestore_base());
    let resp = client
        .get(&url)
        .send()
        .map_err(|e| format!("Falha ao consultar mods no Firebase: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!(
            "Falha ao consultar mods no Firebase (HTTP {})",
            resp.status()
        ));
    }
    let body: Value = resp
        .json()
        .map_err(|e| format!("JSON de mods inválido: {e}"))?;

    let mut all: Vec<CommunityMod> = Vec::new();
    if let Some(docs) = body.get("documents").and_then(Value::as_array) {
        for d in docs {
            let map = decode_fs_doc(d);
            let is_ready = map.get("ready").and_then(Value::as_bool).unwrap_or(true);
            let m = parse_mod_doc(&map);
            if is_ready && m.file_url.is_some() {
                all.push(m);
            }
        }
    }

    all.sort_by(|a, b| {
        b.is_official
            .cmp(&a.is_official)
            .then_with(|| b.created_at_ms.cmp(&a.created_at_ms))
    });
    Ok(all)
}

pub fn fetch_mod_by_id(mod_id: &str) -> Result<CommunityMod, String> {
    let client = http_client(30)?;
    let url = format!("{}/mods/{mod_id}", firestore_base());
    let resp = client
        .get(&url)
        .send()
        .map_err(|e| format!("Falha ao buscar mod no Firebase: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Mod não encontrado no Firebase ({mod_id})"));
    }
    let val: Value = resp
        .json()
        .map_err(|e| format!("Metadados do mod inválidos: {e}"))?;
    Ok(parse_mod_doc(&decode_fs_doc(&val)))
}

fn find_files_with_ext(root: &Path, ext: &str, out: &mut Vec<PathBuf>) {
    let Ok(entries) = fs::read_dir(root) else {
        return;
    };
    for entry in entries.filter_map(Result::ok) {
        let name = entry.file_name().to_string_lossy().to_string();
        if name == "__MACOSX" || name == ".DS_Store" {
            continue;
        }
        let path = entry.path();
        if path.is_dir() {
            find_files_with_ext(&path, ext, out);
        } else if path
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase() == ext)
            .unwrap_or(false)
        {
            out.push(path);
        }
    }
}

pub fn install_local_mod_path(
    input_path: &Path,
    category_hint: Option<ModCategory>,
    target_mode: TargetMode,
    on_log: &dyn Fn(&str),
) -> Result<String, String> {
    if !input_path.exists() {
        return Err("Arquivo de mod não encontrado.".to_string());
    }

    let ext = input_path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    let raw_file_name = input_path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "mod_file".to_string());
    let clean_file_name = sanitize_folder_name(&raw_file_name, "mod_file");

    // 1. Direct .pak file -> Mods/<ModName>/<ModName>.pak
    if ext == "pak" {
        let stem = input_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "CustomMod".to_string());
        let mod_folder = sanitize_folder_name(&stem, "CustomMod");
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let stage_dir = std::env::temp_dir().join(format!("ps-mod-pak-{ts}")).join(&mod_folder);
        fs::create_dir_all(&stage_dir).map_err(|e| format!("Erro staging .pak: {e}"))?;
        let pak_name = format!("{mod_folder}.pak");
        fs::copy(input_path, stage_dir.join(&pak_name))
            .map_err(|e| format!("Erro copiando .pak: {e}"))?;

        let res = match target_mode {
            TargetMode::Quest => {
                push_folder_to_quest_subdir(&stage_dir, QUEST_REMOTE_MODS, &mod_folder, &on_log)
            }
            TargetMode::Pcvr => install_folder_to_pcvr_subdir(&stage_dir, "Mods", &mod_folder),
        };
        let _ = fs::remove_dir_all(stage_dir.parent().unwrap_or(&stage_dir));
        let dest = res?;
        return Ok(format!("Mod .pak instalado em {dest}"));
    }

    // 2. Direct .pdf file -> PDFs/<file>.pdf
    if ext == "pdf" {
        let dest = match target_mode {
            TargetMode::Quest => {
                push_file_to_quest_subdir(input_path, QUEST_REMOTE_PDFS, &clean_file_name, &on_log)?
            }
            TargetMode::Pcvr => install_file_to_pcvr_subdir(input_path, "PDFs", &clean_file_name)?,
        };
        return Ok(format!("Partitura PDF instalada em {dest}"));
    }

    // 3. Direct DrumLayout (.json or .rlrr layout) -> DrumLayouts/<file>
    if ext == "json" || (ext == "rlrr" && category_hint == Some(ModCategory::DrumLayout)) {
        let dest = match target_mode {
            TargetMode::Quest => push_file_to_quest_subdir(
                input_path,
                QUEST_REMOTE_LAYOUTS,
                &clean_file_name,
                &on_log,
            )?,
            TargetMode::Pcvr => {
                install_file_to_pcvr_subdir(input_path, "DrumLayouts", &clean_file_name)?
            }
        };
        return Ok(format!("Layout de bateria instalado em {dest}"));
    }

    // 4. .zip package (multi-folder Course VR bundle, .pak archive, PDF pack or DrumLayout pack)
    if ext != "zip" {
        return Err(
            "Formato não suportado para mod. Use .pak, .zip, .pdf, .json ou .rlrr.".to_string(),
        );
    }

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let staging = std::env::temp_dir().join(format!("ps-mod-zip-{ts}"));
    let extract_dir = staging.join("extracted");
    fs::create_dir_all(&extract_dir).map_err(|e| format!("Erro pasta staging: {e}"))?;

    let install_result = (|| -> Result<String, String> {
        on_log("Extraindo pacote de mod .zip...");
        let file = fs::File::open(input_path).map_err(|e| format!("Erro ao abrir .zip: {e}"))?;
        let mut archive = zip::ZipArchive::new(file)
            .map_err(|e| format!("Arquivo .zip inválido ou corrompido: {e}"))?;

        if archive.len() > MAX_MOD_ZIP_ENTRIES {
            return Err(format!(
                "O .zip contém arquivos demais ({} > {MAX_MOD_ZIP_ENTRIES}).",
                archive.len()
            ));
        }

        let mut total_bytes = 0u64;
        for i in 0..archive.len() {
            let mut entry = archive
                .by_index(i)
                .map_err(|e| format!("Erro lendo entrada do .zip: {e}"))?;
            let Some(rel) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
                continue;
            };
            let rel_s = rel.to_string_lossy();
            if rel_s.starts_with("__MACOSX") || rel_s.ends_with(".DS_Store") {
                continue;
            }
            total_bytes = total_bytes.saturating_add(entry.size());
            if total_bytes > MAX_MOD_ZIP_BYTES {
                return Err("Pacote descompactado excede 180 MB.".to_string());
            }

            let out_path = extract_dir.join(rel);
            if entry.is_dir() {
                fs::create_dir_all(&out_path).map_err(|e| format!("Erro mkdir: {e}"))?;
            } else {
                if let Some(parent) = out_path.parent() {
                    fs::create_dir_all(parent).map_err(|e| format!("Erro mkdir pai: {e}"))?;
                }
                let mut out_file =
                    fs::File::create(&out_path).map_err(|e| format!("Erro create: {e}"))?;
                io::copy(&mut entry, &mut out_file)
                    .map_err(|e| format!("Erro extraindo arquivo: {e}"))?;
            }
        }

        // Unwrap single root folder if it contains structured Paradiddle folders (Songs/Mods/PDFs/DrumLayouts)
        let mut work_root = extract_dir.clone();
        let top_dirs: Vec<PathBuf> = fs::read_dir(&extract_dir)
            .ok()
            .into_iter()
            .flatten()
            .filter_map(Result::ok)
            .map(|e| e.path())
            .filter(|p| {
                let n = p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
                n != "__MACOSX" && n != ".DS_Store"
            })
            .collect();
        if top_dirs.len() == 1 && top_dirs[0].is_dir() {
            let candidate = &top_dirs[0];
            if candidate.join("Songs").is_dir()
                || candidate.join("PDFs").is_dir()
                || candidate.join("Mods").is_dir()
                || candidate.join("DrumLayouts").is_dir()
            {
                work_root = candidate.clone();
            }
        }

        // Case A: Structured multi-folder bundle (e.g. Course VR Bundle with Songs/ + PDFs/)
        let has_structured = work_root.join("Songs").is_dir()
            || work_root.join("PDFs").is_dir()
            || work_root.join("Mods").is_dir()
            || work_root.join("DrumLayouts").is_dir();

        if has_structured {
            let mut installed_counts: Vec<String> = Vec::new();

            if work_root.join("Songs").is_dir() {
                let mut count = 0usize;
                for entry in fs::read_dir(work_root.join("Songs"))
                    .into_iter()
                    .flatten()
                    .filter_map(Result::ok)
                {
                    let p = entry.path();
                    if p.is_dir() {
                        let name = sanitize_folder_name(
                            &entry.file_name().to_string_lossy(),
                            "Course_Lesson",
                        );
                        match target_mode {
                            TargetMode::Quest => {
                                push_folder_to_quest_subdir(&p, QUEST_REMOTE_SONGS, &name, &on_log)?;
                            }
                            TargetMode::Pcvr => {
                                install_folder_to_pcvr_subdir(&p, "Songs", &name)?;
                            }
                        }
                        count += 1;
                    }
                }
                if count > 0 {
                    installed_counts.push(format!("{count} aula(s)/música(s) em Songs/"));
                }
            }

            if work_root.join("PDFs").is_dir() {
                let mut count = 0usize;
                for entry in fs::read_dir(work_root.join("PDFs"))
                    .into_iter()
                    .flatten()
                    .filter_map(Result::ok)
                {
                    let p = entry.path();
                    if p.is_file() {
                        let name = sanitize_folder_name(
                            &entry.file_name().to_string_lossy(),
                            "sheet.pdf",
                        );
                        match target_mode {
                            TargetMode::Quest => {
                                push_file_to_quest_subdir(&p, QUEST_REMOTE_PDFS, &name, &on_log)?;
                            }
                            TargetMode::Pcvr => {
                                install_file_to_pcvr_subdir(&p, "PDFs", &name)?;
                            }
                        }
                        count += 1;
                    }
                }
                if count > 0 {
                    installed_counts.push(format!("{count} PDF(s) em PDFs/"));
                }
            }

            if work_root.join("DrumLayouts").is_dir() {
                let mut count = 0usize;
                for entry in fs::read_dir(work_root.join("DrumLayouts"))
                    .into_iter()
                    .flatten()
                    .filter_map(Result::ok)
                {
                    let p = entry.path();
                    if p.is_file() {
                        let name = sanitize_folder_name(
                            &entry.file_name().to_string_lossy(),
                            "layout.rlrr",
                        );
                        match target_mode {
                            TargetMode::Quest => {
                                push_file_to_quest_subdir(&p, QUEST_REMOTE_LAYOUTS, &name, &on_log)?;
                            }
                            TargetMode::Pcvr => {
                                install_file_to_pcvr_subdir(&p, "DrumLayouts", &name)?;
                            }
                        }
                        count += 1;
                    }
                }
                if count > 0 {
                    installed_counts.push(format!("{count} layout(s) em DrumLayouts/"));
                }
            }

            if work_root.join("Mods").is_dir() {
                let mut count = 0usize;
                for entry in fs::read_dir(work_root.join("Mods"))
                    .into_iter()
                    .flatten()
                    .filter_map(Result::ok)
                {
                    let p = entry.path();
                    let name = sanitize_folder_name(&entry.file_name().to_string_lossy(), "Mod");
                    if p.is_dir() {
                        match target_mode {
                            TargetMode::Quest => {
                                push_folder_to_quest_subdir(&p, QUEST_REMOTE_MODS, &name, &on_log)?;
                            }
                            TargetMode::Pcvr => {
                                install_folder_to_pcvr_subdir(&p, "Mods", &name)?;
                            }
                        }
                        count += 1;
                    } else if p.is_file() {
                        let _ = install_local_mod_path(&p, Some(ModCategory::PakEnv), target_mode, on_log)?;
                        count += 1;
                    }
                }
                if count > 0 {
                    installed_counts.push(format!("{count} mod(s) em Mods/"));
                }
            }

            if !installed_counts.is_empty() {
                return Ok(format!("Pacote instalado: {}", installed_counts.join(" · ")));
            }
        }

        // Case B: Any .pak files inside ZIP
        let mut paks = Vec::new();
        find_files_with_ext(&extract_dir, "pak", &mut paks);
        if !paks.is_empty() {
            for pak in &paks {
                install_local_mod_path(pak, Some(ModCategory::PakEnv), target_mode, on_log)?;
            }
            return Ok(format!(
                "{} arquivo(s) .pak instalado(s) em Mods/",
                paks.len()
            ));
        }

        // Case C: Any .pdf files inside ZIP
        let mut pdfs = Vec::new();
        find_files_with_ext(&extract_dir, "pdf", &mut pdfs);
        if !pdfs.is_empty() {
            for pdf in &pdfs {
                install_local_mod_path(pdf, Some(ModCategory::PdfPack), target_mode, on_log)?;
            }
            return Ok(format!("{} partitura(s) PDF instalada(s) em PDFs/", pdfs.len()));
        }

        // Case D: Any .json / .rlrr drum layouts inside ZIP
        let mut layouts = Vec::new();
        find_files_with_ext(&extract_dir, "json", &mut layouts);
        if category_hint == Some(ModCategory::DrumLayout) {
            find_files_with_ext(&extract_dir, "rlrr", &mut layouts);
        }
        if !layouts.is_empty() {
            for layout in &layouts {
                install_local_mod_path(layout, Some(ModCategory::DrumLayout), target_mode, on_log)?;
            }
            return Ok(format!(
                "{} layout(s) instalado(s) em DrumLayouts/",
                layouts.len()
            ));
        }

        Err("Nenhum .pak, .pdf, layout ou pasta Paradiddle encontrado dentro do .zip.".to_string())
    })();

    let _ = fs::remove_dir_all(&staging);
    install_result
}

pub fn install_mod_by_id<F: Fn(&str)>(
    mod_id: &str,
    target_mode: TargetMode,
    on_log: F,
) -> Result<String, String> {
    on_log("Consultando informações do mod no Firebase...");
    let meta = fetch_mod_by_id(mod_id)?;
    let url = meta
        .file_url
        .as_deref()
        .ok_or_else(|| "Este mod ainda não possui arquivo disponível para download.".to_string())?;

    on_log(&format!("Baixando {}...", meta.title));
    let client = http_client(180)?;
    let resp = client
        .get(url)
        .send()
        .map_err(|e| format!("Falha ao baixar mod: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!(
            "Falha ao baixar arquivo do mod (HTTP {}). Verifique se o pacote já foi publicado.",
            resp.status()
        ));
    }
    let bytes = resp
        .bytes()
        .map_err(|e| format!("Erro ao ler download do mod: {e}"))?;

    // Only treat explicitly named source-builder kits as Downloads-folder extracts;
    // compiled .pak files (including official_multiplayer_vr_mod -> ParadiddleMultiplayer.pak)
    // install directly onto Meta Quest 2/3/3S (/sdcard/Paradiddle/Mods/<ModName>/<ModName>.pak)!
    let is_ue5_kit = meta.file_name.to_lowercase().contains("ue5_mod_kit");
    if is_ue5_kit {
        let dl_dir = directories::UserDirs::new()
            .and_then(|u| u.download_dir().map(|p| p.to_path_buf()))
            .or_else(|| directories::BaseDirs::new().map(|b| b.home_dir().join("Downloads")))
            .unwrap_or_else(std::env::temp_dir);
        let dest_dir = dl_dir.join("Paradiddle_Studio_UE5_Mod_Kit");
        let _ = fs::create_dir_all(&dest_dir);
        let safe_name = sanitize_folder_name(&meta.file_name, "Paradiddle_Studio_UE5_Mod_Kit.zip");
        let zip_path = dest_dir.join(&safe_name);
        fs::write(&zip_path, &bytes).map_err(|e| format!("Erro ao salvar Kit UE 5.4: {e}"))?;

        on_log("Extraindo Kit UE 5.4 em Downloads...");
        if let Ok(file) = fs::File::open(&zip_path) {
            if let Ok(mut archive) = zip::ZipArchive::new(file) {
                for i in 0..archive.len().min(MAX_MOD_ZIP_ENTRIES) {
                    if let Ok(mut entry) = archive.by_index(i) {
                        if let Some(rel) = entry.enclosed_name().map(|p| p.to_path_buf()) {
                            let out_p = dest_dir.join(rel);
                            if entry.is_dir() {
                                let _ = fs::create_dir_all(&out_p);
                            } else {
                                if let Some(parent) = out_p.parent() {
                                    let _ = fs::create_dir_all(parent);
                                }
                                if let Ok(mut f) = fs::File::create(&out_p) {
                                    let _ = io::copy(&mut entry, &mut f);
                                }
                            }
                        }
                    }
                }
            }
        }

        let _ = client
            .post(record_mod_download_url())
            .json(&json!({ "data": { "modId": mod_id } }))
            .send();
        let _ = open::that(&dest_dir);

        return Ok(format!(
            "Kit UE 5.4 (.pak Builder) salvo e aberto em {}! Rode build_mods.sh / build_mods.ps1 com Unreal Engine 5.4 para gerar o .pak.",
            dest_dir.display()
        ));
    }

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let safe_name = sanitize_folder_name(&meta.file_name, "mod.zip");
    let tmp_dir = std::env::temp_dir().join(format!("ps-dl-mod-{ts}"));
    fs::create_dir_all(&tmp_dir).map_err(|e| format!("Erro pasta temporária: {e}"))?;
    let tmp_file = tmp_dir.join(&safe_name);
    fs::write(&tmp_file, &bytes).map_err(|e| format!("Erro salvando download: {e}"))?;

    let res = install_local_mod_path(&tmp_file, Some(meta.category), target_mode, &on_log);
    let _ = fs::remove_dir_all(&tmp_dir);

    if res.is_ok() {
        let _ = client
            .post(record_mod_download_url())
            .json(&json!({ "data": { "modId": mod_id } }))
            .send();
    }

    res
}

pub fn sync_room_by_code<F: Fn(&str)>(
    room_code: &str,
    target_mode: TargetMode,
    on_log: F,
) -> Result<String, String> {
    let clean_code: String = room_code
        .trim()
        .to_uppercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .take(8)
        .collect();
    if clean_code.len() < 4 {
        return Err("Código de sala inválido (use o código de 6 caracteres, ex: ABC123).".to_string());
    }

    on_log(&format!("Buscando sala multiplayer {clean_code}..."));
    let client = http_client(30)?;
    let url = format!("{}/rooms/{clean_code}", firestore_base());
    let resp = client
        .get(&url)
        .send()
        .map_err(|e| format!("Erro ao consultar sala: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Sala {clean_code} não encontrada."));
    }
    let val: Value = resp.json().map_err(|e| format!("JSON da sala inválido: {e}"))?;
    let map = decode_fs_doc(&val);

    let room_name = str_field(&map, "name");
    let mut song_ids: Vec<String> = map
        .get("songIds")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();
    if song_ids.is_empty() {
        if let Some(single) = opt_str_field(&map, "songId") {
            if !single.starts_with("demo_") {
                song_ids.push(single);
            }
        }
    }

    let mod_ids: Vec<String> = map
        .get("modIds")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();

    if song_ids.is_empty() && mod_ids.is_empty() {
        return Ok(format!(
            "Sala {clean_code} ({room_name}) usa apenas música demo local — nada extra para instalar."
        ));
    }

    let mut installed_songs = 0usize;
    let mut installed_mods = 0usize;

    for (idx, sid) in song_ids.iter().enumerate() {
        if sid.starts_with("demo_") {
            continue;
        }
        on_log(&format!(
            "Sala {clean_code}: instalando música {}/{} ({sid})...",
            idx + 1,
            song_ids.len()
        ));
        install_community_song(sid, target_mode, &on_log)?;
        installed_songs += 1;
    }

    for (idx, mid) in mod_ids.iter().enumerate() {
        on_log(&format!(
            "Sala {clean_code}: instalando mod {}/{} ({mid})...",
            idx + 1,
            mod_ids.len()
        ));
        install_mod_by_id(mid, target_mode, &on_log)?;
        installed_mods += 1;
    }

    Ok(format!(
        "Sala {clean_code} sincronizada no headset: {installed_songs} música(s) e {installed_mods} mod(s) instalados!"
    ))
}
