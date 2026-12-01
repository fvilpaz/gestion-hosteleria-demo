"""Saca las pantallas de la app real (con datos inventados) como HTML estático. Se ejecuta DENTRO del contenedor
desechable que crea generate.sh: usa el cliente de pruebas de Django, sin abrir ningún servidor."""
import os
import re
import shutil
import sys
from collections import deque
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urljoin, urlsplit

sys.path.insert(0, "/app")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django  # noqa: E402

django.setup()

from django.contrib.auth import get_user_model  # noqa: E402
from django.test import Client  # noqa: E402

OUT = Path(sys.argv[1])
APP_STATIC = Path("/app/staticfiles")
BASE = "http://demo.invalid"
# Solo estas pantallas se generan; cualquier otro enlace interno queda marcado como cerrado (data-locked)
ALLOWED = [r"/", r"/events/", r"/events/\d+/", r"/events/\d+/parts/", r"/plans/parts/\d+/", r"/events/new/",
           r"/events/trash/", r"/events/\d+/edit/", r"/events/\d+/purge/", r"/events/\d+/parts/new/",
           r"/events/parts/\d+/edit/", r"/plans/parts/\d+/summary/", r"/plans/parts/\d+/tables/"]
# Cambios en las COPIAS del JavaScript. En fvilpaz.github.io todas las apps comparten almacenamiento: prefijo ghd_.
# Cada texto tiene que existir: si la app cambia, la generación falla en vez de publicar algo a medias.
JS_CHANGES = {
    "core/app.js": [
        ('THEME_KEY = "gh-theme"', 'THEME_KEY = "ghd_theme"'),
        ('localStorage.getItem("theme") || ""', '""'),
        ('localStorage.getItem("view:" +', 'localStorage.getItem("ghd_view:" +'),
        ('localStorage.setItem("view:" +', 'localStorage.setItem("ghd_view:" +'),
        ('if ("serviceWorker" in navigator) {', 'if (false) {  // demo: sin service worker'),
    ],
    "floorplans/editor.js": [
        ('CLIP = "planClipboard", CLIP_FROM = "planClipboardFrom"',
         'CLIP = "ghd_planClipboard", CLIP_FROM = "ghd_planClipboardFrom"'),
    ],
}
FOOTER = """<footer class="demo-footer no-print">
  <span>Gestión Hostelería &copy; 2026 · <strong>Fernando Vilas Paz</strong></span>
  <div class="demo-footer-links">
    <a href="https://github.com/fvilpaz" target="_blank" rel="noopener">GitHub</a>
    <a href="https://www.linkedin.com/in/fernando-vilas-paz-1626901a9" target="_blank" rel="noopener">LinkedIn</a>
    <a href="https://fvilpaz.github.io/cv/" target="_blank" rel="noopener">CV</a>
  </div>
</footer>
<script src="assets/demo.js"></script>
"""

VIEWS = [(r"/events/new/", "new"), (r"/events/trash/", "trash"), (r"/events/\d+/edit/", "edit"),
         (r"/events/\d+/purge/", "purge"), (r"/events/\d+/parts/new/", "part-new"),
         (r"/events/parts/\d+/edit/", "part-edit"), (r"/plans/parts/\d+/summary/", "summary"),
         (r"/plans/parts/\d+/tables/", "tables"), (r"/", "index"), (r"/events/", "events"), (r"/events/\d+/", "event"), (r"/events/\d+/parts/", "parts"),
         (r"/plans/parts/\d+/", "plan")]
NOTICE = """
<p class="demo-notice no-print" role="note">Esto es una demo: lo que crees se borrará en 24 h</p>"""

pending, seen, assets = deque(), set(), set()


def asset(url):
    """/static/x y /theme.css pasan a rutas relativas; se apunta qué archivos hay que copiar."""
    parts = urlsplit(url)
    if parts.path == "/theme.css":
        return "static/theme.css"
    if not parts.path.startswith("/static/"):
        raise SystemExit(f"Recurso no previsto: {url}")
    assets.add(parts.path.removeprefix("/static/"))
    return parts.path.lstrip("/") + (f"?{parts.query}" if parts.query else "")


def page_name(path, query):
    slug = path.strip("/").replace("/", "-") or "index"
    return slug + "".join(f"-{key}-{value}" for key, value in query) + ".html"


# La ficha de un evento y el plano de un bloque son UNA página cada una (event.html y plan.html): el navegador las pinta
# desde los datos (assets/event.js). Qué evento, bloque y plano va en la dirección, siempre en este orden.
TEMPLATES = {r"/events/(\d+)/": ("event.html", "id"), r"/plans/parts/(\d+)/": ("plan.html", "parte"),
             r"/events/(\d+)/edit/": ("event-edit.html", "id"), r"/events/(\d+)/purge/": ("event-purge.html", "id"),
             r"/events/(\d+)/parts/": ("event-parts.html", "id"), r"/events/(\d+)/parts/new/": ("part-new.html", "id"),
             r"/events/parts/(\d+)/edit/": ("part-edit.html", "parte"), r"/": ("index.html", None),
             r"/plans/parts/(\d+)/summary/": ("plan-summary.html", "parte"),
             r"/plans/parts/(\d+)/tables/": ("plan-tables.html", "parte")}
QUERY_KEYS = {"index.html": ["day", "zone"]}  # las del panel; las demás, «parte» y «plan»
template_source = {}  # página de la app con la que se hace cada plantilla (la elige main())


def template_link(path, query, current):
    for pattern, (page, key) in TEMPLATES.items():
        found = re.fullmatch(pattern, path)
        if found:
            values = dict(query)
            keys = ([(key, found[1])] if key else []) + [(k, values.get(k)) for k in QUERY_KEYS.get(page, ["parte", "plan"])]
            back = link(values["next"], current) if values.get("next") else None
            unique = list(dict(k for k in keys if k[1]).items())  # en plan.html, «parte» ya es la del camino
            query_text = urlencode(unique + ([("next", back)] if back and back != "#" else []))
            return page + ("?" + query_text if query_text else "")
    return None


def link(url, current):
    """El archivo estático de un enlace interno, o None si esa pantalla no está en la demo."""
    parts = urlsplit(urljoin(BASE + current, url))
    if not any(re.fullmatch(pattern, parts.path) for pattern in ALLOWED):
        return None
    full = parse_qsl(parts.query)
    query = sorted((k, v) for k, v in full if k != "next")
    path = parts.path + (f"?{urlencode(query)}" if query else "")
    if path not in seen:  # las fichas y los planos también se piden: de ellos salen enlaces y las referencias
        seen.add(path)
        pending.append((path, page_name(parts.path, query)))
    target = template_link(parts.path, full, current) or page_name(parts.path, query)
    return target + (f"#{parts.fragment}" if parts.fragment else "")


class Rewriter(HTMLParser):
    def __init__(self, current):
        super().__init__(convert_charrefs=False)
        self.current, self.out, self.topbar = current, [], False

    def tag(self, tag, attrs, end):
        new = dict(attrs)
        if tag == "body":  # qué pantalla es: assets/events.js decide con esto qué pinta
            path, _sep, query = self.current.partition("?")
            new["data-demo-view"] = next((name for pattern, name in VIEWS if re.fullmatch(pattern, path)), "")
            if "past=1" in query:
                new["data-demo-past"] = "1"
        if tag == "header" and new.get("class") == "topbar":
            self.topbar = True
        if tag == "script" and new.get("src", "").endswith("/floorplans/editor.js"):
            self.out.append('<script src="assets/plan.js"></script>\n')  # tiene que ir ANTES que el editor
        if tag == "link" and new.get("rel") in ("manifest", "apple-touch-icon"):
            return  # la demo no es instalable
        if tag == "input" and new.get("name") == "csrfmiddlewaretoken":
            new["value"] = ""  # el campo se queda (editor.js lo lee), sin ningún valor
        for name in ("action", "formaction"):  # ningún formulario envía a ningún sitio
            if name in new:
                new["data-demo-" + name] = urlsplit(urljoin(BASE + self.current, new.pop(name) or "")).path[1:]
        for name in ("data-save-url", "data-table-url"):  # el paso del plano interceptará estas dos
            if name in new:
                new[name] = "demo-api" + new[name]
        if "src" in new:
            new["src"] = asset(new["src"])
        if "data-href" in new:
            new["data-href"] = link(new["data-href"], self.current) or "#"
        href = new.get("href")
        if href and tag == "link":
            new["href"] = asset(href)
        elif href and not href.startswith("#") and not urlsplit(href).scheme:
            target = link(href, self.current)
            new["href"] = target or "#"
            if not target:
                new["data-locked"] = ""
        if new == dict(attrs):
            self.out.append(self.get_starttag_text())
            return
        text = "".join(f" {k}" if v is None else f' {k}="{escape(v)}"' for k, v in new.items())
        self.out.append(f"<{tag}{text}{end}>")

    def handle_starttag(self, tag, attrs):
        self.tag(tag, attrs, "")

    def handle_startendtag(self, tag, attrs):
        self.tag(tag, attrs, " /")

    def handle_endtag(self, tag):
        if tag == "head":
            self.out.append('<link rel="stylesheet" href="assets/demo.css">\n')
            self.out.append('<script src="assets/store.js"></script>\n')  # antes que plan.js, que lo usa
        if tag == "body":
            self.out.append(FOOTER)
        self.out.append(f"</{tag}>")
        if tag == "main":  # con la página ya leída y ANTES que el plano (plan.js y editor.js van después)
            self.out.append('\n<script src="static/demo-data.js"></script>\n<script src="assets/events.js"></script>'
                            '\n<script src="assets/event.js"></script>\n<script src="assets/manage.js"></script>'
                            '\n<script src="assets/parts.js"></script>\n<script src="assets/dashboard.js"></script>'
                            '\n<script src="assets/tables.js"></script>')
        if tag == "header" and self.topbar:  # el aviso de las 24 h, justo debajo de la barra de arriba
            self.out.append(NOTICE)
            self.topbar = False

    def handle_data(self, data):
        self.out.append(data)

    def handle_entityref(self, name):
        self.out.append(f"&{name};")

    def handle_charref(self, name):
        self.out.append(f"&#{name};")

    def handle_decl(self, decl):
        self.out.append(f"<!{decl}>")


def copy_static():
    for name in sorted(assets):
        source, target = APP_STATIC / name, OUT / "static" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        if name in JS_CHANGES:
            text = target.read_text(encoding="utf-8")
            for old, new in JS_CHANGES[name]:
                if old not in text:
                    raise SystemExit(f"{name}: ya no existe «{old}»")
                text = text.replace(old, new)
            target.write_text(text, encoding="utf-8")
        if name.endswith(".css"):  # las fuentes que pide el CSS (iconos)
            for ref in re.findall(r"url\([\"']?([^)\"'?#]+)", source.read_text(encoding="utf-8")):
                if not ref.startswith("data:"):
                    font = (source.parent / ref).resolve()
                    copy = OUT / "static" / font.relative_to(APP_STATIC)
                    copy.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(font, copy)


def export_data():
    """Los datos de ejemplo para que el navegador pinte Eventos (assets/events.js). Las fechas van como días desde
    hoy: el navegador las pone cerca del día en que se mira, no del día en que se generó la demo."""
    import json

    from django.utils import timezone

    from events.models import Event, EventType, PartType, ServiceType, SetupType, SpaceCapacity
    from floorplans.views import plan_data
    from scheduling.models import Shift
    from spaces.models import Space
    from staff.models import Employee

    today = timezone.localdate()
    offset = lambda day: (day - today).days  # noqa: E731
    hhmm = lambda t: t.strftime("%H:%M") if t else ""  # noqa: E731
    events = []
    for event in Event.objects.order_by("created_at", "pk"):
        parts = []
        for part in event.parts.order_by("date", "start_time", "pk"):
            parts.append({
                "id": part.pk, "part_type": part.part_type_id, "day": offset(part.date),
                "start": hhmm(part.start_time), "end": hhmm(part.end_time), "space": part.space_id,
                "guests": part.guests, "setup_type": part.setup_type_id, "setup_ready": part.setup_ready,
                **{name: getattr(part, name) for name in ("furniture_notes", "setup", "av_notes", "fb_notes", "menu_notes",
                                                          "dietary_notes", "housekeeping_notes", "setup_minutes",
                                                          "breakdown_minutes")},
                "stations": [{"id": s.pk, "name": s.name, "position": s.position} for s in part.stations.all()],
                "staff": [{"id": m.pk, "employee": m.employee_id, "external_name": m.external_name, "role": m.role,
                           "station": m.station_id} for m in part.staff.order_by("pk")],
                "services": [{"id": s.pk, "service_type": s.service_type_id, "time": hhmm(s.time), "details": s.details}
                             for s in part.services.all()],
                "plans": [{"id": plan.pk, "name": plan.name, "position": plan.position, **plan_data(plan)}
                          for plan in part.floor_plans.all()],
            })
        events.append({
            "id": event.pk, "deleted": event.deleted_at is not None, "parts": parts,
            **{name: getattr(event, name) for name in ("client_name", "client_phone", "client_email", "status", "notes",
                                                       "manager", "reference", "project_manager")},
            "event_type": event.event_type_id,
        })
    data = {
        "events": events,
        "event_types": [{"id": t.pk, "name": t.local_name, "color": t.color} for t in EventType.objects.all()],
        "part_types": [{"id": t.pk, "name": t.local_name} for t in PartType.objects.all()],
        "setup_types": [{"id": t.pk, "name": t.local_name, "label": str(t), "description": t.local_description}
                        for t in SetupType.objects.all()],
        "service_types": [{"id": t.pk, "label": str(t), "category": t.category} for t in ServiceType.objects.all()],
        "spaces": [{"id": s.pk, "name": s.name, "color": s.color, "location": s.local_location, "active": s.active,
                    "position": s.position} for s in Space.objects.all()],
        "capacities": [{"space": c.space_id, "setup_type": c.setup_type_id, "max": c.max_guests}
                       for c in SpaceCapacity.objects.all()],
        "employees": [{"id": e.pk, "name": str(e), "first_name": e.first_name, "role": str(e.role), "active": e.active}
                      for e in Employee.objects.select_related("role")],
        "days_off": [{"employee": s.employee_id, "day": offset(s.date), "status": s.status.local_name}
                     for s in Shift.objects.filter(status__counts_as_work=False).select_related("status")],
    }
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    (OUT / "static" / "demo-data.js").write_text(
        "// Generado por tools/capture.py: datos INVENTADOS. Fechas en días desde hoy («day»).\n"
        f"window.DEMO_DATA = {text};\n", encoding="utf-8")
    return len(events)


def capture(client, path, name):
    """Una pantalla de la app, reescrita para la demo y comprobada."""
    response = client.get(path)
    if response.status_code != 200:
        raise SystemExit(f"{path} respondió {response.status_code}")
    rewriter = Rewriter(path)
    rewriter.feed(response.content.decode())
    rewriter.close()
    html = "".join(rewriter.out)
    leftover = re.search(r'\s(?:href|src|action|data-href|data-[a-z-]*url)="/[^"]*"', html)
    if leftover:
        raise SystemExit(f"{name}: queda una ruta absoluta: {leftover.group()}")
    if 'id="plan-editor"' in html and "assets/plan.js" not in html:
        raise SystemExit(f"{name}: tiene plano pero no se ha puesto assets/plan.js")
    if html.count('class="demo-notice') != 1 or "assets/store.js" not in html or "assets/manage.js" not in html:
        raise SystemExit(f"{name}: le falta el aviso de las 24 h o los scripts de la demo")
    return html


def capture_trashed(client, event_id):
    """«Borrar del todo» solo existe con un evento en la papelera: se manda uno un momento (en esta instalación
    desechable), se sacan esa página (la plantilla) y la papelera con él (para comparar) y se restaura."""
    from django.utils import timezone

    from events.models import Event

    event = Event.objects.get(pk=event_id)
    event.deleted_at = timezone.now()
    event.save(update_fields=["deleted_at"])
    (OUT / "_ref" / "deleted-at.txt").write_text(event.deleted_at.isoformat(), encoding="utf-8")
    purge = capture(client, f"/events/{event_id}/purge/", "event-purge.html")
    (OUT / "event-purge.html").write_text(purge, encoding="utf-8")
    (OUT / "_ref" / f"events-{event_id}-purge.html").write_text(purge, encoding="utf-8")
    trash = capture(client, "/events/trash/", "events-trash.html")
    (OUT / "_ref" / "events-trash.html").write_text(trash, encoding="utf-8")
    event.deleted_at = None
    event.save(update_fields=["deleted_at"])
    return 1


def capture_variant(client, user, part_id):
    """Lo que los ejemplos no traen, para comparar «Escaleta y montaje»: montaje listo, un rango quitado (su gente
    queda suelta), un extra de fuera, un servicio con detalles y todas las notas. Dentro de una transacción que se
    deshace: los datos de la demo no cambian. Lo hecho se apunta en un JSON para repetirlo en el navegador."""
    import json

    from django.db import transaction
    from django.utils import timezone

    from events.models import EventPart, EventStaff, PartService, ServiceType

    with transaction.atomic():
        part = EventPart.objects.get(pk=part_id)
        notes = {"furniture_notes": "Mesas altas y sofás", "setup": "Barra a la izquierda\nDJ al fondo",
                 "av_notes": "Micro inalámbrico", "fb_notes": "Cava de bienvenida", "housekeeping_notes": "Limpiar a las 18:00",
                 "breakdown_minutes": 45}
        for name, value in notes.items():
            setattr(part, name, value)
        part.setup_ready, part.setup_ready_by, part.setup_ready_at = True, user, timezone.now()
        part.save()
        removed = part.stations.order_by("position", "pk").first()
        removed_pk = removed.pk  # después de borrarlo ya no lo tiene
        removed.delete()
        kept = part.stations.order_by("position", "pk").first()
        extra = EventStaff.objects.create(part=part, external_name="Extra de prueba", role="", station=kept)
        from scheduling.models import Shift  # alguien del personal que ese día libra: sale «ese día: …»
        free = (Shift.objects.filter(date=part.date, status__counts_as_work=False)
                .exclude(employee__in=part.staff.exclude(employee=None).values("employee")).order_by("employee_id").first())
        resting = EventStaff.objects.create(part=part, employee=free.employee, role="Apoyo", station=kept)
        service = PartService.objects.create(part=part, service_type=ServiceType.objects.order_by("pk").last(),
                                             details="Dos pantallas")
        (OUT / "_ref" / "variante.json").write_text(json.dumps({
            "part": part.pk, "event": part.event_id, "notes": notes, "ready_at": part.setup_ready_at.isoformat(),
            "removed_station": removed_pk, "extra": {"id": extra.pk, "station": kept.pk},
            "resting": {"id": resting.pk, "employee": free.employee_id, "station": kept.pk},
            "service": {"id": service.pk, "service_type": service.service_type_id, "details": service.details},
        }), encoding="utf-8")
        page = capture(client, f"/events/{part.event_id}/parts/", "events-parts-variante.html")
        (OUT / "_ref" / "events-parts-variante.html").write_text(page, encoding="utf-8")
        transaction.set_rollback(True)


def capture_tables_variant(client, part_id):
    """Para comparar el resumen y «Editar mesas» con lo que los ejemplos no traen: datos en varias mesas (rangos,
    menús, celíacos, alérgicos, notas) y un rango sin gente. También en una transacción que se deshace."""
    import json

    from django.db import transaction

    from events.models import EventPart, EventStation

    with transaction.atomic():
        part = EventPart.objects.get(pk=part_id)
        plan = part.floor_plans.order_by("position", "pk").first()
        stations = list(part.stations.order_by("position", "pk"))
        empty = EventStation.objects.create(part=part, name="Rango vacío", position=9)
        tables = list(plan.items.filter(kind="cocktail_table").order_by("pk"))
        wanted = [  # (posición de la mesa, datos). Nombres 2 y 10: orden natural («Alta 2» antes que «Alta 10»)
            (9, {"station": stations[1].pk, "guests": 8, "meat": 5, "fish": 3, "coeliac": 1, "allergic": 2}),
            (1, {"station": stations[1].pk, "guests": 6, "vegetarian": 1, "children": 2, "coeliac": 2}),
            (4, {"station": stations[0].pk, "guests": 4, "allergic": 1, "notes": "Sin lactosa"}),
            (5, {"station": None, "guests": 2, "notes": "Junto a la ventana"}),
            (0, {"station": empty.pk}),
        ]
        info = {}
        for index, data in wanted:
            item = tables[index]
            for name, value in data.items():
                setattr(item, "station_id" if name == "station" else name, value)
            item.save()
            info[item.uid] = {"guests": 0, "meat": 0, "fish": 0, "vegetarian": 0, "children": 0, "coeliac": 0,
                              "allergic": 0, "notes": "", **data}
        (OUT / "_ref" / "mesas-variante.json").write_text(json.dumps({
            "part": part.pk, "event": part.event_id, "plan": plan.pk, "info": info,
            "empty_station": {"id": empty.pk, "name": empty.name, "position": empty.position},
        }), encoding="utf-8")
        for name, path in [
            ("resumen-variante.html", f"/plans/parts/{part.pk}/summary/?kinds=cocktail_table&plan={plan.pk}"),
            ("resumen-vacio.html", f"/plans/parts/{part.pk}/summary/?plan={plan.pk}"),
            ("mesas-variante.html", f"/plans/parts/{part.pk}/tables/?plan={plan.pk}"),
        ]:
            (OUT / "_ref" / name).write_text(capture(client, path, name), encoding="utf-8")
        transaction.set_rollback(True)


def main():
    user = get_user_model().objects.create_superuser("demo", password=None, first_name="Demo")
    client = Client()
    client.force_login(user, backend="django.contrib.auth.backends.ModelBackend")
    (OUT / "static").mkdir(parents=True)
    (OUT / "_ref").mkdir()
    # Las plantillas salen del primer bloque con rangos y plano (así traen todas las piezas que hay que rellenar)
    from events.models import EventPart
    part = (EventPart.objects.filter(event__deleted_at__isnull=True, floor_plans__isnull=False, stations__isnull=False)
            .order_by("event_id", "date", "start_time", "pk").first())
    template_source.update({f"/events/{part.event_id}/?parte={part.pk}": "event.html",
                            f"/plans/parts/{part.pk}/": "plan.html", f"/events/{part.event_id}/edit/": "event-edit.html",
                            f"/events/{part.event_id}/parts/": "event-parts.html",
                            f"/events/{part.event_id}/parts/new/": "part-new.html",
                            f"/events/parts/{part.pk}/edit/": "part-edit.html", "/": "index.html",
                            f"/plans/parts/{part.pk}/summary/": "plan-summary.html",
                            f"/plans/parts/{part.pk}/tables/": "plan-tables.html"})
    link("/", "/")
    for path in template_source:
        link(path, "/")
    pages = 0
    while pending:
        path, name = pending.popleft()
        html = capture(client, path, name)
        if any(re.fullmatch(pattern, path.partition("?")[0]) for pattern in TEMPLATES):
            # Ficha, plano o editar: tal como lo pinta Django, solo para comparar (tools/ref, fuera de git). Uno de cada
            # es la plantilla.
            (OUT / "_ref" / name).write_text(html, encoding="utf-8")
            if path not in template_source:
                continue
            name = template_source[path]
        (OUT / name).write_text(html, encoding="utf-8")
        pages += 1
    pages += capture_trashed(client, part.event_id)
    capture_variant(client, user, part.pk)
    capture_tables_variant(client, part.pk)
    (OUT / "static" / "theme.css").write_bytes(client.get("/theme.css").content)
    copy_static()
    exported = export_data()
    print(f"Generadas {pages} pantallas y {len(assets) + 1} estáticos (más las fuentes); {exported} eventos en datos.")


main()
