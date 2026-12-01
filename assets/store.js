// Lo que crea el visitante: vive en SU navegador y dura 24 h desde su primer cambio (los siguientes no lo alargan).
// Todo pasa por aquí. Las preferencias (el tema) no son «lo que crea»: no caducan.
window.DemoStore = (function () {
  "use strict";
  var KEY = "ghd_plans", LIFE = 24 * 60 * 60 * 1000, CLOCK_MARGIN = 5 * 60 * 1000;
  var mine = null;       // cuándo empezó el plazo de lo que esta página tiene en pantalla
  var finished = false;  // venció con la página abierta: se va a recargar y lo que quede en pantalla no se guarda

  function empty() { return { v: 1, next: 1, plans: {}, parts: {} }; }
  function raw() {
    try {
      var saved = JSON.parse(window.localStorage.getItem(KEY));
      if (saved && saved.v === 1) { return saved; }
    } catch (err) { /* sin almacenamiento o dato estropeado: como la primera visita */ }
    return null;
  }
  function put(store) {
    try { window.localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (err) { return false; }
  }
  function old(since) {  // también si la fecha está en el futuro: alguien ha cambiado el reloj
    var age = Date.now() - since;
    return age >= LIFE || age < -CLOCK_MARGIN;
  }
  function drop() {
    try { window.localStorage.removeItem(KEY); } catch (err) { /* nada que borrar */ }
  }
  // Borra lo vencido. Devuelve true si lo vencido es lo que hay en pantalla: entonces la página se recarga.
  function check() {
    if (finished) { return true; }
    var saved = raw();
    if (saved && saved.since && old(saved.since)) { drop(); }
    if (mine && old(mine)) {
      finished = true;
      // Un instante después, para que editor.js dé por terminado su guardado y el navegador no pregunte al salir
      setTimeout(function () { window.location.reload(); }, 150);
    }
    return finished;
  }

  function read() {
    if (check()) { return empty(); }
    var saved = raw();
    if (!saved) { return empty(); }
    if (!saved.since) { saved.since = Date.now(); put(saved); }  // guardado antes de que hubiera plazo: empieza ahora
    mine = saved.since;
    return saved;
  }
  function write(store) {
    if (check()) { return true; }  // vencido: lo viejo no vuelve a guardarse con otras 24 h
    if (!store.since) { store.since = Date.now(); }
    mine = store.since;
    return put(store);
  }

  read();  // al abrir cualquier pantalla, lo vencido se borra
  setInterval(check, 30 * 1000);
  // Una tablet dormida para los relojes: al volver se mira otra vez
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { check(); } });
  window.addEventListener("pageshow", check);

  return { read: read, write: write };
})();

// Los formularios que SÍ funcionan en la demo (lo que en la app contesta el servidor). Cada pantalla apunta los suyos
// por su dirección (data-demo-action, la que tendría en la app) y demo.js les pasa el envío; los demás, candado.
window.DemoActions = (function () {
  "use strict";
  var known = [];
  function add(pattern, handler) { known.push([pattern, handler]); }
  // null: no es de los que funcionan. Si no, lo que conteste el manejador: "" si ha ido bien o el texto del fallo.
  function run(form, submitter) {
    var action = form.dataset.demoAction || "";
    var found = known.find(function (entry) { return entry[0].test(action); });
    return found ? found[1](new FormData(form, submitter), action.match(found[0]), form) || "" : null;
  }
  // Antes de salir de una página con plano, que el editor termine de guardar (lo hace ~1 s después de cada cambio)
  function afterSave(action) {
    var status = document.getElementById("plan-status"), texts = document.getElementById("plan-texts");
    if (!status || !texts) { action(); return; }
    var busy = JSON.parse(texts.textContent), tries = 0;
    (function wait() {
      var text = status.textContent;
      if ((text !== busy.saving && text !== busy.unsaved) || tries++ > 40) { action(); } else { setTimeout(wait, 100); }
    })();
  }
  return { add: add, run: run, afterSave: afterSave };
})();
