# Fase 33 — Modo historia

## Fecha
2 de diciembre de 2026

## Commit(s)
- `44e8473` Modo historia: 4 etapas (Guerras púnicas, Inicio del Imperio, Crisis del siglo III y Reconquista) con el mapa de cada época
- `cdc14de` Reconquista empieza en 527 d.C.: vándalos en África y toda Italia ostrogoda
- Este resumen va en un commit propio.

## Qué se hizo
- **Modo historia**, un modo nuevo en el menú principal (`index.html`). Lleva a `historia.html`, donde se elige una de las 4 etapas. Cada etapa tiene dos botones:
  - **⚔️ Jugar**: abre `ciudad.html?historia=ID`.
  - **🗺️ Ver el mapa**: abre `ciudad.html?ver=mapa&historia=ID`.
- **Datos en `data/historia.js`** (`HISTORIA`). Cada etapa define:
  - año, período y tecnologías;
  - recursos, habitantes, apoyo, nivel y edificios de Roma;
  - ejército y barcos;
  - pueblos conquistados, vasallos y guerras en marcha;
  - cambios a los pueblos de la época (nombre, capital, ciudades, fuerza, color);
  - `unir`: pueblos que en esa época son parte de otro;
  - `tierras`: rectángulos del mapa que cambian de dueño;
  - `ciudadesRoma`: ciudades romanas que no salen de ningún pueblo;
  - `conocido`: la zona del mapa que ya conocés al empezar.
- **Las 4 etapas:**

  | Etapa | Fecha | Situación al empezar | Objetivo |
  |---|---|---|---|
  | Guerras púnicas | 264 a.C. | Italia romana (Tarento incluida). En guerra con Cartago desde el principio. | Conquistar Cartago |
  | Inicio del Imperio | 27 a.C. | Todo el Mediterráneo es romano. Al este, el Imperio parto. Tracia y el Bósforo son vasallos. | Conquistar Germania, Britania y Dacia |
  | Crisis del siglo III | 260 d.C. | Imperio galo en la Galia; Palmira (los "tirios", renombrados) en Siria, Egipto y el este de Anatolia. Guerra con sasánidas, alamanes, godos y el Imperio galo. | Reconquistar el Imperio galo y Palmira |
  | Reconquista | 527 d.C. | Vándalos en África; toda Italia ostrogoda salvo Roma y el Lacio; visigodos en toda Hispania; francos en la Galia. Guerra con ostrogodos y persas. | Vencer a vándalos, ostrogodos y visigodos |

- **Reglas** (`js/ciudad-reglas.js`):
  - `partidaNueva(historia)`, `armarEtapa` y `aplicarHistoria`. `aplicarHistoria` vuelve a dejar `ENEMIGOS` como en la copia `ENEMIGOS_BASE` y le aplica los cambios de la etapa. Se llama en cada `prepararMapa`, así que al cambiar de partida guardada los pueblos quedan bien.
  - Los pueblos que no existen en una época quedan con `fuera: true`: sin capital, sin ciudades y sin tributo.
  - El mapa se arma en este orden: letra → `unir` → `tierras` → los pueblos conquistados pasan a Roma.
  - La victoria se gana con el objetivo de la etapa: conquistar esos pueblos o hacerlos vasallos.
- **Pantalla** (`js/ciudad.js`):
  - Arriba se ve el año real (`textoAnio`, por ejemplo "264 a.C.").
  - Cartel de inicio de la etapa y cartel de victoria propio.
  - En 📚 Partidas se ve el nombre de la etapa.
  - En "Nueva partida" se puede reiniciar la etapa o elegir otra.
  - Al entrar a una etapa, la partida que tenías se guarda sola en 📚 Partidas.
  - Las ciudades históricas (Sardes, Alejandría, Antioquía) cuentan como conquistadas.

## Estado al cerrar
- Probado en el navegador interno (puerto 8124):
  - En las 4 etapas cada capital y cada ciudad está en el territorio de su dueño.
  - Se simularon entre 25 y 40 años por etapa sin errores ni derrotas instantáneas.
  - Cambiar entre partidas guardadas deja bien los nombres de los pueblos.
  - El cartel de victoria funciona.
- Todo subido a GitHub.

## Pendiente / próximos pasos
- Ajustar la dificultad jugando de verdad. Las fuerzas enemigas son una estimación y la economía crece mucho por los tributos de tantos pueblos conquistados.
- Fronteras aproximadas por cómo es el mapa:
  - en la Crisis, Britania es romana y Dacia es de los godos;
  - en la Reconquista, Roma es un enclave dentro de la Italia ostrogoda, porque el juego necesita a Roma como capital.
- Las etapas no tienen tutorial propio (se puede abrir el de Rey de Roma).
- `herramientas/comparacion-kush-damot-saba.png` sigue sin commitear.
