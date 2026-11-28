# Fase 24 — Marcar arrastrando, destino del ejército, tropas anticuadas y grupos de ciudades

## Fecha
28 de noviembre de 2026

## Commit(s)
- `7c25f27` Marcar varias zonas arrastrando y botón para mandar todos los exploradores posibles
- `86a00cb` Destino del ejército: marcar una zona y que las tropas avancen solas cada año
- `bb88ad8` Con la Legión profesional ya no se entrenan milicias, lanceros ni arqueros
- `2f09279` Ciudades separadas en fundadas y conquistadas, y poder cambiarles el nombre
- Este resumen va en un commit propio.

## Qué se hizo
- **Marcar varias zonas arrastrando** (modos 🧭 explorar y 🚩 ocupar):
  - Con el botón izquierdo o un dedo, se pasa por encima de las zonas y se marcan todas. Si el arrastre empieza en una zona marcada, desmarca.
  - Mientras se arrastra, solo se avisa cuando ya no alcanza para más (habitantes, recursos o barcos); las zonas que no sirven se saltean en silencio.
  - El mapa se mueve con el botón derecho o con dos dedos. El botón "✋ Arrastrar para mover el mapa" vuelve al arrastre de siempre.
- **"🧭 Mandar todos los exploradores posibles"** (en el panel de 🧭): manda uno a cada zona explorable de todo el mapa, las más rápidas primero, hasta quedarse sin habitantes libres.
- **Destino del ejército** (`avanzarRumbo`, `caminoRumbo` en `js/ciudad-reglas.js`; se guarda en `estado.rumbo`):
  - Botón "🎯 Mandar el ejército hasta acá" en cualquier zona vista que no sea tuya.
  - Cada año (y apenas se marca) las tropas avanzan por el camino más corto: ocupan tierra de nadie y atacan zonas de pueblos en guerra con todos los soldados listos. Una zona por año; con el ⭐ General usan marchas forzadas y avanzan hasta 3.
  - No atacan si la zona está muy defendida (esperan refuerzos). Se frenan en la frontera de pueblos en paz o vasallos y avisan. Al llegar, el destino se borra solo.
  - En el mapa: línea roja punteada con el camino y 🎯 en la meta. Abajo del mapa, el renglón "🎯 Tu ejército marcha hacia…" con Ver y Cancelar.
- **Tropas anticuadas:** en `UNIDADES` el campo `vieja: "legion"` (milicia, lanceros, arqueros). Con 💪 Legión profesional ya no se entrenan; los soldados que ya había siguen. Si no queda ninguno de ese tipo, la tropa se esconde de la lista.
- **Ventana de Ciudad:** arriba los botones 👑 Roma / 🏛️ Ciudades fundadas / 🦅 Ciudades conquistadas; abajo, las ciudades del grupo elegido. Cada grupo recuerda la última ciudad mirada.
- **Cambiar el nombre** de una ciudad con el botón ✏️ al lado del nombre (hasta 24 letras, sin `< > & "`). Se ve en el mapa y queda en la crónica. Roma no se puede renombrar.

## Estado al cerrar
- Todo probado en el navegador (partida de prueba en el puerto local): arrastre, mandar todos, destino hasta Alba Longa (la conquistó solo), frontera en paz, tropas anticuadas, grupos y renombrar.
- Subido a GitHub.

## Pendiente / próximos pasos
- Probar en el celular el marcar con un dedo y mover con dos.
- Ver si otras tecnologías deberían dejar anticuadas otras tropas (por ejemplo, pretorianos o auxiliares).
- El texto de batalla dice "los liga latina" (viene de antes): habría que usar `pueblo(id)` ahí.
