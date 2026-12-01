# SESSIONS — gestion-hosteleria-demo (lo último arriba)

## 1-dic-2026 — paso 2: candado y aviso del plano cerrado (Sonnet)
**Hecho:** `assets/demo.js` y `demo.css`: un globo común para «🔒 No disponible en la demo» (enlaces cerrados,
formularios y «Subir» documentos) y para el plano cerrado. 38/38 en navegador sin red, con ratón y con dedo simulado
(toque y zoom con dos dedos no avisan), ventanas «En lote», «Celdas» y «Borrar todo» funcionando; pruebas del paso 1
repetidas sin problemas. Probado también por Nando: le gusta.
**Decidido (idea de Nando):** quien arrastra no intuye que hay un candado: se le avisa y se le señala, sin alertas que
corten y sin abrirlo por él.
**Aprendido:** dentro de una ventana `showModal()` el aviso tiene que colgar de la propia ventana o queda tapado.
**Siguiente:** paso 3, guardar el plano en el navegador (dibujo, datos de mesa y planos).

## 1-dic-2026 — paso 1: pantallas generadas desde la app (Sonnet)
**Hecho:** `tools/generate.sh` + `tools/capture.py` (instalación desechable, `demo_refresh`, 96 pantallas); pie, saludo
según la hora y filas que abren su ficha (`assets/`). Verificado en un navegador sin red, sirviendo desde una
subcarpeta: 96 páginas sin errores (control: el 404 provocado sí se detecta), 1488 enlaces locales sin roturas, plano
dibujado, tema guardado solo como `ghd_theme`, sin service worker y sin desborde en tablet vertical ni móvil. Las claves
de la instalación local no aparecen en nada generado y los campos CSRF van vacíos.
**Decidido:** con el candado al tocar el módulo no hace falta generar las demás secciones (menos que publicar y mantener).
**Aprendido:** una web estática congela lo que dependía del servidor (saludo, fechas); `wsl.exe` puede expandir las
variables `$` antes de que lleguen a bash.
**Siguiente:** paso 2, el candado. De momento lo cerrado y los formularios no hacen nada, y al mover algo en el plano
sale «No se ha guardado» (paso 3).
