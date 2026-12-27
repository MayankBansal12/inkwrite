# Inkwrite Desktop 0.3.0

First launch opens the web app's sign-in screen or the account's document
library if a session already exists. **Write on this device** opens the local
library without uploading drafts. Choose a document or **New document** to
write. Use **Cloud documents** in the local library to sign in later.
Inkwrite remembers which window you used last. Local writers return directly
to the library or the editor, even offline. Cloud writers return to /docs.

The local window bundles the web editor, fonts and drawing assets with Vite.
Keep the Inkwrite profile name and `inkwrite://editor/` origin stable across
releases. Chromium stores the library, drafts and history in that profile’s
IndexedDB. The browser and desktop have separate local libraries.
Reopening the desktop editor restores the last local document, its reading
position and the caret when the saved revision still matches.

## Fedora preview on this laptop

Search for **Inkwrite** in Activities. The launcher opens a user-local AppImage
and reuses the web and Ask Ink services on this machine. If either port is
free, the launcher starts that service from this checkout on loopback. It
stops only its own processes on exit. There is no service at login. The
launcher needs this checkout, Node, Bun and the web and server dependencies
for connected features. Opening the AppImage directly skips this helper.

To install or refresh this preview after packaging, run
`pnpm --filter inkwrite-desktop run install:preview` from the repository
root. The installer uses the current user's XDG data directory (normally
`~/.local/share`). It writes `applications/page.inkwrite.desktop` and
`inkwrite-preview/`. To remove the launcher, remove those two entries.
The document profile in the XDG config directory remains separate.

## Run from the repository root

Use Node 22.12 or later in the Node 22 series and pnpm 10.10.0.
Install both workspaces so the web postinstall script prepares the editor assets.

```sh
pnpm --filter web --filter inkwrite-desktop install --frozen-lockfile
pnpm --filter inkwrite-desktop start
```

The start command rebuilds before launching. Local writing, version history,
drawing and export work offline. Press Alt on Linux or Windows to show the menu.
Use Ctrl or Command with N for a new document, O for the library, Alt+E for
HTML export, P for print and Shift+O for cloud documents. HTML exports omit
editable history. Closing waits for pending local writes. A failed save leaves
the window open for retry. Pasted remote images show a link and instructions
for inserting a local copy. HTML widgets run in sandboxed frames and can load
HTTPS resources.

## Connected features

By default this development build uses the web app at `http://127.0.0.1:3001`.
Run the web and API services for Ask Ink. Cloud documents, sign-in and sharing
also need the web app's WorkOS and Convex configuration. The local editor sends
Ask Ink requests to the web app's /api/chat route. A separate window loads
/docs in a persistent, isolated browser session. Page settings are shared
across windows. To reference local text in a cloud chat, choose Attach →
Reference another document → Choose from this device, then confirm a document.
Only its saved text and label are copied. To open a shared link, copy it and
choose File → Open Copied Document Link.

For distribution set `INKWRITE_WEB_ORIGIN` at build time to an HTTPS origin
running the matching web app, including /desktop/session and /callback.
In CI set the repository variable with the same name. Only public origins
are bundled. The development build uses the public WorkOS redirect origin
for share links if configured. For social sign-in, the system browser returns
through the web callback to a temporary listener on 127.0.0.1. Register the
callback with WorkOS. The local test setup uses http://localhost:3001/callback.
A different registered URL can be configured on the web server with
`INKWRITE_DESKTOP_CALLBACK`.

## Package and verify

```sh
pnpm --filter inkwrite-desktop run package
pnpm --filter inkwrite-desktop test
```

Use `run pack` for an unpacked app only. Linux packaging requires rpmbuild
and standard archive tools. Use `xvfb-run -a` on a headless Linux runner.
The smoke test launches the unpacked executable with a disposable profile.
Set `INKWRITE_EXECUTABLE` to an absolute path to test an AppImage or
extracted package. Set `INKWRITE_DEV=1` to test the current bundle with
development Electron.

Additional checks from apps/desktop after bundling, with a disposable display:

```sh
INKWRITE_XVFB=1 xvfb-run -a node --test capture.test.mjs
node --test --test-concurrency=1 startup.test.mjs signin.test.mjs
node --env-file=../web/.env.local --test live.test.mjs
```

The capture test selects the test window programmatically. The sign-in test
uses the local web server and stubs the external browser. It checks a delayed
cloud load, cancellation, retries and changing documents during sign-in.
Both sign-in and live tests use the display clipboard. The live test
requires Chrome, the local web server, working Ask Ink, test WorkOS and dev
Convex. It sends a synthetic prompt, provisions a temporary user, injects
test sessions into Electron and Chrome, edits a shared document and exercises
the clipboard. It deletes the user and leaves a test document in development.
Provider consent and email delivery need separate end-to-end checks.

[Desktop CI](../../.github/workflows/inkwrite-desktop.yml) targets AppImage,
RPM and DEB on Linux, NSIS on Windows and DMG on macOS. It tests the unpacked
app on each native runner before uploading artifacts. These are development
builds. Signing, notarization, installer testing and automatic updates remain
release work.
