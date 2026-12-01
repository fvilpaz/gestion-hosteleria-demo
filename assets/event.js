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
  var next = E.safeNext(params.get("next"));  // solo pantallas de la demo
  var main = document.querySelector("main");
  var returnUrl = "";  // a dónde vuelven los formularios de la ficha (el «next» de la app); lo fija renderEvent

  // ── Piezas ──
  function url(page, keys) {  // en el mismo orden que tools/capture.py
    return page + "?" + keys.filter(function (k) { return k[1]; }).map(function (k) {
      return k[0] + "=" + encodeURIComponent(k[1]);
    }).join("&");
  }
  function hidden(name, value) { return h("input", { type: "hidden", name: name, value: value || "" }); }
  function postForm(attrs, children, noNext) {  // como los de la app: con sus campos ocultos
    attrs.method = "post";
    return h("form", attrs, [hidden("csrfmiddlewaretoken"), noNext ? null : hidden("next", returnUrl)].concat(children));
  }
  var lines = E.lines;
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
    // Como el return_url de la app: la ficha con ese bloque (y sin plano: vuelve al principal)
    returnUrl = part ? url("event.html", [["id", event.id], ["parte", part.id], ["next", next]]) : "";
    var site = document.title.split(" · ").pop();
    document.title = type.name + " · " + event.client_name + " · " + site;

    var title = [event.client_name];
    if (event.status !== "confirmed") {
      title.push(" ", h("span", { "class": "status-badge " + event.status }, [E.STATUS[event.status]]));
    }
    var partsLink = { "class": "button secondary", href: "event-parts.html?id=" + event.id };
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

  // Los formularios de rangos y gente los contesta assets/parts.js (los mismos que en «Escaleta y montaje»)
  if (view === "event") { renderEvent(); } else { renderPlan(); }
})();
