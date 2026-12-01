# PLAN — gestion-hosteleria-demo

| Paso | Qué se ve al terminar | Modelo (esfuerzo alto) | Estado |
|---|---|---|---|
| 1 | Panel y pantallas de Eventos y plano, generados desde la app | Sonnet | ✅ |
| 2 | El candado en lo que no está disponible y el aviso del plano cerrado | Sonnet | ✅ |
| 3 | El plano funcionando: dibujar, datos de mesa y guardar | Sonnet | ✅ |
| 4 | Las 24 horas y el aviso | Sonnet | 🔲 |
| 5 | Crear y editar eventos y sus partes, con su plano | **Opus** | 🔲 |
| 6 | Resumen y exportación: se entra, y al ejecutar sale el candado | Sonnet | 🔲 |
| 7 | Revisión final (tablet y móvil), portada 1200×800 y publicación | **Opus** | 🔲 |

## Pendiente de resolver
- 🔴 **La mesa salta al arrastrarla sin haberla tocado antes.** Al tocar un objeto aparece la franja de colores **encima**
  del plano, el plano baja (173 px en horizontal, 214 en tablet vertical, 364 en móvil) con el dedo ya puesto y el objeto
  salta. Pasa igual sin lo propio de la demo: viene del editor y los estilos de la app. Tocando primero y arrastrando
  después va bien. Falta decidir cómo y dónde se arregla.
- Con un plano de un **bloque nuevo** (sin plano todavía) no hay ventana de renombrar: tenerlo en cuenta en el paso 5.
- **Candado provisional:** hasta sus pasos, también lo enseñan nuevo, editar y papelera de eventos, rangos y «montaje listo» (5),
  y resumen y «Editar mesas» (6).
- **Exportar aún funciona:** en «Vista previa», imagen, PDF e imprimir ejecutan de verdad; el candado llega en el paso 6.
- **Fechas de los ejemplos:** quedan fijas al día en que se genera. Tienen que salir cercanas a hoy (resolver en el
  paso 4 o 5).
- **Antes de publicar (paso 7):** los comentarios del CSS y JavaScript copiados de la app mencionan apps de referencia y
  decisiones internas; decidir si se quitan al generar.
- El tiempo del panel no sale (en la app lo pide el servidor).

## 💡 Aparcado
