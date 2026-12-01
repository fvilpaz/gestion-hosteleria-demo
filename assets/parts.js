// «Escaleta y montaje» (event-parts.html?id=), añadir y cambiar un bloque (part-new.html?id=, part-edit.html?parte=) y
// lo que contestan sus formularios, con las reglas de la app (events/views.py, forms.py, logic.py y cards.py). También
// contesta los de rangos y gente de la ficha (assets/event.js los pinta). La tarjeta de montaje es la de
// events/_part_card.html; el panel la usa igual (window.DemoCards).
(function () {
  "use strict";
  var E = window.DemoEvents;
  if (!E) { return; }
  var h = E.h, icon = E.icon, D = E.data, MSG = E.MSG, view = document.body.dataset.demoView;
  var main = document.querySelector("main"), params = new URLSearchParams(window.location.search);
  var ADD_ERROR = "No se ha añadido: revisa los datos marcados.";
  var EDIT_ERROR = "No se ha guardado: el nombre no puede quedar vacío.";
  var PART_ERROR = "El bloque no se ha guardado: revisa los datos marcados.";
  var EITHER = "Elige una persona del personal O escribe el nombre de un extra (una de las dos).";
  var GONE = "Ya no existe: recarga la página.";

  // ── Piezas ──
  function post(action, attrs, children) {  // un formulario de la app: con su campo oculto de seguridad (vacío)
    attrs.method = "post";
    attrs["data-demo-action"] = action;
    return h("form", attrs, [h("input", { type: "hidden", name: "csrfmiddlewaretoken", value: "" })].concat(children));
  }
  function memberName(m) { return m.employee ? E.employees[m.employee].name : m.external_name; }
  function partTypeName(part) { return E.partTypes[part.part_type].name; }
  function owner(events, partId) {  // el evento (no borrado) de un bloque, con el bloque
    for (var i = 0; i < events.length; i++) {
      if (events[i].deleted) { continue; }
      var part = events[i].parts.find(function (p) { return String(p.id) === String(partId); });
      if (part) { return { event: events[i], part: part }; }
    }
    return null;
  }
  function byPosition(list) { return list.slice().sort(function (a, b) { return a.position - b.position || a.id - b.id; }); }
  function servicesOf(part) {  // por hora (sin hora, al final, como PostgreSQL) y por orden de alta
    return part.services.slice().sort(function (a, b) {
      if (a.time !== b.time) { return !a.time ? 1 : !b.time ? -1 : a.time < b.time ? -1 : 1; }
      return a.id - b.id;
    });
  }
  function notFound(text) {
    main.replaceChildren(h("h1", {}, [text]),
      h("p", {}, [h("a", { "class": "button secondary", href: "events.html" }, [icon("arrow-left"), " Volver"])]));
  }

  // ── Avisos de la tarjeta (events/logic.py y cards.py) ──
  function minutes(date, time) {
    var d = date.split("-"), t = time.split(":");
    return Date.UTC(Number(d[0]), Number(d[1]) - 1, Number(d[2]), Number(t[0]), Number(t[1])) / 60000;
  }
  function interval(part) {  // si el fin es anterior al inicio, termina al día siguiente
    var start = minutes(part.date, part.start), end = minutes(part.date, part.end);
    return [start, end <= start ? end + 1440 : end];
  }
  function clashes(event, part) {  // otros bloques en el mismo espacio y a la vez (ni cancelados ni en la papelera)
    if (event.status === "cancelled") { return []; }
    var mine = interval(part), day = minutes(part.date, "00:00"), found = [];
    E.active().forEach(function (other) {
      if (other.status === "cancelled") { return; }
      other.parts.forEach(function (p) {
        if (p.id === part.id || p.space !== part.space || Math.abs(minutes(p.date, "00:00") - day) > 1440) { return; }
        var them = interval(p);
        if (them[0] < mine[1] && mine[0] < them[1]) { found.push({ event: other, part: p }); }
      });
    });
    return found.sort(function (a, b) {
      return a.part.date < b.part.date ? -1 : a.part.date > b.part.date ? 1
        : a.part.start < b.part.start ? -1 : a.part.start > b.part.start ? 1 : a.part.id - b.part.id;
    });
  }
  var capacities = {};
  D.capacities.forEach(function (c) { capacities[c.space + ":" + c.setup_type] = c.max; });
  function capacityWarning(event, part) {
    var maximum = capacities[part.space + ":" + part.setup_type];
    if (event.status === "cancelled") { return ""; }  // cancelado: no ocupa el espacio
    if (part.setup_type && maximum !== undefined && part.guests > maximum) {
      return "Aforo superado: " + part.guests + " personas y el aforo en " + E.setupTypes[part.setup_type].name +
        " es " + maximum + ".";
    }
    return "";
  }
  function staffWarnings(part, off) {  // quien del personal no trabaja ese día (libre, vacaciones...)
    var out = {}, day = off[part.date] || {};
    part.staff.forEach(function (m) { if (m.employee && day[m.employee]) { out[m.id] = day[m.employee]; } });
    return out;
  }
  function multiDay(event, part) {  // «Día X de N» si el evento ocupa varios días
    var days = E.unique(event.parts.map(function (p) { return p.date; })).sort();
    if (days.length < 2) { return null; }
    var index = days.indexOf(part.date) + 1, last = days[days.length - 1];
    var until = event.parts.filter(function (p) { return p.date === last; }).map(function (p) { return p.end; }).sort().pop();
    return { label: "Día " + index + " de " + days.length, start: days[0], end: last, isLast: index === days.length,
             until: until };
  }
  function readyAt(iso) {  // date:"j M H:i" en la hora de quien mira
    var d = new Date(iso), pad = function (n) { return (n < 10 ? "0" : "") + n; };
    return E.dayMonth(d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())) + " " +
      pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  // ── La tarjeta de montaje (events/_part_card.html) ──
  // opts: editable (escaleta), showEvent y next (panel), here (a dónde vuelve «montaje listo»), edit (formularios a
  // copiar: los de la plantilla, ya con los campos de Django) y off (días libres del personal)
  function staffItem(m, warnings, editable) {
    var kids = [memberName(m)];
    if (m.role) { kids.push(" · ", h("span", { "class": "muted" }, [m.role])); }
    if (!m.employee) { kids.push(" ", h("span", { "class": "muted" }, ["(extra)"])); }
    if (warnings[m.id]) { kids.push(h("span", { "class": "badge" }, ["ese día: " + warnings[m.id]])); }
    if (editable) {
      kids.push(post("events/staff/" + m.id + "/delete/", { "class": "inline-form no-print" },
                     [h("button", { type: "submit", "class": "secondary small" }, ["Quitar"])]));
    }
    return h("li", {}, kids);
  }
  function opBlock(part, name, title) {
    return part[name] ? h("div", { "class": "op-block" }, [h("h4", {}, [title]), h("p", {}, E.lines(part[name]))]) : null;
  }
  function editForms(part, template) {  // los tres «Añadir…» de la tarjeta: copia de los de la plantilla, con este bloque
    var clone = template.node.cloneNode(true), from = template.part;
    var prefix = new RegExp("^(id_)?(service|station|staff)" + from + "-");
    clone.querySelectorAll("ul.staff-list").forEach(function (list) { list.remove(); });
    clone.querySelectorAll("[name], [id], [for], [data-demo-action]").forEach(function (el) {
      ["name", "id", "for"].forEach(function (attr) {
        var value = el.getAttribute(attr);
        if (value) { el.setAttribute(attr, value.replace(prefix, "$1$2" + part.id + "-")); }
      });
      var action = el.getAttribute("data-demo-action");
      if (action) { el.setAttribute("data-demo-action", action.replace("events/parts/" + from + "/", "events/parts/" + part.id + "/")); }
    });
    var stations = clone.querySelector("[name='staff" + part.id + "-station']");
    if (stations) {
      stations.replaceChildren.apply(stations, [h("option", { value: "", selected: "" }, ["---------"])].concat(
        byPosition(part.stations).map(function (s) { return h("option", { value: String(s.id) }, [s.name]); })));
    }
    var services = servicesOf(part), box = clone.querySelector("details");
    if (services.length && box) {
      box.appendChild(h("ul", { "class": "staff-list" }, services.map(function (s) {
        return h("li", {}, [E.serviceTypes[s.service_type].label + (s.time ? " · " + s.time : ""),
          post("events/services/" + s.id + "/delete/", { "class": "inline-form" },
               [h("button", { type: "submit", "class": "secondary small" }, ["Quitar"])])]);
      })));
    }
    return clone;
  }
  function card(event, part, opts) {
    var space = E.spaces[part.space], clash = clashes(event, part), capacity = capacityWarning(event, part);
    var warnings = staffWarnings(part, opts.off || E.daysOff()), services = servicesOf(part), more = multiDay(event, part);
    var withNext = function (page) { return opts.next ? page + "&next=" + encodeURIComponent(opts.next) : page; };
    var kids = [h("div", { "class": "beo-top" }, [
      h("span", { "class": "salon-tag" }, [h("span", { "class": "swatch-dot", "data-color": space.color }), space.name,
        space.location ? " " : null, space.location ? h("small", { "class": "muted" }, ["· " + space.location]) : null]),
      h("span", { "class": "time-badge" }, ["🕒 " + part.start + "–" + part.end]),
    ])];
    if (more) {
      kids.push(h("div", { "class": "multiday" }, [h("span", { "class": "pill" }, ["🗓️ " + more.label]), " ",
        h("span", { "class": "muted" }, [E.dayMonth(more.start) + " – " + E.dayMonth(more.end)]),
        more.isLast ? h("span", { "class": "pill end" }, ["🏁 Último día de servicios · hasta las " + more.until]) : null]));
    }
    var title = [];
    if (opts.showEvent) { title.push(h("a", { href: withNext("event.html?id=" + event.id) }, [event.client_name]), " · "); }
    title.push(partTypeName(part));
    if (opts.showEvent) { title.push(" ", h("small", { "class": "muted" }, ["(" + E.types[event.event_type].name + ")"])); }
    kids.push(h("h3", { "class": "beo-title" }, title));
    var badges = [];
    if (part.setup_type) {
      var setup = E.setupTypes[part.setup_type];
      badges.push(h("span", { "class": "badge setup", title: setup.description }, [setup.label]));
    }
    badges.push(h("span", { "class": "badge pax" }, ["👥 " + part.guests + " PAX"]));
    services.forEach(function (s) {
      var type = E.serviceTypes[s.service_type];
      badges.push(h("span", { "class": "badge " + (type.category === "fb" ? "fb" : "eq") }, [type.label + (s.time ? " " + s.time : "")]));
    });
    kids.push(h("div", { "class": "badges-row" }, badges));
    if (part.dietary_notes) {
      kids.push(h("div", { "class": "dietary-alert", role: "note" }, [h("strong", {}, ["⚠️ Alérgenos y dietas"]),
        h("div", {}, E.lines(part.dietary_notes))]));
    }
    if (clash.length) {
      var text = ["Choque de espacio con: "];
      clash.forEach(function (other, i) {
        if (i) { text.push(", "); }
        text.push(h("a", { href: "event.html?id=" + other.event.id }, [other.event.client_name + " (" + partTypeName(other.part) +
          " " + other.part.start + "–" + other.part.end + ")"]));
      });
      kids.push(h("p", { "class": "error", role: "alert" }, text));
    }

    var ops = [h("summary", {}, ["📋 Plan operativo de sala"])];
    if (capacity) { ops.push(h("p", { "class": "error", role: "alert" }, [capacity])); }
    if (part.furniture_notes) { ops.push(h("p", { "class": "op-summary" }, ["📐 " + part.furniture_notes])); }
    ops.push(opBlock(part, "setup", "📐 Montaje y distribución"), opBlock(part, "av_notes", "📺 SSTT y audiovisuales"),
             opBlock(part, "fb_notes", "☕ Comida y bebida"));
    services.forEach(function (s) {
      if (s.details) {
        ops.push(h("p", { "class": "op-service" }, [E.serviceTypes[s.service_type].label + (s.time ? " · " + s.time : "") +
          ": " + s.details]));
      }
    });
    ops.push(opBlock(part, "housekeeping_notes", "✨ Pisos, AURA y timing"), opBlock(part, "menu_notes", "🍽️ Menú completo"));
    if (part.setup_minutes || part.breakdown_minutes) {
      var timing = [];
      if (part.setup_minutes) { timing.push("⏱️ Montaje: ", h("strong", {}, [part.setup_minutes + " min"])); }
      if (part.breakdown_minutes) { timing.push(" · 🧹 Desmontaje: ", h("strong", {}, [part.breakdown_minutes + " min"])); }
      ops.push(h("p", { "class": "timing" }, timing));
    }
    if (event.manager || event.reference || event.project_manager) {
      var meta = [];
      if (event.manager) { meta.push("👤 Catering: ", h("strong", {}, [event.manager]), " "); }
      if (event.reference) { meta.push("📋 Orden: ", h("strong", {}, [event.reference]), " "); }
      if (event.project_manager) { meta.push("PM: ", h("strong", {}, [event.project_manager])); }
      ops.push(h("p", { "class": "op-meta" }, meta));
    }
    ops.push(h("h4", {}, ["👥 Equipo"]));
    var stations = byPosition(part.stations), members = part.staff.slice().sort(function (a, b) { return a.id - b.id; });
    stations.forEach(function (station) {
      var group = members.filter(function (m) { return m.station === station.id; });
      ops.push(h("div", { "class": "station" }, [h("strong", {}, [station.name]),
        opts.editable ? post("events/stations/" + station.id + "/delete/", { "class": "inline-form no-print" },
                             [h("button", { type: "submit", "class": "secondary small" }, ["Quitar rango"])]) : null,
        h("ul", { "class": "staff-list" }, group.length
          ? group.map(function (m) { return staffItem(m, warnings, opts.editable); })
          : [h("li", { "class": "muted" }, ["Sin gente en este rango."])]),
      ]));
    });
    var loose = members.filter(function (m) { return !m.station; });
    if (loose.length) {
      ops.push(h("ul", { "class": "staff-list" }, loose.map(function (m) { return staffItem(m, warnings, opts.editable); })));
    }
    if (!stations.length && !loose.length) { ops.push(h("p", { "class": "muted" }, ["Sin equipo todavía."])); }
    kids.push(h("details", { "class": "ops" }, ops));

    var actions = [post("events/parts/" + part.id + "/ready/", { "class": "inline-form" }, [
      h("input", { type: "hidden", name: "next", value: opts.here || "" }),
      h("button", { type: "submit", "class": part.setup_ready ? "ready-button" : "secondary",
                    "aria-pressed": part.setup_ready ? "true" : "false" },
        [part.setup_ready ? "✓ Montaje listo" : "Marcar montaje listo"])])];
    if (part.setup_ready && part.setup_ready_by) {
      actions.push(h("small", { "class": "muted" }, [part.setup_ready_by + " · " + readyAt(part.setup_ready_at)]));
    }
    actions.push(h("a", { "class": "button secondary", href: withNext("plan.html?parte=" + part.id) }, [icon("map-2"), " Plano"]));
    if (opts.editable) {
      actions.push(h("a", { "class": "button secondary", href: "part-edit.html?parte=" + part.id }, ["Cambiar"]),
        post("events/parts/" + part.id + "/delete/", { "class": "inline-form" }, [h("button", { type: "submit", "class": "secondary" }, ["Quitar"])]));
    }
    kids.push(h("div", { "class": "beo-actions no-print" }, actions));
    if (opts.editable && opts.edit) { kids.push(editForms(part, opts.edit)); }
    return h("article", { "class": "beo-card" + (clash.length || capacity ? " has-warning" : "") + (part.setup_ready ? " ready" : ""),
                          "data-color-border": space.color }, kids);
  }
  window.DemoCards = { card: card };

  // ── «Escaleta y montaje» (events/parts.html) ──
  function renderParts() {
    var event = E.find(params.get("id"));
    if (!event) { notFound("Este evento no existe o está en la papelera."); return; }
    var type = E.types[event.event_type], here = "event-parts.html?id=" + event.id;
    var templateForms = main.querySelector(".beo-card .beo-edit");
    var templatePart = templateForms && /events\/parts\/(\d+)\//.exec(templateForms.querySelector("form").dataset.demoAction)[1];
    document.title = type.name + " · " + event.client_name + " · " + document.title.split(" · ").pop();

    var head = main.querySelector(".page-head");
    var title = [h("span", { "class": "swatch-dot", "data-color": type.color }), event.client_name, " ",
                 h("span", { "class": "muted" }, ["· " + type.name])];
    if (event.status !== "confirmed") { title.push(" ", h("span", { "class": "status-badge " + event.status }, [E.STATUS[event.status]])); }
    head.querySelector("h1").replaceChildren.apply(head.querySelector("h1"), title);
    head.querySelector(".actions a").setAttribute("href", "event.html?id=" + event.id);
    head.querySelector(".actions a[href^='event-edit']").setAttribute("href", "event-edit.html?id=" + event.id);
    // Contacto, datos de la orden y notas: entre la cabecera y «Escaleta»
    var node = head.nextElementSibling;
    while (node && node.tagName === "P") { var gone = node; node = node.nextElementSibling; gone.remove(); }
    var contact = [];
    if (event.client_phone) { contact.push(event.client_phone); }
    if (event.client_phone && event.client_email) { contact.push(" · "); }
    if (event.client_email) { contact.push(event.client_email); }
    var about = [h("p", { "class": "muted" }, contact)];
    if (event.manager || event.reference || event.project_manager) {
      var meta = [];
      if (event.manager) { meta.push("👤 Catering: ", h("strong", {}, [event.manager]), " "); }
      if (event.reference) { meta.push("📋 Orden: ", h("strong", {}, [event.reference]), " "); }
      if (event.project_manager) { meta.push("PM: ", h("strong", {}, [event.project_manager])); }
      about.push(h("p", { "class": "op-meta" }, meta));
    }
    if (event.notes) { about.push(h("p", {}, E.lines(event.notes))); }
    about.forEach(function (p) { main.insertBefore(p, node); });
    node.querySelector("a").setAttribute("href", "part-new.html?id=" + event.id);  // «Añadir un bloque»

    var list = main.querySelector(".beo-list"), off = E.daysOff();
    var cards = E.partsInOrder(event).map(function (part) {
      return card(event, part, { editable: true, here: here, off: off, edit: templateForms && { node: templateForms, part: templatePart } });
    });
    list.replaceChildren.apply(list, cards.length ? cards
      : [h("p", { "class": "empty" }, ["La escaleta está vacía. Añade el primer bloque (cóctel, cena…)."])]);
    var upload = main.querySelector("form[enctype]");
    if (upload) { upload.dataset.demoAction = "events/" + event.id + "/documents/new/"; }
    main.querySelector("form.danger-zone").dataset.demoAction = "events/" + event.id + "/trash/";
  }

  // ── Añadir y cambiar un bloque (events/part_form.html) ──
  var TEXTS = { furniture_notes: 200, setup: 0, av_notes: 0, fb_notes: 0, menu_notes: 0, dietary_notes: 0, housekeeping_notes: 0 };
  function spaceOptions(formEl, current) {  // los espacios activos (y el que ya tenía, aunque ya no lo esté)
    var select = formEl.querySelector("[name=space]");
    var none = h("option", { value: "" }, ["---------"]);
    if (current === null) { none.setAttribute("selected", ""); }  // bloque nuevo: sin espacio elegido (como Django)
    select.replaceChildren.apply(select, [none].concat(D.spaces.filter(function (s) {
      return s.active || s.id === current;
    }).map(function (s) { return h("option", { value: String(s.id) }, [s.name]); })));
  }
  function fillPart(formEl, part) {  // como lo pinta Django con el bloque
    function set(name, value) {
      var input = formEl.querySelector("[name=" + name + "]"), text = value === null || value === undefined ? "" : String(value);
      if (input.tagName === "TEXTAREA") { input.textContent = text; return; }
      if (input.tagName === "SELECT") {
        input.querySelectorAll("option").forEach(function (o) {
          if (o.value === text) { o.setAttribute("selected", ""); } else { o.removeAttribute("selected"); }
          o.selected = o.value === text;
        });
        return;
      }
      if (text) { input.setAttribute("value", text); } else { input.removeAttribute("value"); }
      input.value = text;
    }
    set("part_type", part.part_type); set("date", part.date); set("start_time", part.start); set("end_time", part.end);
    set("space", part.space); set("setup_type", part.setup_type); set("guests", part.guests);
    Object.keys(TEXTS).forEach(function (name) { set(name, part[name]); });
    set("setup_minutes", part.setup_minutes); set("breakdown_minutes", part.breakdown_minutes);
  }
  function cleanPart(form, currentSpace) {  // EventPartForm y EventPart.clean
    var v = {}, errors = {};
    var type = String(form.get("part_type") || "");
    if (!type) { errors.part_type = MSG.required; } else if (!E.partTypes[type]) { errors.part_type = MSG.choice; }
    v.part_type = Number(type);
    var date = String(form.get("date") || "").trim();
    if (!date) { errors.date = MSG.required; } else if (!E.validDate(date)) { errors.date = MSG.date; }
    v.date = date;
    ["start_time", "end_time"].forEach(function (name) {
      var raw = String(form.get(name) || "").trim(), time = E.validTime(raw);
      if (!raw) { errors[name] = MSG.required; } else if (!time) { errors[name] = MSG.time; }
      v[name === "start_time" ? "start" : "end"] = time;
    });
    var space = String(form.get("space") || ""), known = D.spaces.find(function (s) { return String(s.id) === space; });
    if (!space) { errors.space = MSG.required; } else if (!known || (!known.active && known.id !== currentSpace)) { errors.space = MSG.choice; }
    v.space = Number(space);
    var setup = String(form.get("setup_type") || "");
    if (setup && !E.setupTypes[setup]) { errors.setup_type = MSG.choice; }
    v.setup_type = setup ? Number(setup) : null;
    var guests = String(form.get("guests") || "").trim(), counted = E.number(guests, 0, 10000);
    if (!guests) { errors.guests = MSG.required; } else if (counted.error) { errors.guests = counted.error; }
    v.guests = counted.value;
    Object.keys(TEXTS).forEach(function (name) {
      v[name] = String(form.get(name) || "").trim();
      if (TEXTS[name] && v[name].length > TEXTS[name]) { errors[name] = MSG.length(TEXTS[name], v[name].length); }
    });
    ["setup_minutes", "breakdown_minutes"].forEach(function (name) {
      var result = E.number(String(form.get(name) || "").trim(), 0, 32767);
      if (result.error) { errors[name] = result.error; }
      v[name] = result.value;
    });
    if (v.start && v.end && v.start === v.end && !errors.end_time) { errors.end_time = "El fin no puede ser igual al inicio."; }
    return Object.keys(errors).length ? { errors: errors } : { values: v };
  }
  function renderPartForm() {
    var formEl = main.querySelector("form"), found, event;
    if (view === "part-new") {
      event = E.find(params.get("id"));
      if (!event) { notFound("Este evento no existe o está en la papelera."); return; }
      formEl.dataset.demoAction = "events/" + event.id + "/parts/new/";
      spaceOptions(formEl, null);
    } else {
      found = owner(E.all(), params.get("parte"));
      if (!found) { notFound("Este bloque no existe o su evento está en la papelera."); return; }
      event = found.event;
      formEl.dataset.demoAction = "events/parts/" + found.part.id + "/edit/";
      spaceOptions(formEl, found.part.space);
      fillPart(formEl, found.part);
    }
    main.querySelector("h1 .muted").textContent = "· " + event.client_name;
    formEl.querySelector(".form-actions a").setAttribute("href", "event.html?id=" + event.id);
  }

  // ── Lo que contestan los formularios (como la app: guardar y volver a «next» o a la ficha) ──
  function back(form, eventId) { return E.safeNext(form.get("next")) || "event.html?id=" + eventId; }
  function fail(formEl, errors, text) {  // con campos (escaleta, bloque): junto a cada uno; si no (ficha): un globo
    if (formEl.querySelector(".field")) {
      E.showErrors(formEl, errors);
      E.message(text, "error");
      return "";
    }
    return text;
  }
  function text(form, name) { return String(form.get(name) || "").trim(); }
  function dropPlans(store, partId) {  // los planos de un bloque que se quita
    Object.keys(store.plans).forEach(function (key) { if (key.split(":")[0] === String(partId)) { delete store.plans[key]; } });
    delete store.parts[partId];
  }
  function clearStation(store, partId, stationId) {  // un rango que se quita deja sus mesas «sin rango» (SET_NULL)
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
  function findIn(events, list, id) {  // {event, part, item} de un servicio, rango o persona
    for (var i = 0; i < events.length; i++) {
      if (events[i].deleted) { continue; }
      for (var j = 0; j < events[i].parts.length; j++) {
        var part = events[i].parts[j], item = part[list].find(function (x) { return String(x.id) === String(id); });
        if (item) { return { event: events[i], part: part, item: item }; }
      }
    }
    return null;
  }
  var add = window.DemoActions.add;

  // Bloques
  add(/^events\/(\d+)\/parts\/new\/$/, function (form, m, formEl) {
    var event = E.find(m[1]), result = cleanPart(form, null);
    if (!event) { return GONE; }
    if (result.errors) { E.showErrors(formEl, result.errors); E.message(PART_ERROR, "error"); return ""; }
    var error = E.change(function (events, store) {
      var target = events.find(function (e) { return e.id === event.id && !e.deleted; });
      if (!target) { return GONE; }
      target.parts.push(Object.assign({ id: E.newId(store), setup_ready: false, stations: [], staff: [], services: [] },
                                      result.values));
    });
    return error || E.go("event.html?id=" + event.id, "Bloque añadido.");
  });
  add(/^events\/parts\/(\d+)\/edit\/$/, function (form, m, formEl) {
    var found = owner(E.all(), m[1]);
    if (!found) { return GONE; }
    var result = cleanPart(form, found.part.space);
    if (result.errors) { E.showErrors(formEl, result.errors); return ""; }
    var error = E.change(function (events) {
      var now = owner(events, m[1]);
      if (!now) { return GONE; }
      Object.assign(now.part, result.values);
    });
    return error || E.go("event.html?id=" + found.event.id);
  });
  add(/^events\/parts\/(\d+)\/delete\/$/, function (form, m) {
    var eventId = null;
    var error = E.change(function (events, store) {
      var found = owner(events, m[1]);
      if (!found) { return GONE; }
      eventId = found.event.id;
      found.event.parts.splice(found.event.parts.indexOf(found.part), 1);
      dropPlans(store, found.part.id);
    });
    return error || E.go("event.html?id=" + eventId, "Bloque quitado.");
  });
  add(/^events\/parts\/(\d+)\/ready\/$/, function (form, m) {
    var eventId = null;
    var error = E.change(function (events) {
      var found = owner(events, m[1]);
      if (!found) { return GONE; }
      eventId = found.event.id;
      var part = found.part;
      part.setup_ready = !part.setup_ready;
      part.setup_ready_by = part.setup_ready ? "demo" : null;  // en la app, quien lo marca (aquí, el usuario de la demo)
      part.setup_ready_at = part.setup_ready ? new Date().toISOString() : null;
    });
    return error || E.go(back(form, eventId));
  });

  // Servicios
  add(/^events\/parts\/(\d+)\/services\/new\/$/, function (form, m, formEl) {
    var prefix = "service" + m[1] + "-", errors = {};
    var type = text(form, prefix + "service_type"), rawTime = text(form, prefix + "time"), details = text(form, prefix + "details");
    if (!type) { errors.service_type = MSG.required; } else if (!E.serviceTypes[type]) { errors.service_type = MSG.choice; }
    var time = rawTime ? E.validTime(rawTime) : "";
    if (rawTime && !time) { errors.time = MSG.time; }
    if (details.length > 200) { errors.details = MSG.length(200, details.length); }
    if (Object.keys(errors).length) { return fail(formEl, errors, ADD_ERROR); }
    var eventId = null;
    var error = E.change(function (events, store) {
      var found = owner(events, m[1]);
      if (!found) { return GONE; }
      eventId = found.event.id;
      found.part.services.push({ id: E.newId(store), service_type: Number(type), time: time, details: details });
    });
    return error || E.go(back(form, eventId));
  });
  add(/^events\/services\/(\d+)\/delete\/$/, function (form, m) {
    var eventId = null;
    var error = E.change(function (events) {
      var found = findIn(events, "services", m[1]);
      if (!found) { return GONE; }
      eventId = found.event.id;
      found.part.services.splice(found.part.services.indexOf(found.item), 1);
    });
    return error || E.go(back(form, eventId));
  });

  // Rangos
  add(/^events\/parts\/(\d+)\/stations\/new\/$/, function (form, m, formEl) {
    var prefix = "station" + m[1] + "-", errors = {}, name = text(form, prefix + "name");
    var rawPosition = text(form, prefix + "position"), position = E.number(rawPosition, 0, 32767);
    if (!name) { errors.name = MSG.required; } else if (name.length > 60) { errors.name = MSG.length(60, name.length); }
    if (!rawPosition) { errors.position = MSG.required; } else if (position.error) { errors.position = position.error; }
    if (Object.keys(errors).length) { return fail(formEl, errors, ADD_ERROR); }
    var eventId = null;
    var error = E.change(function (events, store) {
      var found = owner(events, m[1]);
      if (!found) { return GONE; }
      eventId = found.event.id;
      found.part.stations.push({ id: E.newId(store), name: name, position: position.value });
    });
    return error || E.go(back(form, eventId));
  });
  add(/^events\/stations\/(\d+)\/delete\/$/, function (form, m) {
    var eventId = null;
    var error = E.change(function (events, store) {
      var found = findIn(events, "stations", m[1]);
      if (!found) { return GONE; }
      eventId = found.event.id;
      var id = found.item.id;
      found.part.stations.splice(found.part.stations.indexOf(found.item), 1);
      found.part.staff.forEach(function (member) { if (member.station === id) { member.station = null; } });  // sin rango
      clearStation(store, found.part.id, id);
    });
    return error || E.go(back(form, eventId));
  });

  // Gente
  add(/^events\/parts\/(\d+)\/staff\/new\/$/, function (form, m, formEl) {
    var prefix = "staff" + m[1] + "-", errors = {};
    var employee = text(form, prefix + "employee"), name = text(form, prefix + "external_name");
    var role = text(form, prefix + "role"), station = text(form, prefix + "station");
    var person = employee && D.employees.find(function (e) { return String(e.id) === employee && e.active; });
    if (employee && !person) { errors.employee = MSG.choice; }
    if (name.length > 100) { errors.external_name = MSG.length(100, name.length); }
    if (role.length > 60) { errors.role = MSG.length(60, role.length); }
    var found = owner(E.all(), m[1]);
    if (!found) { return GONE; }
    var chosen = station ? found.part.stations.find(function (s) { return String(s.id) === station; }) : null;
    if (station && !chosen) { errors.station = MSG.choice; }  // un rango de otro bloque: la app tampoco lo acepta
    if (!Object.keys(errors).length && !!employee === !!name) { errors.__all__ = EITHER; }  // uno de los dos
    if (Object.keys(errors).length) { return fail(formEl, errors, ADD_ERROR); }
    var error = E.change(function (events, store) {
      var now = owner(events, m[1]);
      if (!now) { return GONE; }
      now.part.staff.push({ id: E.newId(store), employee: person ? person.id : null, external_name: name, role: role,
                            station: chosen ? chosen.id : null });
    });
    return error || E.go(back(form, found.event.id));
  });
  add(/^events\/staff\/(\d+)\/edit\/$/, function (form, m) {
    var prefix = "edit" + m[1] + "-", eventId = null;
    var error = E.change(function (events) {
      var found = findIn(events, "staff", m[1]);
      if (!found) { return GONE; }
      eventId = found.event.id;
      var role = text(form, prefix + "role");
      if (!found.item.employee) {  // el nombre solo se cambia a un extra de fuera
        var name = text(form, prefix + "external_name");
        if (!name || name.length > 100) { return EDIT_ERROR; }
        found.item.external_name = name;
      }
      if (role.length > 60) { return EDIT_ERROR; }
      found.item.role = role;
    });
    return error || E.go(back(form, eventId));
  });
  add(/^events\/staff\/(\d+)\/delete\/$/, function (form, m) {
    var eventId = null;
    var error = E.change(function (events) {
      var found = findIn(events, "staff", m[1]);
      if (!found) { return GONE; }
      eventId = found.event.id;
      found.part.staff.splice(found.part.staff.indexOf(found.item), 1);
    });
    return error || E.go(back(form, eventId));
  });

  if (view === "parts") { renderParts(); } else if (view === "part-new" || view === "part-edit") { renderPartForm(); }
})();
