# Inkwrite on Android

This experimental app packages the same React, Tiptap and Excalidraw editor as the web playground. A native Android activity hosts the local build, handles the keyboard and Back button, and opens Android’s file and print dialogs. Cloud opens the configured Next.js workspace in a second activity. It uses the existing WorkOS account and Convex sync service. The packaged renderer has no Android dependency except its host callbacks. There is no iOS host yet.

## Try it

- On first launch, swipe through the introduction or tap Skip to reach sign-in. Choose Go to my documents to go directly to your local library. This introduction also appears once when updating from 0.2.1.
- Tap New page or open Templates. Drafts, history and drawings stay in WebView storage on the device. Check the save indicator before closing the app. Local drafts are separate from cloud documents. Uninstalling or clearing storage deletes them.
- Search opens a compact results list. Back from a document brings you back to the same list, including its search, filters, and scroll position. Cancel clears the search.
- Tap an existing page to read it, then tap the text to edit. Inkwrite remembers your place when you leave a local document. New blank pages bring up the keyboard. Use + for blocks, the pen for a full-screen drawing, and the document menu for the outline, page settings, search and history.
- Tap Cloud while online. For a private bb preview, sign in to bb inside the app first. Then use Inkwrite’s email code. Social login may require an external browser and isn't tested here. Use More → Open document link to paste a shared link from this workspace. Tap Device in the library or choose On this device from the document menu to go back. The computer hosting the preview must be available for cloud and Ask Ink.
- Start a document in Cloud to edit the same document on desktop. Opening a cloud document requires a connection. If Cloud is out of reach, tap Try again after reconnecting or Back to device to keep writing locally. If connectivity drops while editing a cloud document, stay on the page until sync completes. Reopen it online to review a recovery draft if needed.
- Tap the ink drop in a document for Ask Ink. For a private preview, open Cloud to authenticate first. The server uses its own configured provider key. Back returns to writing while a reply is pending. Reopen Ask Ink on the same document to see the result or stop the response.

## Build a test APK

Use the repository's Node.js and pnpm versions, a JDK with keytool, zip, and Android SDK platform 35 and build-tools 35.0.0. Set ANDROID_HOME to the SDK directory. Install from the repository root so web postinstall prepares the shared fonts. The build uses the origin from the web callback URL unless INKWRITE_ORIGIN supplies a trusted HTTPS deployment. Use a stable, dedicated origin because the two WebViews share that origin’s cookies and storage. Changing the origin changes which local drafts are visible.

```sh
pnpm install --frozen-lockfile
pnpm --filter inkwrite-mobile android
adb -s SERIAL install --no-incremental -r apps/mobile/dist/Inkwrite.apk
```

Requires Android 10 or later and a current Android System WebView. Install updates over the existing app to keep drafts. If Android rejects an update, check the signing key before considering an uninstall. Keep the ignored debug keystore in dist for updates, or set INKWRITE_DEBUG_KEY to a persistent private path. This is a personal test build. Use a separate release process for distribution.

For emulator integration tests only, serve the compiled web app on port 3017 and run the server on port 8000. Use `adb -s emulator-5584 reverse tcp:3017 tcp:3017` with the selected emulator serial. Build with `INKWRITE_ORIGIN=http://localhost:3017` to enable loopback HTTP. Rebuild with HTTPS before distributing.

## Check the renderer

Run `pnpm --filter inkwrite-mobile test` with Chrome installed. The tests exercise the built app at phone dimensions, including local saves, document management, drawing history, source blocks, phone selection controls, assistant review and the locked preview. They stub the assistant response. On Android also test a cold start in airplane mode, a force-stop after saving, Back with the keyboard visible, and editing from a second account on the web.
