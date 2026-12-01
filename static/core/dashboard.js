// Panel (como el de auryapp): el subtítulo de cada módulo va mostrando lo que hay dentro (notas, quién trabaja
// hoy, próximos eventos…), un módulo detrás de otro, y la página se recarga sola cada 10 minutos para tener los
// datos al día. El texto se pone siempre como TEXTO (nunca como HTML): una nota con etiquetas no ejecuta nada.
(function () {
  "use strict";
  var SHOW_MS = 2600, GAP_MS = 400, PAUSE_MS = 1500;
  var tiles = Array.from(document.querySelectorAll(".module[data-items]")).map(function (el) {
    var items = JSON.parse(el.dataset.items || "[]");
    return { sub: el.querySelector(".module-sub"), items: items };
  }).filter(function (t) { return t.sub && t.items.length > 1; });

  var queue = [];
  function refill() {  // orden al azar: todos pasan una vez antes de repetir (como en auryapp)
    queue = tiles.slice();
    for (var i = queue.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), tmp = queue[i];
      queue[i] = queue[j]; queue[j] = tmp;
    }
  }
  function show(tile, index, done) {
    if (index >= tile.items.length) { tile.sub.textContent = tile.items[0]; done(); return; }
    var span = document.createElement("span");
    span.className = "module-sub-anim";
    span.textContent = tile.items[index];
    tile.sub.replaceChildren(span);
    setTimeout(function () {
      tile.sub.replaceChildren();
      setTimeout(function () { show(tile, index + 1, done); }, GAP_MS);
    }, SHOW_MS);
  }
  function next() {
    if (!queue.length) { refill(); }
    show(queue.shift(), 1, function () { setTimeout(next, PAUSE_MS); });
  }
  // «Previsión» (como en auryapp): abre o cierra las próximas horas del tiempo; al entrar están abiertas
  var weatherToggle = document.querySelector(".weather-toggle");
  if (weatherToggle) {
    weatherToggle.addEventListener("click", function () {
      var hours = document.getElementById(weatherToggle.getAttribute("aria-controls"));
      var open = weatherToggle.getAttribute("aria-expanded") !== "true";
      weatherToggle.setAttribute("aria-expanded", open ? "true" : "false");
      if (hours) { hours.hidden = !open; }
    });
  }

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (tiles.length && !reduced) { setTimeout(next, 3000); }
  setTimeout(function () { window.location.reload(); }, 10 * 60 * 1000);
})();
