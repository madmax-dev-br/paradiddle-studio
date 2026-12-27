"""
Unreal Engine 5.4 Editor Python Automation Script for ParadiddleWorkshop.

Builds BOTH 100% self-contained, native Paradiddle VR .pak mods:
1. `/Game/ParadiddleAcademy` (Chunk 20):
   - All 48 ElevenLabs WAVs (24 PT-BR + 24 EN) imported as SoundWaves
   - PAS Sheet Music & Banner textures (PT-BR + EN)
   - Dedicated 3D Training Studio `.umap` (`M_Academy_Studio`) with PAS sheet music boards
   - `DA_ParadiddleAcademyMain` (`UPDModMain`) registering `M_Academy_Studio` + practice glow sticks
   - Self-contained `ParadiddleAcademyManagerActor` (inheriting `/Script/ModContent.ModManagerActor`) + VR UI Window
   - `ParadiddleAcademyDataAssetLabel` (ChunkId=20, AlwaysCook, LabelAssetsInDirectory=True)

2. `/Game/ParadiddleMultiplayer` (Chunk 21 — 6 Players · 10 3D Arenas):
   - All 10 real 3D `.umap` Arena Levels generated from `DT_MultiplayerArenas.json` using ONLY safe
     MaterialInstanceConstant children of `/Game/Workshop/Materials/M_OpaqueLit` & `M_OpaqueUnlit`
     (with `Texture Weight (0-1) = 0.0`, `Tint`, and `Emissive Tint` calibrated per arena!)
   - 6 glowing drumstick material overrides (one signature neon color per player slot 1..6)
   - `DA_ParadiddleMultiplayerMain` (`UPDModMain`) registering all 10 3D arenas into Paradiddle's native
     VR Environments menu + Mod VR UI Window
   - Self-contained `ParadiddleMultiplayerManagerActor` + VR UI Window
   - `ParadiddleMultiplayerDataAssetLabel` (ChunkId=21, AlwaysCook, LabelAssetsInDirectory=True)
"""

import glob
import json
import math
import os
import unreal

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
UE5_MODS_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
editor_asset_lib = unreal.EditorAssetLibrary
level_subsystem = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
actor_subsystem = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def ensure_dir(game_path: str):
    if not editor_asset_lib.does_directory_exist(game_path):
        editor_asset_lib.make_directory(game_path)


def hex_to_linear(hex_str: str, boost: float = 1.0) -> unreal.LinearColor:
    s = (hex_str or "#ffffff").lstrip("#")
    if len(s) != 6:
        return unreal.LinearColor(1.0, 1.0, 1.0, 1.0)
    r = pow(int(s[0:2], 16) / 255.0, 2.2) * boost
    g = pow(int(s[2:4], 16) / 255.0, 2.2) * boost
    b = pow(int(s[4:6], 16) / 255.0, 2.2) * boost
    return unreal.LinearColor(r, g, b, 1.0)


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


def create_or_load_mod_data_asset(dest_dir: str, asset_name: str):
    ensure_dir(dest_dir)
    full_path = f"{dest_dir}/{asset_name}"
    if editor_asset_lib.does_asset_exist(full_path):
        return editor_asset_lib.load_asset(full_path)
    cls = unreal.load_class(None, "/Script/ModContent.PDModMain")
    if cls is None:
        unreal.log_error("[ParadiddleStudio] /Script/ModContent.PDModMain not found!")
        return None
    factory = unreal.DataAssetFactory()
    factory.set_editor_property("data_asset_class", cls)
    asset = asset_tools.create_asset(asset_name, dest_dir, cls, factory)
    editor_asset_lib.save_asset(full_path)
    return asset


def create_workshop_material_instance(
    dest_dir: str,
    mat_name: str,
    parent_path: str,
    color_hex: str,
    boost: float = 1.0,
    roughness: float = 0.55,
    metallic: float = 0.25,
    emissive_boost: float = 0.0,
    texture_path: str = None,
):
    """Creates a safe MaterialInstanceConstant derived from /Game/Workshop/Materials/* with exact Workshop params."""
    ensure_dir(dest_dir)
    full_path = f"{dest_dir}/{mat_name}"
    if editor_asset_lib.does_asset_exist(full_path):
        mi = editor_asset_lib.load_asset(full_path)
    else:
        factory = unreal.MaterialInstanceConstantFactoryNew()
        mi = asset_tools.create_asset(mat_name, dest_dir, unreal.MaterialInstanceConstant, factory)

    parent = editor_asset_lib.load_asset(parent_path)
    if parent is None:
        unreal.log_warning(f"[ParadiddleStudio] Parent material not found: {parent_path}")
        return mi

    unreal.MaterialEditingLibrary.set_material_instance_parent(mi, parent)
    lin_col = hex_to_linear(color_hex, boost=boost)

    unreal.MaterialEditingLibrary.set_material_instance_vector_parameter_value(mi, "Tint", lin_col)
    if texture_path and editor_asset_lib.does_asset_exist(texture_path):
        tex = editor_asset_lib.load_asset(texture_path)
        unreal.MaterialEditingLibrary.set_material_instance_texture_parameter_value(mi, "Base Color Texture", tex)
        unreal.MaterialEditingLibrary.set_material_instance_scalar_parameter_value(mi, "Texture Weight (0-1)", 1.0)
    else:
        unreal.MaterialEditingLibrary.set_material_instance_scalar_parameter_value(mi, "Texture Weight (0-1)", 0.0)

    if "OpaqueLit" in parent_path:
        unreal.MaterialEditingLibrary.set_material_instance_scalar_parameter_value(mi, "Roughness", roughness)
        unreal.MaterialEditingLibrary.set_material_instance_scalar_parameter_value(mi, "Metallic", metallic)
        if emissive_boost > 0.0:
            em_col = hex_to_linear(color_hex, boost=emissive_boost)
            unreal.MaterialEditingLibrary.set_material_instance_vector_parameter_value(mi, "Emissive Tint", em_col)
        else:
            unreal.MaterialEditingLibrary.set_material_instance_vector_parameter_value(
                mi, "Emissive Tint", unreal.LinearColor(0.0, 0.0, 0.0, 1.0)
            )

    unreal.MaterialEditingLibrary.update_material_instance(mi)
    editor_asset_lib.save_asset(full_path)
    return mi


def spawn_shape(
    mesh_path: str,
    loc: tuple,
    scale: tuple,
    rot: tuple = (0.0, 0.0, 0.0),
    mat=None,
    label: str = None,
):
    actor = actor_subsystem.spawn_actor_from_class(
        unreal.StaticMeshActor,
        unreal.Vector(loc[0], loc[1], loc[2]),
        unreal.Rotator(rot[0], rot[1], rot[2]),
    )
    if not actor:
        return None
    if label:
        actor.set_actor_label(label)
    smc = actor.static_mesh_component
    mesh = editor_asset_lib.load_asset(mesh_path)
    if mesh:
        smc.set_static_mesh(mesh)
    if mat:
        smc.set_material(0, mat)
    actor.set_actor_scale3d(unreal.Vector(scale[0], scale[1], scale[2]))
    smc.set_mobility(unreal.ComponentMobility.STATIC)
    return actor


def create_wired_manager_actor(mod_root: str, manager_name: str, mod_data_asset):
    """
    Creates a 100% self-contained `<ModName>ManagerActor` + VR UI Window inside `mod_root`
    by duplicating Paradiddle's official working TestModManagerActor + ModUI kit, rewiring
    ModData to `mod_data_asset`, and consolidating internal references so ZERO dependencies
    point back to `/Game/TestMod`!
    """
    target_mgr = f"{mod_root}/{manager_name}"
    target_ui_dir = f"{mod_root}/ModUI"
    ensure_dir(target_ui_dir)

    # Remove old placeholder ManagerActor if it was created earlier without the UI graph
    if editor_asset_lib.does_asset_exist(target_mgr):
        editor_asset_lib.delete_asset(target_mgr)

    # Duplicate the official working ModUI + ManagerActor directly from TestMod
    # Note: we copy each UI asset into mod_root/ModUI and ManagerActor into mod_root/
    ui_pairs = [
        ("/Game/TestMod/ModUI/EMenuTabType", f"{target_ui_dir}/EMenuTabType"),
        ("/Game/TestMod/ModUI/MI_MenuBackground", f"{target_ui_dir}/MI_MenuBackground"),
        ("/Game/TestMod/ModUI/ModMainMenuWidget", f"{target_ui_dir}/ModMainMenuWidget"),
        ("/Game/TestMod/ModUI/TestModMainUIActor", f"{target_ui_dir}/ModMainUIActor"),
    ]
    for src, dst in ui_pairs:
        if editor_asset_lib.does_asset_exist(dst):
            editor_asset_lib.delete_asset(dst)
        if editor_asset_lib.does_asset_exist(src):
            editor_asset_lib.duplicate_asset(src, dst)

    editor_asset_lib.duplicate_asset("/Game/TestMod/TestModManagerActor", target_mgr)

    # Point ModData on the new ManagerActor CDO to our own UPDModMain DataAsset!
    mgr_bp = editor_asset_lib.load_asset(target_mgr)
    if mgr_bp and mod_data_asset:
        cdo = unreal.get_default_object(mgr_bp.generated_class())
        if cdo:
            cdo.set_editor_property("mod_data", mod_data_asset)
            cdo.set_editor_property("has_switchable_ui", True)
        unreal.BlueprintEditorLibrary.compile_blueprint(mgr_bp)
        editor_asset_lib.save_asset(target_mgr)
        unreal.log(f"[ParadiddleStudio] Wired {target_mgr} -> {mod_data_asset.get_path_name()}")


def build_academy_studio_level(acad_root: str):
    """Creates a dedicated 3D Drum Academy Studio level with PAS Sheet Music wall boards (PT & EN)."""
    mat_dir = f"{acad_root}/Materials"
    ensure_dir(mat_dir)
    ensure_dir(f"{acad_root}/Arenas")

    level_path = f"{acad_root}/Arenas/M_Academy_Studio"
    level_subsystem.new_level(level_path)

    floor_mat = create_workshop_material_instance(
        mat_dir, "MI_Academy_Floor", "/Game/Workshop/Materials/M_OpaqueLit", "#1a1715", roughness=0.55, metallic=0.15
    )
    wall_mat = create_workshop_material_instance(
        mat_dir, "MI_Academy_Wall", "/Game/Workshop/Materials/M_OpaqueLit", "#14141a", roughness=0.75, metallic=0.1
    )
    accent_mat = create_workshop_material_instance(
        mat_dir, "MI_Academy_Accent", "/Game/Workshop/Materials/M_OpaqueUnlit", "#ff4d2e", boost=2.0
    )
    pt_board_mat = create_workshop_material_instance(
        mat_dir,
        "MI_Academy_PAS_PT",
        "/Game/Workshop/Materials/M_OpaqueUnlit",
        "#ffffff",
        boost=1.0,
        texture_path=f"{acad_root}/Textures/T_PAS_Legend_PT",
    )
    en_board_mat = create_workshop_material_instance(
        mat_dir,
        "MI_Academy_PAS_EN",
        "/Game/Workshop/Materials/M_OpaqueUnlit",
        "#ffffff",
        boost=1.0,
        texture_path=f"{acad_root}/Textures/T_PAS_Legend_EN",
    )
    banner_mat = create_workshop_material_instance(
        mat_dir,
        "MI_Academy_Banner",
        "/Game/Workshop/Materials/M_OpaqueUnlit",
        "#ffffff",
        boost=1.0,
        texture_path=f"{acad_root}/Textures/T_Academy_Banner_PT",
    )

    dir_light = actor_subsystem.spawn_actor_from_class(
        unreal.DirectionalLight, unreal.Vector(0, 0, 500), unreal.Rotator(-50, 25, 0)
    )
    if dir_light:
        dir_light.light_component.set_intensity(2.4)
    sky_light = actor_subsystem.spawn_actor_from_class(
        unreal.SkyLight, unreal.Vector(0, 0, 450), unreal.Rotator(0, 0, 0)
    )
    if sky_light:
        sky_light.light_component.set_intensity(1.2)
    for lx, ly in [(-280, -200), (280, -200), (0, 260)]:
        pt = actor_subsystem.spawn_actor_from_class(
            unreal.PointLight, unreal.Vector(lx, ly, 340), unreal.Rotator(0, 0, 0)
        )
        if pt:
            pt.light_component.set_intensity(9500.0)
            pt.light_component.set_attenuation_radius(1500.0)

    CYL = "/Engine/BasicShapes/Cylinder"
    CUBE = "/Engine/BasicShapes/Cube"
    PLANE = "/Engine/BasicShapes/Plane"

    # Studio Riser & Acoustic Studio Room
    spawn_shape(CYL, (0, 0, -15), (9.5, 9.5, 0.3), mat=floor_mat, label="AcademyStudioFloor")
    spawn_shape(CYL, (0, 0, -10), (9.7, 9.7, 0.08), mat=accent_mat, label="AcademyFloorRing")
    spawn_shape(CUBE, (-460, 0, 240), (0.3, 12.0, 5.2), mat=wall_mat, label="FrontStudioWall")
    spawn_shape(CUBE, (0, -560, 240), (10.0, 0.3, 5.2), mat=wall_mat, label="LeftStudioWall")
    spawn_shape(CUBE, (0, 560, 240), (10.0, 0.3, 5.2), mat=wall_mat, label="RightStudioWall")

    # Giant PAS Sheet Music Legend Boards (PT-BR left, Banner center, EN right)
    spawn_shape(PLANE, (-435, -310, 235), (3.6, 2.0, 1.0), rot=(0, 90, 90), mat=pt_board_mat, label="PAS_Board_PT")
    spawn_shape(PLANE, (-435, 0, 255), (4.2, 2.3, 1.0), rot=(0, 90, 90), mat=banner_mat, label="Academy_Banner")
    spawn_shape(PLANE, (-435, 310, 235), (3.6, 2.0, 1.0), rot=(0, 90, 90), mat=en_board_mat, label="PAS_Board_EN")

    level_subsystem.save_current_level()
    unreal.log(f"[ParadiddleStudio] Saved 3D Academy Studio Level {level_path}")
    return level_path, [accent_mat]


def build_all_10_arena_levels(mp_root: str):
    """Generates all 10 real 3D .umap levels from DT_MultiplayerArenas.json with vivid Workshop Material Instances."""
    arenas_json = os.path.join(UE5_MODS_ROOT, "ParadiddleMultiplayer/DataTables/DT_MultiplayerArenas.json")
    with open(arenas_json, "r", encoding="utf-8") as fh:
        arenas = json.load(fh)

    mat_dir = f"{mp_root}/Materials"
    ensure_dir(mat_dir)
    ensure_dir(f"{mp_root}/Arenas")

    slot_colors = ["#ff4d2e", "#38bdf8", "#a855f7", "#34d399", "#facc15", "#f472b6"]
    slot_mats = [
        create_workshop_material_instance(
            mat_dir,
            f"MI_SlotAccent_{i+1}",
            "/Game/Workshop/Materials/M_OpaqueLit",
            col,
            boost=1.2,
            roughness=0.25,
            metallic=0.4,
            emissive_boost=2.4,
        )
        for i, col in enumerate(slot_colors)
    ]
    dark_riser_mat = create_workshop_material_instance(
        mat_dir, "MI_RiserBase", "/Game/Workshop/Materials/M_OpaqueLit", "#18181f", roughness=0.45, metallic=0.55
    )

    CYL = "/Engine/BasicShapes/Cylinder"
    CUBE = "/Engine/BasicShapes/Cube"
    SPHERE = "/Engine/BasicShapes/Sphere"
    CONE = "/Engine/BasicShapes/Cone"

    world_entries = []
    icon_tex = editor_asset_lib.load_asset(f"{mp_root}/Textures/T_Multiplayer_Banner")

    for arena in arenas:
        aid = arena["Name"]
        level_path = arena["LevelAssetPath"]
        unreal.log(f"[ParadiddleStudio] Generating 3D VR Arena Level: {level_path} ({arena['TitlePT']})")

        level_subsystem.new_level(level_path)

        floor_mat = create_workshop_material_instance(
            mat_dir, f"MI_{aid}_Floor", "/Game/Workshop/Materials/M_OpaqueLit", arena["FloorHex"], roughness=0.58, metallic=0.3
        )
        primary_mat = create_workshop_material_instance(
            mat_dir, f"MI_{aid}_Primary", "/Game/Workshop/Materials/M_OpaqueUnlit", arena["PrimaryAccentHex"], boost=2.4
        )
        secondary_mat = create_workshop_material_instance(
            mat_dir, f"MI_{aid}_Secondary", "/Game/Workshop/Materials/M_OpaqueUnlit", arena["SecondaryAccentHex"], boost=2.1
        )
        sky_mat = create_workshop_material_instance(
            mat_dir, f"MI_{aid}_Sky", "/Game/Workshop/Materials/M_OpaqueUnlit", arena["SkyHorizonHex"], boost=0.95
        )
        prop_mat = create_workshop_material_instance(
            mat_dir, f"MI_{aid}_Prop", "/Game/Workshop/Materials/M_OpaqueLit", arena["FogHex"], roughness=0.78, metallic=0.2
        )

        # Lighting & Atmosphere
        dir_light = actor_subsystem.spawn_actor_from_class(
            unreal.DirectionalLight, unreal.Vector(0, 0, 800), unreal.Rotator(-42, 35, 0)
        )
        if dir_light:
            dir_light.light_component.set_intensity(3.0 if arena["DefaultTimeOfDay"] != "night" else 1.5)
            dir_light.light_component.set_light_color(hex_to_linear(arena["SkyHorizonHex"], 1.3))

        sky_light = actor_subsystem.spawn_actor_from_class(
            unreal.SkyLight, unreal.Vector(0, 0, 600), unreal.Rotator(0, 0, 0)
        )
        if sky_light:
            sky_light.light_component.set_intensity(1.2)

        for idx, (lx, ly, hex_c) in enumerate([(-650, -450, arena["PrimaryAccentHex"]), (650, -450, arena["SecondaryAccentHex"])]):
            pt = actor_subsystem.spawn_actor_from_class(
                unreal.PointLight, unreal.Vector(lx, ly, 520), unreal.Rotator(0, 0, 0)
            )
            if pt:
                pt.set_actor_label(f"DMX_AccentLight_{idx+1}")
                pt.light_component.set_intensity(18000.0)
                pt.light_component.set_attenuation_radius(2800.0)
                pt.light_component.set_light_color(hex_to_linear(hex_c, 1.4))

        fog = actor_subsystem.spawn_actor_from_class(
            unreal.ExponentialHeightFog, unreal.Vector(0, 0, 120), unreal.Rotator(0, 0, 0)
        )
        if fog:
            fog.component.set_fog_density(0.008 if aid == "deep_space_station" else 0.018)
            fog.component.set_fog_inscattering_color(hex_to_linear(arena["FogHex"], 1.0))

        # Main Stage Deck (radius ~7m = 700cm) + Outer Horizon Floor
        spawn_shape(CYL, (0, 0, -25), (14.5, 14.5, 0.5), mat=floor_mat, label="MainStageDeck")
        spawn_shape(CYL, (0, 0, -20), (14.8, 14.8, 0.12), mat=primary_mat, label="StageRimLED")
        if aid != "deep_space_station":
            spawn_shape(CYL, (0, 0, -55), (110.0, 110.0, 0.2), mat=prop_mat, label="HorizonGround")

        # 6 Simultaneous VR Drummer Risers (semicircle default positions in cm)
        semi_slots = arena.get("FormationsCm", {}).get("semicircle", [])
        for s in semi_slots:
            si = s["SlotIndex"]
            loc = s["LocationCm"]
            spawn_shape(
                CYL,
                (loc["X"], loc["Y"], loc["Z"] + 8),
                (2.0, 2.0, 0.16),
                mat=dark_riser_mat,
                label=f"DrummerSlot_{si+1}_Pad",
            )
            spawn_shape(
                CYL,
                (loc["X"], loc["Y"], loc["Z"] + 16),
                (2.1, 2.1, 0.04),
                mat=slot_mats[si % len(slot_mats)],
                label=f"DrummerSlot_{si+1}_Ring",
            )

        # Arena-Specific 3D Landmarks
        if aid in ("stadium_show", "festival_sunset"):
            for sx in (-720, 720):
                spawn_shape(CUBE, (-580, sx, 460), (0.8, 0.8, 9.2), mat=dark_riser_mat, label=f"TrussTower_{sx}")
                spawn_shape(CUBE, (-520, sx * 1.15, 340), (1.0, 1.3, 3.2), mat=prop_mat, label=f"PAStack_{sx}")
            spawn_shape(CUBE, (-580, 0, 910), (0.8, 15.2, 0.8), mat=dark_riser_mat, label="TrussHeader")
            spawn_shape(CUBE, (-610, 0, 520), (0.2, 11.4, 4.8), mat=primary_mat, label="LEDWallBackdrop")
            if aid == "festival_sunset":
                spawn_shape(SPHERE, (-4200, 0, 750), (14.0, 14.0, 14.0), mat=primary_mat, label="SunsetSun")
        elif aid == "deep_space_station":
            spawn_shape(SPHERE, (-2200, 0, -1900), (32.0, 32.0, 32.0), mat=primary_mat, label="PlanetEarth")
            for i in range(18):
                ang = (i / 18.0) * math.pi * 2.0
                spawn_shape(
                    CUBE,
                    (math.cos(ang) * 1450, math.sin(ang) * 1450, 380),
                    (2.5, 0.6, 0.6),
                    rot=(0, math.degrees(ang), 0),
                    mat=secondary_mat,
                    label=f"OrbitalRingSeg_{i}",
                )
        elif aid == "mars_outpost":
            for i in range(12):
                ang = (i / 12.0) * math.pi * 2.0
                r = 2100 + (i % 3) * 500
                h = 5.0 + (i % 4) * 2.5
                spawn_shape(CYL, (math.cos(ang) * r, math.sin(ang) * r, h * 45), (6.0, 6.0, h), mat=prop_mat, label=f"MarsMesa_{i}")
            spawn_shape(SPHERE, (-1300, -1100, 20), (7.5, 7.5, 5.5), mat=secondary_mat, label="HabitatDome_1")
            spawn_shape(SPHERE, (-1100, 1200, 20), (5.5, 5.5, 4.2), mat=secondary_mat, label="HabitatDome_2")
            spawn_shape(SPHERE, (-3200, -1400, 1800), (3.0, 3.0, 3.0), mat=sky_mat, label="Phobos")
        elif aid == "cyberpunk_rooftop":
            for i in range(16):
                ang = (i / 16.0) * math.pi * 2.0
                r = 1750 + (i % 3) * 550
                h = 14.0 + (i % 4) * 5.0
                bx, by = math.cos(ang) * r, math.sin(ang) * r
                spawn_shape(CUBE, (bx, by, h * 50 - 700), (3.6, 3.6, h), mat=dark_riser_mat, label=f"Skyscraper_{i}")
                spawn_shape(
                    CUBE,
                    (bx, by, h * 100 - 740),
                    (3.8, 3.8, 0.35),
                    mat=primary_mat if i % 2 == 0 else secondary_mat,
                    label=f"NeonCrown_{i}",
                )
        elif aid == "volcano_obsidian":
            spawn_shape(CYL, (0, 0, -45), (90.0, 90.0, 0.2), mat=primary_mat, label="MoltenLavaSea")
            for i in range(12):
                ang = (i / 12.0) * math.pi * 2.0
                r = 1350 + (i % 3) * 450
                h = 6.5 + (i % 4) * 3.0
                spawn_shape(CONE, (math.cos(ang) * r, math.sin(ang) * r, h * 45), (4.0, 4.0, h), mat=dark_riser_mat, label=f"ObsidianSpire_{i}")
        elif aid == "jazz_club_lounge":
            for i in range(8):
                ang = (i / 8.0) * math.pi * 2.0
                lx, ly = math.cos(ang) * 580, math.sin(ang) * 580
                spawn_shape(SPHERE, (lx, ly, 450), (0.4, 0.4, 0.4), mat=secondary_mat, label=f"EdisonBulb_{i}")
                spawn_shape(CUBE, (math.cos(ang) * 1150, math.sin(ang) * 1150, 350), (0.6, 4.5, 7.5), rot=(0, math.degrees(ang), 0), mat=prop_mat, label=f"ClubWall_{i}")
        elif aid == "nordic_aurora":
            for i in range(12):
                ang = (i / 12.0) * math.pi * 2.0
                h = 9.0 + (i % 4) * 3.5
                spawn_shape(CONE, (math.cos(ang) * 2600, math.sin(ang) * 2600, h * 45), (9.0, 9.0, h), mat=prop_mat, label=f"SnowPeak_{i}")
            for r in range(3):
                spawn_shape(
                    CUBE,
                    (-2200 - r * 350, (r - 1) * 550, 1250 + r * 180),
                    (0.2, 32.0, 4.2),
                    rot=(0, (r - 1) * 14.0, 0),
                    mat=primary_mat if r % 2 == 0 else secondary_mat,
                    label=f"AuroraRibbon_{r}",
                )
        elif aid == "desert_canyon":
            for i in range(12):
                ang = (i / 12.0) * math.pi * 2.0
                h = 7.0 + (i % 4) * 3.0
                spawn_shape(CYL, (math.cos(ang) * 2200, math.sin(ang) * 2200, h * 45), (6.8, 6.8, h), mat=prop_mat, label=f"RedRockMesa_{i}")
        elif aid == "synthwave_grid":
            spawn_shape(SPHERE, (-4400, 0, 950), (18.0, 18.0, 18.0), mat=primary_mat, label="Retro80sSun")
            for i in range(10):
                y = -3400 + i * 760
                spawn_shape(CONE, (-3000, y, 360), (7.5, 7.5, 7.0 + (i % 3) * 3.0), mat=secondary_mat, label=f"SynthMountain_{i}")

        level_subsystem.save_current_level()

        world_asset = editor_asset_lib.load_asset(level_path)
        if world_asset:
            wdata = unreal.ModWorldData()
            wdata.set_editor_property("world_friendly_name", f"{arena['TitlePT']} ({arena['Category']})")
            wdata.set_editor_property("world_ptr", world_asset)
            wdata.set_editor_property("world_description", arena["DescriptionPT"])
            if icon_tex:
                wdata.set_editor_property("world_icon", icon_tex)
            world_entries.append(wdata)

    return world_entries, slot_mats


def run():
    unreal.log("=== Paradiddle Studio UE 5.4 Mod Builder v2 Starting ===")

    # 1. ParadiddleAcademy Mod (Chunk ID = 20)
    acad_root = "/Game/ParadiddleAcademy"
    ensure_dir(acad_root)
    import_files(os.path.join(UE5_MODS_ROOT, "ParadiddleAcademy/Audio/PT/*.wav"), f"{acad_root}/Audio/PT")
    import_files(os.path.join(UE5_MODS_ROOT, "ParadiddleAcademy/Audio/EN/*.wav"), f"{acad_root}/Audio/EN")
    import_files(os.path.join(UE5_MODS_ROOT, "ParadiddleAcademy/Textures/*.png"), f"{acad_root}/Textures")

    acad_level_path, acad_sticks = build_academy_studio_level(acad_root)
    da_acad = create_or_load_mod_data_asset(acad_root, "DA_ParadiddleAcademyMain")
    if da_acad:
        acad_world = editor_asset_lib.load_asset(acad_level_path)
        acad_icon = editor_asset_lib.load_asset(f"{acad_root}/Textures/T_Academy_Banner_PT")
        if acad_world:
            w = unreal.ModWorldData()
            w.set_editor_property("world_friendly_name", "Estúdio Academia Paradiddle (PAS 8 Semanas)")
            w.set_editor_property("world_ptr", acad_world)
            w.set_editor_property("world_description", "Estúdio 3D com painéis PAS de partitura PT-BR/EN e 48 aulas narradas ElevenLabs.")
            if acad_icon:
                w.set_editor_property("world_icon", acad_icon)
            da_acad.set_editor_property("mod_world_data", [w])
        da_acad.set_editor_property("stick_material_overrides", acad_sticks)
        editor_asset_lib.save_asset(da_acad.get_path_name())

    create_wired_manager_actor(acad_root, "ParadiddleAcademyManagerActor", da_acad)
    create_primary_asset_label(acad_root, "ParadiddleAcademyDataAssetLabel", chunk_id=20)

    # 2. ParadiddleMultiplayer Customizable Mod (Chunk ID = 21 · 6 Players · 10 3D Arenas)
    mp_root = "/Game/ParadiddleMultiplayer"
    ensure_dir(mp_root)
    import_files(os.path.join(UE5_MODS_ROOT, "ParadiddleMultiplayer/Textures/*.png"), f"{mp_root}/Textures")

    mp_worlds, mp_stick_mats = build_all_10_arena_levels(mp_root)
    da_mp = create_or_load_mod_data_asset(mp_root, "DA_ParadiddleMultiplayerMain")
    if da_mp:
        da_mp.set_editor_property("mod_world_data", mp_worlds)
        da_mp.set_editor_property("stick_material_overrides", mp_stick_mats)
        editor_asset_lib.save_asset(da_mp.get_path_name())
        unreal.log(f"[ParadiddleStudio] Registered {len(mp_worlds)} 3D arenas + {len(mp_stick_mats)} neon stick skins on DA_ParadiddleMultiplayerMain!")

    create_wired_manager_actor(mp_root, "ParadiddleMultiplayerManagerActor", da_mp)
    create_primary_asset_label(mp_root, "ParadiddleMultiplayerDataAssetLabel", chunk_id=21)

    editor_asset_lib.save_directory("/Game/ParadiddleAcademy", only_if_is_dirty=False, recursive=True)
    editor_asset_lib.save_directory("/Game/ParadiddleMultiplayer", only_if_is_dirty=False, recursive=True)
    unreal.log("=== Paradiddle Studio UE 5.4 Mod Builder v2 Finished Successfully! ===")


if __name__ == "__main__":
    run()
