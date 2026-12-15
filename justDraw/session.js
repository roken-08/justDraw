(() => {
  "use strict";

  const key = Symbol.for("justDraw.session");
  const createScene = globalThis.__justDrawScene;
  const createToolbar = globalThis.__justDrawToolbar;
  delete globalThis.__justDrawScene;
  delete globalThis.__justDrawToolbar;

  if (globalThis[key]) {
    globalThis[key]();
    return;
  }

  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  const defaults = { width: 4, eraserWidth: 24, color: "#3973ed", mode: "page", position: 0.46 };
  const maxWidths = { width: 30, eraserWidth: 64 };
  const tools = { v: "cursor", s: "select", p: "pen", n: "pencil", e: "eraser" };
  let prefs = { ...defaults };
  let tool = "pen";
  let scene;
  let ui;
  let pointer;
  let suppressClick = false;
  let stopWatchingScale;
  let resizeObserver;
  let hoverPoint;
  // Keep the overlay transparent to hit testing so wheel events reach nested scroll areas.
  const hideCursor = new CSSStyleSheet();
  hideCursor.replaceSync(":root, :root * { cursor: none !important; }");
  const touched = new Set();

  function normalize(name, value) {
    if (name === "color") return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : defaults.color;
    if (name === "mode") return value === "screen" ? "screen" : "page";
    const number = Number(value);
    if (!Number.isFinite(number)) return defaults[name];
    if (name in maxWidths) return Math.max(1, Math.min(maxWidths[name], Math.round(number)));
    return Math.max(0, Math.min(1, number));
  }

  function refresh() {
    ui?.update(tool, prefs, scene.status(), maxWidths);
  }

  function updateCursor() {
    const visible = !!hoverPoint && (tool === "eraser" || tool === "pen" || tool === "pencil");
    if (visible) {
      ui.cursor.style.transform = "translate(" + hoverPoint.x + "px," + hoverPoint.y + "px)";
    }
    if (visible === !ui.cursor.hidden) return;
    ui.cursor.hidden = !visible;
    host.toggleAttribute("data-tool-cursor", visible);
    if (visible) document.adoptedStyleSheets.push(hideCursor);
    else {
      const index = document.adoptedStyleSheets.indexOf(hideCursor);
      if (index >= 0) document.adoptedStyleSheets.splice(index, 1);
    }
  }

  function trackPointer(event) {
    if (!event.isPrimary || event.pointerType === "touch") return;
    const overControls = event.target === host && event.pointerId !== pointer;
    hoverPoint = overControls ? null : { x: event.clientX, y: event.clientY };
    updateCursor();
  }

  function hideToolCursor() {
    hoverPoint = null;
    if (ui) updateCursor();
  }

  function preference(name, value, persist = true) {
    touched.add(name);
    prefs[name] = normalize(name, value);
    refresh();
    if (persist) {
      // Independent keys keep unrelated settings intact across tabs.
      try {
        chrome.storage.local.set({ ["justDraw." + name]: prefs[name] }).catch(() => {});
      } catch {
        // The current session can still run after an extension update.
      }
    }
  }

  function setTool(next) {
    interrupt();
    tool = next;
    if (tool !== "select") scene.deselect();
    ui.expanded(false);
    refresh();
    updateCursor();
  }

  function retirePointer() {
    const released = pointer;
    pointer = undefined;
    if (released !== undefined && host.hasPointerCapture(released)) host.releasePointerCapture(released);
  }

  function interrupt() {
    if (pointer === undefined) return;
    scene.end(true);
    retirePointer();
  }

  function close() {
    hideToolCursor();
    lifecycle.abort();
    stopWatchingScale?.();
    resizeObserver?.disconnect();
    retirePointer();
    scene?.dispose();
    host.remove();
    delete globalThis[key];
  }

  function history(direction) {
    interrupt();
    scene.step(direction);
  }

  function clear() {
    interrupt();
    scene.clear();
  }

  function deleteSelected() {
    interrupt();
    scene.deleteSelection();
  }

  function switchMode() {
    interrupt();
    preference("mode", prefs.mode === "page" ? "screen" : "page");
  }

  // Register the toggle before loading storage, so a fast second click can always close.
  globalThis[key] = close;
  try {
    ui = createToolbar(root, signal, {
      preference, tool: setTool, mode: switchMode, undo: () => history(-1), redo: () => history(1),
      delete: deleteSelected, clear, close,
    });
    const [paper, preview] = ui.canvases;
    // The canvas stays visually transparent and never intercepts scroll hit testing.
    scene = createScene(paper, preview, host, refresh);
    document.documentElement.append(host);
    refresh();
  } catch (error) {
    close();
    throw error;
  }

  chrome.storage.local.get(Object.keys(defaults).map(name => "justDraw." + name)).then(saved => {
    if (signal.aborted) return;
    for (const name of Object.keys(defaults)) {
      const value = saved["justDraw." + name];
      if (!touched.has(name) && value !== undefined) prefs[name] = normalize(name, value);
    }
    refresh();
  }).catch(() => {});

  function on(type, handler, options = {}) {
    window.addEventListener(type, handler, { ...options, signal });
  }

  function take(event) {
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  }

  function pointerDown(event) {
    if (!event.isPrimary) return;
    suppressClick = false;
    if (event.target === host) return;
    ui.expanded(false);
    if (tool === "cursor" || event.button !== 0 || event.pointerType === "touch") return;
    if (event.clientX >= host.clientWidth || event.clientY >= host.clientHeight ||
        event.clientX < 0 || event.clientY < 0) return;
    if (pointer !== undefined) return;
    take(event);
    suppressClick = true;
    pointer = event.pointerId;
    host.setPointerCapture(pointer);
    scene.begin(event, tool, prefs);
  }

  function pointerMove(event) {
    if (event.pointerId !== pointer) return;
    take(event);
    if (!(event.buttons & 1)) {
      scene.end();
      retirePointer();
      return;
    }
    const events = event.getCoalescedEvents?.();
    scene.update(events?.length ? events : [event]);
  }

  function pointerUp(event) {
    if (event.pointerId !== pointer) return;
    take(event);
    scene.update([event]);
    scene.end();
    retirePointer();
  }

  function pointerCancel(event) {
    if (event.pointerId === pointer) interrupt();
  }

  for (const type of ["pointerover", "pointermove", "pointerdown"]) {
    on(type, trackPointer, { capture: true, passive: true });
  }
  on("pointerout", (event) => {
    if (!event.relatedTarget && pointer === undefined) hideToolCursor();
  }, { capture: true });
  on("blur", hideToolCursor);
  on("pointerdown", pointerDown, { capture: true });
  on("pointermove", pointerMove, { capture: true });
  on("pointerup", pointerUp, { capture: true });
  on("pointercancel", pointerCancel, { capture: true });
  host.addEventListener("lostpointercapture", (event) => {
    // Window listeners can finish the stroke if capture drops mid-drag.
    if (!(event.buttons & 1)) pointerCancel(event);
  }, { signal });
  on("click", (event) => {
    if (event.detail && suppressClick) take(event);
    suppressClick = false;
  }, { capture: true });
  on("blur", interrupt);
  on("scroll", scene.scrolled, { capture: true, passive: true });
  resizeObserver = new ResizeObserver(() => {
    ui.position(prefs.position);
    scene.viewportChanged();
  });
  resizeObserver.observe(host);
  on("pagehide", close);

  function watchScale() {
    stopWatchingScale?.();
    const query = matchMedia("(resolution: " + devicePixelRatio + "dppx)");
    const changed = () => {
      scene.viewportChanged();
      watchScale();
    };
    query.addEventListener("change", changed, { once: true });
    stopWatchingScale = () => query.removeEventListener("change", changed);
  }
  watchScale();

  on("keydown", (event) => {
    const inToolbar = event.target === host && !!root.activeElement;
    const source = inToolbar ? root.activeElement : event.composedPath()[0];
    if (event.defaultPrevented || event.isComposing || source?.isContentEditable ||
        (!inToolbar && source?.closest?.("input, textarea, select, [role=textbox]"))) return;
    const pressed = event.key.toLowerCase();
    const modifier = event.metaKey || event.ctrlKey;
    const localControl = inToolbar && source?.localName === "input";
    if (pressed === "escape") {
      if (localControl && source.type === "color") return;
      if (!ui.escape()) {
        if (pointer !== undefined) interrupt();
        else if (scene.status().selected) scene.deselect();
        else if (tool !== "cursor") setTool("cursor");
        else return;
      }
    } else if (!event.altKey && modifier && !localControl && (pressed === "z" || pressed === "y")) {
      if (tool === "cursor" && !inToolbar) return;
      const direction = pressed === "y" || event.shiftKey ? 1 : -1;
      const status = scene.status();
      if (!(direction < 0 ? status.undo : status.redo)) return;
      history(direction);
    } else if (!modifier && !event.altKey && !event.shiftKey && !localControl) {
      if (event.repeat) return;
      if (Object.hasOwn(tools, pressed)) setTool(tools[pressed]);
      else if (pressed === "m") switchMode();
      else if ((pressed === "delete" || pressed === "backspace") && scene.status().selected) {
        deleteSelected();
      } else return;
    } else return;
    take(event);
  }, { capture: true });
})();
