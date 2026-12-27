"""
Unreal Engine 5.4 Editor Python Automation Script for ParadiddleWorkshop.

Run automatically via `build_mods.sh` or `build_mods.ps1` using:
  UnrealEditor-Cmd <ParadiddleWorkshop.uproject> -ExecutePythonScript=<this_file> -unattended -nop4

What this script creates inside `/Game/ParadiddleAcademy` (Chunk 20) and `/Game/ParadiddleMultiplayer` (Chunk 21):
1. Imports all 48 ElevenLabs WAVs (24 PT-BR + 24 EN) into `/Game/ParadiddleAcademy/Audio/{PT,EN}` as SoundWaves.
2. Imports PNG sheet-music & UI textures into `/Game/ParadiddleAcademy/Textures` and `/Game/ParadiddleMultiplayer/Textures`.
3. Creates `PrimaryAssetLabel` assets strictly at each mod root directory per ParadiddleWorkshop rules:
   - `/Game/ParadiddleAcademy/ParadiddleAcademyDataAssetLabel` (ChunkId = 20, AlwaysCook, LabelAssetsInDirectory = True)
   - `/Game/ParadiddleMultiplayer/ParadiddleMultiplayerDataAssetLabel` (ChunkId = 21, AlwaysCook, LabelAssetsInDirectory = True)
4. Scaffolds the compulsory `ModManagerActor` Blueprint subclasses (strictly named `<ModName>ManagerActor`):
   - `/Game/ParadiddleAcademy/ParadiddleAcademyManagerActor` (parent: `/Script/ModContent.ModManagerActor`)
   - `/Game/ParadiddleMultiplayer/ParadiddleMultiplayerManagerActor` (parent: `/Script/ModContent.ModManagerActor`)
5. Creates the `UPDModMain` DataAssets and UMG Widget Blueprints (`WBP_AcademyMainMenu`, `WBP_MultiplayerLobby`, `WBP_MultiplayerHUD`).
"""

import glob
import os
import unreal

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
UE5_MODS_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
editor_asset_lib = unreal.EditorAssetLibrary


def ensure_dir(game_path: str):
    if not editor_asset_lib.does_directory_exist(game_path):
        editor_asset_lib.make_directory(game_path)


def import_files(disk_glob: str, dest_game_path: str):
    files = sorted(glob.glob(disk_glob))
    if not files:
        unreal.log_warning(f"[ParadiddleStudio] No files matched {disk_glob}")
        return
    ensure_dir(dest_game_path)
    tasks = []
    for f in files:
        task = unreal.AssetImportTask()
        task.filename = f
        task.destination_path = dest_game_path
        task.destination_name = os.path.splitext(os.path.basename(f))[0]
        task.automated = True
        task.replace_existing = True
        task.save = True
        tasks.append(task)
    asset_tools.import_asset_tasks(tasks)
    unreal.log(f"[ParadiddleStudio] Imported {len(tasks)} assets into {dest_game_path}")


def create_primary_asset_label(dest_dir: str, asset_name: str, chunk_id: int):
    ensure_dir(dest_dir)
    full_path = f"{dest_dir}/{asset_name}"
    if editor_asset_lib.does_asset_exist(full_path):
        label = editor_asset_lib.load_asset(full_path)
    else:
        factory = unreal.DataAssetFactory()
        factory.set_editor_property("data_asset_class", unreal.PrimaryAssetLabel)
        label = asset_tools.create_asset(asset_name, dest_dir, unreal.PrimaryAssetLabel, factory)

    rules = label.get_editor_property("rules")
    rules.set_editor_property("chunk_id", chunk_id)
    rules.set_editor_property("cook_rule", unreal.PrimaryAssetCookRule.ALWAYS_COOK)
    label.set_editor_property("rules", rules)
    label.set_editor_property("label_assets_in_my_directory", True)
    label.set_editor_property("is_runtime_label", False)
    editor_asset_lib.save_asset(full_path)
    unreal.log(f"[ParadiddleStudio] Configured PrimaryAssetLabel {full_path} (ChunkId={chunk_id})")


def create_manager_actor_bp(dest_dir: str, bp_name: str):
    ensure_dir(dest_dir)
    full_path = f"{dest_dir}/{bp_name}"
    if editor_asset_lib.does_asset_exist(full_path):
        unreal.log(f"[ParadiddleStudio] ManagerActor already exists: {full_path}")
        return

    parent_cls = unreal.load_class(None, "/Script/ModContent.ModManagerActor")
    if parent_cls is None:
        unreal.log_error("[ParadiddleStudio] Could not load /Script/ModContent.ModManagerActor! Make sure you run inside ParadiddleWorkshop.uproject.")
        return

    factory = unreal.BlueprintFactory()
    factory.set_editor_property("parent_class", parent_cls)
    bp = asset_tools.create_asset(bp_name, dest_dir, unreal.Blueprint, factory)
    if bp:
        cdo = unreal.get_default_object(bp.generated_class())
        if cdo:
            cdo.set_editor_property("bHasSwitchableUI", True)
        editor_asset_lib.save_asset(full_path)
        unreal.log(f"[ParadiddleStudio] Created {full_path} inheriting ModManagerActor")


def create_mod_data_asset(dest_dir: str, asset_name: str):
    ensure_dir(dest_dir)
    full_path = f"{dest_dir}/{asset_name}"
    if editor_asset_lib.does_asset_exist(full_path):
        return
    cls = unreal.load_class(None, "/Script/ModContent.PDModMain")
    if cls is None:
        unreal.log_warning("[ParadiddleStudio] /Script/ModContent.PDModMain not found — skipping DataAsset")
        return
    factory = unreal.DataAssetFactory()
    factory.set_editor_property("data_asset_class", cls)
    asset_tools.create_asset(asset_name, dest_dir, cls, factory)
    editor_asset_lib.save_asset(full_path)
    unreal.log(f"[ParadiddleStudio] Created ModData {full_path}")


def create_widget_bp(dest_dir: str, widget_name: str):
    ensure_dir(dest_dir)
    full_path = f"{dest_dir}/{widget_name}"
    if editor_asset_lib.does_asset_exist(full_path):
        return
    factory = unreal.WidgetBlueprintFactory()
    factory.set_editor_property("parent_class", unreal.UserWidget)
    asset_tools.create_asset(widget_name, dest_dir, unreal.WidgetBlueprint, factory)
    editor_asset_lib.save_asset(full_path)
    unreal.log(f"[ParadiddleStudio] Created WidgetBlueprint {full_path}")


def create_actor_bp(dest_dir: str, bp_name: str):
    ensure_dir(dest_dir)
    full_path = f"{dest_dir}/{bp_name}"
    if editor_asset_lib.does_asset_exist(full_path):
        return
    factory = unreal.BlueprintFactory()
    factory.set_editor_property("parent_class", unreal.Actor)
    asset_tools.create_asset(bp_name, dest_dir, unreal.Blueprint, factory)
    editor_asset_lib.save_asset(full_path)
    unreal.log(f"[ParadiddleStudio] Created Arena Actor Blueprint {full_path}")


def run():
    unreal.log("=== Paradiddle Studio UE 5.4 Mod Builder Starting ===")

    # 1. ParadiddleAcademy Mod (Chunk ID = 20)
    acad_root = "/Game/ParadiddleAcademy"
    ensure_dir(acad_root)
    import_files(os.path.join(UE5_MODS_ROOT, "ParadiddleAcademy/Audio/PT/*.wav"), f"{acad_root}/Audio/PT")
    import_files(os.path.join(UE5_MODS_ROOT, "ParadiddleAcademy/Audio/EN/*.wav"), f"{acad_root}/Audio/EN")
    import_files(os.path.join(UE5_MODS_ROOT, "ParadiddleAcademy/Textures/*.png"), f"{acad_root}/Textures")
    create_primary_asset_label(acad_root, "ParadiddleAcademyDataAssetLabel", chunk_id=20)
    create_manager_actor_bp(acad_root, "ParadiddleAcademyManagerActor")
    create_mod_data_asset(acad_root, "DA_ParadiddleAcademyMain")
    create_widget_bp(f"{acad_root}/UI", "WBP_AcademyMainMenu")
    create_widget_bp(f"{acad_root}/UI", "WBP_AcademySheetBoard")

    # 2. ParadiddleMultiplayer Customizable Mod (Chunk ID = 21 · 6 Players · 10 Arenas)
    mp_root = "/Game/ParadiddleMultiplayer"
    ensure_dir(mp_root)
    import_files(os.path.join(UE5_MODS_ROOT, "ParadiddleMultiplayer/Textures/*.png"), f"{mp_root}/Textures")
    create_primary_asset_label(mp_root, "ParadiddleMultiplayerDataAssetLabel", chunk_id=21)
    create_manager_actor_bp(mp_root, "ParadiddleMultiplayerManagerActor")
    create_mod_data_asset(mp_root, "DA_ParadiddleMultiplayerMain")
    create_widget_bp(f"{mp_root}/UI", "WBP_MultiplayerLobby")
    create_widget_bp(f"{mp_root}/UI", "WBP_MultiplayerArenaPicker")
    create_widget_bp(f"{mp_root}/UI", "WBP_MultiplayerRulesEditor")
    create_widget_bp(f"{mp_root}/UI", "WBP_MultiplayerLiveHUD")

    # Scaffold 10 3D Multiplayer Arena Blueprints + Remote Drummer Slot Avatar
    arena_bps = [
        "BP_Arena_StadiumShow",
        "BP_Arena_FestivalSunset",
        "BP_Arena_DeepSpace",
        "BP_Arena_MarsOutpost",
        "BP_Arena_CyberpunkRooftop",
        "BP_Arena_VolcanoObsidian",
        "BP_Arena_JazzClub",
        "BP_Arena_NordicAurora",
        "BP_Arena_DesertCanyon",
        "BP_Arena_SynthwaveGrid",
        "BP_RemoteDrummerSlot",
    ]
    for bp_name in arena_bps:
        create_actor_bp(f"{mp_root}/Arenas", bp_name)

    editor_asset_lib.save_directory("/Game/ParadiddleAcademy", only_if_is_dirty=False, recursive=True)
    editor_asset_lib.save_directory("/Game/ParadiddleMultiplayer", only_if_is_dirty=False, recursive=True)
    unreal.log("=== Paradiddle Studio UE 5.4 Mod Builder Finished Successfully! ===")


if __name__ == "__main__":
    run()
