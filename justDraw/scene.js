(() => {
  "use strict";

  const identity = { x: 0, y: 0 };
  const maxHistory = 80;
  const maxPixels = 8_400_000;
  const overlaps = (a, b) =>
    a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;

  function include(bounds, point) {
    bounds.left = Math.min(bounds.left, point.x);
    bounds.right = Math.max(bounds.right, point.x);
    bounds.top = Math.min(bounds.top, point.y);
    bounds.bottom = Math.max(bounds.bottom, point.y);
  }

  function padded(bounds, x, y, pad) {
    return {
      left: bounds.left + x - pad,
      top: bounds.top + y - pad,
      right: bounds.right + x + pad,
      bottom: bounds.bottom + y + pad,
    };
  }

  function intersection(a, b) {
    return {
      left: Math.max(a.left, b.left),
      top: Math.max(a.top, b.top),
      right: Math.min(a.right, b.right),
      bottom: Math.min(a.bottom, b.bottom),
    };
  }

  function distanceSquared(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
    return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2;
  }

  function segmentsMeet(a, b, c, d, radius) {
    const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return true;
    return Math.min(distanceSquared(a, c, d), distanceSquared(b, c, d),
      distanceSquared(c, a, b), distanceSquared(d, a, b)) <= radius ** 2;
  }

  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  // The final segment is added to a copy so the next sample can smooth through it.
  function append(stroke, point) {
    const last = stroke.points.at(-1);
    if (Math.hypot(point.x - last.x, point.y - last.y) < 0.25) return false;
    const mid = midpoint(last, point);
    if (stroke.points.length === 1) stroke.curve.lineTo(mid.x, mid.y);
    else stroke.curve.quadraticCurveTo(last.x, last.y, mid.x, mid.y);
    stroke.points.push(point);
    include(stroke.bounds, point);
    return true;
  }

  function outline(stroke) {
    const path = new Path2D(stroke.curve);
    const last = stroke.points.at(-1);
    if (stroke.points.length === 1) {
      path.arc(last.x, last.y, stroke.width / 2, 0, Math.PI * 2);
    } else {
      path.lineTo(last.x, last.y);
    }
    return path;
  }

  function ink(ctx, stroke, path) {
    ctx.globalAlpha = stroke.tool === "pencil" ? 0.55 : 1;
    ctx.strokeStyle = ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineCap = ctx.lineJoin = "round";
    if (stroke.points.length === 1) ctx.fill(path);
    else ctx.stroke(path);
    ctx.globalAlpha = 1;
  }

  function scrollContainer(element) {
    for (let node = element; node && node !== document.documentElement && node !== document.body;
      node = node.parentElement || node.getRootNode().host) {
      const style = getComputedStyle(node);
      const scrolls = /^(auto|scroll|overlay)$/;
      if ((scrolls.test(style.overflowY) && node.scrollHeight > node.clientHeight) ||
          (scrolls.test(style.overflowX) && node.scrollWidth > node.clientWidth)) return node;
    }
    return null;
  }

  function scrollBox(element) {
    const rect = element.getBoundingClientRect();
    const left = rect.left + element.clientLeft;
    const top = rect.top + element.clientTop;
    return { left, top, right: left + element.clientWidth, bottom: top + element.clientHeight };
  }

  globalThis.__justDrawScene = (paper, preview, host, changed) => {
    const context = paper.getContext("2d");
    const overlay = preview.getContext("2d");
    const buffer = document.createElement("canvas");
    buffer.width = buffer.height = 1;
    const scratch = buffer.getContext("2d");
    const drawings = new Set();
    const metrics = new Map();
    const history = [];
    let historyIndex = 0;
    let dimensions = { left: 0, top: 0, right: 0, bottom: 0 };
    let scale = 1;
    let frame = 0;
    let dirty = true;
    let gesture;
    let selection = [];

    function anchorInfo(anchor) {
      if (metrics.has(anchor)) return metrics.get(anchor);
      let info;
      if (anchor === "screen") {
        info = { ...identity, clip: dimensions };
      } else if (!anchor) {
        info = { x: -scrollX, y: -scrollY, clip: dimensions };
      } else if (anchor.isConnected) {
        const box = scrollBox(anchor);
        let clip = intersection(box, dimensions);
        for (let parent = anchor.parentElement || anchor.getRootNode().host; parent;) {
          const container = scrollContainer(parent);
          if (!container) break;
          clip = intersection(clip, scrollBox(container));
          parent = container.parentElement || container.getRootNode().host;
        }
        info = { x: box.left - anchor.scrollLeft, y: box.top - anchor.scrollTop, clip };
      }
      metrics.set(anchor, info);
      return info;
    }

    function place(event, mode) {
      if (mode === "screen") return "screen";
      const beneath = document.elementsFromPoint(event.clientX, event.clientY).find(node => node !== host);
      return scrollContainer(beneath);
    }

    function location(event, anchor) {
      const info = anchorInfo(anchor);
      if (!info) return null;
      return { x: event.clientX - info.x, y: event.clientY - info.y };
    }

    function viewportBounds(stroke, info, padding = stroke.width / 2 + 1) {
      return padded(stroke.bounds, info.x + stroke.x, info.y + stroke.y, padding);
    }

    function activeMasks(stroke) {
      const erasing = gesture?.type === "eraser" && gesture.masks.get(stroke);
      return erasing ? [...stroke.masks, erasing] : stroke.masks;
    }

    function eraseInk(ctx, masks) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineCap = ctx.lineJoin = "round";
      for (const mask of masks) {
        ctx.lineWidth = mask.width;
        ctx.fill(mask.dots);
        ctx.stroke(mask.lines);
      }
      ctx.globalCompositeOperation = "source-over";
    }

    function draw(ctx, stroke, path) {
      const info = anchorInfo(stroke.anchor);
      if (!info) return;
      const visible = intersection(viewportBounds(stroke, info), info.clip);
      if (visible.left >= visible.right || visible.top >= visible.bottom) return;
      const x = info.x + stroke.x;
      const y = info.y + stroke.y;
      const masks = activeMasks(stroke);
      ctx.save();
      ctx.beginPath();
      ctx.rect(info.clip.left, info.clip.top, info.clip.right - info.clip.left, info.clip.bottom - info.clip.top);
      ctx.clip();
      if (masks.length) {
        const pixelX = Math.floor(visible.left * scale);
        const pixelY = Math.floor(visible.top * scale);
        const width = Math.ceil(visible.right * scale) - pixelX;
        const height = Math.ceil(visible.bottom * scale) - pixelY;
        if (buffer.width < width) buffer.width = Math.min(paper.width, Math.max(width, buffer.width * 2));
        if (buffer.height < height) buffer.height = Math.min(paper.height, Math.max(height, buffer.height * 2));
        scratch.setTransform(1, 0, 0, 1, 0, 0);
        scratch.clearRect(0, 0, width, height);
        scratch.setTransform(scale, 0, 0, scale, x * scale - pixelX, y * scale - pixelY);
        ink(scratch, stroke, path);
        eraseInk(scratch, masks);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(buffer, 0, 0, width, height, pixelX, pixelY, width, height);
      } else {
        ctx.translate(x, y);
        ink(ctx, stroke, path);
      }
      ctx.restore();
    }

    function clearCanvas(ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }

    function render() {
      frame = 0;
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      const nextScale = Math.min(devicePixelRatio || 1, Math.sqrt(maxPixels / (width * height)),
        8192 / width, 8192 / height);
      if (dimensions.right !== width || dimensions.bottom !== height || scale !== nextScale) {
        dimensions = { left: 0, top: 0, right: width, bottom: height };
        scale = nextScale;
        for (const canvas of [paper, preview]) {
          canvas.width = Math.ceil(width * scale);
          canvas.height = Math.ceil(height * scale);
        }
        buffer.width = buffer.height = 1;
        dirty = true;
      }
      metrics.clear();
      if (dirty) {
        clearCanvas(context);
        for (const stroke of drawings) draw(context, stroke, stroke.path);
        dirty = false;
      }
      clearCanvas(overlay);
      if (gesture?.type === "ink") draw(overlay, gesture.stroke, outline(gesture.stroke));
      if (gesture?.type === "marquee") {
        const box = gesture.box;
        overlay.fillStyle = "rgba(57,115,237,0.12)";
        overlay.strokeStyle = "#3973ed";
        overlay.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
        overlay.strokeRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
      }
      for (const selected of selection) {
        const info = anchorInfo(selected.anchor);
        if (!info) continue;
        const box = viewportBounds(selected, info, selected.width / 2 + 4);
        overlay.save();
        overlay.beginPath();
        overlay.rect(info.clip.left, info.clip.top, info.clip.right - info.clip.left, info.clip.bottom - info.clip.top);
        overlay.clip();
        overlay.lineWidth = 1;
        overlay.strokeStyle = "#ffffff";
        overlay.strokeRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
        overlay.setLineDash([4, 3]);
        overlay.strokeStyle = "#24252b";
        overlay.strokeRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
        overlay.restore();
      }
    }

    function schedule(repaint = false) {
      dirty ||= repaint;
      if (!frame) frame = requestAnimationFrame(render);
    }

    function viewportChanged() {
      metrics.clear();
      if (drawings.size || gesture) schedule(true);
    }

    function record(undo, redo) {
      history.splice(historyIndex);
      history.push({ undo, redo });
      if (history.length > maxHistory) history.shift();
      historyIndex = history.length;
      changed();
    }

    function commit(undo, redo) {
      redo();
      record(undo, redo);
      schedule(true);
    }

    // Sample only the overlap, in bounded tiles, to exclude erased gaps and empty corners.
    function containsInk(stroke, area) {
      const info = anchorInfo(stroke.anchor);
      if (!info) return false;
      const bounds = viewportBounds(stroke, info);
      const box = intersection(intersection(bounds, info.clip), area);
      if (box.left >= box.right || box.top >= box.bottom) return false;
      if (!stroke.masks.length && box.left === bounds.left && box.top === bounds.top &&
          box.right === bounds.right && box.bottom === bounds.bottom) return true;

      const tile = 256;
      const width = Math.ceil(box.right - box.left);
      const height = Math.ceil(box.bottom - box.top);
      if (buffer.width < Math.min(width, tile)) buffer.width = Math.min(width, tile);
      if (buffer.height < Math.min(height, tile)) buffer.height = Math.min(height, tile);
      for (let y = 0; y < height; y += tile) {
        for (let x = 0; x < width; x += tile) {
          const w = Math.min(tile, width - x);
          const h = Math.min(tile, height - y);
          scratch.save();
          scratch.setTransform(1, 0, 0, 1, 0, 0);
          scratch.clearRect(0, 0, w, h);
          scratch.beginPath();
          scratch.rect(0, 0, w, h);
          scratch.clip();
          scratch.translate(info.x + stroke.x - box.left - x, info.y + stroke.y - box.top - y);
          ink(scratch, stroke, stroke.path);
          eraseInk(scratch, stroke.masks);
          scratch.restore();
          const pixels = scratch.getImageData(0, 0, w, h).data;
          for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] > 12) return true;
          }
        }
      }
      return false;
    }

    function beginSelection(event) {
      const { clientX: x, clientY: y } = event;
      const sample = { left: x - 0.5, top: y - 0.5, right: x + 0.5, bottom: y + 0.5 };
      const hit = Array.from(drawings).reverse().find(stroke => containsInk(stroke, sample));
      if (!hit) {
        const box = { left: x, top: y, right: x, bottom: y };
        gesture = { type: "marquee", x, y, box, previous: selection };
        selection = [];
        return;
      }
      if (!selection.includes(hit)) selection = [hit];
      const items = selection.map(stroke => ({
        stroke, x: stroke.x, y: stroke.y, start: location(event, stroke.anchor),
      }));
      gesture = { type: "move", items };
    }

    function restorePositions(items) {
      for (const { stroke, x, y } of items) {
        stroke.x = x;
        stroke.y = y;
      }
    }

    function touchesStroke(stroke, a, b, radius) {
      // Quadratic corners lie within the control triangle. Allow its maximum deviation.
      const points = stroke.points;
      const left = Math.min(a.x, b.x) - radius;
      const top = Math.min(a.y, b.y) - radius;
      const right = Math.max(a.x, b.x) + radius;
      const bottom = Math.max(a.y, b.y) + radius;
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const previous = points[i - 1] || p;
        const next = points[i + 1] || p;
        if (Math.max(previous.x, p.x, next.x) < left || Math.min(previous.x, p.x, next.x) > right ||
            Math.max(previous.y, p.y, next.y) < top || Math.min(previous.y, p.y, next.y) > bottom) continue;
        const from = midpoint(previous, p);
        const to = midpoint(p, next);
        const deviation = Math.sqrt(distanceSquared(p, from, to));
        if (segmentsMeet(a, b, from, to, radius + deviation * 0.5)) return true;
      }
      return false;
    }

    function erase(a, b) {
      const radius = gesture.width / 2;
      const sweep = padded({
        left: Math.min(a.x, b.x), right: Math.max(a.x, b.x),
        top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y),
      }, 0, 0, radius);
      let erased = false;
      for (const stroke of drawings) {
        const info = anchorInfo(stroke.anchor);
        if (!info || !overlaps(sweep, intersection(info.clip, viewportBounds(stroke, info)))) continue;
        const x = info.x + stroke.x;
        const y = info.y + stroke.y;
        const from = { x: a.x - x, y: a.y - y };
        const to = { x: b.x - x, y: b.y - y };
        if (!touchesStroke(stroke, from, to, radius + stroke.width / 2)) continue;
        let mask = gesture.masks.get(stroke);
        if (!mask) {
          mask = { width: gesture.width, dots: new Path2D(), lines: new Path2D() };
          gesture.masks.set(stroke, mask);
        }
        if (a.x === b.x && a.y === b.y) {
          mask.dots.moveTo(to.x + radius, to.y);
          mask.dots.arc(to.x, to.y, radius, 0, Math.PI * 2);
        } else {
          mask.lines.moveTo(from.x, from.y);
          mask.lines.lineTo(to.x, to.y);
        }
        erased = true;
      }
      if (erased) schedule(true);
    }

    function begin(event, tool, prefs) {
      metrics.clear();
      if (tool === "select") {
        beginSelection(event);
        schedule();
      } else if (tool === "eraser") {
        const last = { x: event.clientX, y: event.clientY };
        gesture = { type: "eraser", width: prefs.eraserWidth, last, masks: new Map() };
        erase(last, last);
      } else {
        const anchor = place(event, prefs.mode);
        const point = location(event, anchor);
        if (!point) return;
        const curve = new Path2D();
        curve.moveTo(point.x, point.y);
        const bounds = { left: point.x, right: point.x, top: point.y, bottom: point.y };
        const stroke = { anchor, tool, color: prefs.color, width: prefs.width, bounds,
          points: [point], curve, masks: [], x: 0, y: 0 };
        gesture = { type: "ink", stroke };
        schedule();
      }
      changed();
    }

    function update(events) {
      if (!gesture) return;
      metrics.clear();
      if (gesture.type === "eraser") {
        for (const event of events) {
          const point = { x: event.clientX, y: event.clientY };
          if (Math.hypot(point.x - gesture.last.x, point.y - gesture.last.y) < 0.25) continue;
          erase(gesture.last, point);
          gesture.last = point;
        }
        return;
      }
      const last = events.at(-1);
      if (gesture.type === "marquee") {
        const { x, y } = gesture;
        gesture.box = {
          left: Math.min(x, last.clientX), right: Math.max(x, last.clientX),
          top: Math.min(y, last.clientY), bottom: Math.max(y, last.clientY),
        };
        schedule();
        return;
      }
      if (gesture.type === "move") {
        for (const { stroke, start, x, y } of gesture.items) {
          const point = location(last, stroke.anchor);
          if (!point || !start) continue;
          stroke.x = x + point.x - start.x;
          stroke.y = y + point.y - start.y;
        }
        schedule(true);
        return;
      }
      const { stroke } = gesture;
      for (const event of events) {
        const point = location(event, stroke.anchor);
        if (point && append(stroke, point)) schedule();
      }
    }

    function end(cancel = false) {
      if (!gesture) return;
      const finished = gesture;
      gesture = null;
      const { stroke } = finished;
      if (finished.type === "marquee") {
        const { box } = finished;
        if (cancel) selection = finished.previous;
        else if (box.right > box.left && box.bottom > box.top) {
          selection = Array.from(drawings).filter(item => containsInk(item, box));
        }
        schedule();
        changed();
      } else if (cancel) {
        if (finished.type === "move") restorePositions(finished.items);
        schedule(finished.type !== "ink");
      } else if (finished.type === "ink") {
        stroke.path = outline(stroke);
        delete stroke.curve;
        commit(() => drawings.delete(stroke), () => drawings.add(stroke));
      } else if (finished.type === "move") {
        const before = finished.items;
        if (before.some(item => item.stroke.x !== item.x || item.stroke.y !== item.y)) {
          const after = before.map(({ stroke }) => ({ stroke, x: stroke.x, y: stroke.y }));
          record(() => restorePositions(before), () => restorePositions(after));
        }
      } else if (finished.masks.size) {
        commit(() => {
          for (const stroke of finished.masks.keys()) stroke.masks.pop();
        }, () => {
          for (const [stroke, mask] of finished.masks) stroke.masks.push(mask);
        });
      }
    }

    function step(direction) {
      const index = historyIndex + (direction < 0 ? -1 : 0);
      if (!history[index]) return;
      historyIndex += direction;
      if (direction < 0) history[index].undo();
      else history[index].redo();
      selection = [];
      schedule(true);
      changed();
    }

    function deleteSelection() {
      if (!selection.length) return;
      const removed = selection;
      const order = Array.from(drawings);
      selection = [];
      commit(() => {
        drawings.clear();
        for (const drawing of order) drawings.add(drawing);
      }, () => {
        for (const drawing of removed) drawings.delete(drawing);
      });
    }

    return {
      begin, update, end, step, deleteSelection, viewportChanged,
      scrolled() {
        metrics.clear();
        if (gesture?.stroke && gesture.stroke.anchor !== "screen") {
          schedule(true);
          return;
        }
        for (const stroke of drawings) {
          if (stroke.anchor !== "screen") {
            schedule(true);
            return;
          }
        }
      },
      clear() {
        if (!drawings.size) return;
        const before = Array.from(drawings);
        selection = [];
        commit(() => { for (const stroke of before) drawings.add(stroke); }, () => drawings.clear());
      },
      deselect() {
        if (!selection.length) return;
        selection = [];
        schedule();
        changed();
      },
      status: () => ({ undo: historyIndex > 0, redo: historyIndex < history.length, clear: !!drawings.size,
        selected: selection.length > 0 }),
      dispose() {
        cancelAnimationFrame(frame);
        drawings.clear();
        metrics.clear();
        history.length = 0;
        gesture = null;
        selection = [];
        paper.width = preview.width = buffer.width = 0;
        paper.height = preview.height = buffer.height = 0;
      },
    };
  };
})();
