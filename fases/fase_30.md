# Fase 30 — Super investigadores, mercenarios y comercio

## Fecha
30 de noviembre de 2026

## Commit(s)
- `5a9afcd` Super investigadores: en 5 años muestran todo el territorio de un pueblo
- `7897f13` Contratar mercenarios: se pagan con oro, no usan habitantes y cobran sueldo
- `102afbc` Tecnología Comercio en la República: casa del comerciante y rutas comerciales con ganancias o pérdidas
- Este resumen va en un commit propio.

## Qué se hizo
- **🔎 Super investigadores** (`INVESTIGADORES` en `data/ciudad.js`; `mandarInvestigadores` y `volverInvestigadores` en `js/ciudad-reglas.js`): botón en cada pueblo ya descubierto de la pestaña Vecinos. Cuestan 150 💰 y 100 🌾 y se llevan 3 habitantes libres. A los 5 años vuelven y muestran todo el territorio del pueblo, más las zonas pegadas a él. Solo una expedición por pueblo a la vez. Mientras viajan, los habitantes no trabajan (`deViaje`).
- **🪙 Mercenarios** (`UNIDADES.mercenarios` y `MERCENARIOS`): tropa de la pestaña Ejército con ataque 5 y defensa 4. Cuestan 40 💰 y no usan habitantes, cuartel ni tecnología, pero ocupan lugar en las casas y comen. Cobran 3 💰 por año cada uno. Si el oro no alcanza, los que no cobran se van (`pagarMercenarios`). Se pueden contratar hasta 10 por año.
- **📦 Comercio** (tecnología `mercaderes`, solo en la República, 100 💡): desbloquea la **🐪 Casa del comerciante** (1 trabajador; cada casa permite una ruta a la vez).
  - **Rutas comerciales** (`COMERCIO`; `armarRuta` y `volverComerciantes`): botón 🐪 Ruta comercial en los pueblos en paz. Llevás 50 💰 u otra carga de mercaderías (30 🌾, 20 de madera y 15 de piedra). Al volver puede traer mucho oro, recursos, una ganancia chica o lo mismo, o perder la carga, a veces con deudas de 25 💰.
  - Cuanto más lejos, más gana si sale bien y más riesgo tiene. Si sale bien, sube un poco la relación con ese pueblo. Si estalla una guerra con ellos, el comerciante vuelve con las manos vacías.

## Estado al cerrar
- Probado en el navegador interno con una partida de prueba (puerto 8125): las tres cosas nuevas, guardar y recargar con una expedición en camino y 300 rutas simuladas. Sin errores.
- Todo subido a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin guardar en git.

## Pendiente / próximos pasos
- Ajustar jugando: precio de los investigadores, sueldo y tope de los mercenarios (pueden ser fuertes al principio), chances y ganancias de las rutas.
- Comercio cuenta entre "todas las tecnologías de la República" para pasar al Imperio: decidir si queda así.
- Pendientes de antes: números de `MEJORAS`; zonas en juego en partidas avanzadas; cada cuánto ofrecen la paz los rivales; lo que se paga por la paz blanca; arrastrar el cuadro de la guerra con el dedo; ejércitos que llegan por mar no se pueden interceptar; velocidad de los ejércitos; números de alianzas y regalos; batalla real con marcha forzada y Gran general; marcar con un dedo en el celular.
