# SESSIONS — gestion-hosteleria-demo (lo último arriba)

## 2-dic-2026 — la app trae el aviso del candado, el plano quieto bajo el dedo y el doble toque (Opus)
**Hecho:** arreglados en la app (`editor.js`, `app.css`; y «1 celíaco» en el resumen) y la demo regenerada. Quitado de
`demo.js` y `demo.css` lo que los hacía aquí (aviso del plano, retener la franja, `demo-pulse`, `demo-hold`). Las
pruebas pasan a buscar `.plan-hint` y `plan-pulse`, y a la fecha de generación nueva (2-dic: la demo es la foto del día).
`tables.js`: los totales del resumen, «1 celíaco» como la app (lo cazó la comparación con Django). Todas en verde.
**Siguiente:** que Nando pruebe el doble toque en su tablet, en la demo pública.

## 1-dic-2026 — paso 7: revisión en tablet y móvil (Opus)
**Hecho:** las 15 pantallas en tablet (horizontal y vertical) y móvil (390 y 360) con dedo: nada se sale por la derecha,
el aviso de 24 h en todas, sin errores ni peticiones fuera. Con el dedo en el móvil: candados (módulo, «Cerrar sesión»,
«Gestión», «Guardar PDF») enteros en pantalla; crear evento y recargar; vista previa e «Info mesa» caben; «Editar mesas»
guarda. Privacidad: sin claves, rutas ni datos; 326 enlaces sin rotos; `tools/ref` nunca en git. `audit`: git y Python
limpios; los avisos de JavaScript son falsos positivos (probado: `__proto__` en la URL no contamina nada). 28/28.
**Encontrado y arreglado en la app** (y la demo regenerada): el desplegable «Espacio» del plano se cortaba en el móvil.
**Aprendido:** lo de dentro de un `<details>` cerrado sigue midiendo en `getBoundingClientRect`; para saber si se ve,
`checkVisibility()`.
**Siguiente:** subir (con el «súbelo» de Nando) y actualizar la ficha de freeCodeCamp.

## 1-dic-2026 — paso 6: resumen, «Editar mesas» y exportar con candado (Sonnet)
**Hecho:** `plan-summary.html` y `plan-tables.html` desde datos (`assets/tables.js`): resumen con rangos, filtro
«Mostrar» y totales; «Editar mesas» guarda como la app (todas o ninguna, «Mesas guardadas.», casilla vacía = 0).
Exportar e imprimir (imagen, PDF, imprimir del plano; resumen y escaleta) enseñan el candado sin hacer nada
(`demo.js`). `events.js` tiene ahora `planState` (qué plano es y qué tiene), que usan `plan.js` y `tables.js`.
Control: las 30 pantallas de Django y una variante, iguales; sin el candado, esos botones sí descargan e imprimen.
31/31; las anteriores repetidas.
**Decidido:** «Editar mesas» funciona (es crear con el canvas). Ctrl+P del navegador no se puede impedir.
**Siguiente:** paso 7 (Opus), revisión final en tablet y móvil y publicación.

## 1-dic-2026 — 5e: el panel (Opus). Paso 5 terminado
**Hecho:** el panel pasa a una plantilla (`index.html?day=…&zone=…`) que `assets/dashboard.js` rellena desde los datos:
la tira de próximos días (60 días, personas sin repetir por evento), el día elegido por zonas con las tarjetas de
montaje del 5d (que vuelven a ese día) y los módulos «Calendario» (esta semana) y «Eventos» (este mes y los próximos),
con lo creado por el visitante y sin cancelados ni papelera. Control: las 16 versiones del panel de Django iguales;
sin `dashboard.js`, distinta. 13/13; las anteriores repetidas sin fallos.
**Queda (anotado en PLAN):** lo demás del panel es la foto del día de generar.
**Siguiente:** paso 6 (Sonnet): resumen de mesas y exportar/imprimir con candado al ejecutar.

## 1-dic-2026 — 5d: escaleta y montaje (Opus)
**Hecho:** «Escaleta y montaje» (`event-parts.html?id=`), añadir y cambiar bloque (`part-new.html?id=`,
`part-edit.html?parte=`) desde datos, con `assets/parts.js`: la tarjeta de montaje de la app con sus avisos (choque de
espacio, aforo, «Día X de N», quién libra ese día), servicios, rangos, gente (del personal o extra, uno de los dos),
«montaje listo» y quitar bloque (con sus planos), con las comprobaciones y mensajes de la app. Las acciones de rangos y
gente de la ficha pasan a `parts.js` (vuelven a donde dice «next», como la app). Los días libres se cuentan desde el día
en que se fijaron las fechas guardadas (`base`). El generador saca también una variante (montaje listo, gente sin rango,
un extra, alguien que libra, un servicio con detalles y todas las notas) en una transacción que se deshace.
Control: las 36 pantallas de Django y la variante, iguales. 33/33; las anteriores repetidas sin fallos.
**Siguiente:** 5e, el panel.

## 1-dic-2026 — 5c: nuevo evento, editar y papelera (Opus)
**Decidido (Nando, al irse a comer):** hacer 5c, 5d y 5e con Opus y subir cada uno al terminarlo.
**Hecho:** `assets/manage.js`: nuevo evento y editar con las comprobaciones y los mensajes de la app (obligatorio,
largo, teléfono, correo, tipo y estado); papelera desde la lista y la ficha, restaurar y borrar del todo (con sus planos);
los avisos de la app («Evento restaurado.») en `sessionStorage` (`ghd_flash`), una sola vez. El generador saca
«Nuevo evento», la papelera y las plantillas de editar y borrar del todo; para las dos últimas manda un evento a la
papelera un momento en su instalación desechable. Control: las 11 pantallas de editar, la papelera con uno dentro (con
su hora) y «Borrar del todo», iguales a Django. 29/29; las anteriores repetidas (las que esperaban candado en editar,
nuevo y papelera, cambiadas a comprobar que funcionan).
**Siguiente:** 5d, escaleta y montaje.

## 1-dic-2026 — 5b: la ficha y el plano de cualquier bloque (Opus)
**Publicada** la demo (con el «súbelo» de Nando, estado 1–4 + 5a): repo público y GitHub Pages; la portada ya sirve
para freeCodeCamp.
**Hecho:** las 67 fichas y planos fijos pasan a dos plantillas, `event.html?id=…&parte=…&plan=…` y `plan.html?parte=…`,
que `assets/event.js` rellena desde los datos (fechas cerca de hoy). Rangos y gente funcionan como en la app (añadir,
editar, quitar; al quitar un rango, su gente y sus mesas quedan sin rango). `plan.js` toma el dibujo de cualquier
bloque desde los datos; los formularios que funcionan se apuntan en `DemoActions` (`store.js`) y, si hay plano, esperan
a que termine de guardar. Control: las 67 páginas de Django (`tools/ref`) iguales a las de la demo el día de generar;
sin `event.js`, distinta. 50/50; pasos 1–4, salto y 5a repetidos sin fallos.
**Siguiente:** 5c, nuevo evento, editar y papelera.

## 1-dic-2026 — 5a: Eventos desde datos (Opus)
**Decidido (Nando, «me quedo con todos tus consejos»):** Eventos se pinta en el navegador desde datos, con fechas
relativas a hoy; papelera como la app; el panel incluye lo creado. Paso 5 en 5a–5e (~1.000 líneas, el doble de lo
estimado). Portada `preview.png` en rojo granate (también en `_imagenes-proyectos`).
**Hecho:** `capture.py` exporta `static/demo-data.js` (días desde hoy) y marca cada pantalla (`data-demo-view`);
`assets/events.js` pinta la lista de próximos y pasados. Control: el día de generar, 11 de 11 filas iguales a Django; 10
días después, las mismas filas 10 días más tarde. 17/17; pasos 1–4 y salto repetidos sin fallos.
**Siguiente:** 5b, la ficha del evento.

## 1-dic-2026 — paso 4: las 24 horas y el aviso (Sonnet)
**Hecho:** `assets/store.js`, almacén común con plazo de 24 h desde el primer cambio; el generador pone él y el aviso
«Esto es una demo: lo que crees se borrará en 24 h» en las 96 pantallas (única diferencia en lo generado). 31/31
adelantando el reloj; con un almacén ingenuo (control) fallan 8. Repetidas las anteriores: pasos 1, 2 (39/39),
3 (40/40) y salto (36/36).
**Decidido:** el tema no caduca (es una preferencia). A Nando no le importa publicar los comentarios del código.
**Aprendido:** caducar solo al cargar no basta: una pestaña abierta vuelve a guardar lo vencido con otro plazo.
**Siguiente:** paso 5 (con Opus), crear y editar eventos y sus partes.

## 1-dic-2026 — arreglado el salto de la mesa (Sonnet)
**Hecho:** la franja de colores se queda como está mientras dura el toque en el plano (`demo.js`, `demo.css`). Control
sin el arreglo: 0/10; con él, 10/10 (ordenador, tablet, móvil y una pantalla tan alta que no se desplaza) y 36/36 en
total. Pasos 1, 2 (39/39, ya sin tocar la mesa antes de arrastrar) y 3 (40/40) repetidos.
**Decidido (Nando):** se arregla en la demo; en la app se anota para analizarlo, junto con el aviso del candado.
**Aprendido:** compensar solo con desplazamiento no vale si la página no se puede desplazar; no mover nada mientras el
dedo está puesto vale siempre.
**Siguiente:** paso 4, las 24 horas y el aviso.

## 1-dic-2026 — paso 3: el plano guarda en el navegador (Sonnet)
**Hecho:** `assets/plan.js` contesta a las dos peticiones del editor con las reglas del servidor (casilla vacía = 0,
enteros de 0 a 999, datos que se pierden al borrar y vuelven con «deshacer») y hace plano nuevo, renombrar y borrar. El
generador lo pone delante de `editor.js` en las 67 páginas con plano (única diferencia en lo generado). 40/40 en navegador
sin red; pasos 1 y 2 repetidos (39/39 en el 2).
**Corregido en las pruebas:** creaba una ventana «Borrar plano» que la página ya traía (solo faltaba el botón).
**Encontrado, sin arreglar:** la mesa salta al arrastrarla sin tocarla antes (ver PLAN). No lo detectaban las pruebas con
ratón porque recalculaban las coordenadas **después** de pulsar.
**Aprendido:** una prueba tiene que apuntar como una persona: las coordenadas se fijan antes de tocar.
**Siguiente:** decidir lo del salto; paso 4, las 24 horas y el aviso.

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
