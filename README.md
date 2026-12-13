# Jarvis inside Claude

A Jarvis-style AI butler that lives **inside the Claude desktop app**. It isn't a separate assistant that takes over your computer: it's Claude itself with a holographic command-screen look, a British voice that reads replies aloud, and a "Jarvis" wake word.

[![Jarvis in action: say "Jarvis", ask a question, and hear the answer](docs/preview.gif)](docs/preview.mp4)

**[Watch the 45-second preview with sound](docs/preview.mp4)**

![The Full look: an arc-reactor orb in the middle, a menu on the left, and status panels on the right](docs/full-look.png)

## What you get

- **Three looks**, switched with the **Look** button above the message box or `/jarvis look full|classic|off`:
  - **Full:** a dark-blue command screen with an animated arc-reactor orb, side panels, a sound-wave bar, and two boxes in the bottom right: **What's happening** (what Claude is doing, or the question it's asking you) and **You said** (your last message). The chat itself is hidden, so the screen stays clear.
  - **Classic:** a glowing brain-shaped node network behind the normal chat.
  - **Off:** plain Claude.
- **A live orb:** blue while standing by, bright with ripples while listening, green when your words are caught, gold while Jarvis speaks, grey when the mic is off.
- **The voice:** each reply is turned into a short spoken summary (the opening, plus one line per section) and read aloud in Microsoft's free "Ryan" British voice. The Windows voice is the backup. A **Mute** button sits above the message box.
- **The wake word:** say "Jarvis" and start talking. It switches on the Claude app's own mic, waits until you stop, and sends your message. A "Jarvis" in the middle of a sentence is ignored.
- **The persona:** Claude answers as a calm British butler with dry wit, in chat only. It never uses that voice in emails, posts or code it writes for you.

## Install

**1. The look and the persona** (any OS with the Claude desktop app). At the prompt of a Claude Code session:

```
/plugin install jarvis --marketplace clipzfuelmedia-dot/jarvis-inside-claude
```

Or from a shell:

```
claude plugin install jarvis --marketplace clipzfuelmedia-dot/jarvis-inside-claude
```

Then run `/reload-plugins` in any chat that's already open.

**2. The voice and the wake word** (Windows only). Download this repository (Code → Download ZIP), unzip it, and in that folder run:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

It finds Python 3.10+, installs the free `edge-tts` package, copies the voice scripts to `%USERPROFILE%\.claude\jarvis`, and starts the wake-word listener at every login. For the British neural voice you also need ffmpeg (`winget install Gyan.FFmpeg`); without it, Jarvis uses the Windows voice.

To remove the wake word: `powershell -ExecutionPolicy Bypass -File .\setup.ps1 -Uninstall`. To remove the mod: `/plugin uninstall jarvis`.

## Commands

| Command | What it does |
| --- | --- |
| `/jarvis look full`, `classic`, `off` | Switch the look (saved for every chat) |
| `/jarvis voice on`, `off` | Turn the spoken replies on or off |
| `/jarvis voice name <voice>` | Use another voice |
| `/jarvis persona on`, `off` | Turn the butler persona on or off |
| `/jarvis test` | Speak a test line |

## Good to know

- **Any screen size:** the Full look pins its left column beside the Claude sidebar, keeps the orb centred in the space that's left, and pins the right column to the window's edge. It fits wide, standard and laptop screens. In a narrow window, the left column hides first, then the right one.
- **Hiding the chat:** the Full look hides messages, replies and tool rows. The app still draws a few of its own rows (the task list, a running tool, the end-of-turn question box), which a mod can't hide. Switch to Classic whenever you want to read the chat.
- **Privacy:** the wake word is heard **offline** by Windows speech recognition. The text of each spoken reply is sent to Microsoft's free read-aloud service to make the voice. Nothing else leaves your PC.
- **Logs:** `%USERPROFILE%\.claude\jarvis\listener.log`. To pause the wake word, create an empty file named `paused` in that folder.

## Credits

Designed by clipzfuelmedia-dot and built with Claude. All artwork is original vector art. It uses Microsoft's edge-tts voices and Windows speech recognition.

This is a fan project. It isn't affiliated with or endorsed by Marvel, Disney or Anthropic.

MIT License.
