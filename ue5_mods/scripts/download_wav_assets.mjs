import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/**
 * Downloads all 48 real ElevenLabs course narration MP3s (24 PT-BR + 24 EN) from
 * Paradiddle Studio Firebase Storage and converts them via ffmpeg into 44.1 kHz 16-bit PCM WAVs
 * ready for Unreal Engine 5.4 SoundWave import (`ue5_import_and_setup.py`).
 */

const BASE = 'https://firebasestorage.googleapis.com/v0/b/paradiddle-studio.firebasestorage.app/o/';
const OUT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../ParadiddleAcademy/Audio');
const PT_DIR = path.join(OUT_ROOT, 'PT');
const EN_DIR = path.join(OUT_ROOT, 'EN');

fs.mkdirSync(PT_DIR, { recursive: true });
fs.mkdirSync(EN_DIR, { recursive: true });

const LESSON_IDS = [];
for (let w = 1; w <= 8; w++) {
  for (let l = 1; l <= 3; l++) {
    LESSON_IDS.push(`w${w}_l${l}`);
  }
}

async function fetchAndConvert(storagePath, wavOut) {
  if (fs.existsSync(wavOut) && fs.statSync(wavOut).size > 20_000) {
    return 'cached';
  }
  const url = `${BASE}${encodeURIComponent(storagePath)}?alt=media`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} downloading ${storagePath}`);
  const mp3Buf = Buffer.from(await resp.arrayBuffer());
  const tmpMp3 = `${wavOut}.tmp.mp3`;
  fs.writeFileSync(tmpMp3, mp3Buf);
  try {
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', tmpMp3, '-ar', '44100', '-ac', '1', '-sample_fmt', 's16', wavOut]);
  } finally {
    if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3);
  }
  return 'downloaded';
}

async function main() {
  let done = 0;
  const total = LESSON_IDS.length * 2;
  for (const id of LESSON_IDS) {
    const ptStatus = await fetchAndConvert(`course/audio/${id}.mp3`, path.join(PT_DIR, `SW_${id}_PT.wav`));
    done++;
    console.log(`[${done}/${total}] PT ${id} -> ${ptStatus}`);

    const enStatus = await fetchAndConvert(`course/audio/en/${id}.mp3`, path.join(EN_DIR, `SW_${id}_EN.wav`));
    done++;
    console.log(`[${done}/${total}] EN ${id} -> ${enStatus}`);
  }
  console.log('\nAll 48 ElevenLabs WAV files ready for Unreal Engine 5.4 import!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
