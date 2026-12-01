// El «servidor» del plano en la demo: contesta en el navegador a lo que editor.js pide a Django y aplica sus mismas
// reglas. Se carga JUSTO ANTES de editor.js (lo pone tools/capture.py); assets/event.js ya ha dicho qué bloque es
// (en data-save-url). El dibujo de partida sale de los datos de ejemplo (static/demo-data.js); lo cambiado, de
// assets/store.js.
(function () {
  "use strict";
  var TABLES = ["round_table", "rect_table", "cocktail_table"];  // las que llevan datos de mesa
  var NUMBERS = { guests: "Pax", meat: "Carne", fish: "Pescado", vegetarian: "Vegetariano", children: "Infantil",
                  coeliac: "Celíacos", allergic: "Alérgicos" };  // con su nombre en los mensajes de error
  var MAX_ITEMS = 500;
  var WIDTH = 1200, HEIGHT = 750;  // los de un plano nuevo en la app (floorplans/models.py)
  var root = document.getElementById("plan-editor"), dataEl = document.getElementById("plan-data");
  var partInUrl = root && /parts\/(\d+)\/save/.exec(root.dataset.saveUrl || "");
  if (!root || !dataEl || !partInUrl || !window.DemoEvents) { return; }

  var read = window.DemoStore.read, write = window.DemoStore.write;  // assets/store.js: caduca a las 24 h
  function partOf(store, id) {  // nombres cambiados y planos añadidos de un bloque
    if (!store.parts[id]) { store.parts[id] = { names: {}, extra: [] }; }
    return store.parts[id];
  }

  // ── Qué plano es: los de ejemplo del bloque y los añadidos; sin ninguno, «main» (en la app se crea al guardar) ──
  var part = partInUrl[1];
  var samples = window.DemoEvents.samplePlans(part);
  var tabs = read().parts[part] || { names: {}, extra: [] };
  var ids = (samples.length ? samples.map(function (p) { return String(p.id); }) : ["main"]).concat(tabs.extra);
  var asked = new URLSearchParams(window.location.search).get("plan");
  var current = ids.indexOf(asked) >= 0 ? asked : ids[0];
  var key = part + ":" + current;
  var exists = samples.length > 0 || tabs.extra.length > 0 || !!read().plans[part + ":main"];  // `plan` en la app
  function sample(id) { return samples.find(function (p) { return String(p.id) === id; }); }
  var base = sample(current) || { width: WIDTH, height: HEIGHT, items: [], info: {} };

  // ── Cargar lo guardado (antes de que editor.js lea la página) ──
  var saved = read().plans[key];
  dataEl.textContent = JSON.stringify({ width: base.width, height: base.height, items: (saved || base).items,
                                        info: (saved || base).info });
  root.dataset.planId = current;
  root.dataset.saveUrl = "demo-api/plans/parts/" + part + "/save/" + (current === "main" ? "" : "?plan=" + current);
  root.dataset.tableUrl = "demo-api/plans/parts/" + part + "/tables/UID/data/";

  // ── Las dos peticiones del editor ──
  function reply(body, status) {
    return new Response(JSON.stringify(body), { status: status || 200, headers: { "Content-Type": "application/json" } });
  }
  function stored(store) {  // lo guardado de este plano; la primera vez, el de ejemplo
    return store.plans[key] || JSON.parse(JSON.stringify({ items: base.items, info: base.info }));
  }
  function saveDrawing(items) {
    if (!Array.isArray(items)) { return reply({ error: "El plano no tiene el formato esperado." }, 400); }
    if (items.length > MAX_ITEMS) {
      return reply({ error: "Demasiados objetos en el plano (máximo " + MAX_ITEMS + ")." }, 400);
    }
    var store = read(), before = stored(store), info = {};
    var known = new Set(before.items.map(function (item) { return item.uid; }));
    items.forEach(function (item) {  // una mesa que ya no llega pierde sus datos, como en el servidor
      if (TABLES.indexOf(item.kind) >= 0 && before.info[item.uid]) { info[item.uid] = before.info[item.uid]; }
    });
    store.plans[key] = { items: items, info: info };
    if (!write(store)) { return reply({}, 507); }
    // «created»: así el editor vuelve a mandar los datos de una mesa recuperada con «deshacer»
    var created = items.map(function (item) { return item.uid; }).filter(function (uid) { return !known.has(uid); });
    return reply({ saved: new Date().toISOString(), count: items.length, created: created });
  }
  function stationOk(value) {  // un rango de ESTE bloque (en la app, el desplegable solo admite esos)
    var found = window.DemoEvents.partById(window.DemoEvents.all(), part);
    return found && found.stations.some(function (s) { return s.id === value; });
  }
  function saveTable(uid, form) {
    var store = read(), plan = stored(store);
    var isTable = plan.items.some(function (item) { return item.uid === uid && TABLES.indexOf(item.kind) >= 0; });
    if (!isTable) { return reply({}, 404); }
    var info = {}, wrong = "";
    Object.keys(NUMBERS).forEach(function (name) {
      var text = String(form.get(name) || "").trim(), value = text === "" ? 0 : Number(text);  // casilla vacía = 0
      var error = !Number.isInteger(value) ? "Introduzca un número entero."
        : value < 0 ? "Asegúrese de que este valor es mayor o igual a 0."
        : value > 999 ? "Asegúrese de que este valor es menor o igual a 999." : "";
      if (error && !wrong) { wrong = NUMBERS[name] + ": " + error; }
      info[name] = value;
    });
    var station = parseInt(form.get("station"), 10) || null;
    if (station !== null && !stationOk(station)) {
      wrong = wrong || "Rango: Escoja una opción válida. Esa opción no está entre las disponibles.";
    }
    if (wrong) { return reply({ error: wrong }, 400); }
    info.station = station;
    info.notes = String(form.get("notes") || "").trim().slice(0, 300);
    plan.info[uid] = info;
    store.plans[key] = plan;
    return write(store) ? reply({ info: info }) : reply({}, 507);
  }
  var realFetch = window.fetch;
  window.fetch = function (url, options) {
    if (typeof url !== "string" || url.indexOf("demo-api/") !== 0) { return realFetch.apply(window, arguments); }
    var table = /\/tables\/([^/]+)\/data\//.exec(url);
    return Promise.resolve(table ? saveTable(decodeURIComponent(table[1]), options.body)
                                 : saveDrawing(JSON.parse(options.body).items));
  };

  // ── Pestañas (como las pinta la app): los planos del bloque, «＋ Plano», «Renombrar» y «Borrar plano» ──
  function name(id) { var s = sample(id); return tabs.names[id] || (s && s.name) || "Plano 1"; }
  function rawName(id) { var s = sample(id); return tabs.names[id] || (s && s.name) || ""; }
  function planUrl(id, keepNext) {  // esta misma pantalla con otro plano (en la app, «?parte=…&plan=…»)
    var q = new URLSearchParams(window.location.search), keys = [];
    if (q.get("id")) { keys.push("id=" + encodeURIComponent(q.get("id"))); }
    keys.push("parte=" + encodeURIComponent(part));
    if (id) { keys.push("plan=" + encodeURIComponent(id)); }
    if (keepNext && q.get("next")) { keys.push("next=" + encodeURIComponent(q.get("next"))); }
    return window.location.pathname.split("/").pop() + "?" + keys.join("&");
  }
  var h = window.DemoEvents.h;
  var nav = root.querySelector(".plan-tabs"), newForm = nav.querySelector("form");
  var tabNodes = exists ? ids.map(function (id) {
    var chosen = id === current;
    return h("a", { "class": "chip-link" + (chosen ? " selected" : ""), "data-flush": "", href: planUrl(id),
                    "aria-current": chosen ? "page" : null }, [name(id)]);
  }) : [h("span", { "class": "chip-link selected" }, ["Plano 1"])];
  if (newForm) { tabNodes.push(newForm); }
  if (exists) {
    tabNodes.push(h("button", { type: "button", "class": "secondary", "data-open": "plan-rename-dialog" }, ["Renombrar"]));
  }
  if (exists && current !== ids[0]) {
    tabNodes.push(h("button", { type: "button", "class": "secondary", "data-open": "plan-delete-dialog" }, ["Borrar plano"]));
  }
  nav.replaceChildren.apply(nav, tabNodes);
  // Las direcciones de los formularios, las de ESTE bloque y plano (la página es de otro)
  if (newForm) { newForm.dataset.demoAction = "plans/parts/" + part + "/plans/new/"; }
  [["#plan-rename-dialog form", "rename"], ["#plan-delete-dialog form", "delete"]].forEach(function (pair) {
    var form = document.querySelector(pair[0]);
    if (form) { form.dataset.demoAction = "plans/" + current + "/" + pair[1] + "/"; }
  });
  var renameInput = document.getElementById("plan-rename-name");
  if (renameInput) { renameInput.value = renameInput.defaultValue = name(current); }
  var question = document.querySelector("#plan-delete-dialog strong");
  if (question) { question.textContent = rawName(current); }

  // ── Plano nuevo, renombrar y borrar (antes de salir, que el editor guarde lo pendiente) ──
  var add = window.DemoActions.add, afterSave = window.DemoActions.afterSave;
  add(/^plans\/parts\/\d+\/plans\/new\/$/, function () {
    var store = read(), mine = partOf(store, part), id = "n" + store.next++;  // único en toda la demo (Pegar lo usa)
    // Como la app: el principal existe ya (se crea si faltaba) y el nuevo se llama «Plano N» con N = cuántos habrá
    mine.names[id] = "Plano " + ((samples.length || 1) + mine.extra.length + 1);
    mine.extra.push(id);
    if (!write(store)) { return "No se ha guardado: el navegador no deja guardar más datos."; }
    afterSave(function () { window.location.assign(planUrl(id, true)); });
  });
  add(/^plans\/\w+\/rename\/$/, function (form) {
    var store = read(), newName = String(form.get("name") || "").trim().slice(0, 40);
    if (newName) { partOf(store, part).names[current] = newName; write(store); }
    afterSave(function () { window.location.reload(); });
  });
  add(/^plans\/\w+\/delete\/$/, function () {
    var store = read(), mine = partOf(store, part);
    if (mine.extra.indexOf(current) < 0) { return "El primer plano del bloque no se puede borrar."; }
    mine.extra = mine.extra.filter(function (id) { return id !== current; });
    delete mine.names[current];
    delete store.plans[key];
    write(store);
    afterSave(function () { window.location.assign(planUrl(null, true)); });
  });
})();
