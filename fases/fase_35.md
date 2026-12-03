# Fase 35 — Constantinopla capital en la Reconquista y Bizancio en el Bósforo

## Fecha
3 de diciembre de 2026

## Commits
- `c852b06` Reconquista: la capital es Constantinopla y Roma con toda Italia es de los ostrogodos
- `9dc4b73` Bizancio se muda al estrecho del Bósforo (antes estaba en la costa de Bulgaria), también en las partidas guardadas

## Qué se hizo
- La capital del jugador ya no es siempre Roma: cada etapa del Modo historia puede tener la suya (`capital: { nombre, x, y }` en `data/historia.js`).
  - El juego sigue buscando la capital en `MAPA.roma`. Al cambiar de etapa se muda y las zonas (chicas cerca, medianas y grandes lejos) se vuelven a armar alrededor de ella.
  - Donde el texto habla de la ciudad (nombre en el mapa, botón de la ciudad, ejércitos, avisos de ataque, derrota, grandes obras) dice el nombre de la capital.
- Reconquista:
  - la capital es Constantinopla;
  - Roma ya no es una isla tuya: el mapa se regeneró y toda Italia es de los ostrogodos, con Roma como una ciudad más de ellos;
  - los latinos se suman a los ostrogodos y los bizantinos no salen aparte (Bizancio es tu capital);
  - se actualizaron el resumen y la introducción.
  - Como la capital está lejos, Italia queda dividida en zonas grandes. El usuario decidió dejarlo así.
- Bizancio pasó de la costa del mar Negro (Bulgaria) a la punta europea del Bósforo, en todos los modos. Las partidas guardadas se acomodan solas al cargarlas.

## Estado al cerrar
- Probado en el navegador: las 4 etapas y el juego normal tienen la capital y Bizancio en su lugar, 30 años simulados de Reconquista sin errores, y las partidas guardadas viejas se arreglan bien.
- Todo está subido a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin commitear (no es parte de este trabajo).

## Pendiente / próximos pasos
- Jugar la Reconquista para ver si conquistar Italia en zonas grandes resulta demasiado fácil.
- Bizancio tiene solo 4 casillas de tierra (casi todo alrededor es agua); agrandarla si hace falta.
- En la crónica algunos reinos salen con el artículo mal ("La bernicia", "a el reino de essex").
- Jugar cada etapa de punta a punta para ajustar la dificultad.
