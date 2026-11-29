#!/usr/bin/env python3
"""
Local STT worker using faster-whisper (MIT).
Usage:
  python3 scripts/stt_faster_whisper.py <wav_path> [--model base] [--language fr] [--device cpu] [--compute-type int8]
Outputs a single JSON line on stdout.
"""
import argparse
import json
import os
import sys
import time


def main() -> int:
    parser = argparse.ArgumentParser(description="Local STT via faster-whisper (MIT)")
    parser.add_argument("wav_path", help="Path to 16kHz mono WAV file")
    parser.add_argument("--model", default=os.environ.get("WHISPER_MODEL", "base"))
    parser.add_argument("--language", default=os.environ.get("WHISPER_LANGUAGE", "fr"))
    parser.add_argument("--device", default=os.environ.get("WHISPER_DEVICE", "cpu"))
    parser.add_argument("--compute-type", default=os.environ.get("WHISPER_COMPUTE_TYPE", "int8"))
    args = parser.parse_args()

    if not os.path.isfile(args.wav_path):
        print(json.dumps({"ok": False, "error": f"Audio file not found: {args.wav_path}"}))
        return 1

    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        print(json.dumps({
            "ok": False,
            "code": "FASTER_WHISPER_NOT_INSTALLED",
            "error": f"faster-whisper non installé ({exc}). Installez via: pip install -r scripts/requirements-local-audio.txt"
        }))
        return 2

    t0 = time.perf_counter()
    try:
        import wave
        import numpy as np

        with wave.open(args.wav_path, "rb") as wf:
            n_channels = wf.getnchannels()
            sampwidth = wf.getsampwidth()
            framerate = wf.getframerate()
            raw = wf.readframes(wf.getnframes())

        if sampwidth == 2:
            audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
        elif sampwidth == 4:
            audio = np.frombuffer(raw, dtype=np.int32).astype(np.float32) / 2147483648.0
        else:
            audio = np.frombuffer(raw, dtype=np.uint8).astype(np.float32) / 128.0 - 1.0

        if n_channels > 1:
            audio = audio.reshape(-1, n_channels).mean(axis=1)

        # Resample to 16kHz if needed
        if framerate != 16000 and len(audio) > 0:
            new_len = int(round(len(audio) * 16000 / framerate))
            audio = np.interp(
                np.linspace(0, len(audio) - 1, new_len),
                np.arange(len(audio)),
                audio,
            ).astype(np.float32)

        model = WhisperModel(args.model, device=args.device, compute_type=args.compute_type)
        lang = None if not args.language or args.language == "auto" else args.language
        segments, info = model.transcribe(
            audio,
            language=lang,
            beam_size=5,
            vad_filter=False,
        )
        text = " ".join(seg.text.strip() for seg in segments if seg.text and seg.text.strip()).strip()
        elapsed_ms = round((time.perf_counter() - t0) * 1000)
        print(json.dumps({
            "ok": True,
            "text": text,
            "language": getattr(info, "language", lang or "fr"),
            "languageProbability": round(float(getattr(info, "language_probability", 1.0)), 4),
            "duration": round(float(getattr(info, "duration", 0.0)), 3),
            "model": args.model,
            "latencyMs": elapsed_ms,
        }, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(json.dumps({
            "ok": False,
            "code": "STT_INFERENCE_FAILED",
            "error": str(exc),
        }, ensure_ascii=False))
        return 3


if __name__ == "__main__":
    sys.exit(main())
