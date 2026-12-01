# gestion-hosteleria-demo — demo pública (estática)

Escaparate de una app de gestión para hostelería. Sin servidor ni base de datos: pantallas estáticas generadas
desde la app real (repositorio privado, hecho en Django) con **datos inventados**. Irá en GitHub Pages.

## Decisiones que NO se tocan (1-dic-2026)
| Tema | Decisión |
|---|---|
| Qué funciona | Solo **Eventos** y el **plano**. Lo demás enseña «🔒 No disponible en la demo» al tocarlo, sin entrar. |
| Plano cerrado | Al **arrastrar** con el candado cerrado (un toque o dos dedos no) sale «🔒 El plano está cerrado. Toca el botón «Cerrado» para mover las mesas» y el botón parpadea. El candado lo abre el visitante. Nació en la demo; desde el 2-dic viene de la app (`editor.js`). |
| El plano no se mueve bajo el dedo | Mientras dura un toque en el plano, la franja de colores no aparece ni desaparece; al soltar se pone al día y la página se desplaza lo mismo. Nació en la demo; desde el 2-dic viene de la app (`editor.js`). |
| Dentro de un evento | Activos rangos y camareros, servicios y notas por área. Documentos, con candado. Se puede borrar. |
| Exportar e imprimir | Se puede entrar (resumen, vista previa); al ejecutar sale el candado. |
| Datos del visitante | Solo en su navegador, **24 h desde su primer cambio**, con el aviso «Esto es una demo: lo que crees se borrará en 24 h». |
| Almacenamiento | `fvilpaz.github.io` es un dominio compartido: claves con prefijo **`ghd_`**, nunca `localStorage.clear()`, sin service worker. |
| Idioma | Solo castellano. |
| Pie | «Gestión Hostelería © 2026 · Fernando Vilas Paz» + GitHub, LinkedIn y CV. **Sin café.** |
| Privacidad | Aquí no entra código de servidor, claves ni datos reales. |

## Qué se escribe a mano y qué se genera
- **A mano:** `tools/` (generador), `assets/` (lo propio de la demo: `events.js` y `event.js` —pintan la lista,
  la ficha (`event.html?id=`) y la página del plano (`plan.html?parte=`) desde `static/demo-data.js`—, `manage.js`
  (nuevo evento, editar y papelera), `parts.js` (escaleta y montaje, bloques, y lo que contestan los formularios de
  rangos, gente, servicios y «montaje listo»), `dashboard.js` (el panel: «Próximos días» y los módulos Calendario y
  Eventos), `tables.js` (resumen de mesas y «Editar mesas»), `demo.js`, `store.js` —todo lo que crea el visitante pasa por él: es quien lo caduca a las 24 h—, `plan.js` —el «servidor» del plano, que
  copia las reglas de la app y tiene que cargarse antes que `editor.js`— y `demo.css`) y estos documentos.
- **Generado (no editar):** los `*.html` de la raíz y `static/`. `tools/ref/` (fuera de git): cada ficha y plano tal como
  los pinta Django, para comparar en las pruebas.

```
bash tools/generate.sh                      # en Linux/WSL, con Docker en marcha y la app al lado
python -m http.server 8732 --bind 127.0.0.1 # verla en http://localhost:8732
```
El generador usa una instalación desechable propia (contenedores `ghdemo-*`); no toca ninguna otra.

## Forma de trabajar
Un paso de `PLAN.md` cada vez, verificado en un navegador (tablet y móvil) y con un commit. `git add` selectivo.
Rama `main`. **Subir a GitHub, solo con confirmación expresa.**
