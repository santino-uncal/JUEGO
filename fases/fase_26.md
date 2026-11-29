# Fase 26 — La fama cambia, relaciones con todos los pueblos y alianzas

## Fecha
29 de noviembre de 2026

## Commit(s)
- `69d6fa6` La fama ya no suma pueblos: abarata guerras y anexiones y sube el apoyo
- `2f8442e` Alianzas: regalos, pedidos de ayuda y aliados que pelean con Roma
- `c6a9ba4` Relaciones con todos los pueblos: regalos, alianza desde +80 y guerra más barata desde -50
- Este resumen va en un commit propio.

## Qué se hizo
- **La fama 🌟 ya no hace que los pueblos se unan solos a Roma** (se borró `alianzasPorFama`). Ahora (`FAMA.descuento` y `FAMA.apoyoCada` en `data/ciudad.js`):
  - Abarata el ⚖️ poder político de declarar la guerra, quedarte con zonas, ocupar tierra de nadie, anexar vasallos y proponer alianzas: con 100 de fama, la mitad (con 50, un 25% menos).
  - Sube el apoyo al que vuelve el pueblo: +1 cada 5 de fama (+20 con 100).
- **Declarar la guerra ahora cuesta** 20 ⚖️ (`DECLARAR_GUERRA`); antes era gratis.
- **Relaciones 🤝 con todos los pueblos** (`RELACIONES` en `data/ciudad.js`, `relacion()` y `cambiarRelacion()` en `js/ciudad-reglas.js`, guardada en `estado.enemigos[id].relacion`):
  - Van de -100 a +100. Casi todos empiezan en 0; los que atacan solos, en -20. En paz se acercan 1 por año a 0.
  - Suben con regalos a cualquier pueblo en paz (uno por año): 💰 oro, 🎁 recursos, 🗺️ mapas (una vez: ves lo que ellos conocen), y con firmar la paz. Bajan con guerras, zonas que les quitás y romper alianzas.
  - Con **+80** se les puede proponer una alianza. Con **-50 o menos** declararles la guerra cuesta un 20% menos.
- **Alianzas** (`ALIANZA`): cuestan 30 ⚖️ (menos con fama). El aliado no te ataca ni le podés declarar la guerra; cada año puede atacar a un enemigo tuyo (le saca 15–30% del ejército, también al que marcha contra vos). Con 90+ a veces te manda regalos. La relación baja 2 por año; si cae de 40, la alianza se rompe. Si otro pueblo invade a un aliado, te pide ayuda 🆘 y tenés 3 años para declararle la guerra gratis al invasor o mandarle 40 de oro; si no, -15. Romperla cuesta 5 de fama y 10 años sin poder volver a aliarse.
- **Pantalla:** en Vecinos cada pueblo muestra su relación y los botones (guerra, alianza, vasallo, regalos) en filas abajo del texto. Los aliados tienen ficha celeste.
- **Arreglos:** el aviso "Los liga latina le declaran la guerra" ahora dice bien "La liga latina le declara…"; los botones de regalo tenían el texto del mouse roto.

## Estado al cerrar
- Probado en el navegador interno con partidas de prueba: costos con fama y con enemistad, regalos, alianza, pedido de ayuda, ayuda de aliados y 15 años seguidos sin errores. Se dejó una partida nueva guardada en ese navegador.
- Los commits de esta fase todavía no se subieron a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin guardar en git.

## Pendiente / próximos pasos
- Jugar una partida real para ajustar números: cuánto tarda llegar a +80, el regalo que mandan los aliados (es chico), el costo de 20 ⚖️ de la guerra.
- Idea: que los pueblos que odian a Roma (-50 o menos) ataquen antes.
- Pendientes de antes: batalla real con marcha forzada y Gran general; números de Saba; marcar con un dedo en el celular.
