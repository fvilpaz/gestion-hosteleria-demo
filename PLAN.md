# PLAN — gestion-hosteleria-demo

| Paso | Qué se ve al terminar | Modelo (esfuerzo alto) | Estado |
|---|---|---|---|
| 1 | Panel y pantallas de Eventos y plano, generados desde la app | Sonnet | ✅ |
| 2 | El candado en lo que no está disponible y el aviso del plano cerrado | Sonnet | ✅ |
| 3 | El plano funcionando: dibujar, datos de mesa y guardar | Sonnet | ✅ |
| 4 | Las 24 horas y el aviso | Sonnet | ✅ |
| 5 | Crear y editar eventos y sus partes, con su plano (Eventos se pinta desde datos, fechas relativas a hoy) | **Opus** | 🔲 |
| 5a | Datos de ejemplo exportados y la lista de eventos pintada desde ellos | Opus | ✅ |
| 5b | Ficha del evento: bloques, rangos y camareros, plano de cualquier bloque | Opus | 🔲 |
| 5c | Nuevo evento, editar y papelera (enviar, restaurar, borrar del todo) | Opus | 🔲 |
| 5d | Escaleta y montaje: bloques, servicios, equipo, montaje listo y avisos | Opus | 🔲 |
| 5e | Panel: próximos días, zonas y contadores con lo creado | Opus | 🔲 |
| 6 | Resumen y exportación: se entra, y al ejecutar sale el candado | Sonnet | 🔲 |
| 7 | Revisión final (tablet y móvil), portada 1200×800 y publicación | **Opus** | 🔲 |

## Pendiente de resolver
- ✅ (1-dic) **La mesa saltaba** al arrastrarla sin tocarla antes (la franja de colores empujaba el plano). Arreglado solo
  en la demo (`assets/demo.js`); en la app queda anotado para analizarlo. Si se arregla allí, quitar el parche de aquí.
- **Con el dedo, el doble toque no abre «Nombre»** (con ratón sí). Pasaba igual antes del arreglo. Visto solo con táctil
  simulado; el botón «Nombre» sí está. Anotado en la app para probarlo en una tablet de verdad.
- Con un plano de un **bloque nuevo** (sin plano todavía) no hay ventana de renombrar: tenerlo en cuenta en el paso 5.
- **Candado provisional:** hasta sus pasos, también lo enseñan nuevo, editar y papelera de eventos, rangos y «montaje listo» (5),
  y resumen y «Editar mesas» (6).
- **Exportar aún funciona:** en «Vista previa», imagen, PDF e imprimir ejecutan de verdad; el candado llega en el paso 6.
- **Fechas de los ejemplos:** quedan fijas al día en que se genera. Tienen que salir cercanas a hoy (resolver en el
  paso 5, que pintará los eventos desde datos).
- ✅ (1-dic) **Comentarios del CSS y JavaScript** copiados de la app, que mencionan apps de referencia y decisiones
  internas: a Nando no le importa que se publiquen. Se quedan.
- El tiempo del panel no sale (en la app lo pide el servidor).

## 💡 Aparcado
