"""Records takes of the lines in script.py with VoxCPM2 through audio.cpp, in the voice of reference.wav.
   python record.py STUDIO_TOOLS TAKES_DIR [--takes 6] [--only 02,07]      STUDIO_TOOLS is the folder that holds act_vox.py and its models"""
import argparse, os, sys
from pathlib import Path
a = argparse.ArgumentParser(); a.add_argument('studio'); a.add_argument('takes_dir'); a.add_argument('--takes', type=int, default=6); a.add_argument('--only', default=''); a = a.parse_args()
sys.path[:0] = [a.studio, str(Path(__file__).parent)]
import act_vox; from script import LINES
only = set(filter(None, a.only.split(','))); ref = str((Path(__file__).parent / 'reference.wav').resolve())
act_vox.run([dict(id=f'{i}_{t}', text=f'(a warm young Indian man, friendly and relaxed, speaking natural Indian English at an easy, unhurried pace, {how}){text}', voice_ref=ref, seed=5000 + int(i) * 40 + t, options=dict(num_inference_steps=14, guidance_scale=2.0)) for i, place, how, text in LINES if not only or i in only for t in range(1, a.takes + 1)], a.takes_dir)
