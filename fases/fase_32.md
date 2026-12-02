# Fase 32 — Zonas chicas, medianas y grandes

## Fecha
2 de diciembre de 2026

## Commit(s)
- `ad5701f` Zonas chicas, medianas y grandes: lejos de Roma se viaja más rápido y se ocupa de a bloques
- Este resumen va en un commit propio.

## Qué se hizo
- **Problema:** Persia (41.827 hexágonos), la India (17.533) y China (7.142) eran enormes, y llegar hasta allá tardaba demasiado.
- **Idea descartada:** hexágonos de distintos tamaños mezclados en el mismo mapa. No encajan entre sí y habría que rehacer todo el juego. En su lugar, el mapa sigue siendo una sola grilla y lejos de Roma los hexágonos se agrupan en "hexágonos de hexágonos".
- **`TAMANO_ZONAS`** en `data/ciudad.js`: el tamaño de la zona depende de la distancia a Roma.
  - **Chica:** menos de 40 hexágonos de Roma. Cada hexágono es una zona.
  - **Mediana:** de 40 a 100. La zona mide 3 de ancho (7 hexágonos).
  - **Grande:** más de 100. La zona mide 7 de ancho (37 hexágonos).
- **Bloques fijos** (`BLOQUE`, `centroBloque`, `bloqueDe` en `js/ciudad-reglas.js`): una red de centros alrededor de Roma. Los bloques encajan perfecto, sin superponerse.
- **Viajes más rápidos.** Cada hexágono cuesta 1/ancho de paso:
  - Ejércitos: caminos con costo por hexágono y pasos con fracciones (`PASO_ZONA`). El camino se calcula una vez por año, para que sea rápido.
  - Exploradores: `distanciaViaje`. Además ven `radio × ancho` hexágonos.
  - Comerciantes: `aniosRuta`.
  - Ejércitos enemigos: `largoViaje` y `posMarcha`.
- **Ocupar de a bloques:**
  - Ganar una zona común ocupa todo su bloque.
  - Ocupar tierra de nadie toma el bloque entero (`tomarTierraDeNadie`).
  - Al tomar una ciudad te quedás con su bloque (o con sus 6 vecinos, si la zona es chica).
- **Las cuentas son en zonas, no en hexágonos:**
  - `zonasDe`, `contarZonas`, `ocupadasDe` y los tratados de paz (`zonasCercanas`) cuentan cada zona grande como una sola. `costoTerritorio` paga por zona.
  - Persia queda en 1.140 zonas, la Galia en 456 y la India en 474.
- **Mapa:**
  - Dos anillos punteados alrededor de Roma, con los carteles "↑ zonas medianas" y "↑ zonas grandes".
  - De cerca, un borde finito marca cada hexágono grande.
  - Al tocar una zona mediana o grande, un aviso 📏 explica su tamaño.
- `ocupada()` ahora busca en un Set, porque con bloques puede haber miles de casillas ocupadas.

## Estado al cerrar
- Probado en el navegador interno: sin errores en consola.
  - Un ejército en guerra con Persia ocupa un bloque de 37 hexágonos por año, y cada año se calcula en ~0,1 s.
  - La tabla de bloques no tiene ninguno de más de 37 hexágonos.
  - Comerciante a China: 27 años. A Persia: 11.
- La partida guardada del usuario no se tocó (se hizo una copia antes de las pruebas y se comprobó al final).

## Pendiente / próximos pasos
- Jugar una partida larga para ajustar los números de `TAMANO_ZONAS` si hace falta.
- Las guerras entre otros pueblos (`GUERRAS_PUEBLOS.zonas`) siguen sacándose de a 1 a 3 hexágonos, no de a bloques.
- Algunos textos de exploración ("conocés N zonas nuevas") todavía cuentan hexágonos.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin commitear (no es de esta fase).
