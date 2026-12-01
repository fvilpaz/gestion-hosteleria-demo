// Lo propio de la demo: aquí no hay servidor.
(function () {
  "use strict";

  // Ningún formulario se envía. Los que solo cierran una ventana (method="dialog") siguen funcionando.
  document.addEventListener("submit", function (event) {
    var submitter = event.submitter;
    var method = (submitter && submitter.getAttribute("formmethod")) || event.target.getAttribute("method");
    if (method === "dialog") { return; }
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  document.addEventListener("click", function (event) {
    if (event.target.closest("[data-locked]")) { event.preventDefault(); return; }
    // Filas que abren su ficha: app.js solo navega a rutas que empiezan por «/» y aquí son relativas
    var row = event.target.closest("tr[data-href]");
    if (row && !event.target.closest("a, button, form, input, select, textarea, summary, label")) {
      if (/^[\w-]+\.html$/.test(row.dataset.href)) { window.location.href = row.dataset.href; }
    }
  });

  // El saludo salió de la app a la hora de generar: se calcula con la hora de quien mira (mismas franjas)
  var greeting = document.querySelector(".greeting .muted");
  if (greeting) {
    var hour = new Date().getHours();
    greeting.textContent = (hour >= 6 && hour < 15 ? "Buenos días" : hour >= 15 && hour < 21 ? "Buenas tardes" : "Buenas noches") + ",";
  }
})();
