# Fase 31 — Ejércitos en el mapa, zonas ocupadas y copiar partida

## Fecha
1 de diciembre de 2026

## Commit(s)
- `7000a1c` Ejércitos en el mapa: se arman con soldados, se mueven con la ficha ⚔️ y ocupan zonas enemigas (rayadas) hasta que termina la guerra
- `96413af` Botón Copiar partida en la ventana de partidas, para poder mandarla como texto
- `5bbf028` Los ejércitos avanzan por zonas sin explorar y las van descubriendo
- Este resumen va en un commit propio.

## Qué se hizo
- **⚔️ Ejércitos en el mapa** (`EJERCITOS_ROMA` en `data/ciudad.js`; sección "Ejércitos romanos en el mapa" en `js/ciudad-reglas.js`):
  - En la pestaña Ejército, **➕ Formar un ejército** saca soldados de casa. Aparece en Roma como una ficha roja con ⚔️ y el texto "I · 50" (Ejército I, II…, con números romanos para no confundirse con la tropa Legionarios).
  - Se mueve tocando la ficha y después **🎯 Elegir destino**, o con **Mandar el Ejército I acá** desde cualquier zona. Avanza 3 zonas por año (+1 con un ⭐ General) y sigue solo los años siguientes. Su camino se dibuja con una línea roja punteada.
  - **➕ Sumar soldados** (solo en Roma o en una ciudad tuya) y **🏠 Volver a casa** (solo en tu territorio; si pelearon ese año, vuelven cansados).
  - Los soldados que están afuera no defienden Roma, pero comen y los mercenarios cobran su sueldo.
  - Si se cruza con un ejército enemigo en marcha, pelean en el campo (`chocarConMarcha`).
- **Zonas ocupadas** (`estado.ocupadas`):
  - Una zona común que gana un ejército queda **rayada en rojo** sobre el color del pueblo y suma al marcador de la guerra.
  - Si ganás la guerra (exigir o vasallaje), las ocupadas pasan a Roma (`anexarOcupadas`). Si hay paz blanca o perdés, vuelven a su dueño (`limpiarOcupadas`) y los ejércitos que quedaron en tierra ajena vuelven a la zona romana más cercana.
  - Las ciudades y capitales siguen pasando a Roma enseguida, pagando ⚖️.
- **Reemplaza el ataque de antes:** por tierra solo se ataca con ejércitos. Desde Roma queda **⛵ Atacar por mar**. Se borró el viejo "destino del ejército" (`rumbo`); en las partidas guardadas se descarta.
- Refactor: `pelearZona` (batalla por una zona, la usan el ataque por mar y los ejércitos) y `chocarConMarcha` (batalla en el campo).
- **📤 Copiar partida** en la ventana 📚 Partidas: copia la partida como texto (~60 KB). Si el navegador no deja copiar solo, muestra el texto seleccionado para hacer Ctrl+C.
- Los ejércitos **cruzan zonas sin explorar** y las van descubriendo. El destino tiene que estar visto. También se corrigió que el camino a veces no era el más corto.

## Estado al cerrar
- Probado en el navegador interno (puerto 8124):
  - formar ejército, ocupar zonas rayadas y tomar Alba Longa;
  - paz blanca, exigir y vasallaje con zonas ocupadas;
  - volver a casa, sumar soldados, guardar y recargar, partidas viejas;
  - copiar partida;
  - marcha por zonas sin explorar hasta los etruscos.
- Partidas automáticas hasta el año 81 sin errores (unos 270 ms por año).
- Todo subido a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin guardar en git.

## Pendiente / próximos pasos
- **Trabón en el año 75** de la partida del usuario: no se pudo reproducir. Falta que el usuario la mande con 📤 Copiar partida para cargarla y ver qué pasa.
- Ajustar jugando: velocidad de los ejércitos (3 zonas por año), bajas al perder (50%). Una batalla gasta todo el año, así que cruzar territorio enemigo es lento.
- Los ejércitos no cruzan el mar: los pueblos de ultramar se siguen atacando por mar desde Roma.
- La casilla elegida no sigue al ejército cuando avanza solo al pasar el año.
- Texto viejo con gramática rara: "una zona de los liga latina".
- Pendientes de antes: precio de investigadores, sueldo y tope de mercenarios, rutas comerciales; Comercio para pasar al Imperio; números de `MEJORAS`; zonas en juego en partidas avanzadas; cada cuánto ofrecen la paz; paz blanca; arrastrar el cuadro de la guerra con el dedo; ejércitos rivales por mar; números de alianzas y regalos; batalla real con marcha forzada y Gran general; marcar con un dedo en el celular.
