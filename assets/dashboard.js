// El panel (index.html?day=…&zone=…): «Próximos días» por días y zonas con las tarjetas de montaje, y los módulos
// «Calendario» y «Eventos», desde los datos y con lo que haya creado el visitante. Como la app: events/summary.py
// (days_summary, day_zones), core/modules.py y core/templates/core/dashboard.html. Lo demás del panel (agenda, turnos,
// personal, avisos) es la foto del día en que se generó la demo y tiene candado.
(function () {
  "use strict";
  var E = window.DemoEvents;
  if (!E || !window.DemoCards || document.body.dataset.demoView !== "index") { return; }
  var h = E.h, main = document.querySelector("main"), params = new URLSearchParams(window.location.search);
  var HORIZON = 60;  // días que mira «Próximos días» (HORIZON_DAYS)
  var DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  var MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
                "noviembre", "diciembre"];
  var SHORT = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

  function dateOf(value) { var p = value.split("-"); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); }
  function shortDay(value) { return SHORT[dateOf(value).getDay()] + " " + E.dayMonth(value); }  // date:"D j M"
  function longDay(value) {  // date:"l j F"|capfirst
    var d = dateOf(value), text = DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()];
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  function plural(n) { return n + " " + (n === 1 ? "montaje" : "montajes"); }
  function pyList(items) {  // como json.dumps(..., ensure_ascii=False): con «, » entre elementos
    return "[" + items.map(function (item) { return JSON.stringify(item); }).join(", ") + "]";
  }

  // Los bloques que cuentan: de eventos fuera de la papelera y no cancelados
  var today = E.today(), counted = [];
  E.active().forEach(function (event) {
    if (event.status === "cancelled") { return; }
    event.parts.forEach(function (part) { counted.push({ event: event, part: part }); });
  });
  counted.sort(function (a, b) {
    return a.part.date < b.part.date ? -1 : a.part.date > b.part.date ? 1
      : a.part.start < b.part.start ? -1 : a.part.start > b.part.start ? 1 : a.part.id - b.part.id;
  });

  // ── Los módulos «Calendario» (esta semana) y «Eventos» (este mes y los próximos) ──
  function module(label) {
    return Array.from(main.querySelectorAll("a.module")).find(function (m) {
      return m.querySelector(".module-label").textContent === label;
    });
  }
  var now = dateOf(today), monday = E.addDays(today, -((now.getDay() + 6) % 7)), sunday = E.addDays(monday, 6);
  var calendar = module("Calendario");
  if (calendar) {
    calendar.querySelector(".module-value").textContent = String(counted.filter(function (c) {
      return c.part.date >= monday && c.part.date <= sunday;
    }).length);
    calendar.querySelector(".module-sub").textContent = shortDay(today);
    calendar.setAttribute("data-items", pyList([shortDay(today)]));
  }
  var events = module("Eventos");
  if (events) {
    var month = today.slice(0, 7), inMonth = {};
    counted.forEach(function (c) { if (c.part.date.slice(0, 7) === month) { inMonth[c.event.id] = true; } });
    var seen = {}, upcoming = [];
    counted.filter(function (c) { return c.part.date >= today; }).slice(0, 20).forEach(function (c) {
      if (!seen[c.event.id]) {
        seen[c.event.id] = true;
        upcoming.push(c.event.client_name.slice(0, 20) + " · " + E.dayMonth(c.part.date));
      }
    });
    events.querySelector(".module-value").textContent = String(Object.keys(inMonth).length);
    events.setAttribute("data-items", pyList(["Este mes"].concat(upcoming.slice(0, 6))));
  }

  // ── «Próximos días» ──
  var section = main.querySelector("section#dias"), last = E.addDays(today, HORIZON), byDay = {};
  counted.forEach(function (c) {
    if (c.part.date >= today && c.part.date <= last) { (byDay[c.part.date] = byDay[c.part.date] || []).push(c); }
  });
  var days = Object.keys(byDay).sort().map(function (date) {
    var most = {};  // personas sin repetir: el máximo de cada evento ese día, sumado entre eventos
    byDay[date].forEach(function (c) { most[c.event.id] = Math.max(most[c.event.id] || 0, c.part.guests); });
    return {
      date: date, parts: byDay[date].length,
      guests: Object.keys(most).reduce(function (sum, id) { return sum + most[id]; }, 0),
      spaces: E.unique(byDay[date].map(function (c) { return E.spaces[c.part.space].name; })).sort(),
      colors: E.unique(byDay[date].map(function (c) { return E.types[c.event.event_type].color; })),
    };
  });
  if (!section) { return; }
  if (!days.length) { section.remove(); return; }

  var asked = params.get("day"), selected = days.some(function (d) { return d.date === asked; }) ? asked : days[0].date;
  var zoneParam = params.get("zone"), zoneId = /^\d+$/.test(zoneParam || "") ? Number(zoneParam) : null;
  // Esta pantalla, como el request.get_full_path de la app: a ella vuelven la ficha, el plano y «montaje listo»
  var keys = [["day", asked], ["zone", zoneParam]].filter(function (k) { return k[1] !== null; });
  var here = "index.html" + (keys.length ? "?" + keys.map(function (k) { return k[0] + "=" + encodeURIComponent(k[1]); }).join("&") : "");

  var strip = section.querySelector("#day-strip");
  strip.replaceChildren.apply(strip, days.map(function (d) {
    var chosen = d.date === selected;
    return h("a", { "class": "day-card" + (chosen ? " selected" : ""), href: "index.html?day=" + d.date + "#dias",
                    "aria-current": chosen ? "date" : null }, [
      h("span", { "class": "day-colors" }, d.colors.map(function (color) { return h("span", { "class": "swatch-dot", "data-color": color }); })),
      h("strong", {}, [shortDay(d.date)]),
      h("span", {}, [plural(d.parts) + " · " + d.guests + " personas"]),
      h("small", { "class": "muted" }, [d.spaces.join(", ")]),
    ]);
  }));
  var info = days.find(function (d) { return d.date === selected; });
  var head = h("div", { "class": "day-head" }, [h("h3", {}, [longDay(selected)]),
    h("span", { "class": "muted" }, [plural(info.parts) + " · " + info.guests + " PAX"])]);

  // El día por zonas (en el orden de los espacios), cada una con sus tarjetas por hora
  var zones = [], off = E.daysOff();
  byDay[selected].slice().sort(function (a, b) {
    return a.part.start < b.part.start ? -1 : a.part.start > b.part.start ? 1 : a.part.id - b.part.id;
  }).forEach(function (c) {
    var zone = zones.find(function (z) { return z.space.id === c.part.space; });
    if (!zone) { zone = { space: E.spaces[c.part.space], items: [] }; zones.push(zone); }
    zone.items.push(c);
  });
  zones.sort(function (a, b) { return a.space.position - b.space.position || (a.space.name < b.space.name ? -1 : 1); });
  var nodes = [head];
  if (zones.length > 1) {
    nodes.push(h("nav", { "class": "zone-chips", "aria-label": "Zonas" }, [
      h("a", { "class": "chip-link" + (zoneId ? "" : " selected"), href: "index.html?day=" + selected + "#dias" }, ["Todas"]),
    ].concat(zones.map(function (z) {
      return h("a", { "class": "chip-link" + (zoneId === z.space.id ? " selected" : ""),
                      href: "index.html?day=" + selected + "&zone=" + z.space.id + "#dias" },
               [h("span", { "class": "swatch-dot", "data-color": z.space.color }), z.space.name]);
    }))));
  }
  zones.filter(function (z) { return !zoneId || z.space.id === zoneId; }).forEach(function (z) {
    nodes.push(h("section", { "class": "zone" }, [
      h("h4", { "class": "zone-title" }, [h("span", { "class": "swatch-dot", "data-color": z.space.color }), z.space.name,
        z.space.location ? " " : null, z.space.location ? h("small", { "class": "muted" }, ["· " + z.space.location]) : null]),
      h("div", { "class": "beo-list" }, z.items.map(function (c) {
        return window.DemoCards.card(c.event, c.part, { showEvent: true, next: here, here: here, off: off });
      })),
    ]));
  });
  // Lo de debajo de la tira se rehace entero
  while (strip.nextSibling) { strip.nextSibling.remove(); }
  nodes.forEach(function (node) { section.appendChild(node); });
})();
