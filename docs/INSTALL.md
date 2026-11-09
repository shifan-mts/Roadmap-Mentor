# Installing Roadmap Mentor on Linux

Build artifacts (see `scripts/release.sh`):

- `packages/app/release/roadmap-mentor_<version>_amd64.deb`
- `packages/app/release/Roadmap Mentor-<version>.AppImage`

Everything is local-first. The database lives in the Electron user-data
directory (`~/.config/Roadmap Mentor/app.db` by default); API keys go to the OS
keyring through Electron `safeStorage`, never to the database or logs.

## Debian/Ubuntu package (recommended)

```bash
sudo apt install ./packages/app/release/roadmap-mentor_0.0.0_amd64.deb
```

Then launch **Roadmap Mentor** from the application menu. The package installs
under `/opt/Roadmap Mentor` and registers a `.desktop` entry and icons. `dpkg`
installs the Chromium sandbox helper with the correct owner/mode, so the `.deb`
runs with the sandbox enabled.

## AppImage

```bash
chmod +x "Roadmap Mentor-0.0.0.AppImage"
./"Roadmap Mentor-0.0.0.AppImage"
```

### FUSE requirement

AppImage needs FUSE 2. On Ubuntu 24.04+ the package is `libfuse2t64`:

```bash
sudo apt install libfuse2t64
```

Without it, run the AppImage in extract-and-run mode instead:

```bash
./"Roadmap Mentor-0.0.0.AppImage" --appimage-extract-and-run
```

### Sandbox on newer Ubuntu releases

Recent Ubuntu kernels/apparmor restrict unprivileged user namespaces. If the
AppImage exits with a `chrome-sandbox` owner/mode error, either fix the helper
inside the extracted image or start it with:

```bash
./"Roadmap Mentor-0.0.0.AppImage" --no-sandbox
```

`--no-sandbox` disables Chromium's sandbox for that process; prefer the `.deb`
if you want the sandbox enabled. The same flag is needed for `pnpm dev` /
`electron .` when running from a checkout in this environment.

## Tray and notifications

The tray icon and notifications rely on StatusNotifier/AppIndicator support. On
GNOME install the AppIndicator extension and log back in:

```bash
sudo apt install gnome-shell-extension-appindicator
```

Closing the window hides it to the tray when **Hide to tray on close** is on.

## AI providers

Ollama is the default and needs no key (`http://127.0.0.1:11434`). Cloud
providers (Gemini, OpenAI, Claude) require a keyring; if the OS keyring is
unavailable or uses the weak `basic_text` backend, cloud keys are refused and
only Ollama settings can be saved.
