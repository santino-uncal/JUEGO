# Fase 27 — Ejércitos rivales en el mapa y marcador de la guerra

## Fecha
29 de noviembre de 2026

## Commit(s)
- `709edce` Los ejércitos rivales aparecen en el mapa y se puede salir a pelearlos
- `186dad1` Cuadro abajo a la derecha con cómo va cada guerra (de -100% a +100%)
- Este resumen va en un commit propio.

## Qué se hizo
- **Ejércitos rivales en el mapa** (`EJERCITOS_RIVALES` en `data/ciudad.js`; `prepararMarcha`, `posMarcha`, `puedeCombatirMarcha` y `combatirMarcha` en `js/ciudad-reglas.js`):
  - Cuando un pueblo marcha contra vos, su ejército aparece en el 🗺️ Mapa: una ficha redonda de su color con ⚔️ y su fuerza (~N), y una línea negra punteada con el camino que le falta.
  - Sale de su capital y avanza por tierra unas 4 zonas por año. Si el camino es largo, tarda más que antes en llegar (el camino se guarda en `marcha.camino`; las partidas viejas lo arman solas).
  - Cuando entra en tu territorio o pasa pegado a él, la ficha late con borde dorado. Al tocarla aparece **⚔️ Salir a pelearlo**: elegís cuántos soldados van y ves la comparación de fuerzas.
  - El que pelea en su tierra pelea un 20% mejor, más la ayuda del terreno.
  - Si ganás: el ejército no llega, la mayoría muere y tardan años en volver a atacar (+apoyo, +fama). Si perdés: muere el 60% de los que mandaste, ellos pierden un cuarto y siguen marchando.
  - El aviso de arriba ("marchan hacia Roma…") tiene el botón **🗺️ Ver en el mapa** y te avisa si el ejército está a tu alcance.
- **Marcador de la guerra** (`MARCADOR_GUERRA` en `data/ciudad.js`, `sumarMarcador` y `guerrasActivas` en `js/ciudad-reglas.js`, `dibujarMarcador` en `js/ciudad.js`):
  - Cuadro fijo abajo a la derecha con cada guerra: Ganando (+1 a +100%), Empatando (0%) o Perdiendo (-1 a -100%), con una barra verde o roja.
  - Arranca en 0% al empezar cada guerra. Suben: zonas (+8), ciudades (+20), ejércitos derrotados en el camino (+20), ataques rechazados (+12/+15). Bajan: ataques perdidos (-10), zonas perdidas (-15), saqueos (-20 una ciudad, -30 Roma).
  - Si el navegador tiene guardada una `ciudad.html` vieja, el cuadro se crea solo desde el código.

## Estado al cerrar
- Probado en el navegador interno con una partida de prueba en otro puerto (no toca las partidas guardadas): victoria y derrota contra un ejército en marcha, el marcador cambiando con batallas reales y 40 años seguidos sin errores.
- Subido a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin guardar en git.

## Pendiente / próximos pasos
- Los ejércitos que llegan por mar (sin camino por tierra) no se pueden interceptar.
- Si el ejército tiene un destino 🎯, avanza al principio del año y puede quedar cansado para salir a pelear: ver si molesta jugando.
- Ajustar jugando: velocidad de los ejércitos (4 zonas por año) y los puntos del marcador.
- Pendientes de antes: números de alianzas y regalos; que los pueblos que odian a Roma ataquen antes; batalla real con marcha forzada y Gran general; marcar con un dedo en el celular.
