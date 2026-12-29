"""Synthetic audio inputs only. Requires ffmpeg with flite and espeak-ng."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import wave

root = Path(__file__).resolve().parent
out = Path(".local/fixtures")
(root / out).mkdir(parents=True, exist_ok=True)
speaker = ["espeak-ng"]
if sys.platform == "win32" and not shutil.which("espeak-ng"):
    speaker = ["wsl.exe", "-d", "Ubuntu-24.04", "--exec", "espeak-ng"]
    if (root / ".local/tools/unpack/usr/bin/espeak-ng").exists():
        lib = ".local/tools/unpack/usr/lib/x86_64-linux-gnu"
        speaker[-1:] = ["env", "LD_LIBRARY_PATH=" + lib, ".local/tools/unpack/usr/bin/espeak-ng",
                        "--path=" + lib]

for i, (voice, text) in enumerate(json.loads((root / "fixtures.json").read_text())["voices"]):
    name = (out / f"voice-{i}.wav").as_posix()
    command = (speaker + ["-v", voice, "-s", "140", "-w", name, text] if voice.startswith("en-")
               else ["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i",
                     f"flite=voice={voice}:text='{text}'", "-ar", "16000", name])
    subprocess.run(command, check=True, cwd=root)
    with wave.open(str(root / name), "rb") as audio:
        print(name, voice, round(audio.getnframes() / audio.getframerate(), 2))

for name, seconds in [("silent.wav", 3), ("two-minute.wav", 120)]:
    with wave.open(str(root / out / name), "wb") as audio:
        audio.setparams((1, 2, 8000, 0, "NONE", ""))
        audio.writeframes(bytes(seconds * 16_000))
(root / out / "wrong.wav").write_text("Here is an ordinary text file.")
