#!/usr/bin/env python3
"""Render conversational vocabulary, mini-dialogues, and tone examples with Microsoft Edge neural zh-HK voices."""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

try:
    import edge_tts
except ImportError:
    sys.exit("edge-tts is not installed. Run: uvx --with edge-tts python3 scripts/generate-audio-edge.py")

ROOT = Path(__file__).resolve().parent.parent
VOCAB_PATH = ROOT / "app" / "data" / "vocab.json"
DIALOGUES_PATH = ROOT / "app" / "data" / "dialogues.json"
OUT_DIR = ROOT / "public" / "audio"

FEMALE_VOICE = "zh-HK-HiuMaanNeural"
MALE_VOICE = "zh-HK-WanLungNeural"
DEFAULT_RATE = "-12%"
LEAD_IN_MS = 280

TONE_CLIPS = [
    ("tone-1", "詩", FEMALE_VOICE),
    ("tone-2", "史", FEMALE_VOICE),
    ("tone-3", "試", FEMALE_VOICE),
    ("tone-4", "時", FEMALE_VOICE),
    ("tone-5", "市", FEMALE_VOICE),
    ("tone-6", "事", FEMALE_VOICE),
]


def silent_mp3(milliseconds: int) -> bytes:
    header = bytes([0xFF, 0xF3, 0x64, 0xC0])
    frame = header + bytes(140)
    per_frame_ms = 576 / 24000 * 1000
    return frame * max(1, round(milliseconds / per_frame_ms))


async def synthesise(text: str, voice: str, rate: str) -> bytes:
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    audio = bytearray()
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
    return bytes(audio)


async def render_item(
    sem: asyncio.Semaphore,
    clip_id: str,
    text: str,
    voice: str,
    rate: str,
    padding: bytes,
    force: bool,
) -> tuple[str, str]:
    out_path = OUT_DIR / f"{clip_id}.mp3"
    if out_path.exists() and not force:
        return (clip_id, "skipped")
    async with sem:
        last_err: Exception | None = None
        for attempt in range(3):
            try:
                audio = await synthesise(text, voice, rate)
                if len(audio) < 256:
                    raise RuntimeError(f"suspiciously small ({len(audio)} bytes)")
                out_path.write_bytes(padding + audio)
                await asyncio.sleep(0.15)
                return (clip_id, "written")
            except Exception as error:  # noqa: BLE001
                last_err = error
                await asyncio.sleep(1.0 * (attempt + 1))
        return (clip_id, f"failed: {last_err}")


async def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--rate", default=DEFAULT_RATE)
    parser.add_argument("--clean-old", action="store_true", help="Remove old L1..L6 mp3 files")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if args.clean_old:
        for old in OUT_DIR.glob("L*-*.mp3"):
            old.unlink()

    vocab = json.loads(VOCAB_PATH.read_text(encoding="utf-8"))
    dialogues_data = json.loads(DIALOGUES_PATH.read_text(encoding="utf-8"))

    jobs: list[tuple[str, str, str]] = []
    for word in vocab["words"]:
        jobs.append((word["id"], word["traditional"], FEMALE_VOICE))
    for dlg in dialogues_data["dialogues"]:
        voice = MALE_VOICE if dlg.get("speakerVoice") == "male" else FEMALE_VOICE
        jobs.append((dlg["id"], dlg["promptTraditional"], voice))
    jobs.extend(TONE_CLIPS)

    padding = silent_mp3(LEAD_IN_MS)
    sem = asyncio.Semaphore(2)
    results = await asyncio.gather(
        *(render_item(sem, cid, text, voice, args.rate, padding, args.force) for cid, text, voice in jobs)
    )

    written = sum(1 for _, st in results if st == "written")
    skipped = sum(1 for _, st in results if st == "skipped")
    failures = [(cid, st) for cid, st in results if st.startswith("failed")]

    for cid, err in failures:
        print(f"[edge-tts] {cid}: {err}")
    print(f"[edge-tts] {written} written, {skipped} skipped, {len(failures)} failed (total {len(jobs)})")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
