#!/usr/bin/env python3
"""
Free Neural HD TTS worker using edge-tts (no API key required).
Default voice: fr-FR-VivienneMultilingualNeural (ultra-natural French).
Usage:
  python3 scripts/tts_edge.py --output <out.mp3> [--voice fr-FR-VivienneMultilingualNeural] [--rate +0%]
Reads UTF-8 text from stdin.
"""
import argparse
import asyncio
import json
import sys


async def synthesize(text: str, voice: str, rate: str, output: str) -> None:
    import edge_tts

    communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
    await communicate.save(output)


def main() -> int:
    parser = argparse.ArgumentParser(description="Free Neural HD TTS via edge-tts")
    parser.add_argument("--output", required=True, help="Output MP3 file path")
    parser.add_argument("--voice", default="fr-FR-VivienneMultilingualNeural")
    parser.add_argument("--rate", default="+0%")
    args = parser.parse_args()

    text = sys.stdin.read().strip()
    if not text:
        print(json.dumps({"ok": False, "error": "Empty text"}), file=sys.stderr)
        return 1

    try:
        asyncio.run(synthesize(text, args.voice, args.rate, args.output))
        return 0
    except ImportError as exc:
        print(json.dumps({
            "ok": False,
            "code": "EDGE_TTS_NOT_INSTALLED",
            "error": f"edge-tts non installe ({exc}). Installez via: pip install edge-tts"
        }), file=sys.stderr)
        return 2
    except Exception as exc:
        print(json.dumps({"ok": False, "code": "EDGE_TTS_FAILED", "error": str(exc)}), file=sys.stderr)
        return 3


if __name__ == "__main__":
    sys.exit(main())
