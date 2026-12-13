# justDraw

justDraw is a small browser extension for temporary webpage annotations. It runs locally in Helium and compatible Chromium browsers.

## Install locally

1. Open your browser’s extensions manager. Use `chrome://extensions` in Helium and Chrome, or `edge://extensions` in Edge.
2. Turn on **Developer mode** and select **Load unpacked**.
3. Select the `justDraw` folder containing `manifest.json`. If you have the ZIP, extract it first and select the extracted folder.
4. Open an ordinary webpage and click **justDraw** in the browser toolbar. Pin the extension if you want one-click access.

Click the floating button to open the toolbox. Drag the button vertically to move it. Click the browser action again or use **Close justDraw** in the toolbox to end the session and discard the page’s drawings. Reloading or navigating away also clears the session.

## Draw and edit

| Control | How to use it |
| --- | --- |
| Pen or Pencil | Drag with the primary mouse button. The pencil uses softer, translucent ink. |
| Stroke width | Choose a pen and pencil width from 1 to 30 px. |
| Ink colour | Choose from 24 presets or open the native custom colour picker. |
| Eraser | The circle shows the area each pass erases. It starts at 24 px. With Eraser selected, reopen the toolbar and use **Eraser width** to choose 1–64 px. The extension remembers this width separately. |
| Select and move | Click visible ink to select the topmost drawing. Drag the drawing to move it, including its erased areas. Use the toolbox’s **Delete selected drawing** button or press Delete or Backspace to remove it. |
| Cursor | Use the webpage normally while keeping the annotations visible. |
| Drawing anchor | Page is the default. Page drawings follow document or scrollable panel content. Screen drawings stay in the same viewport position. Changing modes affects new drawings. |
| Undo, redo, and clear | Undo and redo cover strokes, erasure, moves, deletion and clearing the canvas. |

Shortcuts while annotating are **V** for Cursor, **S** for Select, **P** for Pen, **N** for Pencil, **E** for Eraser and **M** to switch the drawing anchor. Use **Ctrl/Cmd+Z** to undo and **Ctrl/Cmd+Shift+Z** or **Ctrl/Cmd+Y** to redo. **Esc** dismisses open controls, cancels a drag, deselects a drawing or switches to Cursor. The default browser-level toggle is **Alt+Shift+D** and can be changed on the browser’s extension shortcuts page.

The drawing surface covers the main webpage. Embedded frames handle their own input. Browsers restrict injection into internal pages, browser PDF viewers, and the Chrome Web Store. Local files require the extension’s **Allow access to file URLs** setting where the browser provides it.

## Files and permissions

- `background.js` injects the extension after the browser action is invoked. `activeTab` grants temporary access to the current tab and `scripting` enables injection.
- `session.js` handles input, preferences, and cleanup. `storage` saves only the selected anchor, colour, stroke width, eraser width, and launcher position in browser-local storage.
- `scene.js` handles viewport-sized rendering, scroll anchors, erasure and the most recent 80 undoable edits.
- `toolbar.js` contains the isolated interface and its inline SVGs. The extension uses system fonts.

There is no build step. Load the extension folder directly. To build a distributable ZIP, archive the folder’s contents with `manifest.json` at the root.

## Chrome Web Store preparation

**justDraw** is the working name. Check availability and naming rights before submitting. Use the release ZIP as the package and complete the Store listing, Privacy and Distribution fields. The extension’s single purpose is temporary drawing and annotation on a webpage after a user invokes it. This release includes a 1280 × 800 screenshot of the actual extension and a privacy statement for review and hosting by the publisher. [Prepare your extension](https://developer.chrome.com/docs/webstore/prepare/) · [Privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy/) · [Submit an item](https://developer.chrome.com/docs/webstore/publish/)

