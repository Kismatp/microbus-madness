# Voices

`lines.json` holds every line: who says it, in what mood, and the words, which are also the caption. `tools/make_voices.py` speaks them and adds the acting. To change a joke, edit the text there and run the tool again.

## Use your own voice

The quick way: open the game and choose **Use your own voice**. Those clips stay in that browser.

To put your voice in the game for everyone, drop recordings into `src/voices/mine/`. The first word of the file name says when it plays: `start-1.mp3`, `stop-1.m4a`, `fall-2.mp3`. MP3, M4A, OGG, WAV and WEBM all work. If a moment has one of your recordings, the clips that came with it are not used.

| Name | Plays when |
|---|---|
| `start` | The race begins |
| `stop` | The bus pulls in |
| `squeeze` | Someone has to hang off the door |
| `go` | Everyone is on |
| `ahead`, `behind` | You pass the rival, or he passes you |
| `grip` | The people on the door are slipping |
| `fall` | Someone falls off |
| `pothole`, `crash`, `cow` | You hit one |
| `moo` | A cow ignores the horn |
| `police`, `fine` | The police are near, or they fine you |
| `paid` | Someone gets off and pays |
| `close` | You squeeze past a vehicle |
| `chat` | It has been quiet for a while |
| `late` | Time runs out |
| `win`, `lose` | You arrive first, or second |

Keep clips under three seconds. Only use recordings you made or have permission to use.

## Credits

Speech made with [Piper](https://github.com/OHF-Voice/piper1-gpl), then reshaped with [Praat](https://www.praat.org). Men: `ne_NP-chitwan-medium`, CC0. Women and the boy: `ne_NP-google-medium`, trained on [OpenSLR 43](https://www.openslr.org/43/), CC BY-SA 4.0.
