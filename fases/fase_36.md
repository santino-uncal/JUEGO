# Fase 36 — Artículos bien puestos en la crónica

## Fecha
3 de diciembre de 2026

## Commits
- `9537c0b` Crónica: artículos bien puestos en los nombres de los pueblos (Bernicia, al reino de Essex, el imperio Gupta)

## Qué se hizo
- El artículo de cada pueblo ahora sale de su nombre (función `partesPueblo` en `js/ciudad-reglas.js`), no de las marcas `singular`/`articulo` de los datos, que estaban mal o quedaban viejas cuando una etapa le cambiaba el nombre a un pueblo:
  - "Reino…", "Imperio…" → el; "Liga…", "Confederación…", "Dinastía…", "Heptarquía…" → la; "Tribus…" → las;
  - Epiro, Ponto y Egipto llevan "el";
  - los reinos con nombre propio van sin artículo ("Bernicia", "Qin", "Irlanda");
  - los pueblos van con "los" y en minúscula ("los ostrogodos").
- Los nombres propios conservan la mayúscula ("el reino de Essex").
- Funciones nuevas `aPueblo` y `dePueblo`, que arman "al" y "del" ("invadió al reino de Essex", "una zona del Epiro").
- El verbo concuerda con el pueblo ("El reino vándalo ataca", "Los godos atacan").
- Se arreglaron los mensajes que tenían "Los …" escrito a mano (rendición, saqueos, rechazos, marchas, derrota). Ahora también dicen el nombre de la capital (Constantinopla en la Reconquista).

## Estado al cerrar
- Probado en el navegador: se revisó el nombre de cada pueblo en las 4 etapas y en el juego normal, y se simularon varios años en cada una sin errores.
- Todo está subido a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin commitear (no es parte de este trabajo).

## Pendiente / próximos pasos
- Jugar la Reconquista para ver si conquistar Italia en zonas grandes resulta demasiado fácil.
- Bizancio tiene solo 4 casillas de tierra; agrandarla si hace falta.
- Las marcas `articulo` de los datos ya no se usan (se pueden borrar algún día). `singular` sigue sirviendo para los nombres propios.
- Jugar cada etapa de punta a punta para ajustar la dificultad.
