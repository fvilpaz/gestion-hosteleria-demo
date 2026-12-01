// El «servidor» del plano en la demo: contesta en el navegador a lo que editor.js pide a Django y aplica sus mismas
// reglas. Se carga JUSTO ANTES de editor.js (lo pone tools/capture.py) para darle lo que el visitante tenga guardado.
(function () {
  "use strict";
  var KEY = "ghd_plans";
  var TABLES = ["round_table", "rect_table", "cocktail_table"];  // las que llevan datos de mesa
  var NUMBERS = { guests: "Pax", meat: "Carne", fish: "Pescado", vegetarian: "Vegetariano", children: "Infantil",
                  coeliac: "Celíacos", allergic: "Alérgicos" };  // con su nombre en los mensajes de error
  var MAX_ITEMS = 500;
  var root = document.getElementById("plan-editor"), dataEl = document.getElementById("plan-data");
  if (!root || !dataEl) { return; }

  function read() {
    try {
      var saved = JSON.parse(window.localStorage.getItem(KEY));
      if (saved && saved.v === 1) { return saved; }
    } catch (err) { /* sin almacenamiento o dato estropeado: como la primera visita */ }
    return { v: 1, next: 1, plans: {}, parts: {} };
  }
  function write(store) {
    try { window.localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (err) { return false; }
  }
  function partOf(store, id) {  // nombres cambiados y planos añadidos de un bloque
    if (!store.parts[id]) { store.parts[id] = { names: {}, extra: [] }; }
    return store.parts[id];
  }

  var part = /parts\/(\d+)\/save/.exec(root.dataset.saveUrl)[1];
  var own = root.dataset.planId;  // el plano con el que se generó esta página
  var page = window.location.pathname.split("/").pop();
  var asked = new URLSearchParams(window.location.search).get("plan");
  var current = read().parts[part] && read().parts[part].extra.indexOf(asked) >= 0 ? asked : own;
  var key = part + ":" + current;
  var captured = JSON.parse(dataEl.textContent);

  // ── Cargar lo guardado (antes de que editor.js lea la página) ──
  var saved = read().plans[key];
  if (saved || current !== own) {
    var empty = { items: [], info: {} };
    dataEl.textContent = JSON.stringify(Object.assign({ width: captured.width, height: captured.height }, saved || empty));
  }
  if (current !== own) {
    root.dataset.planId = current;
    root.dataset.saveUrl = root.dataset.saveUrl.split("?")[0] + "?plan=" + current;
  }

  // ── Las dos peticiones del editor ──
  function reply(body, status) {
    return new Response(JSON.stringify(body), { status: status || 200, headers: { "Content-Type": "application/json" } });
  }
  function stored(store) {  // lo guardado de este plano; la primera vez, lo que traía la página
    return store.plans[key] || (current === own ? { items: captured.items, info: captured.info } : { items: [], info: {} });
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
    if (wrong) { return reply({ error: wrong }, 400); }
    info.station = parseInt(form.get("station"), 10) || null;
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

  // ── Pestañas: nombres cambiados y planos añadidos ──
  var nav = root.querySelector(".plan-tabs"), tabs = read().parts[part] || { names: {}, extra: [] };
  function element(tag, attributes, text) {
    var node = document.createElement(tag);
    Object.keys(attributes).forEach(function (name) { node.setAttribute(name, attributes[name]); });
    if (text) { node.textContent = text; }
    return node;
  }
  var chips = Array.from(nav.querySelectorAll("a.chip-link"));
  chips.forEach(function (chip) {
    var id = (/-plan-(\d+)\.html/.exec(chip.getAttribute("href")) || [null, own])[1];
    if (tabs.names[id]) { chip.textContent = tabs.names[id]; }
    if (current !== own) { chip.classList.remove("selected"); chip.removeAttribute("aria-current"); }
  });
  var newForm = nav.querySelector("form");
  tabs.extra.forEach(function (id) {
    var chip = element("a", { "class": "chip-link", "data-flush": "", href: page + "?plan=" + id }, tabs.names[id]);
    if (id === current) { chip.classList.add("selected"); chip.setAttribute("aria-current", "page"); }
    nav.insertBefore(chip, newForm);
  });
  var currentName = tabs.names[current] || "Plano 1";
  var renameInput = document.getElementById("plan-rename-name");
  if (renameInput) { renameInput.value = renameInput.defaultValue = currentName; }
  var question = document.querySelector("#plan-delete-dialog strong");
  if (question) { question.textContent = currentName; }
  if (tabs.extra.indexOf(current) >= 0) {
    // La ventana viene en la página, pero el botón «Borrar plano» solo si el plano no es el principal: se pone aquí
    nav.appendChild(element("button", { type: "button", "class": "secondary", "data-open": "plan-delete-dialog" },
                            "Borrar plano"));
  }

  // ── Plano nuevo, renombrar y borrar ──
  function whenSaved(action) {  // antes de salir de la página, que el editor guarde lo pendiente (tarda ~1 s)
    var status = document.getElementById("plan-status"), tries = 0;
    var done = JSON.parse(document.getElementById("plan-texts").textContent).saved;
    (function wait() {
      if (status.textContent === done || tries++ > 40) { action(); } else { setTimeout(wait, 100); }
    })();
  }
  var ACTIONS = [
    [/^plans\/parts\/\d+\/plans\/new\/$/, function () {
      var store = read(), mine = partOf(store, part), id = "n" + store.next++;  // único en toda la demo (Pegar lo usa)
      mine.names[id] = "Plano " + (chips.length + mine.extra.length + 1);
      mine.extra.push(id);
      if (write(store)) { window.location.assign(page + "?plan=" + id); }
    }],
    [/^plans\/\d+\/rename\/$/, function () {
      var store = read(), name = renameInput.value.trim().slice(0, 40);
      if (name) { partOf(store, part).names[current] = name; write(store); }
      window.location.reload();
    }],
    [/^plans\/\d+\/delete\/$/, function () {
      var store = read(), mine = partOf(store, part);
      mine.extra = mine.extra.filter(function (id) { return id !== current; });
      delete mine.names[current];
      delete store.plans[key];
      write(store);
      window.location.assign(page);
    }],
  ];
  window.DemoPlan = {
    submit: function (sent) {  // lo llama demo.js: true si este formulario es del plano
      var found = ACTIONS.find(function (entry) { return entry[0].test(sent.dataset.demoAction || ""); });
      if (found) { whenSaved(found[1]); }
      return !!found;
    },
  };
})();
