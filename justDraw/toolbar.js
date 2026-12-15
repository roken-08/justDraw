(() => {
  "use strict";

  const paths = {
    mark: '<path d="M5 14.5c2.7 0 3.6-7 6.2-7 1.8 0 .3 4.4 2 4.4 1.1 0 2.2-2.8 4.8-2.8"/><path d="m15.8 5.4 2.4-1.9 2.3 2.3-2 2.5"/>',
    cursor: '<path d="m5 3 14 10-6.4.8-3.1 5.7L5 3Z"/>',
    select: '<path d="M5 8V5h3m6 0h3v3m0 6v3h-3m-6 0H5v-3"/><path d="m10 9 6 4-3 .4-1.6 2.6L10 9Z"/>',
    pen: '<path d="m13.6 5.4 3 3M5 16l1.2-4L15 3.2a1.4 1.4 0 0 1 2 0L19 5a1.4 1.4 0 0 1 0 2l-8.8 8.8L6 17l-1 2h11"/>',
    pencil: '<path d="m13 6 3 3M5 13l-1 5 5-1L19 7a1.5 1.5 0 0 0 0-2.1l-1.9-1.9A1.5 1.5 0 0 0 15 3L5 13Zm0 0 4 4"/>',
    eraser: '<path d="m8 8 7 7m-9.5 2L3.8 15a2 2 0 0 1 0-2.8l8.7-8.7a2 2 0 0 1 2.8 0l4 4a2 2 0 0 1 0 2.8L12 17H5.5ZM10 17h9"/>',
    page: '<rect x="5" y="3" width="12" height="16" rx="2"/><path d="M8 7h6m-6 4h6m-6 4h3"/>',
    screen: '<rect x="3.5" y="4.5" width="15" height="10.5" rx="2"/><path d="M11 15v3m-4 0h8"/>',
    undo: '<path d="M8 6 4 10l4 4m-4-4h9a4 4 0 0 1 0 8"/>',
    redo: '<path d="m14 6 4 4-4 4m4-4H9a4 4 0 0 0 0 8"/>',
    delete: '<path d="M4 6h14m-9 0V3.5h4V6M6 6l.8 12h8.4L16 6M9.5 9v6m3-6v6"/>',
    clear: '<path d="M11 5H5v12h12v-6M13.5 4.5l4 4m0-4-4 4"/>',
    close: '<path d="m6 6 10 10M16 6 6 16"/>',
    width: '<path d="M4 6h14M4 11h14M4 16h14" stroke-width="1"/><path d="M4 11h14" stroke-width="2"/><path d="M4 16h14" stroke-width="3"/>',
  };

  const colors = [
    ["Ink", "#171a23"], ["Graphite", "#475569"], ["Slate", "#8190a5"], ["Fog", "#b8c1ce"],
    ["Paper", "#f6f7fb"], ["White", "#ffffff"],
    ["Scarlet", "#e34949"], ["Coral", "#f3775f"], ["Tangerine", "#ee8735"], ["Amber", "#e7aa2f"],
    ["Lemon", "#ead65c"], ["Olive", "#9aa347"],
    ["Forest", "#287749"], ["Leaf", "#4aab61"], ["Mint", "#62ce9e"], ["Teal", "#289c9a"],
    ["Cyan", "#42b9d7"], ["Sky", "#6aa9ee"],
    ["Blue", "#3973ed"], ["Indigo", "#5656cf"], ["Violet", "#8c64de"], ["Lilac", "#b698e9"],
    ["Magenta", "#c74d9b"], ["Rose", "#eb819f"],
  ];

  const styles = `
    :host { all: initial !important; display: block !important; position: fixed !important;
      inset: 0 !important; width: auto !important; height: auto !important; margin: 0 !important;
      padding: 0 !important; border: 0 !important; z-index: 2147483647 !important;
      pointer-events: none !important; visibility: visible !important; color-scheme: light dark !important;
      isolation: isolate !important; }
    *, *::before, *::after { box-sizing: border-box; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    /* Chromium uses the capture target's cursor during a drag, including the host reset above. */
    :host([data-tool-cursor]) { cursor: none !important; }
    .tool-cursor { position: absolute; top: 0; left: 0; pointer-events: none; }
    .tool-cursor > .pen-tip { width: 20px; height: 20px; transform: translate(-2px,-18px); }
    .tool-cursor > .pencil-tip { width: 22px; height: 22px; transform: translate(-2px,-20px);
      fill: #fff; stroke: #171a23; stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
    .eraser-ring { position: absolute; top: 0; left: 0; transform: translate(-50%,-50%); border-radius: 50%;
      box-shadow: inset 0 0 0 1px #171a23, 0 0 0 1px #fff; }
    [hidden] { display: none !important; }
    .dock { --surface: rgb(249 249 251 / .96); --fg: #26272e; --muted: #5c606d;
      --line: rgb(27 31 42 / .14); --hover: rgb(39 43 58 / .08); --on: rgb(39 43 58 / .13);
      --shadow: 0 3px 8px #17203310, 0 9px 24px #17203323; --tip: #292b35; --tip-text: white;
      position: absolute; right: 12px; transform: translateY(-50%); display: flex; align-items: center;
      font: 500 12px/1.35 system-ui, sans-serif; color: var(--fg); user-select: none; }
    @media (prefers-color-scheme: dark) { .dock { --surface: rgb(33 34 39 / .96); --fg: #f1f1f5;
      --muted: #b1b4c0; --line: rgb(240 242 255 / .16); --hover: rgb(234 237 255 / .10);
      --on: rgb(234 237 255 / .17); --shadow: 0 3px 8px #0004, 0 9px 24px #0005;
      --tip: #ececf2; --tip-text: #202127; } }
    button { appearance: none; border: 0; border-radius: 7px; padding: 0; color: inherit;
      background: transparent; display: grid; place-items: center; position: relative;
      width: 29px; height: 29px; flex: 0 0 auto; cursor: pointer; font: inherit; }
    button:focus-visible, input:focus-visible { outline: 2px solid #7496fc; outline-offset: 2px; }
    button:not(:disabled):hover { background-color: var(--hover); }
    button[aria-pressed=true], button[aria-expanded=true]:not(.launcher) { background-color: var(--on); }
    button:disabled { opacity: .35; cursor: default; }
    svg { display: block; width: 18px; height: 18px; }
    .surface { background: var(--surface); border: 1px solid var(--line);
      box-shadow: var(--shadow); backdrop-filter: blur(12px); pointer-events: auto; }
    .launcher { width: 38px; height: 38px; border-radius: 50%; touch-action: none;
      opacity: .72; transition: opacity 130ms ease; }
    .launcher svg { width: 22px; height: 22px; }
    .launcher:not(:disabled):hover, .launcher[aria-expanded=true], .launcher:focus-visible {
      background: var(--surface); opacity: 1; }
    .launcher[data-drawing=true] { opacity: .86; }
    .launcher[data-dragging=true] { cursor: grabbing; opacity: 1; }
    .panel { position: absolute; right: 46px; top: 50%; transform: translateY(-50%); display: flex;
      align-items: center; width: max-content; max-width: calc(100vw - 64px); flex-wrap: wrap;
      gap: 3px; padding: 4px; border-radius: 12px; animation: appear 110ms ease-out; }
    .dock[data-edge=top] .panel { top: 0; transform: none; }
    .dock[data-edge=bottom] .panel { top: auto; bottom: 0; transform: none; }
    .group { display: flex; gap: 1px; align-items: center; }
    .group + .group { border-inline-start: 1px solid var(--line); padding-inline-start: 3px; }
    .color-dot { width: 16px; height: 16px; border: 1px solid var(--line); border-radius: 50%; }
    .sub { position: absolute; inset-inline-end: 0; top: calc(100% + 7px); padding: 10px;
      border-radius: 12px; display: grid; gap: 8px; width: max-content; max-width: calc(100vw - 63px);
      animation: appear 110ms ease-out; }
    .dock[data-up=true] .sub { top: auto; bottom: calc(100% + 7px); }
    .palette { display: grid; grid-template-columns: repeat(6, 22px); gap: 4px; }
    .swatch { width: 22px; height: 22px; border-radius: 50%; border: 1px solid var(--line); }
    .swatch:not(:disabled):hover { background: var(--swatch); outline: 1px solid var(--muted); outline-offset: 1px; }
    .swatch[aria-pressed=true] { outline: 2px solid var(--fg); outline-offset: 1px; }
    .swatch[aria-pressed=true]:focus-visible { outline: 2px solid #7496fc; }
    .field { display: flex; gap: 10px; justify-content: space-between; align-items: center; }
    .color-field { padding-top: 5px; border-top: 1px solid var(--line); color: var(--muted); }
    input[type=color] { width: 29px; height: 24px; padding: 1px 2px; border: 1px solid var(--line);
      border-radius: 5px; background: var(--hover); cursor: pointer; }
    input[type=range] { width: 145px; max-width: 100%; margin: 0; accent-color: var(--fg); cursor: pointer; }
    output { color: var(--muted); font-variant-numeric: tabular-nums; }
    [data-tip]::after { content: attr(data-tip); position: absolute; top: calc(100% + 8px);
      right: 0; z-index: 2; border-radius: 5px; padding: 4px 7px; background: var(--tip);
      color: var(--tip-text); font: 500 11px/1.35 system-ui, sans-serif; white-space: nowrap;
      opacity: 0; pointer-events: none; transition: opacity 100ms; }
    .dock[data-up=true] [data-tip]::after { top: auto; bottom: calc(100% + 8px); }
    [data-tip]:hover::after, [data-tip]:focus-visible::after { opacity: 1; transition-delay: 350ms; }
    .panel:has(.sub:not([hidden])) [data-tip]::after { display: none; }
    @media (max-width: 360px) { .panel { justify-content: flex-end; }
      .group + .group { border-inline-start: 0; padding-inline-start: 0; } }
    @media (max-width: 245px) { .palette { grid-template-columns: repeat(4, 22px); } }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important;
      transition: none !important; } }
    @keyframes appear { from { opacity: .65; } to { opacity: 1; } }
  `;

  const icon = (name) => '<svg viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" ' +
    'stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + '</svg>';

  function button(id, label, shortcut, glyph, attrs = "") {
    const tip = shortcut ? label + " (" + shortcut + ")" : label;
    return '<button type="button" id="' + id + '" aria-label="' + label + '" data-tip="' + tip +
      '"' + (shortcut ? ' aria-keyshortcuts="' + shortcut + '"' : "") + " " + attrs + ">" +
      (glyph ? icon(glyph) : '<span class="color-dot"></span>') + "</button>";
  }

  globalThis.__justDrawToolbar = (root, signal, actions) => {
    const style = new CSSStyleSheet();
    style.replaceSync(styles);
    root.adoptedStyleSheets = [style];
    const tools = [
      ["cursor", "Cursor", "V"], ["select", "Select and move", "S"], ["pen", "Pen", "P"],
      ["pencil", "Pencil", "N"], ["eraser", "Eraser", "E"],
    ];

    root.innerHTML =
      '<canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas>' +
      '<div class="tool-cursor" aria-hidden="true" hidden>' +
      '<svg class="pen-tip" viewBox="0 0 20 20"><path d="M2 18 3.7 12.9 14.7 1.9 A2.4 2.4 0 0 1 18.1 5.3 L7.1 16.3Z" ' +
      'fill="#191a1d" stroke="white" stroke-width="1.15" stroke-linejoin="round"/></svg>' +
      '<svg class="pencil-tip" viewBox="0 0 22 22"><path d="m2 20 1.5-6.5L16 1l5 5L8.5 18.5Z"/>' +
      '<path d="m3.5 13.5 5 5M13 4l5 5M6 16 15.5 6.5"/><path d="m2 20 .6-3 2.4 2.4Z" fill="#171a23"/></svg>' +
      '<div class="eraser-ring"></div></div>' +
      '<div class="dock">' + button("launcher", "justDraw tools", "", "mark",
        'class="launcher surface" aria-controls="tools" aria-expanded="false"') +
      '<div id="tools" class="panel surface" role="group" aria-label="justDraw tools" hidden>' +
      '<div class="group">' +
      tools.map(([id, label, key]) => button(id, label, key, id, 'aria-pressed="false"')).join("") +
      '</div><div class="group">' +
      button("color", "Ink colour", "", "", 'aria-controls="palette" aria-expanded="false"') +
      button("width", "Stroke width", "", "width", 'aria-controls="sizes" aria-expanded="false"') +
      button("mode", "Drawing anchor", "M", "page") +
      '</div><div class="group">' +
      button("undo", "Undo", "", "undo") + button("redo", "Redo", "", "redo") +
      button("delete", "Delete selection", "Delete", "delete", "hidden") +
      button("clear", "Clear drawings", "", "clear") +
      button("close", "Close justDraw", "", "close") +
      '</div><div id="palette" class="sub surface" role="group" aria-label="Ink colour" hidden>' +
      '<div class="palette">' + colors.map(([name, hex]) => '<button type="button" class="swatch" ' +
        'aria-label="' + name + '" title="' + name + '" aria-pressed="false" data-color="' + hex +
        '" style="background:' + hex + ';--swatch:' + hex + '"></button>').join("") + '</div>' +
      '<label class="field color-field">Custom colour <input id="custom" type="color"></label></div>' +
      '<div id="sizes" class="sub surface" role="group" aria-labelledby="size-label" hidden>' +
      '<div class="field"><label id="size-label" for="size">Stroke width</label><output for="size"></output></div>' +
      '<input id="size" type="range" min="1" max="30" step="1"></div></div></div>';

    const get = (id) => root.getElementById(id);
    const dock = root.querySelector(".dock");
    const ring = root.querySelector(".eraser-ring");
    const cursor = root.querySelector(".tool-cursor");
    const penTip = root.querySelector(".pen-tip");
    const pencilTip = root.querySelector(".pencil-tip");
    const panel = get("tools");
    const launcher = get("launcher");
    const colorDot = root.querySelector(".color-dot");
    const custom = get("custom");
    const size = get("size");
    const sizeLabel = get("size-label");
    const widthButton = get("width");
    let widthKey = "width";
    const output = root.querySelector("output");
    const mode = get("mode");
    const swatches = root.querySelectorAll(".swatch");
    const undo = get("undo");
    const redo = get("redo");
    const remove = get("delete");
    const clear = get("clear");
    const toolButtons = tools.map(([id]) => get(id));
    let drag;
    let moved = false;
    let sub;
    let savedPosition = 0.46;
    let displayedMode;
    undo.setAttribute("aria-keyshortcuts", "Control+Z Meta+Z");
    redo.setAttribute("aria-keyshortcuts", "Control+Shift+Z Meta+Shift+Z Control+Y Meta+Y");
    undo.dataset.tip = "Undo (Ctrl/⌘+Z)";
    redo.dataset.tip = "Redo (Ctrl/⌘+Shift+Z)";

    function openSub(id) {
      const next = sub === id ? null : id;
      for (const [control, target] of [["color", "palette"], ["width", "sizes"]]) {
        get(target).hidden = target !== next;
        get(control).setAttribute("aria-expanded", String(target === next));
      }
      sub = next;
    }

    function expanded(open, focus = false) {
      if (!open && panel.contains(root.activeElement)) launcher.focus({ preventScroll: true });
      panel.hidden = !open;
      launcher.setAttribute("aria-expanded", String(open));
      if (!open) openSub(null);
      else if (focus) (panel.querySelector('[aria-pressed=true]') || toolButtons[0]).focus();
    }

    function position(ratio = savedPosition) {
      savedPosition = ratio;
      const height = innerHeight;
      const margin = Math.min(25, height / 2);
      const top = Math.max(margin, Math.min(height - margin, height * ratio));
      dock.style.top = top + "px";
      dock.dataset.up = String(top > height / 2);
      dock.dataset.edge = top < 62 ? "top" : height - top < 62 ? "bottom" : "";
    }

    launcher.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      moved = false;
      drag = { id: event.pointerId, start: event.clientY, top: dock.getBoundingClientRect().top + 19 };
      launcher.setPointerCapture(event.pointerId);
    }, { signal });
    window.addEventListener("pointermove", (event) => {
      if (event.pointerId !== drag?.id) return;
      const delta = event.clientY - drag.start;
      if (!moved && Math.abs(delta) < 4) return;
      moved = true;
      launcher.dataset.dragging = "true";
      const margin = Math.min(25, innerHeight / 2);
      const top = Math.max(margin, Math.min(innerHeight - margin, drag.top + delta));
      position(top / Math.max(innerHeight, 1));
    }, { signal, capture: true });
    function finishDrag(event) {
      if (!drag || (event.type !== "blur" && event.pointerId !== drag.id)) return;
      drag = null;
      launcher.dataset.dragging = "false";
      if (moved) actions.preference("position", savedPosition);
    }
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
      window.addEventListener(event, finishDrag, { signal, capture: true });
    }
    window.addEventListener("blur", finishDrag, { signal });
    launcher.addEventListener("click", (event) => {
      if (event.detail && moved) return;
      expanded(panel.hidden, event.detail === 0);
    }, { signal });

    panel.addEventListener("click", (event) => {
      const target = event.target.closest("button");
      if (!target) return;
      if (target.dataset.color) actions.preference("color", target.dataset.color);
      else if (toolButtons.includes(target)) actions.tool(target.id);
      else if (target.id === "color") openSub("palette");
      else if (target.id === "width") openSub("sizes");
      else actions[target.id]?.();
    }, { signal });

    for (const input of [custom, size]) {
      function updatePreference(event) {
        actions.preference(input === size ? widthKey : "color", input.value, event.type === "change");
      }
      input.addEventListener("input", updatePreference, { signal });
      input.addEventListener("change", updatePreference, { signal });
    }

    return {
      canvases: root.querySelectorAll("canvas"),
      cursor,
      position, expanded,
      escape() {
        if (sub) {
          get(sub === "palette" ? "color" : "width").focus();
          openSub(null);
        } else if (!panel.hidden) {
          expanded(false);
        } else {
          return false;
        }
        return true;
      },
      update(tool, prefs, status, maxWidths) {
        penTip.toggleAttribute("hidden", tool !== "pen");
        pencilTip.toggleAttribute("hidden", tool !== "pencil");
        ring.hidden = tool !== "eraser";
        ring.style.width = ring.style.height = prefs.eraserWidth + "px";
        launcher.dataset.drawing = String(tool !== "cursor");
        for (const control of toolButtons) control.setAttribute("aria-pressed", String(control.id === tool));
        colorDot.style.backgroundColor = prefs.color;
        custom.value = prefs.color;
        widthKey = tool === "eraser" ? "eraserWidth" : "width";
        const label = tool === "eraser" ? "Eraser width" : "Stroke width";
        sizeLabel.textContent = label;
        widthButton.setAttribute("aria-label", label);
        size.max = maxWidths[widthKey];
        size.value = prefs[widthKey];
        output.value = size.value + " px";
        widthButton.dataset.tip = label + " · " + output.value;
        for (const swatch of swatches) swatch.setAttribute("aria-pressed", String(swatch.dataset.color === prefs.color));
        if (displayedMode !== prefs.mode) {
          displayedMode = prefs.mode;
          const label = prefs.mode === "page" ? "Page-anchored" : "Screen-anchored";
          mode.innerHTML = icon(prefs.mode);
          mode.setAttribute("aria-label", label + ". Switch drawing anchor");
          mode.dataset.tip = label + " (M)";
        }
        undo.disabled = !status.undo;
        redo.disabled = !status.redo;
        remove.hidden = !status.selected;
        clear.disabled = !status.clear;
        position(prefs.position);
      },
    };
  };
})();
