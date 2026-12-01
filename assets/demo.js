// Lo propio de la demo: aquí no hay servidor.
(function () {
  "use strict";
  var LOCKED_TEXT = "🔒 No disponible en la demo";
  var PLAN_TEXT = "🔒 El plano está cerrado. Toca el botón «Cerrado» para mover las mesas";
  var EXPORTS = "[data-action=print], #plan-save-png, #plan-save-pdf, #plan-print";
  var lock = document.getElementById("plan-move");  // el candado del plano (solo donde hay plano)
  var bubble = null, timer = null;

  // ── Globo de aviso (el del candado de la demo y el del plano) ───────────────────────────────────────────────
  function hideBubble() {
    clearTimeout(timer);
    if (bubble) { bubble.remove(); bubble = null; }
    if (lock) { lock.classList.remove("demo-pulse"); }
  }
  function place(x, y, below) {  // centrado en x, encima del punto (debajo si no cabe o si se pide), sin salirse
    var w = bubble.offsetWidth, h = bubble.offsetHeight, gap = 20;
    var top = below || y - h - gap < 8 ? y + gap : y - h - gap;
    bubble.style.left = Math.max(8, Math.min(x - w / 2, document.documentElement.clientWidth - w - 8)) + "px";
    bubble.style.top = Math.max(8, Math.min(top, window.innerHeight - h - 8)) + "px";
  }
  function showBubble(text, x, y, host, ms) {
    hideBubble();
    bubble = document.createElement("div");
    bubble.className = "demo-bubble no-print";
    bubble.setAttribute("role", "status");
    bubble.textContent = text;
    (host || document.body).appendChild(bubble);  // dentro de la ventana abierta, o quedaría tapado por ella
    place(x, y);
    timer = setTimeout(hideBubble, ms);
  }
  function showLocked(element, event) {
    var box = element.getBoundingClientRect();
    var pointer = event && (event.clientX || event.clientY);  // con el teclado no hay puntero: sale sobre el botón
    showBubble(LOCKED_TEXT, pointer ? event.clientX : box.left + box.width / 2, pointer ? event.clientY : box.top,
               element.closest("dialog"), 3000);
  }
  document.addEventListener("pointerdown", hideBubble, true);  // tocar en cualquier sitio lo quita

  // Ningún formulario se envía. Los que solo cierran una ventana (method="dialog") siguen funcionando.
  document.addEventListener("submit", function (event) {
    var submitter = event.submitter;
    var method = (submitter && submitter.getAttribute("formmethod")) || event.target.getAttribute("method");
    if (method === "dialog") { return; }
    event.preventDefault();
    event.stopImmediatePropagation();
    var answer = window.DemoActions.run(event.target, submitter);  // los del plano y los de la ficha sí funcionan
    if (answer === null) { showLocked(submitter || event.target); return; }
    if (answer) {  // no se ha guardado: el motivo, sobre el botón
      var box = (submitter || event.target).getBoundingClientRect();
      showBubble(answer, box.left + box.width / 2, box.top, event.target.closest("dialog"), 4000);
    }
  }, true);

  document.addEventListener("click", function (event) {
    // Enlaces a pantallas que no están, «Subir» documentos (candado nada más tocar, sin abrir el desplegable) y lo
    // que EXPORTA o IMPRIME: se puede entrar (vista previa, resumen) y el candado sale al ejecutar
    var closed = event.target.closest("[data-locked], .upload-menu > summary, " + EXPORTS);
    if (closed) {
      event.preventDefault();
      event.stopImmediatePropagation();  // que no llegue al editor ni a app.js: ellos harían la exportación
      showLocked(closed, event);
      return;
    }
    // Filas que abren su ficha: app.js solo navega a rutas que empiezan por «/» y aquí son relativas
    var row = event.target.closest("tr[data-href]");
    if (row && !event.target.closest("a, button, form, input, select, textarea, summary, label")) {
      if (/^[\w-]+\.html(\?[\w=&%.-]*)?$/.test(row.dataset.href)) { window.location.href = row.dataset.href; }
    }
  }, true);

  // ── Plano cerrado: quien intenta arrastrar no sabe que hay un candado; se le dice y se le señala ────────────
  function showPlanHint(x, y) {
    showBubble(PLAN_TEXT, x, y, null, 5000);
    lock.classList.add("demo-pulse");
    var button = lock.getBoundingClientRect(), page = document.documentElement;
    var header = document.querySelector(".topbar");  // la barra fija de arriba tapa lo que quede debajo
    var top = header ? header.getBoundingClientRect().bottom : 0;
    var hidden = button.top < top || button.bottom > window.innerHeight;
    var move = 0;
    if (hidden) {  // la página baja o sube hasta el candado, y el globo se pone justo debajo de donde quedará
      move = button.top + button.height / 2 - window.innerHeight / 2;
      move = Math.max(-window.scrollY, Math.min(move, page.scrollHeight - window.innerHeight - window.scrollY));
      window.scrollBy({ top: move, behavior: "smooth" });
    }
    var box = bubble.getBoundingClientRect();
    var covers = box.top < button.bottom && box.bottom > button.top && box.left < button.right && box.right > button.left;
    if (hidden || covers) { place(button.left + button.width / 2, button.bottom - move, true); }
  }
  var wrap = document.getElementById("plan-wrap"), hinted = false;

  // ── El plano no se mueve bajo el dedo ──────────────────────────────────────────────────────────────────────
  // Al tocar un objeto, editor.js enseña la franja de colores ENCIMA del plano: el plano bajaba con el dedo puesto y
  // el objeto saltaba. Mientras dura el toque la franja se queda como estaba; al soltar se pone al día y la página se
  // desplaza lo mismo, para que el plano siga en su sitio (también entre los dos toques de «doble toque = renombrar»).
  var colorBar = document.getElementById("plan-colorbar");
  if (wrap && colorBar) {
    var pending = null;
    var release = function () {
      clearTimeout(pending);
      var before = wrap.getBoundingClientRect().top;
      colorBar.classList.remove("demo-hold-hidden", "demo-hold-shown");
      var move = wrap.getBoundingClientRect().top - before;
      // Si ha salido el aviso del candado, la página ya está yendo hacia él: no se toca
      if (move && !hinted) { window.scrollBy({ top: move, behavior: "instant" }); }
      hinted = false;
    };
    wrap.addEventListener("pointerdown", function (event) {
      if (!event.isPrimary || !event.target.closest(".canvas-container")) { return; }
      release();  // por si quedaba el toque anterior a medio soltar
      colorBar.classList.add(colorBar.hidden ? "demo-hold-hidden" : "demo-hold-shown");
    }, true);
    ["pointerup", "pointercancel"].forEach(function (name) {
      window.addEventListener(name, function (event) {
        // Un poco después: editor.js todavía puede cambiar la selección al soltar
        if (event.isPrimary && /demo-hold/.test(colorBar.className)) { pending = setTimeout(release, 60); }
      }, true);
    });
  }

  if (lock && wrap) {
    var start = null;
    wrap.addEventListener("pointerdown", function (event) {
      // Un segundo dedo es el pellizco del zoom, no un intento de mover
      var closed = lock.getAttribute("aria-pressed") === "false";
      start = closed && event.isPrimary && event.target.closest(".canvas-container")
        ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    }, true);
    wrap.addEventListener("pointermove", function (event) {
      if (!start || event.pointerId !== start.id) { return; }
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 12) { return; }  // un toque no es arrastrar
      start = null;
      hinted = true;
      showPlanHint(event.clientX, event.clientY);
    }, true);
    ["pointerup", "pointercancel"].forEach(function (name) {
      window.addEventListener(name, function () { start = null; }, true);
    });
    lock.addEventListener("click", hideBubble);
  }

  // El saludo salió de la app a la hora de generar: se calcula con la hora de quien mira (mismas franjas)
  var greeting = document.querySelector(".greeting .muted");
  if (greeting) {
    var hour = new Date().getHours();
    greeting.textContent = (hour >= 6 && hour < 15 ? "Buenos días" : hour >= 15 && hour < 21 ? "Buenas tardes" : "Buenas noches") + ",";
  }
})();
