# vertov CLI

Zero-dependency command line for [Vertov](https://vertov.app). Needs Node 18+.

```bash
npm install -g vertov-cli
vertov login rk_your_key            # create a key under Settings → Agents
vertov upload demo.mp4 --title "What I changed"
vertov list
vertov copy latest
vertov open <id>
vertov record
```

Without installing, run any command as `npx vertov-cli <command>`.

| Command | What it does |
| --- | --- |
| `login <rk_key>` | Saves the key to `~/.config/vertov/cli.json` (mode 600). `VERTOV_KEY` also works. |
| `upload <file...> [--title <text>] [--space <id>] [--copy] [--json]` | Uploads MP4, MOV or WebM and prints one share link per file on stdout. |
| `list [--json]` | Recordings, newest first: id, length, status, title. |
| `link <id\|latest>` | Prints the share link. |
| `copy [id\|latest]` | Copies the share link (`pbcopy`, `wl-copy`, `xclip`, `xsel`, `clip`). |
| `open [id\|latest]` | Opens the recording in your browser. |
| `record` | Opens the recorder. |

## In CI

Set the key as the `VERTOV_KEY` secret and the link comes out on stdout:

```bash
URL=$(npx -y vertov-cli upload test-results/video.webm --title "Checkout test")
echo "$URL"
```

On vertov.app a command line upload is limited to 100 MB per file. The command exits non-zero on the first failure.

EU accounts set `VERTOV_URL=https://eu.vertov.app`. Set it to your own address for a self-hosted server.
