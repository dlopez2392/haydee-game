#!/bin/bash
# Rebuilds every art asset from scratch with headless Blender (written for Blender 5.2 LTS).
# Models take seconds; the four panoramas take about 5-15 minutes each on a 4-core CPU;
# the turntable takes longest. Run from the repository root:
#     bash blender/build_all.sh
set -euo pipefail
blender --version | head -1
blender -b -P blender/blobs.py          # public/assets/blobs.glb
blender -b -P blender/core.py           # public/assets/core.glb
blender -b -P blender/worlds.py         # public/assets/worlds/*.jpg and *.hdr
blender -b -P blender/promo.py          # art/icon-1024.png, art/keyart.png, art/turntable.mp4
