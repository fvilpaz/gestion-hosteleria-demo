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
ALLOWED = [r"/", r"/events/", r"/events/\d+/", r"/events/\d+/parts/", r"/plans/parts/\d+/"]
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


def link(url, current):
    """El archivo estático de un enlace interno, o None si esa pantalla no está en la demo."""
    parts = urlsplit(urljoin(BASE + current, url))
    if not any(re.fullmatch(pattern, parts.path) for pattern in ALLOWED):
        return None
    query = sorted((k, v) for k, v in parse_qsl(parts.query) if k != "next")
    path = parts.path + (f"?{urlencode(query)}" if query else "")
    if path not in seen:
        seen.add(path)
        pending.append((path, page_name(parts.path, query)))
    return page_name(parts.path, query) + (f"#{parts.fragment}" if parts.fragment else "")


class Rewriter(HTMLParser):
    def __init__(self, current):
        super().__init__(convert_charrefs=False)
        self.current, self.out, self.topbar = current, [], False

    def tag(self, tag, attrs, end):
        new = dict(attrs)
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


def main():
    user = get_user_model().objects.create_superuser("demo", password=None, first_name="Demo")
    client = Client()
    client.force_login(user, backend="django.contrib.auth.backends.ModelBackend")
    (OUT / "static").mkdir(parents=True)
    link("/", "/")
    pages = 0
    while pending:
        path, name = pending.popleft()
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
        if html.count('class="demo-notice') != 1 or "assets/store.js" not in html:
            raise SystemExit(f"{name}: le falta el aviso de las 24 h o assets/store.js")
        (OUT / name).write_text(html, encoding="utf-8")
        pages += 1
    (OUT / "static" / "theme.css").write_bytes(client.get("/theme.css").content)
    copy_static()
    print(f"Generadas {pages} pantallas y {len(assets) + 1} estáticos (más las fuentes).")


main()
