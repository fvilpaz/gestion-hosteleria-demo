// Editor del plano de mesas. Porta el de auryapp (mismos objetos, formas, colores, candado «Mover», varias, en lote,
// deshacer y guardado automático) con tres cambios de fondo:
// - Tamaño lógico fijo (plan.width × plan.height): se dibuja siempre en esas unidades y se ESCALA para caber entero en
//   la pantalla. En auryapp las posiciones eran píxeles de la pantalla donde se dibujó y en la tablet se cortaba.
// - Cada objeto tiene su identificador (uid) y se guarda como datos (tipo, nombre, centro, giro, escala, color), no como
//   el dibujo de Fabric: el dibujo se rehace aquí con crear(). Así el servidor puede validar cada campo.
// - Los fallos al guardar se avisan siempre (en auryapp se tragaban).
(function () {
  "use strict";

  var root = document.getElementById("plan-editor");
  if (!root || !window.fabric) { return; }
  var data = JSON.parse(document.getElementById("plan-data").textContent);
  var T = JSON.parse(document.getElementById("plan-texts").textContent);
  var CAN_EDIT = root.dataset.canEdit === "1";
  var W = data.width, H = data.height;
  var wrap = document.getElementById("plan-wrap");
  var statusEl = document.getElementById("plan-status");
  var $ = function (id) { return document.getElementById(id); };

  var canvas = new fabric.Canvas("plan-canvas", {
    selection: CAN_EDIT, allowTouchScrolling: false, preserveObjectStacking: true,
    backgroundColor: "",  // el fondo blanco (y la cuadrícula) se pintan detrás de todo en «after:render», más abajo
  });

  // ── Colores y nombres (los de auryapp) ──────────────────────────────────────────────────────────────────────
  var DEFAULT_COLOR = new Map(Object.entries({
    round_table: "#3b82f6", rect_table: "#3b82f6", cocktail_table: "#3b82f6", stage: "#8b5cf6", bar: "#f59e0b",
    zone: "#10b981", column: "#374151", plant: "#16a34a", entrance: "#10b981", exit: "#ef4444",
    staff_entrance: "#f97316", staff_exit: "#1e40af", dj: "#f97316", tv: "#1e3a5f", speaker: "#64748b", text: "#111827",
  }));
  var UNIQUE = ["stage", "bar", "entrance", "exit", "staff_entrance", "staff_exit", "dj", "tv", "text"];
  var ACCESS = ["entrance", "exit", "staff_entrance", "staff_exit"];
  // Contador por NOMBRE BASE (no por tipo): en auryapp la mesa redonda y la rectangular llevaban contadores
  // distintos y salían dos «Mesa 1».
  // (Map y no objeto: una clave como «__proto__» no puede tocar nada)
  var counters = new Map(), BASE = new Map(Object.entries(T.base));

  function nextName(kind) {
    var base = BASE.get(kind);
    if (!base) { return ""; }  // columna, planta y altavoz van sin nombre
    var n = (counters.get(base) || 0) + 1;
    counters.set(base, n);
    return UNIQUE.indexOf(kind) >= 0 && n === 1 ? base : base + " " + n;
  }

  function recountNames() {  // tras cargar o deshacer: el siguiente nombre sigue al número más alto (nunca se repite)
    canvas.getObjects().forEach(function (o) {
      var base = BASE.get(o.kind);
      if (!base || !o.name) { return; }
      if (o.name === base) { counters.set(base, Math.max(counters.get(base) || 0, 1)); return; }
      var m = o.name.slice(base.length).match(/^\s+(\d+)$/);
      if (o.name.indexOf(base) === 0 && m) { counters.set(base, Math.max(counters.get(base) || 0, parseInt(m[1], 10))); }
    });
  }

  function newUid() {
    if (window.crypto && crypto.randomUUID) { return crypto.randomUUID(); }
    return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function chairColor(hex) {  // sillas: el color de la mesa mezclado con blanco
    var n = parseInt(hex.slice(1), 16), mix = function (v) { return Math.round(v * 0.55 + 255 * 0.45); };
    return "rgb(" + mix((n >> 16) & 255) + "," + mix((n >> 8) & 255) + "," + mix(n & 255) + ")";
  }
  function rgba(hex, alpha) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
  }
  function label(txt, cx, cy, size, col) {
    return new fabric.Text(txt, { fontSize: size, fill: col, fontWeight: "700", fontFamily: "system-ui,sans-serif",
                                  originX: "center", originY: "center", left: cx, top: cy });
  }

  // ── Dibujo de cada objeto (formas y medidas de auryapp, crearGrupo) ─────────────────────────────────────────
  function shapes(kind, name, color) {
    var objs = [], r, w, h, i;
    if (kind === "round_table") {
      r = 34; var sR = 7, gap = 6, seats = 8;
      for (i = 0; i < seats; i++) {
        var a = (2 * Math.PI / seats) * i - Math.PI / 2, d = r + gap + sR;
        objs.push(new fabric.Circle({ radius: sR, fill: chairColor(color), left: r + Math.cos(a) * d - sR, top: r + Math.sin(a) * d - sR }));
      }
      objs.push(new fabric.Circle({ radius: r, fill: color, left: 0, top: 0 }));
      if (name) { objs.push(label(name, r, r, 11, "#fff")); }
    } else if (kind === "rect_table") {
      w = 90; h = 54; var cW = 14, cH = 8, g2 = 5, perSide = 3;
      for (i = 0; i < perSide; i++) {
        var x = w / (perSide + 1) * (i + 1) - cW / 2;
        objs.push(new fabric.Rect({ width: cW, height: cH, fill: chairColor(color), rx: 2, left: x, top: -g2 - cH }));
        objs.push(new fabric.Rect({ width: cW, height: cH, fill: chairColor(color), rx: 2, left: x, top: h + g2 }));
      }
      objs.push(new fabric.Rect({ width: w, height: h, fill: color, rx: 4, left: 0, top: 0 }));
      if (name) { objs.push(label(name, w / 2, h / 2, 11, "#fff")); }
    } else if (kind === "cocktail_table") {
      r = 22;
      objs.push(new fabric.Circle({ radius: r + 5, fill: "transparent", stroke: color, strokeWidth: 1.5, opacity: 0.4, left: -5, top: -5 }));
      objs.push(new fabric.Circle({ radius: r, fill: color, left: 0, top: 0 }));
      if (name) { objs.push(label(name, r, r, 10, "#fff")); }
    } else if (kind === "stage") {
      w = 220; h = 68;
      objs.push(new fabric.Rect({ width: w, height: h, fill: color, rx: 4, left: 0, top: 0 }));
      objs.push(new fabric.Rect({ width: w - 12, height: h - 12, fill: "transparent", stroke: "rgba(255,255,255,0.25)", strokeWidth: 1, rx: 2, left: 6, top: 6 }));
      objs.push(label(name, w / 2, h / 2, 14, "#fff"));
    } else if (kind === "bar") {
      w = 150; h = 44;
      objs.push(new fabric.Rect({ width: w, height: h, fill: color, rx: 4, left: 0, top: 0 }));
      objs.push(label(name, w / 2, h / 2, 13, "#fff"));
    } else if (kind === "zone") {
      w = 240; h = 110;
      objs.push(new fabric.Rect({ width: w, height: h, fill: rgba(color, 0.14), stroke: color, strokeWidth: 1.5, rx: 6, left: 0, top: 0 }));
      objs.push(label(name || T.base.zone, w / 2, h / 2, 22, color));
    } else if (kind === "dj") {
      r = 28;
      objs.push(new fabric.Circle({ radius: r, fill: color, left: 0, top: 0 }));
      objs.push(label("DJ", r, r, 16, "#fff"));
    } else if (kind === "tv") {
      w = 52; h = 40;
      objs.push(new fabric.Rect({ width: w, height: h, fill: color, stroke: "#4ade80", strokeWidth: 2, rx: 3, left: 0, top: 0 }));
      objs.push(label("T.V", w / 2, h / 2, 13, "#fff"));
    } else if (kind === "speaker") {
      var s = 28;
      objs.push(new fabric.Polygon([{ x: 0, y: s * 0.3 }, { x: s * 0.4, y: s * 0.3 }, { x: s, y: 0 }, { x: s, y: s },
                                    { x: s * 0.4, y: s * 0.7 }, { x: 0, y: s * 0.7 }], { fill: color, left: 0, top: 0 }));
      [s * 0.5, s * 0.75].forEach(function (rad) {
        objs.push(new fabric.Circle({ radius: rad, fill: "transparent", stroke: color, strokeWidth: 1.5, opacity: 0.5,
                                      originX: "center", originY: "center", left: s + rad, top: s / 2, startAngle: -50, endAngle: 50 }));
      });
    } else if (kind === "column") {
      objs.push(new fabric.Rect({ width: 18, height: 18, fill: color, left: 0, top: 0 }));
    } else if (kind === "plant") {
      objs.push(new fabric.Circle({ radius: 16, fill: color, left: 0, top: 0 }));
      objs.push(new fabric.Line([16, 8, 16, 24], { stroke: "#fff", strokeWidth: 2 }));
      objs.push(new fabric.Ellipse({ rx: 7, ry: 4, fill: "#fff", opacity: 0.6, angle: -40, left: 4, top: 10 }));
      objs.push(new fabric.Ellipse({ rx: 7, ry: 4, fill: "#fff", opacity: 0.6, angle: 40, left: 16, top: 10 }));
    } else if (ACCESS.indexOf(kind) >= 0) {
      w = 72; h = 46;
      objs.push(new fabric.Rect({ width: w, height: h, fill: color, rx: 4, left: 0, top: 0 }));
      var dir = (kind === "entrance" || kind === "staff_entrance") ? 1 : -1, ax = w / 2, ay = h / 2;
      objs.push(new fabric.Polygon([{ x: ax - 10 * dir, y: ay - 7 }, { x: ax + 10 * dir, y: ay }, { x: ax - 10 * dir, y: ay + 7 }],
                                   { fill: "rgba(255,255,255,0.8)", left: 0, top: 0 }));
    }
    return objs;
  }

  // ── Tabla de celdas (tipo Excel, como en auryapp): UN objeto con sus rectángulos y textos ────────────────
  var CELL_BORDER = "#9aa5b1", CELL_MARK = "#e5484d", CELL_W = 110, CELL_H = 38;
  function isDark(hex) {
    var n = parseInt(String(hex).slice(1), 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 140;
  }
  function tableShapes(cells, color) {
    var objs = [];
    cells.forEach(function (c) {
      objs.push(new fabric.Rect({ left: c.x, top: c.y, width: c.w, height: c.h, fill: c.fill || color,
                                  stroke: CELL_BORDER, strokeWidth: 1 }));
      objs.push(label(c.txt || "", c.x + c.w / 2, c.y + c.h / 2, 13, c.tcol || "#111827"));
    });
    return objs;
  }
  // Celdas de una tabla en unidades de la tabla (esquina de arriba a la izquierda = 0,0). Todo por geometría
  // (como en auryapp): el texto de cada celda es el que cae dentro de su rectángulo.
  function cellsOf(g) {
    var rects = g.getObjects("rect"), texts = g.getObjects("text");
    var minL = Math.min.apply(null, rects.map(function (r) { return r.left; }));
    var minT = Math.min.apply(null, rects.map(function (r) { return r.top; }));
    return rects.map(function (r) {
      var x = r.left - minL, y = r.top - minT, w = r.width * (r.scaleX || 1), h = r.height * (r.scaleY || 1);
      var t = texts.find(function (tx) {
        return Math.abs(tx.left - minL - (x + w / 2)) < w / 2 && Math.abs(tx.top - minT - (y + h / 2)) < h / 2;
      });
      return { x: round(x), y: round(y), w: round(w), h: round(h), txt: t ? t.text : "", fill: r.fill,
               tcol: t ? t.fill : "#111827" };
    });
  }

  // Crea el objeto de Fabric a partir de sus datos. El origen es el CENTRO: x/y son el centro en unidades lógicas.
  function create(item) {
    var common = { originX: "center", originY: "center", left: item.x, top: item.y, angle: item.angle || 0,
                   scaleX: item.scale_x || 1, scaleY: item.scale_y || 1 };
    var obj;
    if (item.kind === "text") {
      obj = new fabric.IText(item.name || T.base.text, Object.assign(common, {
        fontSize: 16, fontWeight: "700", fontFamily: "system-ui,sans-serif", fill: item.color,
        editable: false }));  // se cambia con «Nombre», igual en tablet y en PC
    } else if (item.kind === "cell_table") {
      obj = new fabric.Group(tableShapes(item.shape || [], item.color), Object.assign(common, { subTargetCheck: true }));
    } else {
      obj = new fabric.Group(shapes(item.kind, item.name, item.color), common);
    }
    obj.uid = item.uid; obj.kind = item.kind; obj.name = item.name || ""; obj.color = item.color;
    lockObject(obj, level);
    if (!CAN_EDIT) { obj.set({ selectable: false, evented: false }); }
    return obj;
  }

  // Datos de un objeto en coordenadas del plano, también si está dentro de una selección múltiple (allí Fabric da
  // posiciones relativas a la selección: se descompone su matriz completa).
  function itemOf(o) {
    var t = fabric.util.qrDecompose(o.calcTransformMatrix());
    return { uid: o.uid, kind: o.kind, name: o.kind === "text" ? o.text : o.name, color: o.color,
             shape: o.kind === "cell_table" ? cellsOf(o) : [],
             x: round(t.translateX), y: round(t.translateY), angle: round(((t.angle % 360) + 360) % 360),
             scale_x: round(Math.abs(t.scaleX)), scale_y: round(Math.abs(t.scaleY)) };
  }
  function round(v) { return Math.round(v * 100) / 100; }
  function items() { return canvas.getObjects().map(itemOf); }

  // ── Encaje en la pantalla y zoom (lo que en auryapp quedó a medias en la tablet) ────────────────────────────
  // base = escala del plano sin acercar. Con «Ajustar» (whole) el plano ENTERO cabe en el hueco visible; al girar o
  // cambiar el tamaño de la ventana se ajusta al ANCHO y, como mucho, a la altura de la pantalla: en horizontal la
  // barra de herramientas ocupa mucho y, sin esto, el plano se encogía. El zoom va de base a 4 veces base.
  var base = 1;
  function fit(whole) {
    var top = wrap.getBoundingClientRect().top + window.scrollY;
    var availH = Math.max(260, window.innerHeight - (top - window.scrollY) - 12);
    if (!whole) { availH = Math.max(availH, Math.floor(window.innerHeight * 0.92)); }
    base = Math.min(wrap.clientWidth / W, availH / H);
    canvas.setDimensions({ width: Math.floor(W * base), height: Math.floor(H * base) });
    canvas.setViewportTransform([base, 0, 0, base, 0, 0]);
    canvas.requestRenderAll();
  }
  function clampPan() {  // con zoom, no dejar que el plano se salga del todo de la vista
    var v = canvas.viewportTransform, z = v[0];
    v[4] = Math.min(0, Math.max(canvas.getWidth() - W * z, v[4]));
    v[5] = Math.min(0, Math.max(canvas.getHeight() - H * z, v[5]));
    canvas.setViewportTransform(v);
  }
  function zoomAt(z, point) {
    z = Math.min(base * 4, Math.max(base, z));
    canvas.zoomToPoint(point || new fabric.Point(canvas.getWidth() / 2, canvas.getHeight() / 2), z);
    clampPan();
  }
  $("plan-zoom-in").addEventListener("click", function () { zoomAt(canvas.getZoom() * 1.25); });
  $("plan-zoom-out").addEventListener("click", function () { zoomAt(canvas.getZoom() / 1.25); });
  $("plan-fit").addEventListener("click", function () { fit(true); });
  window.addEventListener("resize", function () { fit(false); });  // también al girar la tablet

  // ── Fondo blanco y cuadrícula de edición (la de auryapp: líneas cada 40 unidades) ──────────────────────────────
  // Se pintan DESPUÉS de todo con «destination-over» (queda detrás de los objetos), en coordenadas del plano, así que
  // crecen y encogen con el zoom. La cuadrícula solo se ve al editar: la vista previa, el PNG, el PDF y la impresión
  // salen de exportImage(), que la apaga.
  var GRID = 40, gridOn = CAN_EDIT;
  canvas.on("after:render", function (e) {
    // Fabric también lanza «after:render» al pintar la capa de arriba (recuadro de selección al arrastrar) y entonces
    // no trae lienzo: la cuadrícula y el fondo solo van en la capa de abajo
    if (!e || !e.ctx) { return; }
    var ctx = e.ctx, v = canvas.viewportTransform;
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    if (gridOn) {
      ctx.strokeStyle = "#d8dde4";
      ctx.lineWidth = 1 / v[0];
      ctx.beginPath();
      for (var x = 0; x <= W; x += GRID) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (var y = 0; y <= H; y += GRID) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  });

  // Dos dedos: pellizcar para acercar y arrastrar para mover. Se escucha en fase de CAPTURA y se corta la propagación,
  // así Fabric no toma el segundo dedo como un arrastre de objeto.
  var pinch = null;
  function touchInfo(e) {
    var a = e.touches[0], b = e.touches[1], rect = canvas.upperCanvasEl.getBoundingClientRect();
    return { dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
             x: (a.clientX + b.clientX) / 2 - rect.left, y: (a.clientY + b.clientY) / 2 - rect.top };
  }
  wrap.addEventListener("touchstart", function (e) {
    if (e.touches.length !== 2) { return; }
    e.preventDefault(); e.stopPropagation();
    var t = touchInfo(e);
    pinch = { dist: t.dist, x: t.x, y: t.y, zoom: canvas.getZoom() };
  }, { capture: true, passive: false });
  wrap.addEventListener("touchmove", function (e) {
    if (!pinch || e.touches.length !== 2) { return; }
    e.preventDefault(); e.stopPropagation();
    var t = touchInfo(e);
    canvas.relativePan(new fabric.Point(t.x - pinch.x, t.y - pinch.y));
    zoomAt(pinch.zoom * t.dist / pinch.dist, new fabric.Point(t.x, t.y));
    pinch.x = t.x; pinch.y = t.y;
  }, { capture: true, passive: false });
  wrap.addEventListener("touchend", function (e) { if (e.touches.length < 2) { pinch = null; } }, { capture: true });

  // Encima del plano (como en auryapp): «N Pax» bajo cada mesa con personas y el nombre bajo entradas y salidas.
  // Fabric avisa con el contexto en el que pinta (pantalla o imagen exportada): así salen también al exportar.
  var INFO = new Map(Object.entries(data.info || {}));  // datos de mesa por uid (aparte del dibujo)
  var TABLES = ["round_table", "rect_table", "cocktail_table"];
  function badge(ctx, text, cx, cy, color) {
    var tw = ctx.measureText(text).width + 14;
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath(); ctx.roundRect(cx - tw / 2, cy - 8.5, tw, 17, 8); ctx.fill();
    ctx.fillStyle = color; ctx.fillText(text, cx, cy);
  }
  canvas.on("after:render", function (opt) {
    var ctx = (opt && opt.ctx) || canvas.contextContainer, v = canvas.viewportTransform;
    ctx.save();
    ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    canvas.getObjects().forEach(function (o) {
      var b = o.getBoundingRect(true, true), cx = b.left + b.width / 2, cy = b.top + b.height + 10;
      var info = TABLES.indexOf(o.kind) >= 0 ? INFO.get(o.uid) : null;
      if (info && info.guests) { ctx.font = "bold 13px system-ui, sans-serif"; badge(ctx, info.guests + " Pax", cx, cy, o.color); }
      if (ACCESS.indexOf(o.kind) >= 0 && o.name) { ctx.font = "bold 11px system-ui, sans-serif"; badge(ctx, o.name, cx, cy, o.color); }
    });
    ctx.restore();
  });

  // ── Vista previa, imagen, PDF e imprimir (también en solo lectura) ─────────────────────────────────────────
  // Se exporta el plano ENTERO a su tamaño lógico (×2 para que se lea bien), sin la selección, sea cual sea el zoom.
  function exportImage() {
    var active = canvas.getActiveObject(), vpt = canvas.viewportTransform.slice();
    var size = { width: canvas.getWidth(), height: canvas.getHeight() };
    canvas.discardActiveObject();
    canvas.setDimensions({ width: W, height: H });
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    gridOn = false;  // la cuadrícula es solo para editar
    var url = canvas.toDataURL({ format: "png", multiplier: 2 });
    gridOn = CAN_EDIT;
    canvas.setDimensions(size);
    canvas.setViewportTransform(vpt);
    if (active) { canvas.setActiveObject(active); }
    canvas.requestRenderAll();
    return url;
  }
  var previewDialog = $("plan-preview-dialog"), previewImg = $("plan-preview-img");
  $("plan-preview").addEventListener("click", function () { previewImg.src = exportImage(); previewDialog.showModal(); });
  $("plan-preview-close").addEventListener("click", function () { previewDialog.close(); });
  $("plan-save-png").addEventListener("click", function () {
    var a = document.createElement("a");
    a.href = previewImg.src; a.download = root.dataset.fileName + ".png";
    document.body.appendChild(a); a.click(); a.remove();
  });
  $("plan-save-pdf").addEventListener("click", function () {
    var pdf = new window.jspdf.jsPDF({ orientation: W >= H ? "landscape" : "portrait", unit: "px", format: [W, H] });
    pdf.addImage(previewImg.src, "PNG", 0, 0, W, H);
    pdf.save(root.dataset.fileName + ".pdf");
  });
  // Imprimir sin abrir otra ventana (en auryapp, una ventana con JavaScript dentro): la hoja de estilos de impresión
  // deja solo la imagen del plano mientras la página tiene la clase «printing-plan».
  $("plan-print").addEventListener("click", function () {
    $("plan-print-img").src = previewImg.src;
    previewDialog.close();
    document.body.classList.add("printing-plan");
    window.print();
  });
  window.addEventListener("afterprint", function () { document.body.classList.remove("printing-plan"); });

  // ── Cargar ──────────────────────────────────────────────────────────────────────────────────────────────────
  // Candado por NIVELES (idea de Nando, 26-oct): 0 = cerrado (nada se mueve; así arranca, como en auryapp, para no
  // arrastrar nada sin querer), 1 = mover (se arrastra, pero sin asas: no se cambia el tamaño sin querer),
  // 2 = editar (mover, estirar y girar, con asas). «moving» es lo mismo que nivel 1 o 2.
  var level = 0, moving = false;
  function lockObject(o, lvl) {
    var closed = lvl === 0, edit = lvl === 2;
    o.set({ lockMovementX: closed, lockMovementY: closed, lockScalingX: !edit, lockScalingY: !edit,
            lockRotation: !edit, hasControls: edit });
  }
  function load(list) {
    canvas.discardActiveObject();
    canvas.remove.apply(canvas, canvas.getObjects());
    list.forEach(function (item) { canvas.add(create(item)); });
    recountNames();
    canvas.requestRenderAll();
  }
  fit();
  load(data.items);
  if (!CAN_EDIT) { return; }  // solo lectura: ver, acercar y mover la vista; nada más

  // ── Historial (deshacer / rehacer) y guardado automático ───────────────────────────────────────────────────
  var history = [JSON.stringify(data.items)], position = 0, restoring = false, timer = null, state = "saved";
  var STATUS = new Map([["saving", T.saving], ["saved", T.saved], ["unsaved", T.unsaved], ["error", T.error]]);
  function setStatus(s, detail) {
    state = s;
    statusEl.textContent = STATUS.get(s) + (detail ? " · " + detail : "");
    statusEl.classList.toggle("error", s === "error");
  }
  function snapshot() {
    if (restoring) { return; }
    var json = JSON.stringify(items());
    if (json === history.at(position)) { return; }
    history = history.slice(0, position + 1);
    history.push(json);
    if (history.length > 80) { history.shift(); } else { position++; }
    updateUndo();
    scheduleSave();
  }
  function restore(json) {
    restoring = true;
    load(JSON.parse(json));
    restoring = false;
    updateUndo();
    scheduleSave();
  }
  function updateUndo() { $("plan-undo").disabled = position <= 0; $("plan-redo").disabled = position >= history.length - 1; }
  $("plan-undo").addEventListener("click", function () { if (position > 0) { position--; restore(history.at(position)); } });
  $("plan-redo").addEventListener("click", function () { if (position < history.length - 1) { position++; restore(history.at(position)); } });

  function scheduleSave() {
    setStatus("unsaved");
    clearTimeout(timer);
    timer = setTimeout(save, 1200);
  }
  function save() {
    clearTimeout(timer);
    setStatus("saving");
    var token = root.querySelector("input[name=csrfmiddlewaretoken]").value;
    return fetch(root.dataset.saveUrl, {
      method: "POST", credentials: "same-origin", body: JSON.stringify({ items: items() }),
      headers: { "Content-Type": "application/json", "X-CSRFToken": token },
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (!r.ok) { setStatus("error", body.error || r.status); return; }
        setStatus("saved");
        // Una mesa borrada y recuperada con «deshacer» vuelve al servidor como nueva: se le devuelven sus datos
        (body.created || []).forEach(function (uid) { if (INFO.has(uid)) { sendInfo(uid, INFO.get(uid)); } });
      });
    }).catch(function () { setStatus("error"); });
  }
  // Enlaces que salen del editor (resumen, editar todas, volver): primero se guarda lo pendiente
  document.querySelectorAll("a[data-flush]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (state === "saved") { return; }
      e.preventDefault();
      save().then(function () { if (state === "saved") { window.location.href = a.href; } });
    });
  });

  document.querySelectorAll("form[data-flush]").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      if (state === "saved" || (e.submitter && e.submitter.getAttribute("formmethod") === "dialog")) { return; }
      e.preventDefault();
      save().then(function () { if (state === "saved") { form.submit(); } });
    });
  });
  ["plan-rename-dialog", "plan-delete-dialog"].forEach(function (id) {
    var opener = document.querySelector("[data-open=" + id + "]");
    if (opener) { opener.addEventListener("click", function () { $(id).showModal(); }); }
  });

  // ── Datos de la mesa (panel de auryapp): por su propio camino, nunca dentro del dibujo ──────────────────────
  var dataDialog = $("plan-data-dialog"), dataForm = $("plan-data-form"), dataTarget = null;
  var token = function () { return root.querySelector("input[name=csrfmiddlewaretoken]").value; };
  function sendInfo(uid, values) {
    var body = new FormData();
    Object.entries(values).forEach(function (pair) { body.append(pair[0], pair[1] === null ? "" : pair[1]); });
    return fetch(root.dataset.tableUrl.replace("UID", encodeURIComponent(uid)), {
      method: "POST", body: body, credentials: "same-origin", headers: { "X-CSRFToken": token() },
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (res) {
        if (!r.ok) { setStatus("error", res.error || r.status); return; }
        INFO.set(uid, res.info);
        canvas.requestRenderAll();
      });
    }).catch(function () { setStatus("error"); });
  }
  $("plan-table-data").addEventListener("click", function () {
    var obj = selected()[0];
    if (!obj || TABLES.indexOf(obj.kind) < 0) { return; }
    dataTarget = obj;
    var info = new Map(Object.entries(INFO.get(obj.uid) || {}));
    dataForm.querySelectorAll("[name]").forEach(function (field) {
      var value = info.get(field.name);
      field.value = value === null || value === undefined ? "" : value;
    });
    $("plan-data-title").textContent = "· " + obj.name;
    dataDialog.showModal();
  });
  dataDialog.addEventListener("close", function () {
    var obj = dataTarget; dataTarget = null;
    if (dataDialog.returnValue !== "ok" || !obj) { return; }
    var values = {};
    dataForm.querySelectorAll("[name]").forEach(function (field) { values[field.name] = field.value; });
    // La mesa tiene que existir en el servidor antes de guardar sus datos: si hay dibujo pendiente, va primero
    (state === "saved" ? Promise.resolve() : save()).then(function () { return sendInfo(obj.uid, values); });
  });

  window.addEventListener("beforeunload", function (e) {
    if (state === "saved") { return; }
    e.preventDefault(); e.returnValue = T.leave;
  });
  ["object:added", "object:modified", "object:removed"].forEach(function (ev) { canvas.on(ev, snapshot); });

  // Al estirar sin mantener la proporción, el texto no se deforma (como en auryapp)
  canvas.on("object:modified", function (e) {
    var o = e.target;
    if (!o || o.type !== "group" || Math.abs(o.scaleX - o.scaleY) < 0.001) { return; }
    var u = Math.sqrt(o.scaleX * o.scaleY);
    o.getObjects("text").forEach(function (t) { t.set({ scaleX: u / o.scaleX, scaleY: u / o.scaleY }); });
    o.set("dirty", true);
  });

  // ── Candado «Mover», varias, todo ───────────────────────────────────────────────────────────────────────────
  var moveBtn = $("plan-move"), multiBtn = $("plan-multi"), LEVEL_ICON = ["lock", "lock-open", "pencil"];  // iconos Tabler, como el resto de la barra
  // Varias o todo a la vez forman una «selección» con sus propias asas: se les aplica el mismo nivel.
  function lockActive() {
    var a = canvas.getActiveObject();
    if (a && a.type === "activeSelection") { lockObject(a, level); }
  }
  function setLevel(lvl) {
    level = lvl;
    moving = lvl > 0;
    canvas.getObjects().forEach(function (o) { lockObject(o, lvl); });
    lockActive();
    moveBtn.setAttribute("aria-pressed", moving ? "true" : "false");
    moveBtn.dataset.level = String(lvl);
    var icon = document.createElement("i"); icon.className = "ti ti-" + LEVEL_ICON[lvl]; icon.setAttribute("aria-hidden", "true");
    moveBtn.replaceChildren(icon, " " + moveBtn.dataset["label" + lvl]);
    canvas.requestRenderAll();
  }
  function setMoving(on) { setLevel(on ? Math.max(level, 1) : 0); }  // «Varias» y «Todo» piden, como mínimo, mover
  moveBtn.addEventListener("click", function () { setLevel((level + 1) % 3); });
  ["selection:created", "selection:updated"].forEach(function (ev) { canvas.on(ev, lockActive); });
  $("plan-all").addEventListener("click", function () {
    var objs = canvas.getObjects();
    if (!objs.length) { return; }
    if (!moving) { setMoving(true); }
    canvas.discardActiveObject();
    canvas.setActiveObject(new fabric.ActiveSelection(objs, { canvas: canvas }));
    canvas.requestRenderAll();
  });
  // «Varias» (tablet: no hay Ctrl ni Mayús): cada toque añade o quita de la selección; tocar el fondo la vacía
  var multi = false, picked = [];
  function setMulti(on) {
    multi = on; picked = [];
    multiBtn.setAttribute("aria-pressed", on ? "true" : "false");
    if (on && !moving) { setMoving(true); }
    canvas.discardActiveObject(); canvas.requestRenderAll();
  }
  multiBtn.addEventListener("click", function () { setMulti(!multi); });

  // «Encajar» (opcional, apagado al empezar): al mover, el objeto cae en la cuadrícula (cada media casilla). Como
  // los objetos tienen el origen en el centro, es el centro el que se ajusta.
  var snapOn = false, snapBtn = $("plan-snap");
  snapBtn.addEventListener("click", function () {
    snapOn = !snapOn;
    snapBtn.setAttribute("aria-pressed", snapOn ? "true" : "false");
  });
  canvas.on("object:moving", function (e) {
    if (!snapOn || !e.target) { return; }
    var step = GRID / 2, o = e.target;
    o.set({ left: Math.round(o.left / step) * step, top: Math.round(o.top / step) * step });
  });

  // ── Añadir: elegir objeto y tocar el plano donde va (como en auryapp) ──────────────────────────────────────
  var pendingKind = null, pendingBatch = null;
  function armPlacing(text) { canvas.defaultCursor = "crosshair"; statusEl.textContent = text; }
  document.querySelectorAll("[data-add]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      pendingKind = btn.dataset.add; pendingBatch = null;
      var menu = btn.closest("details"); if (menu) { menu.open = false; }
      armPlacing(T.place);
    });
  });
  function add(kind, x, y) {
    var obj = create({ uid: newUid(), kind: kind, name: nextName(kind), color: DEFAULT_COLOR.get(kind), x: x, y: y });
    canvas.add(obj);
    return obj;
  }

  // En lote: medidas aproximadas de cada tipo para separarlos (las de auryapp)
  var BATCH_SIZE = { round_table: [100, 100], rect_table: [110, 80], cocktail_table: [60, 60], stage: [230, 80],
                     bar: [160, 60], plant: [40, 40], column: [30, 30], speaker: [40, 40] };
  function placeBatch(ox, oy) {
    var b = pendingBatch, size = BATCH_SIZE[b.kind] || [80, 80], gap = 16, added = [];
    restoring = true;  // un solo paso de deshacer para todo el lote
    if (b.layout === "circle") {
      var radius = Math.max((size[0] + gap) * b.count / (2 * Math.PI), size[0]);
      for (var i = 0; i < b.count; i++) {
        var ang = 2 * Math.PI * i / b.count - Math.PI / 2;
        added.push(add(b.kind, ox + radius * Math.cos(ang), oy + radius * Math.sin(ang)));
      }
    } else {
      var cols = b.layout === "grid" ? b.cols : b.layout === "row" ? b.count : 1;
      for (var k = 0; k < b.count; k++) {
        added.push(add(b.kind, ox + (k % cols) * (size[0] + gap) + size[0] / 2, oy + Math.floor(k / cols) * (size[1] + gap) + size[1] / 2));
      }
    }
    restoring = false;
    snapshot();
    return added;
  }

  canvas.on("mouse:down", function (opt) {
    var p = canvas.getPointer(opt.e);
    if (pendingKind) {
      var obj = add(pendingKind, p.x, p.y);
      pendingKind = null; canvas.defaultCursor = "default";
      canvas.setActiveObject(obj); canvas.requestRenderAll();
      // Un texto nuevo se escribe al momento: se abre el cuadro de «Nombre» ya seleccionado (en la tablet sale el teclado)
      if (obj.kind === "text") { setTimeout(function () { askName(obj); }, 0); }
      return;
    }
    if (pendingBatch) {
      placeBatch(p.x, p.y);
      pendingBatch = null; canvas.defaultCursor = "default"; canvas.requestRenderAll();
      return;
    }
    // «Varias»: el cambio se aplica al LEVANTAR el dedo y solo si no se ha arrastrado. Si se cambiara aquí, en mitad
    // del toque, Fabric seguiría arrastrando la selección antigua y se descolocaba (en auryapp: tocar una mesa entre
    // las ya marcadas las desmarcaba todas, y el toque siguiente no respondía)
    if (multi) { multiTap = { screen: canvas.getPointer(opt.e, true), point: p, target: opt.target }; }
  });
  var multiTap = null;
  // El objeto (el de más arriba) bajo un punto del plano. Con la matriz completa de cada objeto: vale también para
  // los que están dentro de una selección, cuya posición Fabric da relativa a la selección.
  function objectAt(point) {
    return canvas.getObjects().slice().reverse().find(function (o) {
      var local = fabric.util.transformPoint(point, fabric.util.invertTransform(o.calcTransformMatrix()));
      return Math.abs(local.x) <= o.width / 2 && Math.abs(local.y) <= o.height / 2;
    });
  }
  canvas.on("mouse:up", function (opt) {
    var tap = multiTap;
    multiTap = null;
    if (!multi || !tap) { return; }
    var end = canvas.getPointer(opt.e, true);
    if (Math.abs(end.x - tap.screen.x) + Math.abs(end.y - tap.screen.y) > 8) { return; }  // ha arrastrado: no es un toque
    var t = tap.target;
    if (t && t.type === "activeSelection") { t = objectAt(tap.point); }  // llega «la selección entera»: el de debajo
    if (!t) { picked = []; canvas.discardActiveObject(); canvas.requestRenderAll(); return; }
    var i = picked.indexOf(t);
    if (i >= 0) { picked.splice(i, 1); } else { picked.push(t); }
    canvas.discardActiveObject();
    if (picked.length > 1) { canvas.setActiveObject(new fabric.ActiveSelection(picked.slice(), { canvas: canvas })); }
    else if (picked.length === 1) { canvas.setActiveObject(picked[0]); }
    canvas.requestRenderAll();
  });

  var batchDialog = $("plan-batch");
  document.querySelector("[data-open=plan-batch]").addEventListener("click", function () { batchDialog.showModal(); });
  $("batch-layout").addEventListener("change", function () { $("batch-cols-field").hidden = this.value !== "grid"; });
  batchDialog.addEventListener("close", function () {
    if (batchDialog.returnValue !== "ok") { return; }
    var count = Math.min(50, Math.max(1, parseInt($("batch-count").value, 10) || 1));
    pendingBatch = { kind: $("batch-kind").value, count: count, layout: $("batch-layout").value,
                     cols: Math.min(20, Math.max(1, parseInt($("batch-cols").value, 10) || 5)) };
    pendingKind = null;
    armPlacing(T.place);
  });

  // ── Selección: nombre, color y borrar ──────────────────────────────────────────────────────────────────────
  // Los botones de la selección están siempre en su sitio (si aparecieran y desaparecieran, el plano saltaría)
  var colorBar = $("plan-colorbar");  // la paleta a la vista, como en auryapp
  function selected() { return canvas.getActiveObjects(); }
  function showSelbar() {
    var objs = selected();
    var current = objs.length === 1 ? objs[0].color : null;
    setBar(!objs.length);  // como auryapp: la franja de color sale al tocar algo y se va al soltarlo
    colorBar.querySelectorAll("[data-swatch]").forEach(function (s) {
      s.classList.toggle("active", s.dataset.swatch === current);
      s.disabled = !objs.length;
    });
    $("plan-rename").disabled = objs.length !== 1;
    $("plan-table-data").disabled = objs.length !== 1 || TABLES.indexOf(objs[0].kind) < 0;
    $("plan-delete").disabled = !objs.length;
    $("plan-copy").disabled = !objs.length;
    var bar = $("plan-table-bar"), isTable = objs.length === 1 && objs[0].kind === "cell_table";
    bar.hidden = !isTable;  // la barra «Tabla» sale sola, encima del plano, en la mitad donde NO está la tabla (no la tapa)
    if (isTable) { bar.classList.toggle("at-bottom", objs[0].getBoundingRect().top < canvas.getHeight() / 2); }
  }
  ["selection:created", "selection:updated", "selection:cleared"].forEach(function (ev) { canvas.on(ev, showSelbar); });

  // ── El plano no se mueve bajo el dedo ──────────────────────────────────────────────────────────────────────
  // La franja de colores está ENCIMA del plano: si saliera o se fuera con el dedo puesto, el plano bajaría o subiría
  // bajo el dedo y la mesa saltaría. Mientras dura el toque se queda como estaba; al soltar se pone al día y la página
  // se desplaza lo mismo, para que el plano siga en su sitio (también entre los dos toques del doble toque).
  var holding = false, barWanted = null, barTimer = null, hinted = false;
  function setBar(hidden) {
    if (holding) { barWanted = hidden; return; }
    colorBar.hidden = hidden;
  }
  function releaseBar() {
    clearTimeout(barTimer);
    holding = false;
    if (barWanted !== null && barWanted !== colorBar.hidden) {
      var before = wrap.getBoundingClientRect().top;
      colorBar.hidden = barWanted;
      var move = wrap.getBoundingClientRect().top - before;
      if (move && !hinted) { window.scrollBy({ top: move, behavior: "instant" }); }  // con el aviso del candado, la página ya va hacia él
    }
    barWanted = null; hinted = false;
  }
  wrap.addEventListener("pointerdown", function (e) {
    if (!e.isPrimary || !e.target.closest(".canvas-container")) { return; }
    releaseBar();  // por si quedaba el toque anterior a medio soltar
    holding = true;
  }, true);
  ["pointerup", "pointercancel"].forEach(function (name) {
    window.addEventListener(name, function (e) {
      if (e.isPrimary && holding) { barTimer = setTimeout(releaseBar, 60); }  // un poco después: Fabric aún cambia la selección al soltar
    }, true);
  });

  // ── Plano cerrado: quien intenta arrastrar no sabe que hay un candado; se le dice y se le señala (idea de Nando) ──
  // Solo al ARRASTRAR (más de 12 px) con un dedo o el ratón: ni un toque ni el pellizco de dos dedos lo sacan.
  var lockHint = null, lockHintTimer = null, dragStart = null;
  function hideLockHint() {
    clearTimeout(lockHintTimer);
    if (lockHint) { lockHint.remove(); lockHint = null; }
    moveBtn.classList.remove("plan-pulse");
  }
  function placeLockHint(x, y, below) {  // centrado en x, encima del punto (debajo si no cabe o si se pide), sin salirse
    var w = lockHint.offsetWidth, h = lockHint.offsetHeight, gap = 20;
    var top = below || y - h - gap < 8 ? y + gap : y - h - gap;
    lockHint.style.left = Math.max(8, Math.min(x - w / 2, document.documentElement.clientWidth - w - 8)) + "px";
    lockHint.style.top = Math.max(8, Math.min(top, window.innerHeight - h - 8)) + "px";
  }
  function showLockHint(x, y) {
    hideLockHint();
    lockHint = document.createElement("div");
    lockHint.className = "plan-hint no-print";
    lockHint.setAttribute("role", "status");
    lockHint.textContent = T.locked.replace("%(button)s", moveBtn.dataset.label0);
    document.body.appendChild(lockHint);
    placeLockHint(x, y);
    lockHintTimer = setTimeout(hideLockHint, 5000);
    moveBtn.classList.add("plan-pulse");
    var button = moveBtn.getBoundingClientRect(), page = document.documentElement;
    var header = document.querySelector(".topbar");  // la barra fija de arriba tapa lo que quede debajo
    var hidden = button.top < (header ? header.getBoundingClientRect().bottom : 0) || button.bottom > window.innerHeight;
    var move = 0;
    if (hidden) {  // la página baja o sube hasta el candado, y el aviso se pone justo debajo de donde quedará
      move = button.top + button.height / 2 - window.innerHeight / 2;
      move = Math.max(-window.scrollY, Math.min(move, page.scrollHeight - window.innerHeight - window.scrollY));
      window.scrollBy({ top: move, behavior: "smooth" });
    }
    var box = lockHint.getBoundingClientRect();
    var covers = box.top < button.bottom && box.bottom > button.top && box.left < button.right && box.right > button.left;
    if (hidden || covers) { placeLockHint(button.left + button.width / 2, button.bottom - move, true); }
  }
  wrap.addEventListener("pointerdown", function (e) {
    dragStart = level === 0 && e.isPrimary && e.target.closest(".canvas-container")
      ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  }, true);
  wrap.addEventListener("pointermove", function (e) {
    if (!dragStart || e.pointerId !== dragStart.id || Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) < 12) { return; }
    dragStart = null;
    hinted = true;
    showLockHint(e.clientX, e.clientY);
  }, true);
  ["pointerup", "pointercancel"].forEach(function (name) {
    window.addEventListener(name, function () { dragStart = null; }, true);
  });
  document.addEventListener("pointerdown", hideLockHint, true);  // tocar en cualquier sitio lo quita
  moveBtn.addEventListener("click", hideLockHint);

  // Un menú abierto se cierra al tocar fuera
  document.addEventListener("click", function (e) {
    document.querySelectorAll(".plan-menu[open]").forEach(function (m) { if (!m.contains(e.target)) { m.open = false; } });
  });

  // Cambiar color o nombre = rehacer el objeto con los mismos datos y el cambio (mismo uid, mismo sitio)
  function rebuild(objs, change) {
    var pairs = objs.map(function (o) { return { old: o, state: Object.assign(itemOf(o), change(o)) }; });
    restoring = true;
    canvas.discardActiveObject();
    var fresh = pairs.map(function (pair) {
      var index = canvas.getObjects().indexOf(pair.old), obj = create(pair.state);
      canvas.remove(pair.old); canvas.insertAt(obj, index);
      return obj;
    });
    restoring = false;
    if (fresh.length > 1) { canvas.setActiveObject(new fabric.ActiveSelection(fresh, { canvas: canvas })); }
    else if (fresh.length) { canvas.setActiveObject(fresh[0]); }
    canvas.requestRenderAll();
    snapshot();
  }
  colorBar.querySelectorAll("[data-swatch]").forEach(function (sw) {
    sw.addEventListener("click", function () {
      var c = sw.dataset.swatch, ink = isDark(c) ? "#ffffff" : "#111827", g = activeTable(), only = g ? markedIndexes(g) : [];
      rebuild(selected(), function (o) {
        if (o.kind !== "cell_table") { return { color: c }; }
        var paint = function (cell, i) { return only.length && only.indexOf(i) < 0 ? cell : Object.assign(cell, { fill: c, tcol: ink }); };
        return Object.assign({ shape: cellsOf(o).map(paint) }, only.length ? {} : { color: c });
      });
      marked.clear();
    });
  });

  var nameDialog = $("plan-name-dialog"), nameInput = $("plan-name-input"), renaming = null;
  var editingCell = -1;
  function askName(obj, cellIndex) {
    if (nameDialog.open) { return; }  // ya abierto (el doble toque y un «dblclick» del navegador a la vez)
    if (obj.kind === "cell_table") {
      var idx = cellIndex !== undefined && cellIndex >= 0 ? [cellIndex] : markedIndexes(obj);
      if (idx.length !== 1) { return hint(T.cell_pick_one); }
      editingCell = idx[0];
      renaming = obj;
      nameInput.value = cellsOf(obj).at(editingCell).txt;
      nameDialog.showModal(); nameInput.select();
      return;
    }
    editingCell = -1;
    renaming = obj;
    nameInput.value = obj.kind === "text" ? obj.text : obj.name;
    nameDialog.showModal(); nameInput.select();
  }
  $("plan-rename").addEventListener("click", function () { if (selected().length === 1) { askName(selected()[0]); } });
  canvas.on("mouse:dblclick", function (opt) {
    var t = opt.target;
    if (!t || t.type === "activeSelection") { return; }
    askName(t, t.kind === "cell_table" ? cellAt(t, opt.e) : undefined);
  });
  // Con el dedo no llega «dblclick» (Fabric anula los eventos de ratón que el navegador fabrica con los toques): el
  // doble toque se reconoce aquí. Dos toques cortos sobre el mismo objeto, casi en el mismo sitio y en menos de 400 ms.
  var touchDown = null, lastTap = null;
  canvas.on("mouse:down", function (opt) {
    touchDown = /^touch/.test(opt.e.type) ? { screen: canvas.getPointer(opt.e, true), target: opt.target, e: opt.e } : null;
  });
  canvas.on("mouse:up", function (opt) {
    var down = touchDown, prev = lastTap, t = down && down.target;
    touchDown = null; lastTap = null;
    if (!t || t.type === "activeSelection") { return; }
    var end = canvas.getPointer(opt.e, true), now = Date.now();
    if (Math.abs(end.x - down.screen.x) + Math.abs(end.y - down.screen.y) > 8) { return; }  // ha arrastrado: no es un toque
    if (prev && prev.target === t && now - prev.time < 400 && Math.abs(end.x - prev.x) + Math.abs(end.y - prev.y) < 30) {
      askName(t, t.kind === "cell_table" ? cellAt(t, down.e) : undefined);
      return;
    }
    lastTap = { target: t, time: now, x: end.x, y: end.y };
  });
  nameDialog.addEventListener("close", function () {
    var obj = renaming; renaming = null;
    if (nameDialog.returnValue !== "ok" || !obj) { return; }
    var value = nameInput.value.trim().slice(0, 60);
    if (obj.kind === "cell_table") {
      var cells = cellsOf(obj), index = editingCell;
      cells = cells.map(function (cell, i) { return i === index ? Object.assign(cell, { txt: value }) : cell; });
      setCells(obj, cells);
      return;
    }
    if (obj.kind === "text" && !value) { return; }
    rebuild([obj], function () { return { name: value }; });
  });

  // ── Celdas: marcar con un toque, combinar, separar, + fila, + columna (como en auryapp) ─────────────────────
  var marked = new Set(), tableBar = $("plan-table-bar");
  function activeTable() { var o = canvas.getActiveObject(); return o && o.kind === "cell_table" ? o : null; }
  function hint(text) { statusEl.textContent = text; }
  function clearMarks() {
    marked.forEach(function (r) { r.set({ stroke: CELL_BORDER, strokeWidth: 1 }); if (r.group) { r.group.set("dirty", true); } });
    marked.clear();
    canvas.requestRenderAll();
  }
  canvas.on("selection:cleared", clearMarks);
  canvas.on("selection:updated", clearMarks);
  function markedIndexes(g) {
    var rects = g.getObjects("rect");
    return rects.map(function (r, i) { return marked.has(r) ? i : -1; }).filter(function (i) { return i >= 0; });
  }
  function setCells(g, cells) { rebuild([g], function () { return { shape: cells }; }); marked.clear(); }
  function cellAt(g, e) {  // índice de la celda bajo el dedo: el punto se pasa a las coordenadas de la tabla
    var p = fabric.util.transformPoint(canvas.getPointer(e), fabric.util.invertTransform(g.calcTransformMatrix()));
    return g.getObjects("rect").findIndex(function (r) {
      return p.x >= r.left && p.x <= r.left + r.width && p.y >= r.top && p.y <= r.top + r.height;
    });
  }
  // Un toque (sin arrastrar) sobre una celda de la tabla YA seleccionada la marca o la desmarca
  var tableTap = null;
  canvas.on("mouse:down", function (opt) {
    var g = activeTable();
    tableTap = g && opt.target === g && !multi ? canvas.getPointer(opt.e, true) : null;
  });
  canvas.on("mouse:up", function (opt) {
    var g = activeTable(), start = tableTap;
    tableTap = null;
    if (!g || !start) { return; }
    var end = canvas.getPointer(opt.e, true);
    if (Math.abs(end.x - start.x) + Math.abs(end.y - start.y) > 8) { return; }
    var rect = g.getObjects("rect")[cellAt(g, opt.e)];
    if (!rect) { return; }
    if (marked.has(rect)) { marked.delete(rect); rect.set({ stroke: CELL_BORDER, strokeWidth: 1 }); }
    else { marked.add(rect); rect.set({ stroke: CELL_MARK, strokeWidth: 3 }); }
    g.set("dirty", true);
    canvas.requestRenderAll();
  });
  // Medidas de un grupo de celdas: la celda más pequeña (base) y los bordes. Antes se repetía en tres sitios.
  function metrics(cells) {
    var min = function (f) { return Math.min.apply(null, cells.map(f)); }, max = function (f) { return Math.max.apply(null, cells.map(f)); };
    return { baseW: min(function (c) { return c.w; }), baseH: min(function (c) { return c.h; }),
             x0: min(function (c) { return c.x; }), y0: min(function (c) { return c.y; }),
             x1: max(function (c) { return c.x + c.w; }), y1: max(function (c) { return c.y + c.h; }) };
  }
  function combine() {
    var g = activeTable();
    if (!g) { return hint(T.cell_pick_table); }
    var cells = cellsOf(g), idx = markedIndexes(g);
    if (idx.length < 2) { return hint(T.cell_pick_two); }
    var sel = idx.map(function (i) { return cells.at(i); }), m = metrics(sel), x0 = m.x0, y0 = m.y0, x1 = m.x1, y1 = m.y1;
    var inside = function (c) { return c.x >= x0 - 1 && c.y >= y0 - 1 && c.x + c.w <= x1 + 1 && c.y + c.h <= y1 + 1; };
    var text = cells.filter(inside).map(function (c) { return c.txt; }).filter(Boolean).join(" · ");
    var rest = cells.filter(function (c) { return !inside(c); });
    rest.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, txt: text.slice(0, 60), fill: sel[0].fill, tcol: sel[0].tcol });
    setCells(g, rest);
  }
  function split() {
    var g = activeTable();
    if (!g) { return hint(T.cell_pick_table); }
    var cells = cellsOf(g), idx = markedIndexes(g);
    if (!idx.length) { return hint(T.cell_pick_one); }
    var m = metrics(cells), baseW = m.baseW, baseH = m.baseH;
    var out = [];
    cells.forEach(function (c, i) {
      if (idx.indexOf(i) < 0) { out.push(c); return; }
      var nc = Math.max(1, Math.round(c.w / baseW)), nr = Math.max(1, Math.round(c.h / baseH));
      for (var r = 0; r < nr; r++) {
        for (var k = 0; k < nc; k++) {
          out.push({ x: c.x + Math.round(k * c.w / nc), y: c.y + Math.round(r * c.h / nr), w: Math.round(c.w / nc),
                     h: Math.round(c.h / nr), txt: r === 0 && k === 0 ? c.txt : "", fill: c.fill, tcol: c.tcol });
        }
      }
    });
    setCells(g, out);
  }
  function addLine(row) {  // una fila abajo o una columna a la derecha; respeta las celdas combinadas del borde
    var g = activeTable();
    if (!g) { return hint(T.cell_pick_table); }
    var cells = cellsOf(g);
    if (cells.length >= 120) { return; }
    var m = metrics(cells), baseW = m.baseW, baseH = m.baseH, maxX = m.x1, maxY = m.y1;
    var out = cells.slice();
    if (row) { cells.filter(function (c) { return c.y + c.h >= maxY - 1; }).forEach(function (c) { out.push({ x: c.x, y: maxY, w: c.w, h: baseH, txt: "", fill: c.fill, tcol: c.tcol }); }); }
    else { cells.filter(function (c) { return c.x + c.w >= maxX - 1; }).forEach(function (c) { out.push({ x: maxX, y: c.y, w: baseW, h: c.h, txt: "", fill: c.fill, tcol: c.tcol }); }); }
    setCells(g, out.slice(0, 120));
  }
  [["plan-cell-combine", combine], ["plan-cell-split", split], ["plan-cell-row", function () { addLine(true); }],
   ["plan-cell-col", function () { addLine(false); }]].forEach(function (pair) {
    $(pair[0]).addEventListener("click", pair[1]);
  });

  // Crear una tabla: filas × columnas y tocar el plano donde va
  var tableDialog = $("plan-table-dialog"), pendingTable = null;
  document.querySelector("[data-open=plan-table-dialog]").addEventListener("click", function () {
    var menu = this.closest("details"); if (menu) { menu.open = false; }
    tableDialog.showModal();
  });
  tableDialog.addEventListener("close", function () {
    if (tableDialog.returnValue !== "ok") { return; }
    pendingTable = { rows: Math.min(12, Math.max(1, parseInt($("table-rows").value, 10) || 1)),
                     cols: Math.min(10, Math.max(1, parseInt($("table-cols").value, 10) || 1)) };
    pendingKind = pendingBatch = null;
    armPlacing(T.place);
  });
  canvas.on("mouse:down", function (opt) {
    if (!pendingTable) { return; }
    var p = canvas.getPointer(opt.e), t = pendingTable, cells = [];
    pendingTable = null; canvas.defaultCursor = "default";
    for (var r = 0; r < t.rows; r++) {
      for (var c = 0; c < t.cols; c++) { cells.push({ x: c * CELL_W, y: r * CELL_H, w: CELL_W, h: CELL_H, txt: "", fill: "#ffffff", tcol: "#111827" }); }
    }
    var obj = create({ uid: newUid(), kind: "cell_table", name: "", color: "#ffffff", x: p.x, y: p.y, shape: cells });
    canvas.add(obj); canvas.setActiveObject(obj); canvas.requestRenderAll();
  });

  // ── Copiar y pegar (auryapp): en este plano, donde se toque; desde otro plano, en la misma posición ─────────
  // (así se reparten mesas por rangos en planos extra). Una mesa pegada no hereda los datos de la original y, si
  // su nombre ya existe en este plano, recibe uno nuevo: no se duplican pax ni nombres.
  var CLIP = "ghd_planClipboard", CLIP_FROM = "ghd_planClipboardFrom", PLAN_ID = root.dataset.planId, clip = null, pasting = false;
  function readClip() {
    if (clip) { return clip; }
    try { return JSON.parse(sessionStorage.getItem(CLIP) || "null"); } catch (err) { return null; }
  }
  function fromOtherPlan() {
    try { var from = sessionStorage.getItem(CLIP_FROM); return !!from && from !== PLAN_ID; } catch (err) { return false; }
  }
  function copySelected() {
    var objs = selected();
    if (!objs.length) { return; }
    clip = objs.map(itemOf);
    try { sessionStorage.setItem(CLIP, JSON.stringify(clip)); sessionStorage.setItem(CLIP_FROM, PLAN_ID); } catch (err) { /* sin almacenamiento: solo vale en este plano */ }
    hint(T.copied.replace("%(n)s", clip.length));
  }
  function paste(dest) {
    var list = readClip();
    if (!list || !list.length) { return hint(T.copy_first); }
    var dx = 20, dy = 20, other = fromOtherPlan();
    if (other) {
      dx = 0; dy = 0;
      try { sessionStorage.setItem(CLIP_FROM, PLAN_ID); } catch (err) { /* nada */ }
    } else if (dest) {  // el centro de lo copiado, en el punto tocado
      var xs = list.map(function (i) { return i.x; }), ys = list.map(function (i) { return i.y; });
      dx = dest.x - (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
      dy = dest.y - (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    }
    restoring = true;
    canvas.discardActiveObject();
    recountNames();
    var used = new Set(canvas.getObjects().map(function (o) { return o.name; }).filter(Boolean));
    var made = list.map(function (item) {
      var copy = Object.assign({}, item, { uid: newUid(), x: item.x + dx, y: item.y + dy });
      if (TABLES.indexOf(item.kind) >= 0) {
        while (!copy.name || used.has(copy.name)) { copy.name = nextName(item.kind); }
        used.add(copy.name);
      }
      var obj = create(copy);
      canvas.add(obj);
      return obj;
    });
    restoring = false;
    if (!dest && !other) { clip = list.map(function (i) { return Object.assign({}, i, { x: i.x + 20, y: i.y + 20 }); }); }
    if (made.length > 1) { canvas.setActiveObject(new fabric.ActiveSelection(made, { canvas: canvas })); }
    else if (made.length) { canvas.setActiveObject(made[0]); }
    canvas.requestRenderAll();
    snapshot();
  }
  $("plan-copy").addEventListener("click", copySelected);
  $("plan-paste").addEventListener("click", function () {
    if (!readClip()) { return hint(T.copy_first); }
    if (fromOtherPlan()) { paste(); return; }  // de otro plano se pega directamente en la misma posición
    pasting = true;
    armPlacing(T.paste_where);
  });
  canvas.on("mouse:down", function (opt) {
    if (!pasting) { return; }
    pasting = false; canvas.defaultCursor = "default";
    paste(canvas.getPointer(opt.e));
  });
  var lastPoint = null;
  canvas.on("mouse:move", function (opt) { lastPoint = canvas.getPointer(opt.e); });

  // «Borrar todo» (auryapp): con confirmación, y se puede deshacer
  var resetDialog = $("plan-reset-dialog");
  document.querySelector("[data-open=plan-reset-dialog]").addEventListener("click", function () { resetDialog.showModal(); });
  resetDialog.addEventListener("close", function () {
    if (resetDialog.returnValue !== "ok") { return; }
    restoring = true;
    canvas.discardActiveObject();
    canvas.remove.apply(canvas, canvas.getObjects());
    restoring = false;
    picked = [];
    canvas.requestRenderAll();
    snapshot();
  });

  function removeSelected() {
    var objs = selected();
    if (!objs.length) { return; }
    restoring = true;
    canvas.discardActiveObject();
    canvas.remove.apply(canvas, objs);
    restoring = false;
    picked = [];
    canvas.requestRenderAll();
    snapshot();
  }
  $("plan-delete").addEventListener("click", removeSelected);

  // Teclado en el PC: Supr borra, Ctrl+Z / Ctrl+Y, Esc cancela la colocación
  document.addEventListener("keydown", function (e) {
    if (e.target.closest("input, textarea, select, dialog")) { return; }
    if (e.key === "Delete" || e.key === "Backspace") { removeSelected(); e.preventDefault(); }
    else if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) { $("plan-undo").click(); e.preventDefault(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) { $("plan-redo").click(); e.preventDefault(); }
    else if ((e.ctrlKey || e.metaKey) && e.key === "c") { copySelected(); e.preventDefault(); }
    else if ((e.ctrlKey || e.metaKey) && e.key === "v") { paste(lastPoint); e.preventDefault(); }
    else if (e.key === "Escape") { pendingKind = pendingBatch = null; canvas.defaultCursor = "default"; setStatus(state); }
  });

  setMoving(false);
  setStatus("saved");
  updateUndo();
  window.PlanEditor = { canvas: canvas, items: items, save: save, fit: fit,  // para las pruebas automáticas
                      info: function () { return Object.fromEntries(INFO); } };
})();
