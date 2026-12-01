// «Resumen de mesas» (plan-summary.html?parte=&plan=&kinds=) y «Editar mesas» (plan-tables.html?parte=&plan=), con las
// reglas de la app (floorplans/views.py y forms.py). Se puede entrar a los dos; imprimir, con candado (demo.js).
(function () {
  "use strict";
  var E = window.DemoEvents, view = document.body.dataset.demoView;
  if (!E || (view !== "summary" && view !== "tables")) { return; }
  var h = E.h, icon = E.icon, MSG = E.MSG, main = document.querySelector("main");
  var params = new URLSearchParams(window.location.search);
  var TABLE_KINDS = ["round_table", "rect_table", "cocktail_table"];
  var TOTALS = ["guests", "meat", "fish", "vegetarian", "children", "coeliac", "allergic"];
  var GONE = "Ya no existe: recarga la página.";

  function notFound(text) {
    main.replaceChildren(h("h1", {}, [text]),
      h("p", {}, [h("a", { "class": "button secondary", href: "events.html" }, [icon("arrow-left"), " Volver"])]));
  }
  var partId = params.get("parte"), event = null, part = null;
  E.active().forEach(function (e) {
    var found = e.parts.find(function (p) { return String(p.id) === String(partId); });
    if (found) { event = e; part = found; }
  });
  if (!part) { notFound("Este bloque no existe o su evento está en la papelera."); return; }
  var state = E.planState(part.id, params.get("plan"));
  var planQuery = "?parte=" + part.id + (state.exists ? "&plan=" + state.current : "");

  var stations = part.stations.slice().sort(function (a, b) { return a.position - b.position || a.id - b.id; });
  var stationById = {};
  stations.forEach(function (s) { stationById[s.id] = s; });

  // Como el natural() de la app: «Mesa 7» antes que «Mesa 10»
  function pieces(name) {
    return String(name).split(/(\d+)/).map(function (p) { return /^\d+$/.test(p) ? Number(p) : p.toLowerCase(); });
  }
  function compareNames(a, b) {
    var x = pieces(a), y = pieces(b);
    for (var i = 0; i < Math.min(x.length, y.length); i++) {
      if (x[i] !== y[i]) { return x[i] < y[i] ? -1 : 1; }
    }
    return x.length - y.length;
  }
  var EMPTY = { guests: 0, meat: 0, fish: 0, vegetarian: 0, children: 0, coeliac: 0, allergic: 0, notes: "", station: null };
  // Las mesas del plano con sus datos, por rango (sin rango, al final) y nombre. `index`: su orden en el dibujo
  var allTables = state.items.filter(function (item) { return TABLE_KINDS.indexOf(item.kind) >= 0; })
    .map(function (item, index) {
      var info = Object.assign({}, EMPTY, state.info[item.uid] || {});
      return { item: item, index: index, info: info, station: info.station ? stationById[info.station] || null : null };
    });
  function inOrder(list) {
    return list.slice().sort(function (a, b) {
      if (!a.station !== !b.station) { return a.station ? -1 : 1; }
      if (a.station && a.station !== b.station) {
        return a.station.position - b.station.position || a.station.id - b.station.id;
      }
      return compareNames(a.item.name, b.item.name) || a.index - b.index;
    });
  }

  var typeName = E.partTypes[part.part_type].name;
  var sub = main.querySelector(".page-sub");
  main.querySelector(".page-head .actions a").setAttribute("href", "plan.html" + planQuery);

  // ── Resumen ──
  function renderSummary() {
    var valid = ["round_table", "rect_table", "cocktail_table"];
    var kinds = params.getAll("kinds").filter(function (k) { return valid.indexOf(k) >= 0; });
    if (!kinds.length) { kinds = ["round_table", "rect_table"]; }  // por defecto, sin las de cóctel
    var planName = state.exists ? state.rawName(state.current) : "";
    document.title = "Resumen de mesas · " + event.client_name;
    sub.textContent = [event.client_name, typeName, E.spaces[part.space].name, E.dayMonth(part.date) + " " + part.date.slice(0, 4),
                       part.guests + " personas"].concat(planName ? [planName] : []).join(" · ");

    var form = main.querySelector("form.show-filter");
    form.dataset.demoAction = "plans/summary/filter";
    var hidden = form.querySelector("input[type=hidden]");
    if (state.exists) { hidden.setAttribute("value", state.current); } else if (hidden) { hidden.remove(); }
    form.querySelectorAll("input[type=checkbox]").forEach(function (box) {
      var on = kinds.indexOf(box.value) >= 0;
      if (on) { box.setAttribute("checked", ""); } else { box.removeAttribute("checked"); }
      box.checked = on;
    });
    window.DemoActions.add(/^plans\/summary\/filter$/, function (data) {  // «Mostrar»: se aplica al marcar
      var chosen = data.getAll("kinds").map(function (k) { return "&kinds=" + k; }).join("");
      window.location.assign("plan-summary.html" + planQuery + chosen);
    });

    while (form.nextSibling) { form.nextSibling.remove(); }
    if (stations.length) {
      main.appendChild(h("div", { "class": "beo-list" }, stations.map(function (station) {
        var members = part.staff.filter(function (m) { return m.station === station.id; })
          .sort(function (a, b) { return a.id - b.id; });
        return h("div", { "class": "alert-card" }, [h("strong", {}, [station.name]), h("ul", {}, members.length
          ? members.map(function (m) {
              var li = [m.employee ? E.employees[m.employee].name : m.external_name];
              if (m.role) { li.push(" ", h("small", { "class": "muted" }, ["· " + m.role])); }
              return h("li", {}, li);
            })
          : [h("li", { "class": "muted" }, ["Sin camareros asignados"])])]);
      })));
    }
    var tables = inOrder(allTables.filter(function (t) { return kinds.indexOf(t.item.kind) >= 0; }));
    if (!tables.length) {
      main.appendChild(h("p", { "class": "empty" }, ["No hay mesas con estos tipos en el plano."]));
      return;
    }
    var totals = {};
    TOTALS.forEach(function (name) { totals[name] = tables.reduce(function (sum, t) { return sum + t.info[name]; }, 0); });
    var cell = function (value) { return h("td", {}, [value ? String(value) : "—"]); };
    var counted = function (n, one, many) { return n + " " + (n === 1 ? one : many); };
    function notes(info) {
      var out = [];
      if (info.coeliac) { out.push(counted(info.coeliac, "celíaco", "celíacos")); }
      if (info.allergic) { out.push(counted(info.allergic, "alérgico", "alérgicos")); }
      if (info.notes) { out.push(info.notes); }
      return out.join(" · ") || "—";
    }
    var footNotes = [];
    if (totals.coeliac) { footNotes.push(counted(totals.coeliac, "celíaco", "celíacos")); }  // como la app: «1 celíaco»
    if (totals.allergic) { footNotes.push(counted(totals.allergic, "alérgico", "alérgicos")); }
    main.appendChild(h("div", { "class": "table-wrap" }, [h("table", { "class": "data-table" }, [
      h("thead", {}, [h("tr", {}, ["Rango", "Mesa", "Pax", "Carne", "Pescado", "Veg.", "Infantil", "Notas / restricciones"]
        .map(function (label) { return h("th", { scope: "col" }, [label]); }))]),
      h("tbody", {}, tables.map(function (t) {
        return h("tr", {}, [h("td", {}, [t.station ? t.station.name : "—"]), h("td", {}, [t.item.name || "—"])]
          .concat(["guests", "meat", "fish", "vegetarian", "children"].map(function (n) { return cell(t.info[n]); }))
          .concat([h("td", {}, [notes(t.info)])]));
      })),
      h("tfoot", {}, [h("tr", {}, [h("th", { scope: "row", colspan: "2" }, ["Total"])]
        .concat(["guests", "meat", "fish", "vegetarian", "children"].map(function (n) { return h("td", {}, [String(totals[n])]); }))
        .concat([h("td", {}, [footNotes.join(" · ")])]))]),
    ])]));
  }

  // ── Editar mesas ──
  var COLUMNS = ["name", "station"].concat(TOTALS).concat(["notes"]);  // el orden de la fila de la app
  var NUMBER_ATTRS = { min: "0", max: "999", inputmode: "numeric", placeholder: "0" };
  var LABELS = { name: 60, notes: 300 };
  function field(table, column) {
    var prefix = "form-" + table.index + "-" + column, value = column === "name" ? table.item.name : table.info[column];
    if (column === "station") {
      return h("select", { name: prefix, id: "id_" + prefix }, [h("option", { value: "", selected: table.station ? null : "" },
        ["— Sin rango —"])].concat(stations.map(function (s) {
          return h("option", { value: String(s.id), selected: table.station === s ? "" : null }, [s.name]);
        })));
    }
    if (column in LABELS) {
      return h("input", { type: "text", name: prefix, value: value ? String(value) : null, maxlength: String(LABELS[column]),
                          id: "id_" + prefix });
    }
    return h("input", Object.assign({ type: "number", name: prefix, value: String(value), id: "id_" + prefix }, NUMBER_ATTRS));
  }
  function renderTables() {
    document.title = "Editar todas las mesas · " + event.client_name;
    var day = part.date.split("-")[2] + " " + E.shortDate(part.date).slice(3);  // date:"d M Y"
    sub.textContent = [event.client_name, typeName, day].join(" · ");
    var head = main.querySelector(".page-head");
    while (head.nextElementSibling) { head.nextElementSibling.remove(); }
    if (!allTables.length) {
      main.appendChild(h("p", { "class": "empty" }, ["Este plano todavía no tiene mesas."]));
      return;
    }
    var counts = { TOTAL_FORMS: allTables.length, INITIAL_FORMS: allTables.length, MIN_NUM_FORMS: 0, MAX_NUM_FORMS: 1000 };
    var management = Object.keys(counts).map(function (name) {
      return h("input", { type: "hidden", name: "form-" + name, value: String(counts[name]), id: "id_form-" + name });
    });
    var rows = inOrder(allTables).map(function (table) {
      var tr = h("tr", {}, COLUMNS.map(function (column) { return h("td", {}, [field(table, column)]); }));
      tr.appendChild(h("input", { type: "hidden", name: "form-" + table.index + "-id", value: table.item.uid,
                                  id: "id_form-" + table.index + "-id" }));
      return tr;
    });
    main.appendChild(h("form", { method: "post", "class": "form", "data-demo-action": "plans/parts/" + part.id + "/tables/" },
      [h("input", { type: "hidden", name: "csrfmiddlewaretoken", value: "" })].concat(management).concat([
        h("div", { "class": "table-wrap" }, [h("table", { "class": "data-table" }, [
          h("thead", {}, [h("tr", {}, ["Mesa", "Rango", "Pax", "Carne", "Pescado", "Veg.", "Infantil", "Celíacos",
                                       "Alérgicos", "Notas"].map(function (label) { return h("th", { scope: "col" }, [label]); }))]),
          h("tbody", {}, rows)])]),
        h("div", { "class": "form-actions" }, [h("button", { type: "submit" }, ["Guardar todas"])]),
      ])));
  }

  // Comprobar una fila como el formulario de la app; devuelve {values} o {errors: {columna: texto}}
  function cleanRow(data, table) {
    var prefix = "form-" + table.index + "-", values = {}, errors = {};
    ["name", "notes"].forEach(function (column) {
      var text = String(data.get(prefix + column) || "").trim();
      if (text.length > LABELS[column]) { errors[column] = MSG.length(LABELS[column], text.length); }
      values[column] = text;
    });
    var station = String(data.get(prefix + "station") || "");
    if (station && !stationById[station]) { errors.station = MSG.choice; }
    values.station = station ? Number(station) : null;
    TOTALS.forEach(function (column) {
      var result = E.number(String(data.get(prefix + column) || "").trim(), 0, 999);
      if (result.error) { errors[column] = result.error; }
      values[column] = result.value || 0;  // casilla vacía = 0
    });
    return Object.keys(errors).length ? { errors: errors } : { values: values };
  }
  function showRowErrors(formEl, failed) {
    formEl.querySelectorAll("small.error").forEach(function (node) { node.remove(); });
    formEl.querySelectorAll("tbody tr").forEach(function (tr) { tr.classList.remove("has-error"); });
    failed.forEach(function (entry) {
      Object.keys(entry.errors).forEach(function (column) {
        var input = formEl.querySelector("[name='form-" + entry.table.index + "-" + column + "']");
        input.closest("tr").classList.add("has-error");
        input.parentNode.appendChild(h("small", { "class": "error" }, [entry.errors[column]]));
      });
    });
    formEl.querySelector("tr.has-error input, tr.has-error select").focus();
    return "";
  }
  function registerSave() {
    window.DemoActions.add(/^plans\/parts\/(\d+)\/tables\/$/, function (data, m, formEl) {
      var cleaned = allTables.map(function (table) { return Object.assign({ table: table }, cleanRow(data, table)); });
      var failed = cleaned.filter(function (entry) { return entry.errors; });
      if (failed.length) { return showRowErrors(formEl, failed); }  // como la app: con un fallo no se guarda nada
      var store = window.DemoStore.read(), now = E.planState(part.id, state.current);
      if (now.current !== state.current) { return GONE; }
      cleaned.forEach(function (entry) {
        var item = now.items.find(function (i) { return i.uid === entry.table.item.uid; });
        if (!item) { return; }  // borrada mientras tanto en otra pestaña
        item.name = entry.values.name;
        var info = Object.assign({}, entry.values);
        delete info.name;
        now.info[item.uid] = info;
      });
      store.plans[now.key] = { items: now.items, info: now.info };
      if (!window.DemoStore.write(store)) { return "No se ha guardado: el navegador no deja guardar más datos."; }
      return E.go("plan.html" + planQuery, "Mesas guardadas.");
    });
  }

  if (view === "summary") { renderSummary(); } else { renderTables(); registerSave(); }
})();
