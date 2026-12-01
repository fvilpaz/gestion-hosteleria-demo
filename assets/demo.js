// Lo propio de la demo: aquí no hay servidor.
(function () {
  "use strict";
  var LOCKED_TEXT = "🔒 No disponible en la demo";
  var EXPORTS = "[data-action=print], #plan-save-png, #plan-save-pdf, #plan-print";
  var bubble = null, timer = null;
  // (El aviso del plano cerrado y que el plano no se mueva bajo el dedo vienen ya de la app: editor.js)

  // ── Globo de aviso del candado de la demo ───────────────────────────────────────────────────────────────────
  function hideBubble() {
    clearTimeout(timer);
    if (bubble) { bubble.remove(); bubble = null; }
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

  // El saludo salió de la app a la hora de generar: se calcula con la hora de quien mira (mismas franjas)
  var greeting = document.querySelector(".greeting .muted");
  if (greeting) {
    var hour = new Date().getHours();
    greeting.textContent = (hour >= 6 && hour < 15 ? "Buenos días" : hour >= 15 && hour < 21 ? "Buenas tardes" : "Buenas noches") + ",";
  }
})();
