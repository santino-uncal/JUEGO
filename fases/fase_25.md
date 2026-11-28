# Fase 25 — Botón Partidas, marchas forzadas con descanso, grandes generales y el mar Rojo

## Fecha
28 de noviembre de 2026

## Commit(s)
- `3ce2a5a` El botón Partidas se ve siempre, aunque no haya ninguna guardada
- `9119815` Marchas forzadas con descanso y grandes generales cada 7 años
- `a7561a4` Kush y Damot redibujados y nuevo Reino de Saba en Arabia
- Este resumen va en un commit propio.

## Qué se hizo
- **Botón 📚 Partidas siempre visible** (antes solo aparecía si había alguna guardada). Si no hay ninguna, el cartel explica cómo guardar: **Nueva partida** → **💾 Guardar la actual y empezar otra**.
- **Marchas forzadas con descanso** (`MARCHA_FORZADA` en `data/ciudad.js`, `marchaDisponible` en `js/ciudad-reglas.js`; se guarda el año en `estado.ultimaMarcha`):
  - En el año en que se marcha se pueden encadenar hasta 2, como antes.
  - Después la tropa descansa: con el ⭐ General común, 2 años (año 10 → año 13); con un 🌟 Gran general en el ataque, 1 año (10, 12, 14…).
  - La ventana de ataque dice cuándo vuelve a estar lista y si ya se podría con el Gran general. El destino del ejército respeta el mismo descanso.
- **Grandes generales** (`GRANDES_GENERALES` y la unidad `granGeneral` en `data/ciudad.js`; nombres en `estado.grandes`):
  - Con la tecnología del General, cada 7 años llega uno gratis: Escipión, Cayo Mario, Sila, Pompeyo, Julio César, Marco Antonio, Agripa, Germánico, Vespasiano y Trajano (después no llegan más).
  - No se entrenan, no mueren en batalla ni desertan por hambre. Pelean mejor que el General (+30% llanura y bosque, +35% montaña).
  - En la pestaña Ejército se ven con sus nombres.
- **Mar Rojo redibujado con el dibujo del usuario** (pegado sobre `herramientas/mapa-mundo.png`, que es el mapa agrandado 6 veces):
  - **Kush** y **Damot** con la forma nueva; los pedazos viejos que quedaban afuera (incluido el Cuerno de África) pasaron a tierra de nadie.
  - **Reino de Saba** nuevo en Yemen (letra `a` en el mapa: ya no quedaban mayúsculas libres). Capital Marib, ciudades Sirwah y Zafar. Lejano, no hace falta para ganar.
  - Ciudades reubicadas: Kush pierde Buhen y suma Musawwarat; Damot pierde Malao y suma Matara. Capital de Damot movida a su territorio nuevo.
  - `MAPA.version` pasó a 13: las partidas guardadas rearman el mapa al abrirse.
  - Cuidado al regenerar: el terreno al azar depende de qué casillas son mar, así que se cuidó que el agua no cambiara (solo 3 casillas de costa del mar Rojo pasaron a tierra; el resto del mundo quedó igual).
- **Texto arreglado:** decía "la reino de Kush"; ahora los pueblos pueden tener `articulo` ("el reino de Kush/Damot/Saba").

## Estado al cerrar
- Todo probado en el navegador interno con partidas de prueba (sin tocar las guardadas): botón Partidas, descansos de la marcha, llegada de generales, bajas, mapa nuevo y ciudades dentro de cada reino. Sin errores en la consola.
- Subido a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` (tu dibujo al lado del resultado) quedó sin guardar en git.

## Pendiente / próximos pasos
- Probar una batalla real completa con marcha forzada y un Gran general.
- Ver si los números de Saba (fuerza, botín, tributo) quedan bien jugando.
- Pendientes de antes: probar en el celular el marcar con un dedo; ver otras tropas anticuadas; el texto de batalla "los liga latina".
