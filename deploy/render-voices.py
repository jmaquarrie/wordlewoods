"""Render the bundled story and Owly clips offline from Kokoro v1.0."""
import argparse
import concurrent.futures
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
VOICES = {'narrator': ('bf_emma', .95), 'owly': ('bm_george', 1.03)}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--model', required=True)
    parser.add_argument('--voices', required=True)
    args = parser.parse_args()
    inputs = json.loads(subprocess.check_output(['node', 'deploy/voice-lines.mjs'], cwd=ROOT))
    folder = ROOT / 'public' / 'narration'
    folder.mkdir(parents=True, exist_ok=True)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    session = ort.InferenceSession(args.model, sess_options=options, providers=['CPUExecutionProvider'])
    engine = Kokoro.from_session(session, args.voices)

    def render(entry):
        role, text = entry
        finger = hashlib.sha256(f'kokoro-v1.0:{role}:{text}'.encode()).hexdigest()[:16]
        name = f'{role}-{finger}.mp3'
        target = folder / name
        if not target.exists():
            voice, speed = VOICES[role]
            spoken = text.replace('Owly', 'Owl-ee')
            signal, sample_rate = engine.create(spoken, voice, speed=speed, lang='en-gb',
                                                sentence_pause=.24, clause_pause=.10)
            if signal.size < sample_rate / 10:
                raise ValueError(f'The voice model did not speak {text!r}')
            peak = float(np.max(np.abs(signal)))
            padded = np.pad(signal * (.85 / max(.30, peak)), (1500, 3600))
            subprocess.run([
                'ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-threads', '1',
                '-f', 'f32le', '-ar', str(sample_rate), '-ac', '1', '-i', 'pipe:0',
                '-codec:a', 'libmp3lame', '-b:a', '48k', str(target),
            ], input=padded.astype('<f4').tobytes(), check=True)
        return role, text, name

    manifest = {role: {} for role in VOICES}
    work = [(role, line) for role, lines in inputs.items() for line in lines]
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as workers:
        for role, line, filename in workers.map(render, work):
            manifest[role][line] = filename
    (ROOT / 'src' / 'bundled-narration.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8',
    )
    current = {file for clips in manifest.values() for file in clips.values()}
    for clip in folder.glob('*.mp3'):
        if clip.name not in current:
            clip.unlink()
    print(f'Rendered {len(current)} clips in {len(manifest)} voices.')

if __name__ == '__main__':
    main()
