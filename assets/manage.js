// Nuevo evento, editar y papelera (enviar, restaurar y borrar del todo), con las reglas de la app (events/forms.py,
// events/views.py) y sus avisos («Evento restaurado.»). Las páginas las saca tools/capture.py de la app; aquí se
// rellenan desde los datos: editar (event-edit.html?id=), la papelera (events-trash.html) y borrar del todo
// (event-purge.html?id=).
(function () {
  "use strict";
  var E = window.DemoEvents;
  if (!E) { return; }
  var h = E.h, icon = E.icon, view = document.body.dataset.demoView, main = document.querySelector("main");
  var params = new URLSearchParams(window.location.search);
  var GONE = "Ya no existe: recarga la página.";

  // ── Avisos (los «messages» de Django): se apuntan al hacer algo y salen en la pantalla siguiente, una vez ──
  var FLASH = "ghd_flash";  // en sessionStorage: es de esta pestaña y no es «lo que crea» el visitante
  function flash(text) {
    try { window.sessionStorage.setItem(FLASH, JSON.stringify(text)); } catch (err) { /* sin aviso */ }
  }
  (function showFlash() {
    var text = null;
    try {
      text = JSON.parse(window.sessionStorage.getItem(FLASH));
      window.sessionStorage.removeItem(FLASH);
    } catch (err) { /* nada que enseñar */ }
    var anchor = document.querySelector(".demo-notice") || document.querySelector("header.topbar");
    if (typeof text === "string" && text && anchor) {
      anchor.after(h("ul", { "class": "messages" }, [h("li", { "class": "message success", role: "status" }, [text])]));
    }
  })();
  function go(url, text) {  // como el redirect de la app; si hay un plano en la página, que termine de guardar
    if (text) { flash(text); }
    window.DemoActions.afterSave(function () { window.location.assign(url); });
    return "";
  }
  function notFound(text, back, label) {
    main.replaceChildren(h("h1", {}, [text]),
      h("p", {}, [h("a", { "class": "button secondary", href: back }, [icon("arrow-left"), " " + label])]));
  }
  function byId(events, id, deleted) {
    return events.find(function (e) { return String(e.id) === String(id) && !!e.deleted === deleted; }) || null;
  }

  // ── El formulario del evento (EventForm): mismas comprobaciones y mismos mensajes ──
  var TEXTS = { client_name: 150, client_phone: 20, client_email: 254, manager: 100, reference: 60, project_manager: 100,
                notes: 0 };
  var STATUSES = ["quote", "confirmed", "cancelled"];
  var REQUIRED = "Este campo es obligatorio.";
  var CHOICE = "Escoja una opción válida. Esa opción no está entre las disponibles.";
  function clean(form) {
    var values = {}, errors = {};
    Object.keys(TEXTS).forEach(function (name) {
      var value = String(form.get(name) || "").trim();  // Django quita los espacios de los lados
      values[name] = value;
      if (TEXTS[name] && value.length > TEXTS[name]) {
        errors[name] = "Asegúrese de que este valor tenga como máximo " + TEXTS[name] + " caracteres (tiene " +
          value.length + ").";
      }
    });
    if (!values.client_name) { errors.client_name = REQUIRED; }
    if (values.client_phone && !/^\+?[0-9 ()-]{6,20}$/.test(values.client_phone) && !errors.client_phone) {
      errors.client_phone = "Teléfono no válido: números, espacios, paréntesis, guiones y un + inicial.";
    }
    if (values.client_email && !/^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(values.client_email) && !errors.client_email) {
      errors.client_email = "Introduzca una dirección de correo electrónico válida.";
    }
    var type = String(form.get("event_type") || "");
    if (!type) { errors.event_type = REQUIRED; } else if (!E.types[type]) { errors.event_type = CHOICE; }
    values.event_type = Number(type);
    var status = String(form.get("status") || "");
    if (status && STATUSES.indexOf(status) < 0) {
      errors.status = "Escoja una opción válida. " + status + " no es una de las opciones disponibles.";
    }
    values.status = status || "confirmed";  // si no llega, confirmado (como clean_status)
    return Object.keys(errors).length ? { errors: errors } : { values: values };
  }
  function showErrors(formEl, errors) {  // como core/_form_fields.html al volver con fallos
    formEl.querySelectorAll(".field").forEach(function (field) {
      field.classList.remove("has-error");
      field.querySelectorAll("small.error").forEach(function (old) { old.remove(); });
      var input = field.querySelector("[name]"), error = input && errors[input.name];
      if (error) {
        field.classList.add("has-error");
        field.appendChild(h("small", { "class": "error" }, [error]));
      }
    });
    var first = formEl.querySelector(".has-error [name]");
    if (first) { first.focus(); }
    return "";
  }

  var add = window.DemoActions.add;
  add(/^events\/new\/$/, function (form, m, formEl) {
    var result = clean(form);
    if (result.errors) { return showErrors(formEl, result.errors); }
    var id = null;
    var error = E.change(function (events, store) {
      id = E.newId(store);
      events.push(Object.assign({ id: id, deleted: false, parts: [] }, result.values));
    });
    return error || go("event.html?id=" + id);
  });
  add(/^events\/(\d+)\/edit\/$/, function (form, m, formEl) {
    var result = clean(form);
    if (result.errors) { return showErrors(formEl, result.errors); }
    var error = E.change(function (events) {
      var event = byId(events, m[1], false);
      if (!event) { return GONE; }
      Object.assign(event, result.values);
    });
    return error || go("event.html?id=" + m[1]);
  });

  // ── Papelera: enviar (desde la lista o la ficha), restaurar y borrar del todo ──
  add(/^events\/(\d+)\/trash\/$/, function (form, m) {
    var error = E.change(function (events) {
      var event = byId(events, m[1], false);
      if (!event) { return GONE; }
      event.deleted = true;
      event.deleted_at = new Date().toISOString();
    });
    return error || go("events.html", "Evento enviado a la papelera.");
  });
  add(/^events\/(\d+)\/restore\/$/, function (form, m) {
    var error = E.change(function (events) {
      var event = byId(events, m[1], true);
      if (!event) { return GONE; }
      event.deleted = false;
      delete event.deleted_at;
    });
    return error || go("event.html?id=" + m[1], "Evento restaurado.");
  });
  add(/^events\/(\d+)\/purge\/do\/$/, function (form, m) {
    var error = E.change(function (events, store) {
      var event = byId(events, m[1], true);
      if (!event) { return GONE; }
      events.splice(events.indexOf(event), 1);
      event.parts.forEach(function (part) {  // y sus planos: en la app se borran con el evento
        Object.keys(store.plans).forEach(function (key) {
          if (key.split(":")[0] === String(part.id)) { delete store.plans[key]; }
        });
        delete store.parts[part.id];
      });
    });
    return error || go("events-trash.html", "Evento borrado definitivamente.");
  });

  // ── Las pantallas ──
  function fillForm(formEl, event) {  // como lo pinta Django con el evento (value, selected y el texto del textarea)
    Object.keys(TEXTS).forEach(function (name) {
      var input = formEl.querySelector("[name=" + name + "]"), value = event[name] || "";
      if (input.tagName === "TEXTAREA") { input.textContent = value; return; }
      if (value) { input.setAttribute("value", value); } else { input.removeAttribute("value"); }
      input.value = value;
    });
    ["event_type", "status"].forEach(function (name) {
      formEl.querySelectorAll("[name=" + name + "] option").forEach(function (option) {
        var chosen = option.value === String(event[name]);
        if (chosen) { option.setAttribute("selected", ""); } else { option.removeAttribute("selected"); }
        option.selected = chosen;
      });
    });
  }
  function trashDate(iso) {  // date:"d M Y H:i" en la hora de quien mira
    if (!iso) { return ""; }
    var d = new Date(iso), pad = function (n) { return (n < 10 ? "0" : "") + n; };
    var day = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    return E.shortDate(day) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function trashRow(event) {
    var info = E.summary(event), type = E.types[event.event_type];
    return h("tr", {}, [
      h("td", { "class": "muted" }, [trashDate(event.deleted_at)]),
      h("td", {}, [info.firstDate ? E.shortDate(info.firstDate) : "—"]),
      h("td", {}, [event.client_name]),
      h("td", {}, [h("span", { "class": "type-badge", "data-tint": type.color }, [type.name])]),
      h("td", {}, [info.guests ? String(info.guests) : "—"]),
      h("td", { "class": "actions-cell" }, [
        h("form", { method: "post", "class": "inline-form", "data-demo-action": "events/" + event.id + "/restore/" }, [
          h("input", { type: "hidden", name: "csrfmiddlewaretoken", value: "" }),
          h("button", { type: "submit" }, [icon("restore"), " Restaurar"])]),
        h("a", { "class": "button secondary danger-text", href: "event-purge.html?id=" + event.id },
          [icon("trash-x"), " Borrar"]),
      ]),
    ]);
  }

  if (view === "new") {
    main.querySelector("form").dataset.demoAction = "events/new/";
  } else if (view === "edit") {
    var editing = E.find(params.get("id"));
    if (!editing) {
      notFound("Este evento no existe o está en la papelera.", "events.html", "Volver");
    } else {
      var formEl = main.querySelector("form");
      formEl.dataset.demoAction = "events/" + editing.id + "/edit/";
      fillForm(formEl, editing);
      formEl.querySelector(".form-actions a").setAttribute("href", "event.html?id=" + editing.id);
    }
  } else if (view === "purge") {
    var doomed = byId(E.all(), params.get("id"), true);
    if (!doomed) {
      notFound("Este evento no está en la papelera.", "events-trash.html", "Volver a la papelera");
    } else {
      main.querySelector("p strong").textContent = doomed.client_name;
      main.querySelector("form").dataset.demoAction = "events/" + doomed.id + "/purge/do/";
    }
  } else if (view === "trash") {
    var trashed = E.all().filter(function (e) { return e.deleted; }).sort(function (a, b) {
      var x = a.deleted_at || "", y = b.deleted_at || "";
      return x < y ? 1 : x > y ? -1 : 0;  // lo último que se borró, arriba
    });
    var head = main.querySelector(".page-head");
    while (head.nextSibling) { head.nextSibling.remove(); }
    if (trashed.length) {
      main.append(
        h("p", { "class": "muted" }, ["Los eventos eliminados se guardan aquí. Puedes restaurarlos o borrarlos del todo."]),
        h("div", { "class": "table-wrap" }, [h("table", { "class": "data-table" }, [
          h("thead", {}, [h("tr", {}, ["Eliminado", "Fecha del evento", "Cliente", "Tipo", "Personas", "Acciones"]
            .map(function (label) { return h("th", { scope: "col" }, [label]); }))]),
          h("tbody", {}, trashed.map(trashRow)),
        ])]));
    } else {
      main.append(h("div", { "class": "empty-state" }, [icon("trash"), "La papelera está vacía"]));
    }
  } else if (view === "events") {
    // El botón «Papelera» de la lista, con cuántos hay dentro
    var link = main.querySelector('.page-head a[href="events-trash.html"]');
    var count = E.all().filter(function (e) { return e.deleted; }).length;
    if (link) {
      link.replaceChildren(icon("trash"), count ? h("span", { "class": "count-danger" }, [String(count)]) : "",
                           " Papelera");
    }
  }
})();
