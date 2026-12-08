#!/usr/bin/env python3
"""
Generates high-craft 2D cartoon sports spritesheets, pitch markings, goals,
ball frames, effects, club crests, and real WAV audio files into public/assets/.
Uses ImageMagick `convert` for crisp anti-aliased RGBA PNGs and Python `wave` for audio.
"""

import math
import os
import random
import shutil
import struct
import subprocess
import wave
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "public", "assets")

DIRS = [
    os.path.join(ASSETS, "players"),
    os.path.join(ASSETS, "pitch"),
    os.path.join(ASSETS, "ui", "crests"),
    os.path.join(ASSETS, "effects"),
    os.path.join(ASSETS, "audio"),
]
for d in DIRS:
    os.makedirs(d, exist_ok=True)


def run_convert(args):
    subprocess.run(["convert"] + args, check=True)


# ---------------------------------------------------------------------------
# 1. Copy generated high-res JPG backdrops & turf into public/assets/
# ---------------------------------------------------------------------------
GENERATED_MAP = {
    "pitch_turf_day_1796755695294.jpg": os.path.join(ASSETS, "pitch", "pitch_turf_day.jpg"),
    "pitch_turf_night_1796755696491.jpg": os.path.join(ASSETS, "pitch", "pitch_turf_night.jpg"),
    "stadium_crowd_stands_1796755698329.jpg": os.path.join(ASSETS, "pitch", "stadium_crowd_stands.jpg"),
    "hero_stadium_backdrop_1796755695725.jpg": os.path.join(ASSETS, "ui", "hero_stadium_backdrop.jpg"),
    "menu_trophy_cup_1796755697297.jpg": os.path.join(ASSETS, "ui", "menu_trophy_cup.jpg"),
}

for src_name, dst_path in GENERATED_MAP.items():
    src_path = os.path.join(ROOT, "src", "assets", "images", src_name)
    if os.path.exists(src_path):
        shutil.copy2(src_path, dst_path)


# ---------------------------------------------------------------------------
# 2. Club Kits & Crests Definitions (Brasileirão, Premier League, Europa)
# ---------------------------------------------------------------------------
CLUBS = [
    # Brasileirão
    {"id": "fla", "abbr": "FLA", "primary": "#D91E2A", "secondary": "#141418", "trim": "#F8FAFC", "shorts": "#141418", "pattern": "hoops", "crest": "stripes_v"},
    {"id": "pal", "abbr": "PAL", "primary": "#0C7A43", "secondary": "#FFFFFF", "trim": "#D4AF37", "shorts": "#FFFFFF", "pattern": "solid", "crest": "shield_band"},
    {"id": "cam", "abbr": "CAM", "primary": "#18181B", "secondary": "#F8FAFC", "trim": "#D4AF37", "shorts": "#18181B", "pattern": "stripes", "crest": "stripes_v"},
    {"id": "sao", "abbr": "SAO", "primary": "#F8FAFC", "secondary": "#DC2626", "trim": "#111827", "shorts": "#F8FAFC", "pattern": "chest_band", "crest": "tricolor"},
    {"id": "bot", "abbr": "BOT", "primary": "#1E293B", "secondary": "#F8FAFC", "trim": "#94A3B8", "shorts": "#111827", "pattern": "stripes", "crest": "stripes_star"},
    {"id": "cor", "abbr": "COR", "primary": "#F8FAFC", "secondary": "#18181B", "trim": "#D4AF37", "shorts": "#18181B", "pattern": "shoulder", "crest": "circle_band"},
    # Premier League
    {"id": "mci", "abbr": "MCI", "primary": "#58B4E5", "secondary": "#FFFFFF", "trim": "#1C2C5B", "shorts": "#FFFFFF", "pattern": "solid", "crest": "circle_sky"},
    {"id": "ars", "abbr": "ARS", "primary": "#EF0107", "secondary": "#FFFFFF", "trim": "#063672", "shorts": "#FFFFFF", "pattern": "sleeves", "crest": "shield_cannon"},
    {"id": "liv", "abbr": "LIV", "primary": "#C8102E", "secondary": "#F6EB61", "trim": "#00B2A9", "shorts": "#C8102E", "pattern": "solid", "crest": "shield_flame"},
    {"id": "che", "abbr": "CHE", "primary": "#034694", "secondary": "#FFFFFF", "trim": "#DBA111", "shorts": "#034694", "pattern": "solid", "crest": "circle_royal"},
    {"id": "mun", "abbr": "MUN", "primary": "#DA291C", "secondary": "#111827", "trim": "#FBE122", "shorts": "#111827", "pattern": "solid", "crest": "shield_split"},
    {"id": "tot", "abbr": "TOT", "primary": "#F8FAFC", "secondary": "#132257", "trim": "#60A5FA", "shorts": "#132257", "pattern": "shoulder", "crest": "shield_navy"},
    # Europa ("e tals")
    {"id": "rma", "abbr": "RMA", "primary": "#FAFAFA", "secondary": "#F59E0B", "trim": "#1D4ED8", "shorts": "#FAFAFA", "pattern": "sash", "crest": "circle_crown"},
    {"id": "bar", "abbr": "BAR", "primary": "#004D98", "secondary": "#A50044", "trim": "#EDBB00", "shorts": "#004D98", "pattern": "stripes", "crest": "shield_barca"},
    {"id": "bay", "abbr": "BAY", "primary": "#DC052D", "secondary": "#FFFFFF", "trim": "#0066B2", "shorts": "#DC052D", "pattern": "stripes", "crest": "circle_diamond"},
    {"id": "psg", "abbr": "PSG", "primary": "#004170", "secondary": "#DA291C", "trim": "#FFFFFF", "shorts": "#004170", "pattern": "center_band", "crest": "circle_tower"},
]

GK_KITS = [
    {"id": "gk_orange", "primary": "#F97316", "secondary": "#1E293B", "trim": "#FEF08A", "shorts": "#1E293B", "pattern": "solid", "glove": "#FDE047"},
    {"id": "gk_lime", "primary": "#84CC16", "secondary": "#14532D", "trim": "#FFFFFF", "shorts": "#14532D", "pattern": "solid", "glove": "#FFFFFF"},
    {"id": "gk_purple", "primary": "#9333EA", "secondary": "#1E1B4B", "trim": "#FDE047", "shorts": "#1E1B4B", "pattern": "solid", "glove": "#38BDF8"},
    {"id": "gk_cyan", "primary": "#06B6D4", "secondary": "#0F172A", "trim": "#F8FAFC", "shorts": "#0F172A", "pattern": "solid", "glove": "#FACC15"},
]


def build_player_frame_mvg(cx, cy, pose, kit, is_gk=False):
    """
    Generates ImageMagick MVG draw commands for a single 96x96 top-down player body frame.
    Player faces RIGHT (+X). Head is rendered on a separate layer for varied hair/skin.
    """
    primary = kit["primary"]
    secondary = kit["secondary"]
    trim = kit["trim"]
    shorts = kit["shorts"]
    pattern = kit["pattern"]
    hand_col = kit.get("glove", "#E5B89B") if is_gk else "#E5B89B"
    outline = "#0F172A"

    cmds = []

    def add(s):
        cmds.append(s)

    # Pose kinematics: leg_l, leg_r, arm_l, arm_r, torso_rot, body_dx, body_dy, slide
    leg_l = pose.get("leg_l", 0.0)
    leg_r = pose.get("leg_r", 0.0)
    arm_l = pose.get("arm_l", 0.0)
    arm_r = pose.get("arm_r", 0.0)
    arm_spread = pose.get("arm_spread", 0.0)  # outward Y offset for celebrate/GK
    torso_dx = pose.get("dx", 0.0)
    torso_dy = pose.get("dy", 0.0)
    slide = pose.get("slide", False)
    dive = pose.get("dive", False)

    bx = cx + torso_dx
    by = cy + torso_dy

    if slide:
        # Horizontal slide tackle pose facing +X: extended front leg, bent trailing leg, wide arms
        # Trailing bent leg
        add(f'fill {shorts} stroke {outline} stroke-width 2 roundrectangle {bx-18:.1f},{by-13:.1f} {bx-2:.1f},{by-2:.1f} 4,4')
        add(f'fill {primary} stroke {outline} stroke-width 1.5 roundrectangle {bx-22:.1f},{by-15:.1f} {bx-10:.1f},{by-6:.1f} 3,3')
        # Extended tackling leg + cleat
        add(f'fill {shorts} stroke {outline} stroke-width 2 roundrectangle {bx+2:.1f},{by+1:.1f} {bx+18:.1f},{by+12:.1f} 4,4')
        add(f'fill {primary} stroke {outline} stroke-width 1.8 roundrectangle {bx+14:.1f},{by+2:.1f} {bx+29:.1f},{by+11:.1f} 4,4')
        add(f'fill "#FFFFFF" stroke {outline} stroke-width 1.8 roundrectangle {bx+26:.1f},{by+2:.1f} {bx+36:.1f},{by+11:.1f} 4,4')
        # Arms flung for balance
        add(f'fill {primary} stroke {outline} stroke-width 2 roundrectangle {bx-14:.1f},{by-24:.1f} {bx-2:.1f},{by-13:.1f} 4,4')
        add(f'fill {hand_col} stroke {outline} stroke-width 1.5 circle {bx-14:.1f},{by-21:.1f} {bx-10:.1f},{by-21:.1f}')
        add(f'fill {primary} stroke {outline} stroke-width 2 roundrectangle {bx-10:.1f},{by+12:.1f} {bx+4:.1f},{by+22:.1f} 4,4')
        add(f'fill {hand_col} stroke {outline} stroke-width 1.5 circle {bx+4:.1f},{by+20:.1f} {bx+8:.1f},{by+20:.1f}')
    elif dive:
        # Goalkeeper diving reach along +X / slight Y
        add(f'fill {shorts} stroke {outline} stroke-width 2 roundrectangle {bx-22:.1f},{by-10:.1f} {bx-4:.1f},{by+10:.1f} 5,5')
        add(f'fill {primary} stroke {outline} stroke-width 1.5 roundrectangle {bx-31:.1f},{by-9:.1f} {bx-19:.1f},{by-1:.1f} 3,3')
        add(f'fill {primary} stroke {outline} stroke-width 1.5 roundrectangle {bx-30:.1f},{by+1:.1f} {bx-18:.1f},{by+9:.1f} 3,3')
        add(f'fill "#111827" stroke {outline} stroke-width 1.5 roundrectangle {bx-36:.1f},{by-9:.1f} {bx-29:.1f},{by-1:.1f} 3,3')
        add(f'fill "#111827" stroke {outline} stroke-width 1.5 roundrectangle {bx-35:.1f},{by+1:.1f} {bx-28:.1f},{by+9:.1f} 3,3')
        # Outstretched arms + bright GK gloves
        add(f'fill {primary} stroke {outline} stroke-width 2 roundrectangle {bx+6:.1f},{by-15:.1f} {bx+27:.1f},{by-6:.1f} 4,4')
        add(f'fill {primary} stroke {outline} stroke-width 2 roundrectangle {bx+6:.1f},{by+6:.1f} {bx+27:.1f},{by+15:.1f} 4,4')
        add(f'fill {hand_col} stroke {outline} stroke-width 2 roundrectangle {bx+24:.1f},{by-16:.1f} {bx+35:.1f},{by-5:.1f} 4,4')
        add(f'fill {hand_col} stroke {outline} stroke-width 2 roundrectangle {bx+24:.1f},{by+5:.1f} {bx+35:.1f},{by+16:.1f} 4,4')
    else:
        # Left leg (upper in top-down)
        if abs(leg_l) > 1.5:
            lx0 = bx + (leg_l if leg_l > 0 else leg_l - 8)
            lx1 = lx0 + 13
            sock_x = lx1 - 3 if leg_l > 0 else lx0 + 3
            add(f'fill {primary} stroke {outline} stroke-width 1.8 roundrectangle {bx-4:.1f},{by-12:.1f} {bx+leg_l+6 if leg_l>0 else bx+4:.1f},{by-3:.1f} 4,4')
            boot_x = bx + leg_l + 6 if leg_l > 0 else bx + leg_l - 6
            add(f'fill "#1E293B" stroke {outline} stroke-width 1.6 roundrectangle {boot_x-5:.1f},{by-11:.1f} {boot_x+5:.1f},{by-3:.1f} 3,3')
            add(f'fill {trim} stroke none roundrectangle {boot_x+1 if leg_l>0 else boot_x-4:.1f},{by-10:.1f} {boot_x+4 if leg_l>0 else boot_x-1:.1f},{by-4:.1f} 1,1')
        # Right leg (lower in top-down)
        if abs(leg_r) > 1.5:
            add(f'fill {primary} stroke {outline} stroke-width 1.8 roundrectangle {bx-4:.1f},{by+3:.1f} {bx+leg_r+6 if leg_r>0 else bx+4:.1f},{by+12:.1f} 4,4')
            boot_x = bx + leg_r + 6 if leg_r > 0 else bx + leg_r - 6
            add(f'fill "#1E293B" stroke {outline} stroke-width 1.6 roundrectangle {boot_x-5:.1f},{by+3:.1f} {boot_x+5:.1f},{by+11:.1f} 3,3')
            add(f'fill {trim} stroke none roundrectangle {boot_x+1 if leg_r>0 else boot_x-4:.1f},{by+4:.1f} {boot_x+4 if leg_r>0 else boot_x-1:.1f},{by+10:.1f} 1,1')

        # Shorts
        add(f'fill {shorts} stroke {outline} stroke-width 2 roundrectangle {bx-13:.1f},{by-14:.1f} {bx+6:.1f},{by+14:.1f} 5,5')

        # Arms (left = top -Y, right = bottom +Y)
        sleeve_col = secondary if pattern == "sleeves" else primary
        # Left arm
        aly = by - 19 - arm_spread
        alx = bx + arm_l
        add(f'fill {hand_col} stroke {outline} stroke-width 1.8 roundrectangle {alx-5:.1f},{aly-4:.1f} {alx+12:.1f},{aly+4:.1f} 4,4')
        add(f'fill {sleeve_col} stroke {outline} stroke-width 1.8 roundrectangle {bx-7:.1f},{by-21-arm_spread*0.4:.1f} {bx+5:.1f},{by-11:.1f} 4,4')
        # Right arm
        ary = by + 19 + arm_spread
        arx = bx + arm_r
        add(f'fill {hand_col} stroke {outline} stroke-width 1.8 roundrectangle {arx-5:.1f},{ary-4:.1f} {arx+12:.1f},{ary+4:.1f} 4,4')
        add(f'fill {sleeve_col} stroke {outline} stroke-width 1.8 roundrectangle {bx-7:.1f},{by+11:.1f} {bx+5:.1f},{by+21+arm_spread*0.4:.1f} 4,4')

    # Torso / Jersey (drawn over arms/shorts)
    tx0, ty0, tx1, ty1 = bx - 11, by - 16, bx + 10, by + 16
    add(f'fill {primary} stroke {outline} stroke-width 2.2 roundrectangle {tx0:.1f},{ty0:.1f} {tx1:.1f},{ty1:.1f} 8,8')

    # Kit Pattern Details inside torso (clipped visually inside bounds)
    if pattern == "stripes":
        for dy_s in (-10, -2, 6):
            add(f'fill {secondary} stroke none rectangle {tx0+2:.1f},{by+dy_s:.1f} {tx1-2:.1f},{by+dy_s+4:.1f}')
    elif pattern == "hoops":
        for dx_s in (-6, 2):
            add(f'fill {secondary} stroke none rectangle {bx+dx_s:.1f},{ty0+2:.1f} {bx+dx_s+4:.1f},{ty1-2:.1f}')
    elif pattern == "chest_band":
        add(f'fill {secondary} stroke none rectangle {bx-2:.1f},{ty0+2:.1f} {bx+3:.1f},{ty1-2:.1f}')
        add(f'fill {trim} stroke none rectangle {bx+3:.1f},{ty0+2:.1f} {bx+6:.1f},{ty1-2:.1f}')
    elif pattern == "shoulder":
        add(f'fill {secondary} stroke none rectangle {tx0+2:.1f},{ty0+2:.1f} {tx1-2:.1f},{ty0+7:.1f}')
        add(f'fill {secondary} stroke none rectangle {tx0+2:.1f},{ty1-7:.1f} {tx1-2:.1f},{ty1-2:.1f}')
    elif pattern == "sash":
        add(f'fill {secondary} stroke none polygon {tx0+2:.1f},{ty0+3:.1f} {tx0+7:.1f},{ty0+3:.1f} {tx1-2:.1f},{ty1-3:.1f} {tx1-7:.1f},{ty1-3:.1f}')
    elif pattern == "center_band":
        add(f'fill {secondary} stroke none rectangle {tx0+2:.1f},{by-5:.1f} {tx1-2:.1f},{by+5:.1f}')
        add(f'fill {trim} stroke none rectangle {tx0+2:.1f},{by-6:.1f} {tx1-2:.1f},{by-4:.1f}')
        add(f'fill {trim} stroke none rectangle {tx0+2:.1f},{by+4:.1f} {tx1-2:.1f},{by+6:.1f}')

    # Re-stroke crisp torso outline so internal pattern strips stay clean inside border
    add(f'fill none stroke {outline} stroke-width 2.2 roundrectangle {tx0:.1f},{ty0:.1f} {tx1:.1f},{ty1:.1f} 8,8')
    # Collar / shoulder trim accent
    add(f'fill {trim} stroke {outline} stroke-width 1.2 circle {bx+3:.1f},{by:.1f} {bx+7:.1f},{by:.1f}')

    return cmds


POSES = [
    # Row 0: Idle 0, Idle 1, Celebrate 0, Celebrate 1, Ready, GK Ready
    {"leg_l": 0, "leg_r": 0, "arm_l": 2, "arm_r": 2},
    {"leg_l": 1.5, "leg_r": -1.5, "arm_l": 3, "arm_r": 1, "dx": 0.5},
    {"leg_l": 3, "leg_r": -3, "arm_l": 8, "arm_r": 8, "arm_spread": 5, "dx": 1},
    {"leg_l": -3, "leg_r": 3, "arm_l": 12, "arm_r": 12, "arm_spread": 7, "dx": 2},
    {"leg_l": 4, "leg_r": -4, "arm_l": 5, "arm_r": -2},
    {"leg_l": 2, "leg_r": 2, "arm_l": 9, "arm_r": 9, "arm_spread": 6},
    # Row 1: Run / Sprint cycle (6 frames)
    {"leg_l": 12, "leg_r": -10, "arm_l": -7, "arm_r": 9, "dx": 1},
    {"leg_l": 7, "leg_r": -5, "arm_l": -3, "arm_r": 5, "dx": 0.5},
    {"leg_l": -2, "leg_r": 3, "arm_l": 3, "arm_r": -2, "dx": 0},
    {"leg_l": -10, "leg_r": 12, "arm_l": 9, "arm_r": -7, "dx": 1},
    {"leg_l": -5, "leg_r": 7, "arm_l": 5, "arm_r": -3, "dx": 0.5},
    {"leg_l": 3, "leg_r": -2, "arm_l": -2, "arm_r": 3, "dx": 0},
    # Row 2: Dribble (0,1), Pass (2,3), Power Kick (4,5)
    {"leg_l": 8, "leg_r": -4, "arm_l": 2, "arm_r": 6, "dx": 1},
    {"leg_l": -3, "leg_r": 10, "arm_l": 6, "arm_r": 2, "dx": 2},
    {"leg_l": -4, "leg_r": 13, "arm_l": 8, "arm_r": -5, "dx": 2},
    {"leg_l": 2, "leg_r": 17, "arm_l": 10, "arm_r": -7, "dx": 3},
    {"leg_l": 5, "leg_r": -13, "arm_l": 10, "arm_r": -8, "dx": -1},
    {"leg_l": -3, "leg_r": 21, "arm_l": 11, "arm_r": -9, "dx": 4},
    # Row 3: Standing Tackle (0,1), Slide Tackle (2,3), GK Dive (4,5)
    {"leg_l": 14, "leg_r": -6, "arm_l": -4, "arm_r": 10, "dx": 3},
    {"leg_l": 18, "leg_r": -9, "arm_l": -6, "arm_r": 12, "dx": 4},
    {"slide": True, "dx": -2, "dy": -1},
    {"slide": True, "dx": 3, "dy": 0},
    {"dive": True, "dx": -1, "dy": 0},
    {"dive": True, "dx": 3, "dy": 0},
]


def generate_kit_sheet(kit, out_path, is_gk=False):
    # 6 cols x 4 rows of 96x96 = 576x384
    mvg_lines = []
    for idx, pose in enumerate(POSES):
        col = idx % 6
        row = idx // 6
        cx = col * 96 + 48
        cy = row * 96 + 48
        mvg_lines.extend(build_player_frame_mvg(cx, cy, pose, kit, is_gk=is_gk))

    mvg_path = out_path + ".mvg"
    with open(mvg_path, "w") as f:
        f.write("\n".join(mvg_lines))

    run_convert(["-size", "576x384", "xc:none", "-antialias", "-draw", f"@{mvg_path}", out_path])
    os.remove(mvg_path)


def generate_heads_sheet(out_path):
    # 6 distinct player head/hair styles in a 384x64 horizontal strip (64x64 each)
    styles = [
        {"skin": "#F3C6A5", "hair": "#1E1B18", "style": "short"},
        {"skin": "#C68642", "hair": "#111111", "style": "fade"},
        {"skin": "#8D5524", "hair": "#141414", "style": "afro"},
        {"skin": "#F7D3BA", "hair": "#D4A017", "style": "swept"},
        {"skin": "#E0AC69", "hair": "#4B2E1E", "style": "buzz"},
        {"skin": "#5C3824", "hair": "#111111", "style": "braids"},
    ]
    cmds = []
    for i, st in enumerate(styles):
        cx = i * 64 + 34
        cy = 32
        skin = st["skin"]
        hair = st["hair"]
        outline = "#0F172A"
        # Ears
        cmds.append(f'fill {skin} stroke {outline} stroke-width 1.6 circle {cx-1:.1f},{cy-11:.1f} {cx-1:.1f},{cy-8:.1f}')
        cmds.append(f'fill {skin} stroke {outline} stroke-width 1.6 circle {cx-1:.1f},{cy+11:.1f} {cx-1:.1f},{cy+8:.1f}')
        # Head facing +X
        cmds.append(f'fill {skin} stroke {outline} stroke-width 2.0 circle {cx:.1f},{cy:.1f} {cx+11:.1f},{cy:.1f}')
        # Hair cap shifted slightly back (-X) so forehead/face shows on +X
        if st["style"] == "afro":
            cmds.append(f'fill {hair} stroke {outline} stroke-width 1.8 circle {cx-3:.1f},{cy:.1f} {cx+7:.1f},{cy:.1f}')
        elif st["style"] == "swept":
            cmds.append(f'fill {hair} stroke {outline} stroke-width 1.6 ellipse {cx-3:.1f},{cy:.1f} 10,11 0,360')
            cmds.append(f'fill {hair} stroke none ellipse {cx+1:.1f},{cy-3:.1f} 6,5 0,360')
        elif st["style"] == "fade":
            cmds.append(f'fill {hair} stroke {outline} stroke-width 1.6 ellipse {cx-3:.1f},{cy:.1f} 8,9 0,360')
        elif st["style"] == "braids":
            cmds.append(f'fill {hair} stroke {outline} stroke-width 1.6 ellipse {cx-3:.1f},{cy:.1f} 9,10 0,360')
            for dy in (-6, 0, 6):
                cmds.append(f'fill {hair} stroke {outline} stroke-width 1.2 roundrectangle {cx-14:.1f},{cy+dy-2:.1f} {cx-6:.1f},{cy+dy+2:.1f} 2,2')
        else:
            cmds.append(f'fill {hair} stroke {outline} stroke-width 1.6 ellipse {cx-3:.1f},{cy:.1f} 9,10 0,360')

    mvg_path = out_path + ".mvg"
    with open(mvg_path, "w") as f:
        f.write("\n".join(cmds))
    run_convert(["-size", "384x64", "xc:none", "-antialias", "-draw", f"@{mvg_path}", out_path])
    os.remove(mvg_path)


def generate_crest(club, out_path):
    p = club["primary"]
    s = club["secondary"]
    t = club["trim"]
    ctype = club["crest"]
    outline = "#0F172A"
    cmds = []

    if ctype.startswith("circle"):
        cmds.append(f'fill {p} stroke {outline} stroke-width 4 circle 64,64 64,118')
        cmds.append(f'fill none stroke {t} stroke-width 4 circle 64,64 64,110')
        if ctype == "circle_band":
            cmds.append(f'fill {s} stroke none rectangle 14,52 114,76')
        elif ctype == "circle_diamond":
            cmds.append(f'fill {s} stroke none polygon 64,24 94,64 64,104 34,64')
        elif ctype == "circle_crown":
            cmds.append(f'fill {s} stroke none polygon 38,34 48,18 64,30 80,18 90,34')
            cmds.append(f'fill {t} stroke none polygon 32,48 96,76 90,88 26,60')
        elif ctype == "circle_tower":
            cmds.append(f'fill {s} stroke none polygon 64,26 84,96 44,96')
        else:
            cmds.append(f'fill {s} stroke none circle 64,64 64,86')
        cmds.append(f'fill none stroke {t} stroke-width 4 circle 64,64 64,110')
        cmds.append(f'fill none stroke {outline} stroke-width 5 circle 64,64 64,118')
        cmds.append('fill "rgba(255,255,255,0.16)" stroke none roundrectangle 28,22 100,34 6,6')

        mvg_path = out_path + ".mvg"
        with open(mvg_path, "w") as f:
            f.write("\n".join(cmds))
        run_convert(["-size", "128x128", "xc:none", "-antialias", "-draw", f"@{mvg_path}", out_path])
        os.remove(mvg_path)
    else:
        # Classic athletic shield silhouette with proper mask clipping for stripes/bands
        shield_poly = "20,16 108,16 108,68 64,114 20,68"
        inner_poly = "26,22 102,22 102,65 64,106 26,65"
        mask_path = out_path + ".mask.png"
        fill_path = out_path + ".fill.png"
        border_path = out_path + ".border.png"

        run_convert(["-size", "128x128", "xc:none", "-antialias", "-fill", "#FFFFFF", "-draw", f"polygon {inner_poly}", mask_path])

        fill_cmds = [f'fill {p} stroke none rectangle 0,0 128,128']
        if ctype == "stripes_v":
            for sx in (34, 58, 82):
                fill_cmds.append(f'fill {s} stroke none rectangle {sx},16 {sx+13},114')
        elif ctype == "stripes_star":
            for sx in (36, 59, 82):
                fill_cmds.append(f'fill {s} stroke none rectangle {sx},16 {sx+11},114')
            fill_cmds.append(f'fill {t} stroke {outline} stroke-width 1.5 polygon 64,34 69,46 82,46 72,54 76,66 64,58 52,66 56,54 46,46 59,46')
        elif ctype == "tricolor":
            fill_cmds.append(f'fill {s} stroke none rectangle 18,16 110,46')
            fill_cmds.append(f'fill {t} stroke none rectangle 18,74 110,114')
        elif ctype == "shield_band":
            fill_cmds.append(f'fill {s} stroke none rectangle 18,28 110,50')
            fill_cmds.append(f'fill {t} stroke none circle 64,74 64,88')
        elif ctype == "shield_barca":
            fill_cmds.append(f'fill {s} stroke none rectangle 18,16 64,58')
            fill_cmds.append(f'fill {t} stroke none rectangle 64,16 110,58')
            for sx in (32, 54, 76):
                fill_cmds.append(f'fill {s} stroke none rectangle {sx},58 {sx+11},114')
        elif ctype == "shield_split":
            fill_cmds.append(f'fill {s} stroke none rectangle 64,16 110,114')
        else:
            fill_cmds.append(f'fill {s} stroke none polygon 48,28 80,28 80,68 64,90 48,68')
        fill_cmds.append('fill "rgba(255,255,255,0.16)" stroke none roundrectangle 28,20 100,32 6,6')

        mvg_fill = out_path + ".fill.mvg"
        with open(mvg_fill, "w") as f:
            f.write("\n".join(fill_cmds))
        run_convert(["-size", "128x128", "xc:none", "-antialias", "-draw", f"@{mvg_fill}", fill_path])

        border_cmds = [
            f'fill none stroke {outline} stroke-width 9 polygon {shield_poly}',
            f'fill none stroke {t} stroke-width 3 polygon {inner_poly}',
        ]
        mvg_border = out_path + ".border.mvg"
        with open(mvg_border, "w") as f:
            f.write("\n".join(border_cmds))
        run_convert(["-size", "128x128", "xc:none", "-antialias", "-draw", f"@{mvg_border}", border_path])

        # Composite: clipped fill + border
        run_convert([fill_path, mask_path, "-compose", "DstIn", "-composite", border_path, "-compose", "Over", "-composite", out_path])
        for tmp in (mask_path, fill_path, border_path, mvg_fill, mvg_border):
            if os.path.exists(tmp):
                os.remove(tmp)


# ---------------------------------------------------------------------------
# 3. Pitch Lines, Goals, Animated Nets, Ball, Shadows, Effects
# ---------------------------------------------------------------------------
def generate_pitch_and_goals():
    # World pitch dimensions: 2000 x 1240 (160px margin around 1680 x 920 playable field?
    # Let's make pitch_lines.png exactly 1800 x 1120 where playable field is x:[100..1700] (w=1600), y:[80..1040] (h=960)
    W, H = 1800, 1120
    X0, Y0, X1, Y1 = 100, 80, 1700, 1040
    MX, MY = (X0 + X1) // 2, (Y0 + Y1) // 2  # 900, 560
    line_col = "rgba(255,255,255,0.88)"
    cmds = [
        # Outer touchlines and goal lines
        f'fill none stroke "{line_col}" stroke-width 5 rectangle {X0},{Y0} {X1},{Y1}',
        # Halfway line
        f'fill none stroke "{line_col}" stroke-width 5 line {MX},{Y0} {MX},{Y1}',
        # Center circle & spot
        f'fill none stroke "{line_col}" stroke-width 5 circle {MX},{MY} {MX+135},{MY}',
        f'fill "{line_col}" stroke none circle {MX},{MY} {MX+9},{MY}',
        # Left Penalty Box (w=230, h=480 -> y: 320..800)
        f'fill none stroke "{line_col}" stroke-width 5 rectangle {X0},320 {X0+230},800',
        # Left Goal Area (w=85, h=260 -> y: 430..690)
        f'fill none stroke "{line_col}" stroke-width 5 rectangle {X0},430 {X0+85},690',
        # Left Penalty Spot & Arc
        f'fill "{line_col}" stroke none circle {X0+165},{MY} {X0+172},{MY}',
        f'fill none stroke "{line_col}" stroke-width 5 path "M {X0+230},470 A 115,115 0 0,1 {X0+230},650"',
        # Right Penalty Box
        f'fill none stroke "{line_col}" stroke-width 5 rectangle {X1-230},320 {X1},800',
        # Right Goal Area
        f'fill none stroke "{line_col}" stroke-width 5 rectangle {X1-85},430 {X1},690',
        # Right Penalty Spot & Arc
        f'fill "{line_col}" stroke none circle {X1-165},{MY} {X1-158},{MY}',
        f'fill none stroke "{line_col}" stroke-width 5 path "M {X1-230},470 A 115,115 0 0,0 {X1-230},650"',
        # Corner Arcs (r=28)
        f'fill none stroke "{line_col}" stroke-width 4 path "M {X0+28},{Y0} A 28,28 0 0,1 {X0},{Y0+28}"',
        f'fill none stroke "{line_col}" stroke-width 4 path "M {X1-28},{Y0} A 28,28 0 0,0 {X1},{Y0+28}"',
        f'fill none stroke "{line_col}" stroke-width 4 path "M {X0+28},{Y1} A 28,28 0 0,0 {X0},{Y1-28}"',
        f'fill none stroke "{line_col}" stroke-width 4 path "M {X1-28},{Y1} A 28,28 0 0,1 {X1},{Y1-28}"',
    ]
    mvg = os.path.join(ASSETS, "pitch", "pitch_lines.mvg")
    with open(mvg, "w") as f:
        f.write("\n".join(cmds))
    run_convert(["-size", f"{W}x{H}", "xc:none", "-antialias", "-draw", f"@{mvg}", os.path.join(ASSETS, "pitch", "pitch_lines.png")])
    os.remove(mvg)

    # Goal Left & Right (120 x 260, goal mouth height = 220 centered at y=130, depth = 70)
    # 3-frame spritesheet for goal net ripple: 360 x 260 (3 frames of 120x260)
    for side in ("left", "right"):
        cmds_g = []
        for frame in range(3):
            ox = frame * 120
            bulge = 0 if frame == 0 else (7 if frame == 1 else 14)
            if side == "left":
                gx_front = ox + 102
                gx_back = ox + 26 - bulge
                # Net fill
                cmds_g.append(f'fill "rgba(15,23,42,0.22)" stroke "rgba(241,245,249,0.88)" stroke-width 2.5 polygon {gx_front},20 {gx_back},32 {gx_back},228 {gx_front},240')
                # Mesh lines
                for ny in range(30, 232, 16):
                    cmds_g.append(f'fill none stroke "rgba(255,255,255,0.62)" stroke-width 1.6 line {gx_front},{ny} {gx_back},{int(ny*0.92 + 10)}')
                for nx_t in range(1, 5):
                    t = nx_t / 5.0
                    xx = gx_back + (gx_front - gx_back) * t
                    y_top = 32 - 12 * t
                    y_bot = 228 + 12 * t
                    cmds_g.append(f'fill none stroke "rgba(255,255,255,0.58)" stroke-width 1.5 line {xx:.1f},{y_top:.1f} {xx:.1f},{y_bot:.1f}')
                # Stanchions + Posts
                cmds_g.append(f'fill none stroke "#E2E8F0" stroke-width 4.5 line {gx_front},20 {gx_back},32')
                cmds_g.append(f'fill none stroke "#E2E8F0" stroke-width 4.5 line {gx_front},240 {gx_back},228')
                cmds_g.append(f'fill none stroke "#F1F5F9" stroke-width 3.5 line {gx_back},32 {gx_back},228')
                # Front Goalposts + Crossbar
                cmds_g.append(f'fill "#FFFFFF" stroke "#0F172A" stroke-width 2.2 circle {gx_front},20 {gx_front+7},20')
                cmds_g.append(f'fill "#FFFFFF" stroke "#0F172A" stroke-width 2.2 circle {gx_front},240 {gx_front+7},240')
                cmds_g.append(f'fill "#FFFFFF" stroke "#0F172A" stroke-width 1.5 rectangle {gx_front-3},20 {gx_front+3},240')
            else:
                gx_front = ox + 18
                gx_back = ox + 94 + bulge
                cmds_g.append(f'fill "rgba(15,23,42,0.22)" stroke "rgba(241,245,249,0.88)" stroke-width 2.5 polygon {gx_front},20 {gx_back},32 {gx_back},228 {gx_front},240')
                for ny in range(30, 232, 16):
                    cmds_g.append(f'fill none stroke "rgba(255,255,255,0.62)" stroke-width 1.6 line {gx_front},{ny} {gx_back},{int(ny*0.92 + 10)}')
                for nx_t in range(1, 5):
                    t = nx_t / 5.0
                    xx = gx_front + (gx_back - gx_front) * t
                    y_top = 20 + 12 * t
                    y_bot = 240 - 12 * t
                    cmds_g.append(f'fill none stroke "rgba(255,255,255,0.58)" stroke-width 1.5 line {xx:.1f},{y_top:.1f} {xx:.1f},{y_bot:.1f}')
                cmds_g.append(f'fill none stroke "#E2E8F0" stroke-width 4.5 line {gx_front},20 {gx_back},32')
                cmds_g.append(f'fill none stroke "#E2E8F0" stroke-width 4.5 line {gx_front},240 {gx_back},228')
                cmds_g.append(f'fill none stroke "#F1F5F9" stroke-width 3.5 line {gx_back},32 {gx_back},228')
                cmds_g.append(f'fill "#FFFFFF" stroke "#0F172A" stroke-width 2.2 circle {gx_front},20 {gx_front+7},20')
                cmds_g.append(f'fill "#FFFFFF" stroke "#0F172A" stroke-width 2.2 circle {gx_front},240 {gx_front+7},240')
                cmds_g.append(f'fill "#FFFFFF" stroke "#0F172A" stroke-width 1.5 rectangle {gx_front-3},20 {gx_front+3},240')

        mvg = os.path.join(ASSETS, "pitch", f"goal_{side}.mvg")
        with open(mvg, "w") as f:
            f.write("\n".join(cmds_g))
        run_convert(["-size", "360x260", "xc:none", "-antialias", "-draw", f"@{mvg}", os.path.join(ASSETS, "pitch", f"goal_{side}_sheet.png")])
        os.remove(mvg)

    # Corner flag
    run_convert([
        "-size", "32x32", "xc:none", "-antialias",
        "-fill", "#EF4444", "-stroke", "#0F172A", "-strokewidth", "1.5",
        "-draw", "polygon 14,6 28,11 14,17",
        "-fill", "#F8FAFC", "-draw", "circle 14,16 14,19",
        os.path.join(ASSETS, "pitch", "corner_flag.png"),
    ])


def generate_ball_and_shadows():
    # Ball spritesheet: 256x64 (4 rotation frames of 64x64)
    cmds = []
    for f in range(4):
        cx = f * 64 + 32
        cy = 32
        r = 22
        # Base white sphere + rim shading
        cmds.append(f'fill "#F8FAFC" stroke "#0F172A" stroke-width 2.5 circle {cx},{cy} {cx+r},{cy}')
        cmds.append(f'fill "rgba(15,23,42,0.10)" stroke none ellipse {cx+3},{cy+5} 18,16 0,360')
        cmds.append(f'fill "#FFFFFF" stroke none circle {cx-6},{cy-6} {cx-1},{cy-6}')
        # Pentagon patches rotating by frame
        ang_off = f * 0.45
        px = cx + math.cos(ang_off) * 4
        py = cy + math.sin(ang_off) * 4
        pts = []
        for k in range(5):
            a = ang_off + k * (2 * math.pi / 5)
            pts.append(f"{px + math.cos(a)*7.5:.1f},{py + math.sin(a)*7.5:.1f}")
        cmds.append(f'fill "#1E293B" stroke none polygon {" ".join(pts)}')
        # Outer edge patches
        for k in range(5):
            a = ang_off + k * (2 * math.pi / 5)
            ox = cx + math.cos(a) * 18.5
            oy = cy + math.sin(a) * 18.5
            cmds.append(f'fill "#1E293B" stroke none circle {ox:.1f},{oy:.1f} {ox+4.2:.1f},{oy:.1f}')
        cmds.append(f'fill none stroke "#0F172A" stroke-width 2.5 circle {cx},{cy} {cx+r},{cy}')

    mvg = os.path.join(ASSETS, "pitch", "ball.mvg")
    with open(mvg, "w") as f:
        f.write("\n".join(cmds))
    run_convert(["-size", "256x64", "xc:none", "-antialias", "-draw", f"@{mvg}", os.path.join(ASSETS, "pitch", "ball_spritesheet.png")])
    os.remove(mvg)

    # Soft radial shadows
    run_convert([
        "-size", "80x80", "xc:none",
        "-fill", "rgba(0,0,0,0.34)", "-draw", "ellipse 40,40 24,18 0,360",
        "-blur", "0x5",
        os.path.join(ASSETS, "pitch", "player_shadow.png"),
    ])
    run_convert([
        "-size", "64x64", "xc:none",
        "-fill", "rgba(0,0,0,0.38)", "-draw", "circle 32,32 32,48",
        "-blur", "0x4",
        os.path.join(ASSETS, "pitch", "ball_shadow.png"),
    ])


def generate_effects_and_indicators():
    # Selection ring (96x96)
    run_convert([
        "-size", "96x96", "xc:none", "-antialias",
        "-fill", "none", "-stroke", "#FACC15", "-strokewidth", "3.5",
        "-draw", "circle 48,48 48,80",
        "-fill", "#FACC15", "-stroke", "#0F172A", "-strokewidth", "1.2",
        "-draw", "polygon 48,10 41,2 55,2",
        os.path.join(ASSETS, "ui", "selection_ring.png"),
    ])
    # Target/teammate ring (96x96)
    run_convert([
        "-size", "96x96", "xc:none", "-antialias",
        "-fill", "none", "-stroke", "rgba(56,189,248,0.85)", "-strokewidth", "2.5",
        "-draw", "stroke-dasharray 8 6 circle 48,48 48,78",
        os.path.join(ASSETS, "ui", "target_ring.png"),
    ])
    # Dust tuft
    run_convert([
        "-size", "48x48", "xc:none", "-antialias",
        "-fill", "rgba(226,232,200,0.75)", "-draw", "circle 20,26 20,36 circle 28,24 28,35 circle 24,19 24,29",
        "-blur", "0x1.5",
        os.path.join(ASSETS, "effects", "dust_tuft.png"),
    ])
    # Kick flash
    run_convert([
        "-size", "64x64", "xc:none", "-antialias",
        "-fill", "rgba(254,240,138,0.92)", "-draw", "polygon 32,4 38,24 60,32 38,40 32,60 26,40 4,32 26,24",
        "-fill", "rgba(255,255,255,0.95)", "-draw", "circle 32,32 32,41",
        os.path.join(ASSETS, "effects", "kick_flash.png"),
    ])
    # Ball trail
    run_convert([
        "-size", "48x48", "xc:none", "-antialias",
        "-fill", "rgba(255,255,255,0.55)", "-draw", "circle 24,24 24,39",
        "-blur", "0x4",
        os.path.join(ASSETS, "effects", "ball_trail.png"),
    ])
    # Confetti 64x16 (4 colors)
    run_convert([
        "-size", "64x16", "xc:none",
        "-fill", "#FACC15", "-draw", "rectangle 2,3 14,13",
        "-fill", "#10B981", "-draw", "rectangle 18,3 30,13",
        "-fill", "#38BDF8", "-draw", "rectangle 34,3 46,13",
        "-fill", "#F43F5E", "-draw", "rectangle 50,3 62,13",
        os.path.join(ASSETS, "effects", "confetti.png"),
    ])


# ---------------------------------------------------------------------------
# 4. Real WAV Audio Synthesis (Local, License-Free Original Foley & Music)
# ---------------------------------------------------------------------------
SAMPLE_RATE = 22050


def write_wav(path, samples):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        clipped = [max(-32767, min(32767, int(s * 32767))) for s in samples]
        wf.writeframes(struct.pack("<" + "h" * len(clipped), *clipped))


def generate_audio():
    rng = random.Random(42)

    # 1. Kick (punchy pitch-drop thud + snap)
    dur = 0.22
    s_kick = []
    for i in range(int(SAMPLE_RATE * dur)):
        t = i / SAMPLE_RATE
        freq = 155 * math.exp(-t * 28) + 42
        thud = math.sin(2 * math.pi * freq * t) * math.exp(-t * 18) * 0.85
        snap = (rng.uniform(-1, 1)) * math.exp(-t * 65) * 0.45
        s_kick.append(thud + snap)
    write_wav(os.path.join(ASSETS, "audio", "kick.wav"), s_kick)

    # 2. Pass (crisp lighter tap)
    dur = 0.14
    s_pass = []
    for i in range(int(SAMPLE_RATE * dur)):
        t = i / SAMPLE_RATE
        freq = 220 * math.exp(-t * 35) + 65
        thud = math.sin(2 * math.pi * freq * t) * math.exp(-t * 26) * 0.65
        snap = rng.uniform(-1, 1) * math.exp(-t * 85) * 0.25
        s_pass.append(thud + snap)
    write_wav(os.path.join(ASSETS, "audio", "pass.wav"), s_pass)

    # 3. Post clang (metallic bell harmonics)
    dur = 0.48
    s_post = []
    for i in range(int(SAMPLE_RATE * dur)):
        t = i / SAMPLE_RATE
        v = (
            math.sin(2 * math.pi * 620 * t) * 0.45
            + math.sin(2 * math.pi * 1245 * t) * 0.30
            + math.sin(2 * math.pi * 1890 * t) * 0.20
        ) * math.exp(-t * 7.5)
        s_post.append(v)
    write_wav(os.path.join(ASSETS, "audio", "post.wav"), s_post)

    # 4. Whistles (pea-whistle trill: 3150Hz + 3320Hz + 38Hz AM)
    def make_whistle(segments):
        out = []
        for dur_seg, on in segments:
            n = int(SAMPLE_RATE * dur_seg)
            for i in range(n):
                if not on:
                    out.append(0.0)
                    continue
                t = i / SAMPLE_RATE
                env = min(1.0, t / 0.015) * min(1.0, (dur_seg - t) / 0.02)
                trill = 0.75 + 0.25 * math.sin(2 * math.pi * 42 * t)
                sig = (
                    math.sin(2 * math.pi * 2950 * t) * 0.52
                    + math.sin(2 * math.pi * 3140 * t) * 0.38
                    + rng.uniform(-0.08, 0.08)
                ) * env * trill * 0.55
                out.append(sig)
        return out

    write_wav(os.path.join(ASSETS, "audio", "whistle_start.wav"), make_whistle([(0.34, True)]))
    write_wav(os.path.join(ASSETS, "audio", "whistle_foul.wav"), make_whistle([(0.16, True), (0.07, False), (0.32, True)]))
    write_wav(os.path.join(ASSETS, "audio", "whistle_end.wav"), make_whistle([(0.22, True), (0.09, False), (0.22, True), (0.09, False), (0.55, True)]))

    # 5. Save (gloved thump)
    dur = 0.2
    s_save = []
    for i in range(int(SAMPLE_RATE * dur)):
        t = i / SAMPLE_RATE
        v = math.sin(2 * math.pi * (120 * math.exp(-t * 16) + 50) * t) * math.exp(-t * 16) * 0.65
        v += rng.uniform(-1, 1) * math.exp(-t * 28) * 0.30
        s_save.append(v)
    write_wav(os.path.join(ASSETS, "audio", "save.wav"), s_save)

    # 6. Menu Click
    dur = 0.06
    s_click = []
    for i in range(int(SAMPLE_RATE * dur)):
        t = i / SAMPLE_RATE
        v = math.sin(2 * math.pi * (820 - t * 4000) * t) * math.exp(-t * 65) * 0.45
        s_click.append(v)
    write_wav(os.path.join(ASSETS, "audio", "menu_click.wav"), s_click)

    # 7. Crowd Ambient (4s warm filtered stadium murmur, seamless loop)
    dur = 4.0
    n_amb = int(SAMPLE_RATE * dur)
    lp1, lp2 = 0.0, 0.0
    raw = [rng.uniform(-1, 1) for _ in range(n_amb)]
    s_amb = []
    for i in range(n_amb):
        lp1 = lp1 * 0.91 + raw[i] * 0.09
        lp2 = lp2 * 0.85 + lp1 * 0.15
        mod = 0.78 + 0.22 * math.sin(2 * math.pi * (i / n_amb) * 2)
        s_amb.append(lp2 * mod * 0.55)
    # Crossfade ends for seamless loop
    fade = int(SAMPLE_RATE * 0.2)
    for i in range(fade):
        w = i / fade
        s_amb[i] = s_amb[i] * w + s_amb[n_amb - fade + i] * (1 - w)
    write_wav(os.path.join(ASSETS, "audio", "crowd_ambient.wav"), s_amb[: n_amb - fade])

    # 8. Goal Cheer (crowd roar swell + triumphant stadium horn chord)
    dur = 2.6
    n_goal = int(SAMPLE_RATE * dur)
    lp = 0.0
    s_goal = []
    for i in range(n_goal):
        t = i / SAMPLE_RATE
        lp = lp * 0.82 + rng.uniform(-1, 1) * 0.18
        env = min(1.0, t / 0.18) * math.exp(-max(0.0, t - 0.9) * 1.1)
        chord = (
            math.sin(2 * math.pi * 261.63 * t)
            + math.sin(2 * math.pi * 329.63 * t)
            + math.sin(2 * math.pi * 392.00 * t)
            + math.sin(2 * math.pi * 523.25 * t) * 0.7
        ) * 0.08 * math.exp(-max(0.0, t - 0.15) * 1.6)
        s_goal.append((lp * 0.75 + chord) * env)
    write_wav(os.path.join(ASSETS, "audio", "goal_cheer.wav"), s_goal)

    # 9. Menu Music (6.4s energetic upbeat stadium arcade loop @ 120 BPM)
    bpm = 120
    beat = 60.0 / bpm
    bars = 3
    dur = bars * 4 * beat  # 6.0s
    n_mus = int(SAMPLE_RATE * dur)
    chords = [
        (130.81, [261.63, 329.63, 392.00]),  # C
        (110.00, [220.00, 261.63, 329.63]),  # Am
        (87.31,  [174.61, 220.00, 261.63]),  # F
        (98.00,  [196.00, 246.94, 293.66]),  # G
    ]
    melody = [523.25, 0, 659.25, 587.33, 523.25, 0, 392.00, 440.00, 523.25, 587.33, 659.25, 0, 783.99, 659.25, 587.33, 493.88]
    s_mus = []
    for i in range(n_mus):
        t = i / SAMPLE_RATE
        step = int(t / (beat / 2))  # 8th notes
        step_t = t - step * (beat / 2)
        chord_idx = (step // 6) % len(chords)
        bass_f, triad = chords[chord_idx]
        # Driving bass pulse on 8ths
        bass_env = math.exp(-step_t * 7.0)
        bass = math.sin(2 * math.pi * bass_f * t) * 0.22 * bass_env
        # Warm pad chord
        pad = sum(math.sin(2 * math.pi * f * t) for f in triad) * 0.055
        # Pluck melody
        mf = melody[step % len(melody)]
        mel = (math.sin(2 * math.pi * mf * t) * math.exp(-step_t * 9.0) * 0.14) if mf > 0 else 0.0
        # Kick on beats 0, 2
        beat_t = t % beat
        kick = math.sin(2 * math.pi * (110 * math.exp(-beat_t * 25) + 45) * beat_t) * math.exp(-beat_t * 16) * 0.18
        s_mus.append(bass + pad + mel + kick)
    write_wav(os.path.join(ASSETS, "audio", "menu_music.wav"), s_mus)


def main():
    print("Generating pitch, goals, ball, shadows, and effects...")
    generate_pitch_and_goals()
    generate_ball_and_shadows()
    generate_effects_and_indicators()
    generate_heads_sheet(os.path.join(ASSETS, "players", "heads_sheet.png"))

    print("Generating 16 club kits, 4 GK kits, and 16 club crests...")
    tasks = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        for club in CLUBS:
            kit_path = os.path.join(ASSETS, "players", f"kit_{club['id']}.png")
            crest_path = os.path.join(ASSETS, "ui", "crests", f"{club['id']}.png")
            tasks.append(pool.submit(generate_kit_sheet, club, kit_path, False))
            tasks.append(pool.submit(generate_crest, club, crest_path))
        for gk in GK_KITS:
            gk_path = os.path.join(ASSETS, "players", f"{gk['id']}.png")
            tasks.append(pool.submit(generate_kit_sheet, gk, gk_path, True))
        for t in tasks:
            t.result()

    print("Generating local WAV audio assets...")
    generate_audio()
    print("All assets generated successfully!")


if __name__ == "__main__":
    main()
