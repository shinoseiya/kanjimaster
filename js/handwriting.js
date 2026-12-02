export function createPad(container, undo, clear) {
  const countLimit = 32;
  let strokes = [];
  let active = null;
  let canvases = [];
  const observer = new ResizeObserver(() => redraw());

  function redraw() {
    canvases.forEach((canvas, index) => {
      const size = canvas.clientWidth;
      if (!size) return;
      const pixels = Math.round(size * Math.min(devicePixelRatio || 1, 3));
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
      const ctx = canvas.getContext("2d");
      ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
      ctx.clearRect(0, 0, 1, 1);
      ctx.strokeStyle = ctx.fillStyle = getComputedStyle(canvas).color;
      ctx.lineWidth = 0.029;
      ctx.lineCap = ctx.lineJoin = "round";
      for (const { cell, points } of strokes) {
        if (cell !== index) continue;
        const [start, ...rest] = points;
        ctx.beginPath();
        if (!rest.length) {
          ctx.arc(...start, ctx.lineWidth / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.moveTo(...start);
          for (const point of rest) ctx.lineTo(...point);
          ctx.stroke();
        }
      }
    });
    undo.disabled = clear.disabled = !strokes.length;
  }

  function makeCell(index) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `手書き ${index + 1}マス目`);
    function point(e) {
      const rect = canvas.getBoundingClientRect();
      return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
    }
    canvas.addEventListener("pointerdown", e => {
      if (active || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      active = { pointer: e.pointerId, cell: index, points: [point(e)] };
      strokes.push(active);
      redraw();
    });
    canvas.addEventListener("pointermove", e => {
      if (active?.pointer !== e.pointerId || active.cell !== index) return;
      const samples = e.getCoalescedEvents?.();
      active.points.push(...(samples?.length ? samples : [e]).map(point));
      redraw();
    });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
      canvas.addEventListener(name, e => { if (active?.pointer === e.pointerId) active = null; });
    }
    observer.observe(canvas);
    return canvas;
  }

  undo.onclick = () => { active = null; strokes.pop(); redraw(); };
  clear.onclick = () => { active = null; strokes = []; redraw(); };
  return {
    reset(length) {
      observer.disconnect();
      strokes = [];
      active = null;
      canvases = Array.from({ length: Math.min(length, countLimit) }, (_, index) => makeCell(index));
      container.style.setProperty("--handwriting-columns", Math.max(1, Math.min(canvases.length, 3)));
      container.replaceChildren(...canvases);
      redraw();
    },
    redraw,
  };
}

