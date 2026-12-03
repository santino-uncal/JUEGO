# Fase 34 — Un mapa propio para cada etapa del Modo historia

## Fecha
2 de diciembre de 2026

## Commits
- `17c7291` Guerras púnicas con el mapa de la época: 44 zonas dibujadas por el usuario y 23 pueblos nuevos
- `12eb01b` Inicio del Imperio con el mapa de la época: 36 zonas dibujadas por el usuario y 18 pueblos nuevos
- `d040207` Mapa del mundo más ancho hasta Corea; reinos coreanos en el Inicio del Imperio
- `967793c` Crisis del siglo III con el mapa de la época: 42 zonas, 28 pueblos nuevos y el mundo agrandado hasta Japón
- `32a25c3` Reconquista con el mapa de la época: 46 zonas dibujadas por el usuario y 33 pueblos nuevos

## Qué se hizo
- El usuario dibujó un mapa político por cada etapa (en `herramientas/mapa-<etapa>.png`), nombró cada color y quedaron cargados en el juego:
  - Guerras púnicas
  - Inicio del Imperio
  - Crisis del siglo III
  - Reconquista
- Herramienta nueva `herramientas/generar_mapa_etapa.py`:
  - alinea el dibujo con el mapa del mundo;
  - pasa cada color a un pueblo;
  - genera `data/mapa-<etapa>.js`;
  - calcula en qué casilla queda cada ciudad.
- Pueblos de cada etapa en `data/historia.js`:
  - `nuevos`: pueblos que solo existen en esa época;
  - `fuera`: pueblos que no existen en esa época;
  - `pueblos`: cambios a pueblos que ya existían (nombre, color, ciudades).
- El mundo se agrandó hacia el este, primero hasta Corea y después hasta Japón. El terreno viejo quedó idéntico.
- En la Reconquista:
  - jugás con el Imperio bizantino;
  - Roma es una isla rodeada de ostrogodos;
  - Inglaterra está partida en sus reinitos.

## Estado al cerrar
- Las 4 etapas con mapa propio andan bien. En cada una se controló que las capitales y ciudades caen dentro de sus fronteras, que ningún pueblo vivo queda sin tierras y que pasan varios años simulados sin errores.
- Todo está subido a GitHub.
- `herramientas/comparacion-kush-damot-saba.png` sigue sin commitear (no es parte de este trabajo).

## Pendiente / próximos pasos
- No hay más etapas para dibujar.
- Jugar cada etapa de punta a punta para ajustar la dificultad (fuerza de los pueblos, guerras iniciales, recursos).
