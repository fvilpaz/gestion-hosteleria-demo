// Eventos en la demo: el navegador los pinta desde datos con el mismo HTML que la app (events/templates/events/*).
// Los ejemplos vienen de static/demo-data.js con las fechas como «días desde hoy»; lo que cambie el visitante vive en
// assets/store.js (una copia completa de la lista, que caduca a las 24 h).
window.DemoEvents = (function () {
  "use strict";
  var D = window.DEMO_DATA;
  if (!D || !window.DemoStore) { return null; }
  var MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  var STATUS = { quote: "Presupuesto", confirmed: "Confirmado", cancelled: "Cancelado" };

  // ── Fechas (siempre «YYYY-MM-DD» en la hora de quien mira) ──
  function iso(date) {
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }
  function today() { return iso(new Date()); }
  function inDays(n) { var d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); }
  function shortDate(value) {  // como el filtro date:"d M Y" de Django en castellano: «03 Dic 2026»
    var p = value.split("-");
    return p[2] + " " + MONTHS[Number(p[1]) - 1] + " " + p[0];
  }
  function addDays(value, n) {
    var p = value.split("-");
    return iso(new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n));
  }
  // Quién no trabaja cada día ({fecha: {persona: «Libre»}}), contado desde el mismo día que las fechas de los eventos
  function daysOff() {
    var store = window.DemoStore.read();
    var base = Array.isArray(store.events) && store.base ? store.base : today(), map = {};
    D.days_off.forEach(function (o) {
      var day = addDays(base, o.day);
      (map[day] = map[day] || {})[o.employee] = o.status;
    });
    return map;
  }
  function dayMonth(value) {  // date:"j M": «3 Dic»
    var p = value.split("-");
    return Number(p[2]) + " " + MONTHS[Number(p[1]) - 1];
  }

  // ── Catálogos ──
  function byId(list) { var map = {}; list.forEach(function (item) { map[item.id] = item; }); return map; }
  var types = byId(D.event_types), partTypes = byId(D.part_types), spaces = byId(D.spaces);

  // ── Los eventos: los del visitante o, si no ha cambiado nada, los ejemplos con fechas de hoy ──
  function samples() {
    return D.events.map(function (event) {
      var copy = JSON.parse(JSON.stringify(event));
      copy.parts.forEach(function (part) {
        part.date = inDays(part.day);
        delete part.day;
        delete part.plans;  // el dibujo de cada plano lo lleva assets/plan.js
      });
      return copy;
    });
  }
  function all() {
    var saved = window.DemoStore.read().events;
    return Array.isArray(saved) ? saved : samples();
  }
  function active() { return all().filter(function (event) { return !event.deleted; }); }
  function find(id) { return active().find(function (event) { return String(event.id) === String(id); }) || null; }
  function isSample(event) { return D.events.some(function (sample) { return sample.id === event.id; }); }

  // ── Cambiar: el primer cambio guarda la lista entera (con las fechas de ese día) y desde ahí se trabaja sobre ella ──
  // `edit` recibe la lista y el almacén; devuelve el texto del fallo si no se puede (entonces no se guarda nada).
  function change(edit) {
    var store = window.DemoStore.read();
    var copying = !Array.isArray(store.events);
    var events = copying ? samples() : store.events;
    if (copying) { store.base = today(); }  // el día al que se fijaron las fechas (los días libres van con ellas)
    var error = edit(events, store);
    if (error) { return error; }
    store.events = events;
    return window.DemoStore.write(store) ? "" : "No se ha guardado: el navegador no deja guardar más datos.";
  }
  // Números nuevos que no chocan con los de los ejemplos (rangos, gente, bloques...: el plano los guarda como números)
  function newId(store) { return 100000 + store.next++; }
  function partById(events, id) {
    for (var i = 0; i < events.length; i++) {
      var part = events[i].parts.find(function (p) { return String(p.id) === String(id); });
      if (part && !events[i].deleted) { return part; }
    }
    return null;
  }

  // Los planos de ejemplo de un bloque (el dibujo con el que se generó la demo), por orden
  function samplePlans(partId) {
    for (var i = 0; i < D.events.length; i++) {
      var part = D.events[i].parts.find(function (p) { return String(p.id) === String(partId); });
      if (part) { return part.plans.slice().sort(function (a, b) { return a.position - b.position || a.id - b.id; }); }
    }
    return [];
  }

  // Lo que la app calcula para la lista (EventListView)
  function partsInOrder(event) {
    return event.parts.slice().sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : a.start < b.start ? -1 : a.start > b.start ? 1 : a.id - b.id;
    });
  }
  function unique(values) { return values.filter(function (v, i) { return values.indexOf(v) === i; }); }
  function summary(event) {
    var parts = partsInOrder(event);
    return {
      event: event,
      firstDate: parts.length ? parts[0].date : null,
      guests: parts.reduce(function (max, part) { return Math.max(max, part.guests); }, 0),
      spaces: unique(parts.map(function (part) { return spaces[part.space].name; })),
      concepts: unique(parts.map(function (part) { return partTypes[part.part_type].name; })),
    };
  }
  function listing(past) {
    var now = today(), rows = active().map(summary);
    if (past) {
      rows = rows.filter(function (r) { return r.firstDate && r.firstDate < now; });
      return rows.sort(function (a, b) { return a.firstDate < b.firstDate ? 1 : a.firstDate > b.firstDate ? -1 : 0; });
    }
    rows = rows.filter(function (r) { return !r.firstDate || r.firstDate >= now; });
    // Como PostgreSQL: los que no tienen escaleta, al final
    return rows.sort(function (a, b) {
      if (a.firstDate === b.firstDate) { return 0; }
      if (!a.firstDate) { return 1; }
      if (!b.firstDate) { return -1; }
      return a.firstDate < b.firstDate ? -1 : 1;
    });
  }

  // Qué plano de un bloque es el pedido (?plan=) y qué tiene: lo guardado o, si no, el de ejemplo. Lo usan el editor
  // (plan.js), el resumen y «Editar mesas» (tables.js). Sin planos todavía, «main» (en la app se crea al guardar).
  var WIDTH = 1200, HEIGHT = 750;  // los de un plano nuevo en la app (floorplans/models.py)
  function planState(partId, asked) {
    var store = window.DemoStore.read(), list = samplePlans(partId);
    var tabs = store.parts[partId] || { names: {}, extra: [] };
    var ids = (list.length ? list.map(function (p) { return String(p.id); }) : ["main"]).concat(tabs.extra);
    var current = ids.indexOf(asked) >= 0 ? asked : ids[0];
    var key = partId + ":" + current, saved = store.plans[key];
    var sample = function (id) { return list.find(function (p) { return String(p.id) === id; }); };
    var base = sample(current) || { width: WIDTH, height: HEIGHT, items: [], info: {} };
    var content = JSON.parse(JSON.stringify(saved || base));  // copia: quien la cambie no toca los ejemplos
    return {
      samples: list, tabs: tabs, ids: ids, current: current, key: key, base: base,
      exists: list.length > 0 || tabs.extra.length > 0 || !!store.plans[partId + ":main"],  // el `plan` de la app
      items: content.items, info: content.info,
      rawName: function (id) { var s = sample(id); return tabs.names[id] || (s && s.name) || ""; },
    };
  }

  // ── Pintar (sin innerHTML: el texto del visitante siempre como texto) ──
  function h(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (name) {
      if (attrs[name] !== null && attrs[name] !== undefined) { node.setAttribute(name, attrs[name]); }
    });
    (children || []).forEach(function (child) {
      if (child !== null && child !== undefined) { node.append(child); }
    });
    return node;
  }
  function icon(name) { return h("i", { "class": "ti ti-" + name, "aria-hidden": "true" }); }
  function truncate(text, size) {  // como truncatechars de Django
    return text.length > size ? text.slice(0, size - 1) + "…" : text;
  }
  function detailUrl(event) { return "event.html?id=" + event.id; }

  function listRow(row) {
    var event = row.event, type = types[event.event_type], name = event.client_name, url = detailUrl(event);
    var typeCell = [h("span", { "class": "type-badge", "data-tint": type.color }, [type.name])];
    if (event.status !== "confirmed") {
      typeCell.push(" ", h("span", { "class": "status-badge " + event.status }, [STATUS[event.status]]));
    }
    return h("tr", { "data-href": url, "class": event.status === "cancelled" ? "cancelled" : null }, [
      h("td", {}, [row.firstDate ? shortDate(row.firstDate) : h("span", { "class": "muted" }, ["sin escaleta"])]),
      h("td", {}, [h("a", { href: url }, [name])]),
      h("td", {}, typeCell),
      h("td", {}, [row.spaces.join(", ") || "—"]),
      h("td", {}, [row.concepts.join(", ") || "—"]),
      h("td", {}, [row.guests ? String(row.guests) : "—"]),
      h("td", { "class": "wrap notes" }, [truncate(event.notes, 60) || "—"]),
      h("td", { "class": "actions-cell" }, [
        h("a", { "class": "icon-button", href: url, title: "Ver ficha", "aria-label": "Ver ficha · " + name }, [icon("eye")]),
        h("a", { "class": "icon-button", href: "event-edit.html?id=" + event.id, title: "Editar", "aria-label": "Editar · " + name },
          [icon("pencil")]),
        h("form", { method: "post", "class": "inline-form", "data-demo-action": "events/" + event.id + "/trash/" }, [
          h("input", { type: "hidden", name: "csrfmiddlewaretoken", value: "" }),
          h("button", { type: "submit", "class": "icon-button danger-ghost", title: "A la papelera (se puede restaurar)",
                        "aria-label": "A la papelera · " + name }, [icon("trash")]),
        ]),
      ]),
    ]);
  }
  function renderList(past) {
    var body = document.querySelector(".events-page table.data-table tbody");
    if (!body) { return; }
    var rows = listing(past).map(listRow);
    if (!rows.length) { rows = [h("tr", {}, [h("td", { colspan: "8", "class": "empty" }, ["No hay eventos."])])]; }
    body.replaceChildren.apply(body, rows);
    if (window.App) { window.App.paint(body); }
  }

  var view = document.body.dataset.demoView;
  if (view === "events") { renderList(document.body.dataset.demoPast === "1"); }

  // ── Lo común de los formularios que funcionan (manage.js, parts.js, event.js) ──
  var FLASH = "ghd_flash";  // los «messages» de Django: en sessionStorage (de esta pestaña; no es «lo que crea» nadie)
  function flash(text, tag) {
    try { window.sessionStorage.setItem(FLASH, JSON.stringify({ text: text, tag: tag || "success" })); } catch (err) { /* sin aviso */ }
  }
  function message(text, tag) {  // como la lista de mensajes de core/_topbar.html (bajo el aviso de las 24 h)
    var old = document.querySelector("ul.messages");
    if (old) { old.remove(); }
    var anchor = document.querySelector(".demo-notice") || document.querySelector("header.topbar");
    if (anchor && text) {
      anchor.after(h("ul", { "class": "messages" }, [h("li", { "class": "message " + (tag || "success"), role: "status" }, [text])]));
    }
  }
  (function showFlash() {  // el que dejó la pantalla anterior, una sola vez
    var saved = null;
    try {
      saved = JSON.parse(window.sessionStorage.getItem(FLASH));
      window.sessionStorage.removeItem(FLASH);
    } catch (err) { /* nada que enseñar */ }
    if (saved && typeof saved.text === "string") {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () { message(saved.text, saved.tag); });
      } else { message(saved.text, saved.tag); }
    }
  })();
  function go(url, text) {  // como el redirect de la app; si hay un plano en la página, que termine de guardar
    if (text) { flash(text); }
    window.DemoActions.afterSave(function () { window.location.assign(url); });
    return "";
  }
  var PAGE = /^[\w-]+\.html(\?[\w=&%.-]*)?$/;
  function safeNext(value) { return PAGE.test(value || "") ? value : ""; }  // «next»: solo pantallas de la demo
  // Los fallos junto a cada campo, como core/_form_fields.html (y los de todo el formulario arriba, en <p class="error">)
  function showErrors(formEl, errors) {
    formEl.querySelectorAll(":scope > p.error").forEach(function (old) { old.remove(); });
    formEl.querySelectorAll(".field").forEach(function (field) {
      field.classList.remove("has-error");
      field.querySelectorAll("small.error").forEach(function (old) { old.remove(); });
      var input = field.querySelector("[name]"), name = input && input.name.replace(/^[a-z]+\d+-/, "");
      if (input && errors[name]) {
        field.classList.add("has-error");
        field.appendChild(h("small", { "class": "error" }, [errors[name]]));
      }
    });
    if (errors.__all__) {
      var first = formEl.querySelector(".field, fieldset");
      formEl.insertBefore(h("p", { "class": "error", role: "alert" }, [errors.__all__]), first);
    }
    var wrong = formEl.querySelector(".has-error [name]");
    if (wrong) { wrong.focus(); }
  }
  function lines(text) {  // como linebreaksbr
    var out = [];
    String(text).split(/\r\n|\r|\n/).forEach(function (line, i) { if (i) { out.push(h("br")); } out.push(line); });
    return out;
  }
  // Comprobaciones de los campos de Django, con sus mensajes en castellano
  var MSG = {
    required: "Este campo es obligatorio.", choice: "Escoja una opción válida. Esa opción no está entre las disponibles.",
    integer: "Introduzca un número entero.", date: "Introduzca una fecha válida.", time: "Introduzca una hora válida.",
    min: function (n) { return "Asegúrese de que este valor es mayor o igual a " + n + "."; },
    max: function (n) { return "Asegúrese de que este valor es menor o igual a " + n + "."; },
    length: function (n, has) { return "Asegúrese de que este valor tenga como máximo " + n + " caracteres (tiene " + has + ")."; },
  };
  function validDate(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!m) { return false; }
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
  }
  function validTime(value) {  // «HH:MM» (o con segundos); se guarda como «HH:MM»
    var m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value);
    return m && Number(m[1]) < 24 && Number(m[2]) < 60 && (!m[3] || Number(m[3]) < 60)
      ? (m[1].length === 1 ? "0" : "") + m[1] + ":" + m[2] : null;
  }
  function number(value, min, max) {  // {value} o {error}; "" es «vacío»
    if (value === "") { return { value: null }; }
    if (!/^[-+]?\d+$/.test(value)) { return { error: MSG.integer }; }
    var n = Number(value);
    if (n < min) { return { error: MSG.min(min) }; }
    if (max !== undefined && n > max) { return { error: MSG.max(max) }; }
    return { value: n };
  }

  return {
    all: all, active: active, find: find, isSample: isSample, listing: listing, today: today, inDays: inDays,
    partsInOrder: partsInOrder, summary: summary, unique: unique, samplePlans: samplePlans, planState: planState,
    change: change, newId: newId, partById: partById,
    h: h, icon: icon, shortDate: shortDate, dayMonth: dayMonth, detailUrl: detailUrl, STATUS: STATUS,
    types: types, partTypes: partTypes, spaces: spaces, employees: byId(D.employees), setupTypes: byId(D.setup_types),
    serviceTypes: byId(D.service_types), data: D,
    daysOff: daysOff, addDays: addDays, flash: flash, message: message, go: go, safeNext: safeNext, showErrors: showErrors, lines: lines,
    MSG: MSG, validDate: validDate, validTime: validTime, number: number,
  };
})();
