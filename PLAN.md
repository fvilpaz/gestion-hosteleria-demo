# PLAN — gestion-hosteleria-demo

| Paso | Qué se ve al terminar | Modelo (esfuerzo alto) | Estado |
|---|---|---|---|
| 1 | Panel y pantallas de Eventos y plano, generados desde la app | Sonnet | ✅ |
| 2 | El candado en lo que no está disponible y el aviso del plano cerrado | Sonnet | ✅ |
| 3 | El plano funcionando: dibujar, datos de mesa y guardar | Sonnet | ✅ |
| 4 | Las 24 horas y el aviso | Sonnet | ✅ |
| 5 | Crear y editar eventos y sus partes, con su plano (Eventos se pinta desde datos, fechas relativas a hoy) | **Opus** | ✅ |
| 5a | Datos de ejemplo exportados y la lista de eventos pintada desde ellos | Opus | ✅ |
| 5b | Ficha del evento: bloques, rangos y camareros, plano de cualquier bloque | Opus | ✅ |
| 5c | Nuevo evento, editar y papelera (enviar, restaurar, borrar del todo) | Opus | ✅ |
| 5d | Escaleta y montaje: bloques, servicios, equipo, montaje listo y avisos | Opus | ✅ |
| 5e | Panel: próximos días, zonas y contadores con lo creado | Opus | ✅ |
| 6 | Resumen y exportación: se entra, y al ejecutar sale el candado | Sonnet | ✅ |
| 7 | Revisión final (tablet y móvil), portada 1200×800 y publicación | **Opus** | ✅ |

## Pendiente de resolver
- ✅ (1-dic) **La mesa saltaba** al arrastrarla sin tocarla antes (la franja de colores empujaba el plano). Arreglado solo
  en la demo (`assets/demo.js`); en la app queda anotado para analizarlo. Si se arregla allí, quitar el parche de aquí.
- **Con el dedo, el doble toque no abre «Nombre»** (con ratón sí). Pasaba igual antes del arreglo. Visto solo con táctil
  simulado; el botón «Nombre» sí está. Anotado en la app para probarlo en una tablet de verdad.
- ✅ (1-dic) Un **bloque sin plano** se porta como en la app: «Plano 1» sin «Renombrar» hasta que se dibuja algo.
- ✅ (1-dic) **Exportar e imprimir** (vista previa: imagen, PDF e imprimir; resumen y escaleta): se entra y al ejecutar sale
  el candado. «Editar mesas» funciona. Imprimir con el menú del navegador (Ctrl+P) no se puede impedir.
- ✅ (1-dic) **Fechas de los ejemplos:** todo lo de Eventos y «Próximos días» del panel sale cerca de hoy.
- **Lo demás del panel es la foto del día en que se generó** (y tiene candado): el saludo ya se calcula, pero agenda,
  turnos, personal, vacaciones, puntos de venta y los avisos de cumpleaños o contratos llevan las fechas de ese día.
  Si molesta, regenerar la demo (`bash tools/generate.sh`) o pintarlos también desde datos.
- Si el visitante manda todos los eventos a la papelera, la app enseñaría «Primeros pasos»; la demo no (es un caso raro).
- ✅ (1-dic) **Comentarios del CSS y JavaScript** copiados de la app, que mencionan apps de referencia y decisiones
  internas: a Nando no le importa que se publiquen. Se quedan.
- El tiempo del panel no sale (en la app lo pide el servidor).
- ✅ (1-dic) En el móvil, el desplegable **«Espacio»** del plano se cortaba por la derecha: arreglado en la app (`app.js`
  y `app.css`) y la demo regenerada.

## 💡 Aparcado
