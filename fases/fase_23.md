# Fase 23 — Elegir varias zonas, requisito del Imperio, vasallos y marchas forzadas

## Fecha
28 de noviembre de 2026

## Commit(s)
- `5e32030` Botón para elegir varias zonas y mandar muchos exploradores de una
- `471f0a8` Para proclamar el Imperio hay que conquistar Atenas y Cartago
- `9803cf0` Botón para elegir varias zonas de tierra de nadie y ocuparlas de una
- `ef3d684` Reinos vasallos: someter pueblos sin pelear y anexarlos después
- `3aa66b8` Marchas forzadas con el General: avanzar hasta 2 zonas más por año
- Este resumen va en un commit propio.

## Qué se hizo
- **Elegir varias zonas para explorar** (botón 🧭 abajo de los de zoom, en el mapa):
  - Se tocan las zonas oscuras con borde dorado y se marcan en amarillo con ✔️. Tocando de nuevo se desmarcan.
  - "✨ Marcar las de la pantalla" marca solas las que se ven, empezando por el centro.
  - No deja marcar más que los habitantes libres. "🧭 Mandar N exploradores" los manda a todos juntos, con un solo renglón en la crónica.
- **Elegir varias zonas para ocupar** (botón 🚩, al lado del 🧭):
  - Se marcan zonas de tierra de nadie con 🚩. Pueden ir **en cadena**: una zona vale si está pegada a tu territorio o a otra ya marcada, y se ocupan en el orden en que se marcaron.
  - Si se desmarca una del medio, se desmarcan solas las que dependían de ella.
  - Controla que alcancen los recursos y los barcos (para las que se llega por mar). Muestra el costo total.
  - Los dos botones se esconden en el mapa que se abre desde el menú.
- **Imperio:** además de lo que ya pedía, ahora hay que conquistar 🦉 Atenas (Liga griega) y 🐘 Cartago. Está en `PERIODOS` (`pueblos: [...]`) y se ve tildado o no en la caja de requisitos del árbol.
- **Reinos vasallos** (números en `VASALLAJE`, en `data/ciudad.js`):
  - Botón "👑 Vasallo: 25 ⚖️" en Vecinos y en las zonas del pueblo en el mapa. Aceptan si tu ejército es el doble de fuerte que el suyo, o si estás en guerra y les tomaste más de la mitad de sus ciudades.
  - El vasallo conserva sus tierras, paga la mitad del tributo, no ataca a Roma, no le podés declarar la guerra y los otros pueblos no lo invaden. Da +5 de fama.
  - En el mapa su capital aparece con 👑 y el cartel en dorado.
  - Después de 5 años se puede **anexar** por 40 ⚖️: pasa a ser de Roma como si lo hubieras conquistado.
  - Decisión del usuario: los vasallos **no cuentan** como conquistados para ganar ni para el Imperio (hay que anexarlos).
- **Marchas forzadas** (números en `MARCHA_FORZADA`):
  - En la ventana de ataque aparece la casilla "🥾 Marcha forzada" si tenés un General listo.
  - Si el General va en el ataque y ganan, los soldados no descansan y pueden seguir atacando ese año. Hasta 2 por año, así un ejército avanza hasta 3 zonas por año.
  - Cuesta 2 🌾 por soldado y pelean 10% peor por el cansancio.
- Se actualizaron los textos de "¿Cómo se juega?", de la pestaña Vecinos y la descripción del General.
- Todo se probó en el navegador interno.

## Estado al cerrar
- Todo está subido a GitHub.
- Las pruebas se hicieron con partidas armadas a mano en el navegador interno (sumando soldados y recursos). No se jugó una partida entera con las novedades.

## Pendiente / próximos pasos
- Jugar una partida real para ajustar los números de vasallos y marchas forzadas (costos, cuántas veces, cansancio).
- Las marchas forzadas son "hasta 2 zonas más". Si se quiere que sea 1 o 2 al azar, es un cambio chico.
- Lo que quedó de la fase 22: probar el tutorial del TEG con amigos, la Crónica de más de 60 anotaciones y la velocidad del mapa con zoom 10.
