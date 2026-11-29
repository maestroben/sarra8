#!/usr/bin/env python3
"""
Local TTS worker using Piper (GPL-3.0 engine, CC BY 4.0 voices).
Supports either the `piper` CLI binary or the `piper-tts` Python package.
Usage:
  python3 scripts/tts_piper.py --model <model.onnx> --output <out.wav> [--speaker 0] [--length-scale 1.0]
Reads UTF-8 text from stdin.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import wave


def synthesize_via_cli(piper_bin: str, model: str, output: str, text: str, speaker: int | None, length_scale: float) -> None:
    cmd = [piper_bin, "--model", model, "--output_file", output, "--length_scale", str(length_scale)]
    if speaker is not None and speaker >= 0:
        cmd.extend(["--speaker", str(speaker)])
    proc = subprocess.run(
        cmd,
        input=text.encode("utf-8"),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
    )
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"piper CLI exit {proc.returncode}: {err}")


def synthesize_via_python(model: str, output: str, text: str, speaker: int | None, length_scale: float) -> None:
    from piper.voice import PiperVoice

    voice = PiperVoice.load(model)
    with wave.open(output, "wb") as wav_file:
        if hasattr(voice, "synthesize_wav"):
            try:
                from piper.config import SynthesisConfig
                syn_cfg = SynthesisConfig(
                    speaker_id=speaker if (speaker is not None and speaker >= 0) else None,
                    length_scale=length_scale,
                )
                voice.synthesize_wav(text, wav_file, syn_config=syn_cfg)
                return
            except Exception:
                voice.synthesize_wav(text, wav_file)
                return

        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(getattr(voice.config, "sample_rate", 22050))
        kwargs = {"length_scale": length_scale}
        if speaker is not None and speaker >= 0:
            kwargs["speaker_id"] = speaker
        result = voice.synthesize(text, wav_file, **kwargs)
        if result is not None:
            for chunk in result:
                audio_bytes = getattr(chunk, "audio_int16_bytes", None)
                if audio_bytes:
                    wav_file.writeframes(audio_bytes)


def main() -> int:
    parser = argparse.ArgumentParser(description="Local TTS via Piper")
    parser.add_argument("--model", required=True, help="Path to Piper .onnx voice model")
    parser.add_argument("--output", required=True, help="Output WAV file path")
    parser.add_argument("--speaker", type=int, default=None)
    parser.add_argument("--length-scale", type=float, default=1.0)
    args = parser.parse_args()

    text = sys.stdin.read().strip()
    if not text:
        print(json.dumps({"ok": False, "error": "Empty text"}), file=sys.stderr)
        return 1

    if not os.path.isfile(args.model):
        print(json.dumps({"ok": False, "code": "PIPER_MODEL_MISSING", "error": f"Modèle Piper introuvable: {args.model}"}), file=sys.stderr)
        return 2

    piper_bin = os.environ.get("PIPER_BIN") or shutil.which("piper")
    try:
        if piper_bin and os.path.isfile(piper_bin):
            synthesize_via_cli(piper_bin, args.model, args.output, text, args.speaker, args.length_scale)
        else:
            synthesize_via_python(args.model, args.output, text, args.speaker, args.length_scale)
        return 0
    except Exception as exc:
        print(json.dumps({"ok": False, "code": "PIPER_SYNTHESIS_FAILED", "error": str(exc)}), file=sys.stderr)
        return 3


if __name__ == "__main__":
    sys.exit(main())
