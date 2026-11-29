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
        model = WhisperModel(args.model, device=args.device, compute_type=args.compute_type)
        lang = None if not args.language or args.language == "auto" else args.language
        segments, info = model.transcribe(
            args.wav_path,
            language=lang,
            beam_size=5,
            vad_filter=True,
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
