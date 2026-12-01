// La ficha de un evento (event.html?id=…&parte=…) y el plano de un bloque (plan.html?parte=…): UNA página cada una
// (tools/capture.py la saca de la app con un bloque cualquiera) que el navegador rellena desde los datos con el mismo
// HTML que la app (events/templates/events/detail.html y floorplans/templates/floorplans/editor.html).
// Va antes que assets/plan.js y editor.js: les deja puesto el bloque elegido (en data-save-url de #plan-editor).
(function () {
  "use strict";
  var E = window.DemoEvents, view = document.body.dataset.demoView;
  if (!E || (view !== "event" && view !== "plan")) { return; }
  var h = E.h, icon = E.icon;
  var params = new URLSearchParams(window.location.search);
  var next = /^[\w-]+\.html(\?[\w=&%.-]*)?$/.test(params.get("next") || "") ? params.get("next") : "";  // solo de aquí
  var main = document.querySelector("main");
  var ADD_ERROR = "No se ha añadido: revisa los datos marcados.";
  var EDIT_ERROR = "No se ha guardado: el nombre no puede quedar vacío.";
  var GONE = "Ya no existe: recarga la página.";

  // ── Piezas ──
  function url(page, keys) {  // en el mismo orden que tools/capture.py
    return page + "?" + keys.filter(function (k) { return k[1]; }).map(function (k) {
      return k[0] + "=" + encodeURIComponent(k[1]);
    }).join("&");
  }
  function hidden(name) { return h("input", { type: "hidden", name: name, value: "" }); }
  function postForm(attrs, children, noNext) {  // como los de la app: con sus campos ocultos (aquí vacíos)
    attrs.method = "post";
    return h("form", attrs, [hidden("csrfmiddlewaretoken"), noNext ? null : hidden("next")].concat(children));
  }
  function lines(text) {  // como linebreaksbr
    var out = [];
    text.split(/\r\n|\r|\n/).forEach(function (line, i) { if (i) { out.push(h("br")); } out.push(line); });
    return out;
  }
  function slugify(text) {  // como slugify de Django
    return text.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^\w\s-]/g, "")
      .replace(/[-\s]+/g, "-").replace(/^[-_]+|[-_]+$/g, "");
  }
  function memberName(member) { return member.employee ? E.employees[member.employee].name : member.external_name; }
  function partOwner(partId) {  // el evento (no borrado) de un bloque, con el bloque
    var events = E.active();
    for (var i = 0; i < events.length; i++) {
      var part = events[i].parts.find(function (p) { return String(p.id) === String(partId); });
      if (part) { return { event: events[i], part: part }; }
    }
    return null;
  }
  function notFound(text) {  // en la app, «no encontrado»; aquí se dice y se ofrece volver
    main.replaceChildren(h("div", { "class": "section-header" }, [
      h("span", { "class": "section-header-title" }, [text]),
      h("div", { "class": "actions no-print" }, [
        h("a", { "class": "button secondary", href: next || "events.html" }, [icon("arrow-left"), " Volver"])]),
    ]));
  }

  // ── El plano del bloque: lo que plan.js y editor.js necesitan saber de él ──
  function preparePlan(event, part) {
    var root = document.getElementById("plan-editor");
    if (!root) { return; }
    root.dataset.saveUrl = "demo-api/plans/parts/" + part.id + "/save/";  // plan.js saca de aquí el bloque
    root.dataset.fileName = "plano-" + slugify(event.client_name) + "-" + slugify(E.partTypes[part.part_type].name);
    var select = document.getElementById("table-station");  // «Rango» en los datos de la mesa: los de este bloque
    if (select) {
      select.replaceChildren.apply(select, [h("option", { value: "", selected: "" }, ["— Sin rango —"])].concat(
        stationsOf(part).map(function (s) { return h("option", { value: String(s.id) }, [s.name]); })));
    }
  }
  function stationsOf(part) {
    return part.stations.slice().sort(function (a, b) { return a.position - b.position || a.id - b.id; });
  }

  // ── La ficha (events/detail.html) ──
  function memberItem(m) {
    var name = memberName(m), fields = [];
    if (!m.employee) {
      fields.push(h("input", { name: "edit" + m.id + "-external_name", maxlength: "100", value: m.external_name,
                               "aria-label": "Nombre", required: "" }));
    }
    fields.push(
      h("input", { name: "edit" + m.id + "-role", maxlength: "60", value: m.role, placeholder: "Función (opcional)",
                   "aria-label": "Función" }),
      h("button", { type: "button", "class": "secondary", "data-toggle": "edit-member-" + m.id, "aria-label": "Cancelar" },
        [icon("x")]),
      h("button", { type: "submit", "aria-label": "Guardar" }, [icon("check")]));
    return h("li", { id: "member-" + m.id }, [
      icon("user"), " " + name + " ", m.role ? h("span", { "class": "muted" }, [m.role]) : null,
      h("span", { "class": "member-actions no-print" }, [
        h("button", { type: "button", "class": "ghost-icon", "data-toggle": "edit-member-" + m.id, "aria-label": "Editar · " + name },
          [icon("pencil")]),
        postForm({ "class": "inline-form", "data-demo-action": "events/staff/" + m.id + "/delete/" }, [
          h("button", { type: "submit", "class": "ghost-icon note-del", "aria-label": "Quitar · " + name }, [icon("x")])]),
      ]),
      postForm({ id: "edit-member-" + m.id, "class": "member-form member-edit no-print", hidden: "",
                 "data-demo-action": "events/staff/" + m.id + "/edit/" }, fields),
    ]);
  }
  function stationCard(part, station) {
    var members = part.staff.filter(function (m) { return m.station === station.id; })
      .sort(function (a, b) { return a.id - b.id; });
    var pk = part.id;
    return h("div", { "class": "panel-card station-card" }, [
      h("div", { "class": "station-head" }, [h("strong", {}, [station.name]),
        postForm({ "class": "inline-form no-print", "data-demo-action": "events/stations/" + station.id + "/delete/" }, [
          h("button", { type: "submit", "class": "ghost-icon note-del", "aria-label": "Quitar rango · " + station.name },
            [icon("x")])])]),
      h("ul", { "class": "member-list" }, members.map(memberItem)),
      postForm({ "class": "member-form no-print", "data-demo-action": "events/parts/" + pk + "/staff/new/" }, [
        h("input", { type: "hidden", name: "staff" + pk + "-station", value: String(station.id) }),
        h("input", { name: "staff" + pk + "-external_name", maxlength: "100", placeholder: "Nombre", "aria-label": "Nombre",
                     required: "" }),
        h("input", { name: "staff" + pk + "-role", maxlength: "60", placeholder: "Función (opcional)", "aria-label": "Función" }),
        h("button", { type: "submit", "aria-label": "Añadir a " + station.name }, [icon("plus")]),
      ]),
    ]);
  }
  function stationsSection(part) {
    var pk = part.id, stations = stationsOf(part);
    return [
      h("div", { "class": "section-header section-gap" }, [h("span", { "class": "section-header-title" }, ["Rangos"]),
        h("button", { type: "button", "class": "secondary no-print", "data-toggle": "new-station-form" },
          [icon("plus"), " Añadir rango"])]),
      postForm({ id: "new-station-form", "class": "inline-create no-print", hidden: "",
                 "data-demo-action": "events/parts/" + pk + "/stations/new/" }, [
        h("input", { type: "hidden", name: "station" + pk + "-position", value: String(stations.length) }),
        h("div", { "class": "inline-create-field" }, [
          h("label", { "for": "new-station" }, ["Nombre del rango"]),
          h("input", { id: "new-station", name: "station" + pk + "-name", maxlength: "60", required: "",
                       placeholder: "Ej: Rango A, Salón principal…" })]),
        h("button", { type: "submit" }, [icon("device-floppy"), " Guardar"]),
        h("button", { type: "button", "class": "secondary", "data-toggle": "new-station-form" }, ["Cancelar"]),
      ]),
      h("div", { "class": "station-grid" }, stations.length
        ? stations.map(function (s) { return stationCard(part, s); })
        : [h("p", { "class": "muted" }, ["Sin rangos todavía."])]),
    ];
  }

  function renderEvent() {
    var event = E.find(params.get("id"));
    if (!event) { notFound("Este evento no existe o está en la papelera."); return null; }
    var parts = E.partsInOrder(event), info = E.summary(event), type = E.types[event.event_type];
    var part = parts.find(function (p) { return String(p.id) === params.get("parte"); }) || parts[0] || null;
    var site = document.title.split(" · ").pop();
    document.title = type.name + " · " + event.client_name + " · " + site;

    var title = [event.client_name];
    if (event.status !== "confirmed") {
      title.push(" ", h("span", { "class": "status-badge " + event.status }, [E.STATUS[event.status]]));
    }
    // «Escaleta y montaje»: la de los ejemplos ya está; la de un evento nuevo llega en el paso 5d
    var partsLink = E.isSample(event) ? { href: "events-" + event.id + "-parts.html" } : { href: "#", "data-locked": "" };
    partsLink["class"] = "button secondary";
    main.querySelector(":scope > .section-header").replaceWith(h("div", { "class": "section-header" }, [
      h("span", { "class": "section-header-title" }, title),
      h("div", { "class": "actions no-print" }, [
        h("a", { "class": "button secondary", href: "event-edit.html?id=" + event.id }, [icon("pencil"), " Editar"]),
        h("a", partsLink, [icon("list-details"), " Escaleta y montaje"]),
        postForm({ "class": "inline-form", "data-demo-action": "events/" + event.id + "/trash/" }, [
          h("button", { type: "submit", "class": "secondary danger-text" }, [icon("trash"), " Eliminar"])], true),
        h("a", { "class": "button secondary", href: next || "events.html" }, [icon("arrow-left"), " Volver"]),
      ]),
    ]));

    var rows = [["Fecha", info.firstDate ? E.shortDate(info.firstDate) : "—"], ["Tipo", type.name],
                ["Concepto", info.concepts.join(", ") || "—"], ["Personas", info.guests ? String(info.guests) : "—"],
                ["Espacios", info.spaces.join(", ") || "—"]];
    var data = rows.map(function (r) { return h("div", {}, [h("dt", {}, [r[0]]), h("dd", {}, [r[1]])]); });
    if (event.notes) { data.push(h("div", {}, [h("dt", {}, ["Notas"]), h("dd", {}, lines(event.notes))])); }
    var dl = main.querySelector(".event-grid dl.data-rows");
    dl.replaceChildren.apply(dl, data);
    var upload = main.querySelector(".upload-menu form");  // con candado; la dirección, la de este evento
    if (upload) { upload.dataset.demoAction = "events/" + event.id + "/documents/new/"; }

    // Lo de debajo de los datos se rehace entero; el plano (si lo hay) se queda y se le dice qué bloque es
    main.querySelectorAll(":scope > nav.zone-chips, :scope > .section-header.section-gap, :scope > #new-station-form, " +
                          ":scope > .station-grid, :scope > p.empty").forEach(function (node) { node.remove(); });
    var editor = document.getElementById("plan-editor");
    var editorBox = editor && editor.closest("main > .section-gap");
    var below = [];
    if (parts.length > 1) {
      below.push(h("nav", { "class": "zone-chips no-print", "aria-label": "Escaleta del evento" }, parts.map(function (p) {
        var chosen = p === part;
        return h("a", { "class": "chip-link" + (chosen ? " selected" : ""), "aria-current": chosen ? "page" : null,
                        href: url("event.html", [["id", event.id], ["parte", p.id], ["next", next]]) },
                 [E.partTypes[p.part_type].name + " · " + E.dayMonth(p.date) + " " + p.start]);
      })));
    }
    if (part) {
      below = below.concat(stationsSection(part));
    } else {
      if (editorBox) { editorBox.remove(); editorBox = null; }
      below.push(h("p", { "class": "empty section-gap" },
                   ["La escaleta de este evento está vacía. Añade el primer bloque en «Escaleta y montaje»."]));
    }
    below.forEach(function (node) {
      if (editorBox) { main.insertBefore(node, editorBox); } else { main.appendChild(node); }
    });
    if (part) { preparePlan(event, part); }
    return part && { event: event, part: part };
  }

  // ── La página del plano (floorplans/editor.html) ──
  function renderPlan() {
    var found = partOwner(params.get("parte"));
    if (!found) { notFound("Este bloque no existe o su evento está en la papelera."); return null; }
    var event = found.event, part = found.part;
    document.title = "Plano · " + event.client_name;
    main.querySelector(".plan-head h1").replaceChildren("Plano ", h("span", { "class": "muted" }, [
      "· " + event.client_name + " · " + E.partTypes[part.part_type].name + " · " + E.spaces[part.space].name + " · " +
      E.dayMonth(part.date)]));
    main.querySelector(".plan-head .actions a").setAttribute("href",
      next || url("event.html", [["id", event.id], ["parte", part.id]]));
    preparePlan(event, part);
    return found;
  }

  var shown = view === "event" ? renderEvent() : renderPlan();
  if (!shown || view !== "event") { return; }

  // ── Rangos y gente de la ficha: lo que en la app contesta el servidor ──
  var here = url("event.html", [["id", shown.event.id], ["parte", shown.part.id], ["next", next]]);
  function done(error) {  // como la app: guardado, vuelve a la ficha (con el plano principal, como su return_url)
    if (error) { return error; }
    window.DemoActions.afterSave(function () { window.location.assign(here); });
    return "";
  }
  function text(form, name) { return String(form.get(name) || "").trim(); }  // Django quita los espacios
  function findMember(events, id) {
    for (var i = 0; i < events.length; i++) {
      if (events[i].deleted) { continue; }
      for (var j = 0; j < events[i].parts.length; j++) {
        var part = events[i].parts[j];
        var member = part.staff.find(function (m) { return String(m.id) === id; });
        if (member) { return { part: part, member: member }; }
      }
    }
    return null;
  }
  // Un rango que se quita deja sus mesas «sin rango», también en los planos (en la app, SET_NULL)
  function clearStation(store, partId, stationId) {
    E.samplePlans(partId).forEach(function (plan) {
      var key = partId + ":" + plan.id;
      var uses = Object.keys(plan.info).some(function (uid) { return plan.info[uid].station === stationId; });
      if (!store.plans[key] && uses) { store.plans[key] = JSON.parse(JSON.stringify({ items: plan.items, info: plan.info })); }
    });
    Object.keys(store.plans).forEach(function (key) {
      if (key.split(":")[0] !== String(partId)) { return; }
      var info = store.plans[key].info;
      Object.keys(info).forEach(function (uid) { if (info[uid].station === stationId) { info[uid].station = null; } });
    });
  }

  var add = window.DemoActions.add;
  add(/^events\/parts\/(\d+)\/stations\/new\/$/, function (form, m) {
    var name = text(form, "station" + m[1] + "-name"), position = Number(text(form, "station" + m[1] + "-position"));
    if (!name || name.length > 60 || !Number.isInteger(position) || position < 0 || position > 32767) { return ADD_ERROR; }
    return done(E.change(function (events, store) {
      var part = E.partById(events, m[1]);
      if (!part) { return GONE; }
      part.stations.push({ id: E.newId(store), name: name, position: position });
    }));
  });
  add(/^events\/stations\/(\d+)\/delete\/$/, function (form, m) {
    var id = Number(m[1]);
    return done(E.change(function (events, store) {
      var part = null;
      events.forEach(function (event) {
        event.parts.forEach(function (p) { if (!event.deleted && p.stations.some(function (s) { return s.id === id; })) { part = p; } });
      });
      if (!part) { return GONE; }
      part.stations = part.stations.filter(function (s) { return s.id !== id; });
      part.staff.forEach(function (member) { if (member.station === id) { member.station = null; } });
      clearStation(store, part.id, id);
    }));
  });
  add(/^events\/parts\/(\d+)\/staff\/new\/$/, function (form, m) {
    var prefix = "staff" + m[1] + "-", name = text(form, prefix + "external_name"), role = text(form, prefix + "role");
    var station = text(form, prefix + "station");
    if (!name || name.length > 100 || role.length > 60) { return ADD_ERROR; }
    return done(E.change(function (events, store) {
      var part = E.partById(events, m[1]);
      if (!part) { return GONE; }
      var chosen = station ? part.stations.find(function (s) { return String(s.id) === station; }) : null;
      if (station && !chosen) { return ADD_ERROR; }  // un rango de otro bloque: la app tampoco lo acepta
      part.staff.push({ id: E.newId(store), employee: null, external_name: name, role: role, station: chosen ? chosen.id : null });
    }));
  });
  add(/^events\/staff\/(\d+)\/edit\/$/, function (form, m) {
    var prefix = "edit" + m[1] + "-";
    return done(E.change(function (events) {
      var found = findMember(events, m[1]);
      if (!found) { return GONE; }
      var role = text(form, prefix + "role");
      if (!found.member.employee) {  // el nombre solo se cambia a un extra de fuera
        var name = text(form, prefix + "external_name");
        if (!name || name.length > 100) { return EDIT_ERROR; }
        found.member.external_name = name;
      }
      if (role.length > 60) { return EDIT_ERROR; }
      found.member.role = role;
    }));
  });
  add(/^events\/staff\/(\d+)\/delete\/$/, function (form, m) {
    return done(E.change(function (events) {
      var found = findMember(events, m[1]);
      if (!found) { return GONE; }
      found.part.staff = found.part.staff.filter(function (member) { return member !== found.member; });
    }));
  });
})();
