# Genera el mapa de dueños de una etapa del Modo historia a partir de un dibujo del usuario.
# Uso (desde la carpeta del juego):   py herramientas/generar_mapa_etapa.py
#
# Por ahora hay una sola etapa con mapa propio: las Guerras púnicas (herramientas/mapa-punicas.png).
# El terreno (mar, llanura, bosque, montaña) es el del mapa de siempre: solo cambia de quién es cada casilla.
#
# 1. El dibujo está corrido respecto de herramientas/mapa-mundo.png: DESPLAZAMIENTO lo acomoda.
# 2. Cada píxel se clasifica por su color (PALETA). Los bordes borrosos toman el color de al lado.
# 3. Cada casilla de tierra del mapa del juego toma la letra del píxel que le toca.
#    Las casillas de tierra que en el dibujo caen en el mar toman la letra de la tierra más cercana.
# 4. Se escribe data/mapa-<etapa>.js y una vista previa en herramientas/vista-<etapa>.png.
#    Al final se imprime, para cada pueblo, en qué casilla cae cada ciudad pedida en CIUDADES.
import math
import re
from collections import deque
from pathlib import Path
from PIL import Image

import generar_mapa as g

AQUI = Path(__file__).parent
ETAPA = "punicas"
DIBUJO = AQUI / "mapa-punicas.png"
# píxel de mapa-mundo.png = píxel del dibujo + DESPLAZAMIENTO (calculado comparando las costas)
DESPLAZAMIENTO = (13, 15)

# Color del dibujo → letra del pueblo (ver "letra" en ENEMIGOS y en las etapas de data/historia.js)
PALETA = [
    ((255, 255, 255), "~"),   # mar
    ((188, 188, 188), "-"),   # tierra de nadie
    ((237, 28, 36), "R"),     # Roma
    ((0, 128, 0), "W"),       # Celtas (Britania)
    ((0, 128, 64), "B"),      # Galos
    ((0, 255, 0), "G"),       # Tribus germanas
    ((255, 128, 0), "C"),     # Galos cisalpinos
    ((128, 64, 64), "T"),     # Celtíberos
    ((255, 128, 64), "Z"),    # Lusitanos
    ((163, 73, 164), "K"),    # Cartago
    ((128, 255, 255), "M"),   # Númidas
    ((255, 128, 255), "Q"),   # Tribus bereberes
    ((34, 177, 76), "e"),     # Egipto ptolemaico
    ((64, 0, 128), "V"),      # Kush
    ((0, 128, 128), "Y"),     # Ilirios
    ((0, 64, 128), "N"),      # Peonios
    ((0, 255, 255), "D"),     # Dacios
    ((0, 0, 255), "X"),       # Reino odrisio
    ((153, 217, 234), "c"),   # Macedonia
    ((255, 127, 39), "d"),    # Epiro
    ((185, 122, 87), "H"),    # Liga griega
    ((255, 174, 201), "i"),   # Bitinia
    ((0, 128, 255), "b"),     # Tribus del Bósforo
    ((239, 228, 176), "s"),   # Esparta (el mismo color que Anuradhapura: se separan por dónde están)
    ((136, 0, 21), "p"),      # Ponto
    ((181, 230, 29), "g"),    # Galacia
    ((0, 162, 232), "k"),     # Capadocia
    ((255, 201, 14), "r"),    # Armenia
    ((255, 242, 0), "P"),     # Imperio seléucida
    ((0, 0, 160), "a"),       # Saba
    ((128, 0, 128), "t"),     # Qataban
    ((128, 0, 255), "h"),     # Hadramaut
    ((63, 72, 204), "O"),     # Imperio maurya
    ((200, 191, 231), "l"),   # Dinastía Chola
    ((64, 0, 64), "y"),       # Yuezhi
    ((0, 0, 128), "q"),       # Qin
    ((0, 64, 0), "z"),        # Zhao
    ((0, 64, 64), "x"),       # Yan
    ((128, 64, 0), "w"),      # Wei
    ((128, 128, 0), "j"),     # Han
    ((128, 255, 128), "o"),   # Qi
    ((128, 128, 64), "u"),    # Lu
    ((255, 0, 128), "v"),     # Chu
    ((0, 0, 64), "J"),        # Dinastía Zhou
]
# Esparta y Anuradhapura tienen el mismo color: lo que está al este de este píxel es Anuradhapura
ANURADHAPURA = ("s", "n", 400)

# Ciudades de los pueblos (en píxeles del dibujo). Se busca la casilla del pueblo más cercana.
# Las que ya existían en el juego se ponen con su casilla (en data/ciudad.js) y acá solo se controlan.
CIUDADES = {
    "c": [("Pela", 206, 137), ("Anfípolis", 213, 131)],
    "d": [("Ambracia", 192, 147)],
    "s": [("Esparta", 202, 162)],
    "i": [("Nicomedia", 250, 138)],
    "b": [("Panticapea", 296, 101), ("Olbia", 278, 97)],
    "p": [("Amasia", 285, 135), ("Trapezunte", 307, 132)],
    "g": [("Ancira", 264, 146)],
    "k": [("Mazaca", 292, 146)],
    "r": [("Armavir", 340, 136), ("Tigranocerta", 330, 152)],
    "e": [("Alejandría", 249, 205), ("Menfis", 251, 216), ("Tebas", 263, 243), ("Jerusalén", 268, 196)],
    "t": [("Timna", 339, 326)],
    "h": [("Shabwa", 366, 313)],
    "l": [("Uraiyur", 535, 358)],
    "n": [("Anuradhapura", 552, 375)],
    "y": [("Dunhuang", 662, 120), ("Wuwei", 690, 140)],
    "q": [("Xianyang", 705, 182), ("Chengdu", 690, 205)],
    "z": [("Handan", 738, 160), ("Jinyang", 730, 140)],
    "x": [("Ji", 784, 135)],
    "w": [("Daliang", 740, 178)],
    "j": [("Xinzheng", 728, 192)],
    "o": [("Linzi", 768, 170)],
    "u": [("Qufu", 758, 172)],
    "v": [("Ying", 755, 222), ("Shouchun", 768, 205)],
    "J": [("Luoyang", 723, 183)],
}


def letra_de(c, x):
    mejor, dmin = None, 1e9
    for col, l in PALETA:
        d = sum((a - b) ** 2 for a, b in zip(c, col))
        if d < dmin:
            mejor, dmin = l, d
    if mejor == ANURADHAPURA[0] and x > ANURADHAPURA[2]:
        mejor = ANURADHAPURA[1]
    return mejor, math.sqrt(dmin)


def clasificar(im):
    """Letra de cada píxel del dibujo (los bordes borrosos toman la letra de al lado)."""
    w, h = im.size
    px = im.load()
    letra = [[None] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            l, d = letra_de(px[x, y], x)
            # (exigente: los bordes son mezcla de dos colores y se parecen a un tercero)
            if d < 13:
                letra[y][x] = l
    g.rellenar(letra, w, h)
    # Manchitas sueltas: se borran y se vuelven a rellenar, salvo que sea el pedazo más grande de ese pueblo
    visto = [[False] * w for _ in range(h)]
    manchas, mayor = [], {}
    for y in range(h):
        for x in range(w):
            if visto[y][x]:
                continue
            l, pila, celdas = letra[y][x], [(x, y)], []
            visto[y][x] = True
            while pila:
                cx, cy = pila.pop()
                celdas.append((cx, cy))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < w and 0 <= ny < h and not visto[ny][nx] and letra[ny][nx] == l:
                        visto[ny][nx] = True
                        pila.append((nx, ny))
            manchas.append((l, celdas))
            mayor[l] = max(mayor.get(l, 0), len(celdas))
    for l, celdas in manchas:
        if len(celdas) < 10 and len(celdas) < mayor[l] and l != "~":
            for x, y in celdas:
                letra[y][x] = None
    g.rellenar(letra, w, h)
    return letra


def a_dibujo(hx, hy):
    """Píxel del dibujo que le toca a una casilla (hace el camino inverso de generar_mapa.py)."""
    vx, vy = g.a_imagen(hx, hy)
    # Sicilia se movió en el mapa del juego: se busca su lugar original en el dibujo
    x0, y0, x1, y1 = g.SICILIA
    mx, my = g.MOVER_SICILIA
    if x0 + mx <= vx <= x1 + mx + 1 and y0 + my <= vy <= y1 + my + 1:
        vx, vy = vx - mx, vy - my
    sx, sy, tx, ty = g.AJUSTE
    nx, ny = vx * sx + tx, vy * sy + ty   # píxel de mapa-mundo.png
    return nx - DESPLAZAMIENTO[0], ny - DESPLAZAMIENTO[1]


def leer_terreno():
    texto = (AQUI.parent / "data" / "mapa-mundo.js").read_text(encoding="utf8")
    bloque = texto.split("const MAPA_TERRENO = [")[1].split("];")[0]
    return re.findall(r'"([^"]*)"', bloque)


def main():
    im = Image.open(DIBUJO).convert("RGB")
    w, h = im.size
    letra = clasificar(im)
    terreno = leer_terreno()
    H, W = len(terreno), len(terreno[0])
    duenos = [["~"] * W for _ in range(H)]
    for hy in range(H):
        for hx in range(W):
            if terreno[hy][hx] == "~":
                continue
            px, py = a_dibujo(hx, hy)
            ix, iy = int(px), int(py)
            duenos[hy][hx] = letra[iy][ix] if 0 <= ix < w and 0 <= iy < h else "-"
            if duenos[hy][hx] == "~":
                duenos[hy][hx] = None
    # Tierra que en el dibujo cae en el mar: la letra de la tierra más cercana (sin pasar por el mar)
    cola = deque((x, y) for y in range(H) for x in range(W) if duenos[y][x] not in (None, "~"))
    while cola:
        x, y = cola.popleft()
        for nx, ny in g.vecinos(x, y, W, H):
            if duenos[ny][nx] is None:
                duenos[ny][nx] = duenos[y][x]
                cola.append((nx, ny))
    for y in range(H):
        for x in range(W):
            if duenos[y][x] is None:
                duenos[y][x] = "-"

    # Ciudades: la casilla del pueblo más cercana al punto pedido
    print("Ciudades (columna, fila):")
    marcas = []
    for l, lista in CIUDADES.items():
        for nombre, px, py in lista:
            # punto del dibujo → casilla aproximada
            sx, sy, tx, ty = g.AJUSTE
            vx, vy = (px + DESPLAZAMIENTO[0] - tx) / sx, (py + DESPLAZAMIENTO[1] - ty) / sy
            cx, cy = g.a_hex(vx, vy)
            mejor = min(((abs(x - cx) + abs(y - cy), x, y) for y in range(max(0, cy - 15), min(H, cy + 16))
                         for x in range(max(0, cx - 15), min(W, cx + 16)) if duenos[y][x] == l), default=None)
            if not mejor:
                print(f"  ¡{nombre} ({l}) no tiene territorio cerca!")
                continue
            marcas.append((mejor[1], mejor[2]))
            print(f'  {l} {{ nombre: "{nombre}", x: {mejor[1]}, y: {mejor[2]} }}')

    salida = AQUI.parent / "data" / f"mapa-{ETAPA}.js"
    with open(salida, "w", encoding="utf8") as f:
        f.write(f"// De quién es cada casilla al empezar la etapa \"{ETAPA}\" del Modo historia (sale de la imagen herramientas/mapa-{ETAPA}.png).\n")
        f.write("// Se genera con herramientas/generar_mapa_etapa.py: no tocarlo a mano.\n")
        f.write("// Mismas letras que MAPA_DUENOS (ver \"letra\" en ENEMIGOS y en los pueblos de la etapa en data/historia.js).\n")
        f.write("var MAPAS_HISTORIA = typeof MAPAS_HISTORIA === \"undefined\" ? {} : MAPAS_HISTORIA;\n")
        f.write(f"MAPAS_HISTORIA.{ETAPA} = [\n")
        for fila in duenos:
            f.write(f'  "{"".join(fila)}",\n')
        f.write("];\n")
    print(f"Mapa de {W} x {H}: {salida.name}")

    # Vista previa
    colores = {l: c for c, l in PALETA}
    colores["~"] = (60, 120, 200)
    colores["n"] = (239, 228, 176)
    prev = Image.new("RGB", (W, H))
    for y in range(H):
        for x in range(W):
            prev.putpixel((x, y), colores[duenos[y][x]])
    for x, y in marcas:
        prev.putpixel((x, y), (0, 0, 0))
    prev.save(AQUI / f"vista-{ETAPA}.png")


if __name__ == "__main__":
    main()
