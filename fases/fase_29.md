# Fase 29 — Zonas en juego de cada guerra, alianzas y mejorar edificios

## Fecha
30 de noviembre de 2026

## Commit(s)
- `58ed2ea` Ver en el mapa las zonas en juego de cada guerra (las que ganás y las que te sacan)
- `0c189dc` Los mapas solo se pueden regalar a los aliados
- `1d02ead` Al firmar una alianza se muestran las capitales de los dos
- `e971a97` Mejorar edificios hasta nivel 5 con recursos y conocimiento
- Este resumen va en un commit propio.

## Qué se hizo
- **Zonas en juego de cada guerra:** la ventana de la guerra tiene la sección 🗺️ Zonas en juego (cuántas ganás y cuántas perdés) y el botón 🗺️ Ver en el mapa, que encuadra la guerra y pinta en **verde** las zonas que le sacarías al rival y en **naranja** las tuyas que te podría sacar (naranja porque Roma ya es roja). Arriba del mapa aparece un cartelito con los colores y los botones 🕊️ Negociar y ✖️ Dejar de marcar; si la guerra termina, se borra sola.
  - Guerra ofensiva: si ganás, todo su territorio; si perdés, algunas zonas tuyas (`zonasQueTeQuitan`).
  - Guerra defensiva: si ganás, las zonas exigibles; si perdés, todo tu territorio.
  - Del rival solo se pintan las zonas que ya viste. Reglas en `zonasEnJuego` (`js/ciudad-reglas.js`).
- **Regalar mapas solo a aliados:** sin alianza el botón queda apagado y explica por qué.
- **Alianzas muestran capitales:** al firmar una alianza descubrís la capital del aliado y las zonas a 2 casillas (`ALIANZA.verCapital`). También se aplica a las alianzas de partidas guardadas.
- **Mejorar edificios** (`MEJORAS` en `data/ciudad.js`): casas, granja, aserradero, cantera, biblioteca, mercado, templo y puerto suben hasta nivel 5.
  - Cada nivel produce +50% (nivel 5 = el triple); en las casas, +50% de lugar.
  - Pasar al nivel N cuesta el costo del edificio × N más 10 💡 × N (granja a nivel 2: 20 madera y 20 💡).
  - En los niveles 3 y 5 necesita un trabajador más.
  - La mejora tarda lo mismo que construirlo y mientras tanto sigue produciendo como antes.
  - El terreno muestra "Nv N"; el panel del edificio muestra el nivel, lo que dará el siguiente y el botón ⬆️ Mejorar.
- `juego-prueba` en `.claude/launch.json` ahora acepta otro puerto si el 8124 está ocupado.

## Estado al cerrar
- Probado en el navegador interno con una partida de prueba: las zonas en las dos clases de guerra, dejar de marcar, regalar mapas con y sin alianza, la capital que aparece al aliarse y una granja subida hasta nivel 5 (con botones y pasando el año). Sin errores.
- Todo subido a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin guardar en git.

## Pendiente / próximos pasos
- Ajustar jugando los números de `MEJORAS` (costo, +50% por nivel, trabajadores).
- Ver si las zonas en juego se entienden bien en una partida avanzada con muchas zonas.
- Pendientes de antes: cada cuánto ofrecen la paz los rivales; lo que se paga por la paz blanca; arrastrar el cuadro de la guerra con el dedo; ejércitos que llegan por mar no se pueden interceptar; velocidad de los ejércitos; números de alianzas y regalos; batalla real con marcha forzada y Gran general; marcar con un dedo en el celular.
