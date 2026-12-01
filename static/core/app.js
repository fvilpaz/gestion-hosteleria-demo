// Funciones comunes de toda la aplicación. Las pantallas las llaman desde aquí en vez de repetirlas.
// Se carga en <head> (sin defer) para que exista antes que los scripts propios de cada pantalla.
window.App = (function () {
  "use strict";

  // Tema de este dispositivo (como en auryapp, cada uno elige el suyo y se guarda en el navegador). Se aplica aquí,
  // en <head>, antes de pintar la página, para que no parpadee. Sin elección propia: el de la instalación.
  // Clave propia: «theme» la usa también el admin de Django en esta misma web y la pisa con light/dark/auto
  // (al volver, la app quitaba el tema y Firefox en modo oscuro lo pintaba como Carbón)
  var THEME_KEY = "ghd_theme", ADMIN_THEMES = ["light", "dark", "auto"];
  function applyTheme(choice) {
    var root = document.documentElement, theme = choice || root.dataset.siteTheme || "auto";
    if (theme === "auto") { root.removeAttribute("data-theme"); } else { root.setAttribute("data-theme", theme); }
  }
  // Tres temas tuvieron otro nombre (26-oct): quien los guardó en este dispositivo pasa al nombre de auryapp
  var OLD_THEMES = { menta: "mint", fresa: "barbie", uva: "dracula" };
  function storedTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY) || "";
      var legacy = "";
      if (!saved && legacy && ADMIN_THEMES.indexOf(legacy) === -1) {  // la elección de antes, con la clave vieja
        saved = legacy;
        localStorage.setItem(THEME_KEY, saved);
      }
      if (Object.prototype.hasOwnProperty.call(OLD_THEMES, saved)) {
        saved = OLD_THEMES[saved];
        localStorage.setItem(THEME_KEY, saved);
      }
      return saved;
    } catch (err) { return ""; }
  }
  applyTheme(storedTheme());
  function markTheme() {
    var current = storedTheme();
    document.querySelectorAll("[data-theme-choice]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.themeChoice === current ? "true" : "false");
    });
  }

  // Pinta el fondo de los elementos con data-color="#RRGGBB" (personas, estados de turno...).
  // Se hace desde aquí y no con style="" porque la política de contenido (CSP) no permite estilos en línea.
  function paint(root) {
    (root || document).querySelectorAll("[data-color]").forEach(function (el) {
      if (/^#[0-9a-fA-F]{6}$/.test(el.dataset.color)) { el.style.backgroundColor = el.dataset.color; }
    });
    // Etiqueta teñida como las de auryapp (bc-badge): aquí solo se pasa el color (--tint); fondo, texto y borde los
    // mezcla app.css con los colores del tema, para que se lea igual en los claros y en los oscuros
    (root || document).querySelectorAll("[data-tint]").forEach(function (el) {
      if (/^#[0-9a-fA-F]{6}$/.test(el.dataset.tint)) { el.style.setProperty("--tint", el.dataset.tint); }
    });
    (root || document).querySelectorAll("[data-color-border]").forEach(function (el) {
      if (/^#[0-9a-fA-F]{6}$/.test(el.dataset.colorBorder)) { el.style.borderLeftColor = el.dataset.colorBorder; }
    });
    // Barras de progreso (tarjetas de punto de venta): el ancho llega en data-pct (0 a 100)
    (root || document).querySelectorAll("[data-pct]").forEach(function (el) {
      var pct = Number(el.dataset.pct);
      if (pct >= 0 && pct <= 100) { el.style.width = pct + "%"; }
    });
  }

  // Sustituye el contenido de `target` por el HTML que devuelve nuestro servidor (ya escapado por Django).
  // Se interpreta con DOMParser y se mueven los nodos, en vez de asignar innerHTML.
  function swap(target, html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    target.replaceChildren.apply(target, Array.from(doc.body.childNodes));
    paint(target);
  }

  // La misma dirección pidiendo solo el trozo de página (?fragment=1).
  function withFragment(url) {
    var u = new URL(url, window.location.href);
    u.searchParams.set("fragment", "1");
    return u.toString();
  }

  // Dirección a la que envía un formulario. Dos trampas del navegador:
  // - submitter.formAction devuelve la de la PÁGINA si el botón no tiene formaction propio: solo se usa si lo tiene.
  // - form.action devuelve un CAMPO si el formulario tiene uno llamado "action" (se «tapa» la propiedad): se lee
  //   el atributo con getAttribute, que no se puede tapar.
  function actionOf(event) {
    var submitter = event.submitter;
    if (submitter && submitter.hasAttribute("formaction")) { return submitter.formAction; }
    return event.target.getAttribute("action") || window.location.href;
  }

  // Envía un formulario sin recargar y devuelve el HTML de la respuesta (el servidor manda el trozo).
  function submit(event) {
    event.preventDefault();
    var form = event.target;
    return fetch(withFragment(actionOf(event)), {
      method: "POST", body: new FormData(form, event.submitter), credentials: "same-origin",
    }).then(function (r) { return r.text(); });
  }

  // Dentro de `container`, los formularios se envían sin recargar y la respuesta sustituye al contenedor.
  // Sin JavaScript, los mismos formularios funcionan como siempre (página completa).
  function asyncForms(container) {
    if (!container) { return; }
    container.addEventListener("submit", function (event) {
      submit(event).then(function (html) { swap(container, html); });
    });
  }

  document.addEventListener("DOMContentLoaded", function () { paint(document); markTheme(); });
  // Cualquier botón con data-action="print" imprime la página (la hoja de estilos oculta lo que sobra).
  // Botones con data-scroll-target="id" y data-scroll-step="1"/"-1" desplazan esa tira (flechas en PC; en tablet,
  // la tira se desliza con el dedo sin JavaScript, con el desplazamiento nativo).
  // Selector cuadrícula / lista (core/_view_switch.html): la elección se recuerda en este dispositivo («view:<clave>»).
  var VIEWS = ["grid", "list"];
  function setView(collection, view) {
    collection.dataset.view = view;
    document.querySelectorAll('[data-view-for="' + collection.id + '"] [data-view]').forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.view === view ? "true" : "false");
    });
  }
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll(".collection[data-view-key]").forEach(function (c) {
      var saved = "";
      try { saved = localStorage.getItem("ghd_view:" + c.dataset.viewKey) || ""; } catch (err) { /* sin almacenamiento */ }
      // Sin elección guardada, la de la pantalla (Personal empieza en lista): los botones marcan la que se ve
      setView(c, VIEWS.indexOf(saved) !== -1 ? saved : c.dataset.view);
    });
  });

  document.addEventListener("click", function (event) {
    if (event.target.closest("[data-action=print]")) { window.print(); return; }
    var viewButton = event.target.closest("[data-view-for] [data-view]");
    if (viewButton) {
      var collection = document.getElementById(viewButton.closest("[data-view-for]").dataset.viewFor);
      if (collection && VIEWS.indexOf(viewButton.dataset.view) !== -1) {
        setView(collection, viewButton.dataset.view);
        try { localStorage.setItem("ghd_view:" + collection.dataset.viewKey, viewButton.dataset.view); } catch (err) { /* solo esta vez */ }
      }
      return;
    }
    // Filas con data-href (tablas como la de eventos): se toca la fila entera para abrir su ficha, como en auryapp.
    // Los enlaces, botones y formularios de la fila hacen lo suyo. Solo direcciones de esta misma app («/…»).
    var row = event.target.closest("tr[data-href]");
    if (row && !event.target.closest("a, button, form, input, select, textarea, summary, label")) {
      var href = row.dataset.href;
      if (href.charAt(0) === "/" && href.charAt(1) !== "/") { window.location.href = href; }
      return;
    }
    var themeButton = event.target.closest("[data-theme-choice]");
    if (themeButton) {
      var choice = themeButton.dataset.themeChoice;
      try { if (choice) { localStorage.setItem(THEME_KEY, choice); } else { localStorage.removeItem(THEME_KEY); } } catch (err) { /* sin almacenamiento: solo esta vez */ }
      applyTheme(choice);
      markTheme();
      var group = themeButton.closest("details"); if (group) { group.open = false; }
      var menu = themeButton.closest("details.user-menu"); if (menu) { menu.open = false; }
      return;
    }
    // Botones con data-toggle="id": muestran u ocultan ese bloque (Añadir rango); al abrirlo, el cursor va a su campo
    var toggler = event.target.closest("[data-toggle]");
    if (toggler) {
      var block = document.getElementById(toggler.dataset.toggle);
      if (block) {
        block.hidden = !block.hidden;
        var field = block.querySelector("input:not([type=hidden])");
        if (!block.hidden && field) { field.focus(); }
      }
      return;
    }
    var arrow = event.target.closest("[data-scroll-target]");
    if (arrow) {
      var strip = document.getElementById(arrow.dataset.scrollTarget);
      if (strip) { strip.scrollBy({ left: Number(arrow.dataset.scrollStep) * strip.clientWidth * 0.8, behavior: "smooth" }); }
    }
  });

  // Formularios con data-autosubmit (filtro «Mostrar» del resumen de mesas): se envían solos al cambiar una casilla
  document.addEventListener("change", function (event) {
    var form = event.target.closest("form[data-autosubmit]");
    if (form) { form.requestSubmit(); }
  });

  // Los desplegables del menú de usuario y de «Gestión» se cierran al tocar fuera o con Escape (un <details> no lo hace solo)
  var AUTO_CLOSE = "details.user-menu[open], details.manage-menu[open]";
  document.addEventListener("click", function (event) {
    document.querySelectorAll(AUTO_CLOSE).forEach(function (menu) { if (!menu.contains(event.target)) { menu.open = false; } });
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") { document.querySelectorAll(AUTO_CLOSE).forEach(function (menu) { menu.open = false; }); }
  });

  // Un desplegable cuyo botón queda a la derecha de una pantalla estrecha (móvil) se saldría: se abre hacia la izquierda
  // («toggle» no sube por el documento: se escucha en la fase de captura)
  document.addEventListener("toggle", function (event) {
    var list = event.target.open && event.target.querySelector(".plan-menu-list, .cal-menu-list");
    if (!list) { return; }
    list.classList.remove("menu-end");
    var width = document.documentElement.clientWidth, box = list.getBoundingClientRect();
    if (box.right > width && event.target.getBoundingClientRect().right >= box.width) { list.classList.add("menu-end"); }
  }, true);

  // App instalable (spec 13): el service worker (core/pwa.py) solo guarda estáticos y avisa sin conexión
  if (false) {  // demo: sin service worker
    window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });
  }

  return { paint: paint, swap: swap, withFragment: withFragment, submit: submit, asyncForms: asyncForms };
})();
