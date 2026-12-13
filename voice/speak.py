"""Jarvis voice: reads text on stdin (UTF-8) and speaks it.

Default: prints a base64 PCM WAV (16 kHz mono) on stdout.
With --play: plays it on the PC's speakers itself, printing PLAYING when the sound starts
and DONE when it ends. The desktop app's own player turned out silent on this PC
(2026-12-12), so the mod uses --play; killing this process stops the speech.

Uses edge-tts (Microsoft's free online neural voices) and ffmpeg. The text is sent to
Microsoft's read-aloud service. Usage: python speak.py [voice] [rate] [pitch] [--play] < text
"""
import asyncio, base64, os, subprocess, sys, tempfile

import edge_tts

MAX_WAV = 1_000_000  # the desktop app plays clips up to 1 MiB


async def main() -> int:
    play = "--play" in sys.argv
    args = [a for a in sys.argv[1:] if a != "--play"]
    # read bytes: the Windows default code page garbles signs like the minus and degree
    text = sys.stdin.buffer.read().decode("utf-8", "replace").strip()
    if not text:
        return 2
    voice = args[0] if len(args) > 0 else "en-GB-RyanNeural"
    rate = args[1] if len(args) > 1 else "+6%"
    pitch = args[2] if len(args) > 2 else "-4Hz"
    with tempfile.TemporaryDirectory() as tmp:
        mp3, wav = os.path.join(tmp, "a.mp3"), os.path.join(tmp, "a.wav")
        await edge_tts.Communicate(text, voice, rate=rate, pitch=pitch).save(mp3)
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-i", mp3, "-ac", "1", "-ar", "16000",
             "-sample_fmt", "s16", "-t", "120" if play else "30", wav],
            check=True,
        )
        if play:
            import winsound
            print("PLAYING", flush=True)
            winsound.PlaySound(wav, winsound.SND_FILENAME)
            print("DONE", flush=True)
            return 0
        data = open(wav, "rb").read()
    if len(data) > MAX_WAV:
        print("clip too long", file=sys.stderr)
        return 3
    sys.stdout.write(base64.b64encode(data).decode("ascii"))
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
