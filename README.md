# File Manager

A fast Windows 10/11 (x64) file manager built with Electron, React, and TypeScript.

- **Quick navigation**: Pinned folders, automatic frecency sidebar, and browser-style tabs (restored on launch).
- **Live folder sizes**: Folder sizes are calculated automatically and update live as files change.
- **Full visibility**: Always shows file extensions and hidden files (while hiding protected OS system files).
- **Native integration**: Custom context menu with **Show more options** for the native Windows Explorer shell menu.

## Download & Install (Windows x64)

1. Go to the [Releases](https://github.com/andika0x10/file-manager/releases) page.
2. Download **`FileManager-Setup.exe`** from the latest release.
3. Double-click `FileManager-Setup.exe`.
   - **Windows SmartScreen notice**: Because this app is unsigned, Windows may display _"Windows protected your PC"_ on first run. Click **More info** → **Run anyway**.
4. The installer runs automatically without a wizard or administrator privileges, creates Start Menu and Desktop shortcuts, and launches **File Manager**.

> **Portable option**: A `.zip` archive is also attached to each release if you prefer to extract and run without installing.

### Auto-Updates

Installed versions automatically check for updates in the background via `update.electronjs.org` and prompt you to restart when a new release is ready.

## Development

```bash
npm install
npm start
```

### Scripts

- `npm run lint` — Run `oxlint` and `oxfmt --check`
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm test` — Run unit tests with Vitest
- `npm run make` — Build the Windows Squirrel installer and ZIP locally (`out/make/`)

## Creating a Release

Releases are built and uploaded to GitHub Releases automatically by GitHub Actions whenever a `v*` tag is pushed:

```bash
# Bump version (patch | minor | major) and create a git tag
npm version patch

# Push commit and tag to trigger the Release workflow
git push origin master --follow-tags
```

Once the **Release** workflow finishes:

1. Open **GitHub → Releases**.
2. Review the generated draft release (`FileManager-Setup.exe`, `RELEASES`, `.nupkg`, `.zip`).
3. Click **Publish release**.
