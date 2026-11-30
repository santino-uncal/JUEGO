# Fase 28 — Negociar la paz en cada guerra y cuadro de la guerra movible

## Fecha
30 de noviembre de 2026

## Commit(s)
- `359d529` Ventana de cada guerra: paz blanca, exigencias y ofertas del rival
- `a09c208` Perder una guerra defensiva se cuenta como saqueo de la Regia
- `cb7bdd5` El cuadro de la guerra se puede mover arrastrándolo desde el título
- Este resumen va en un commit propio.

## Qué se hizo
- **Ventana de cada guerra** (`ventanaGuerra` en `js/ciudad.js`): se abre tocando una guerra en el cuadro ⚔️ Cómo va la guerra, con el botón 🕊️ Negociar (Vecinos y mapa, reemplaza al viejo "🕊️ Paz") o desde el aviso de una oferta. Muestra si la guerra es ofensiva (la declaraste vos) o defensiva (te la declararon), el marcador y lo que se puede hacer.
- **Reglas nuevas de paz** (`PAZ` en `data/ciudad.js`; `pedirPazBlanca`, `exigir`, `negociacionesDelAnio` y compañía en `js/ciudad-reglas.js`). Se borró la paz vieja que costaba 40/12 ⚖️:
  - **Paz blanca:** cada uno se queda con lo que tiene. Gratis con +30% o más; con menos se paga ⚖️, 💰 y 🌾 según lo que falte (empatando: 22 ⚖️, 45 💰, 30 🌾).
  - **Exigir (con +100%):** en guerra ofensiva te quedás con todo el pueblo (como tomar la capital, con botín). En guerra defensiva elegís recursos (1,5 × su botín), territorio (30% de sus zonas más cercanas, sin ciudades, entre 2 y 30 zonas, 15% del ⚖️ normal) o las dos cosas.
  - **El rival:** si va perdiendo, a veces (30% por año) ofrece 💰 y 🌾 por la paz blanca; la aceptás o rechazás. Si tu marcador llega a -100%: en una guerra que empezaste vos te saca recursos y/o zonas; en una que empezó él, saquea la Regia y perdés la partida. Desde -70% el cuadro avisa en rojo.
  - Toda guerra guarda quién la empezó (`ofensiva`). En partidas viejas: si el pueblo nunca ataca solo, cuenta como tuya.
  - Después de cualquier acuerdo hay 10 años de tregua.
- **Los saqueos comunes de Roma no cambiaron:** te sacan la mitad de los recursos y seguís; solo perdés si te ganan por el doble de fuerza.
- **Cuadro de la guerra movible:** se arrastra desde el título (✥), no se puede sacar de la pantalla y se acuerda del lugar (en el navegador, aparte de las partidas).
- **Arreglos:** las ventanas grandes ahora tienen scroll y quedan por encima del cuadro de la guerra.
- `.claude/launch.json` tiene ahora `juego-prueba` (puerto 8124) para probar sin tocar las partidas guardadas.

## Estado al cerrar
- Probado en el navegador interno con una partida de prueba en el puerto 8124: paz blanca gratis y pagando, las tres exigencias, quedarse con todo un pueblo, aceptar y rechazar ofertas, que el rival saque recursos y zonas, el fin de partida por la Regia, arrastrar el cuadro con el mouse y 40 años seguidos sin errores.
- Todo subido a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin guardar en git.

## Pendiente / próximos pasos
- Ajustar jugando: cada cuánto ofrecen la paz los rivales (puede ser mucho), lo que se paga por la paz blanca, cuánto territorio y recursos se exigen.
- No se probó arrastrar el cuadro con el dedo en el celular.
- Pendientes de antes: ejércitos que llegan por mar no se pueden interceptar; velocidad de los ejércitos y puntos del marcador; números de alianzas y regalos; que los pueblos que odian a Roma ataquen antes; batalla real con marcha forzada y Gran general; marcar con un dedo en el celular.
