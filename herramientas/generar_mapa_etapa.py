# Genera el mapa de dueños de una etapa del Modo historia a partir de un dibujo del usuario.
# Uso (desde la carpeta del juego):   py herramientas/generar_mapa_etapa.py   (o con el id de una etapa: ... imperio)
#
# Etapas con mapa propio: ver ETAPAS (las cuatro: Guerras púnicas, Inicio del Imperio, Crisis del siglo III y Reconquista).
# El terreno (mar, llanura, bosque, montaña) es el del mapa de siempre: solo cambia de quién es cada casilla.
#
# 1. El dibujo está corrido respecto de herramientas/mapa-mundo.png: "desplazamiento" lo acomoda.
# 2. Cada píxel se clasifica por su color ("paleta"). Los bordes borrosos toman el color de al lado.
# 3. Cada casilla de tierra del mapa del juego toma la letra del píxel que le toca.
#    Las casillas de tierra que en el dibujo caen en el mar toman la letra de la tierra más cercana.
# 4. Se escribe data/mapa-<etapa>.js y una vista previa en herramientas/vista-<etapa>.png.
#    Al final se imprime, para cada pueblo, en qué casilla cae cada ciudad pedida en "ciudades".
import math
import re
import sys
from collections import deque
from pathlib import Path
from PIL import Image

import generar_mapa as g

AQUI = Path(__file__).parent
ROMA = (196, 207)   # casilla de la ciudad de Roma (MAPA.roma en data/ciudad.js)

# Cada etapa con mapa propio:
#   dibujo: la imagen que mandó el usuario
#   desplazamiento: píxel de mapa-mundo.png = píxel del dibujo + desplazamiento (calculado comparando las costas)
#   paleta: color del dibujo → letra del pueblo (ver "letra" en ENEMIGOS y en las etapas de data/historia.js)
#   mismo_color: (letra, otra letra, x) si dos pueblos tienen el mismo color: al este de ese píxel va la otra letra
#   tolerancia: { letra: n } cuánto se puede alejar un píxel del color para contar (13 si no se dice). Para zonas muy chicas y borrosas.
#   isla_roma: radio (en casillas) alrededor de la ciudad de Roma que es de Roma aunque el dibujo diga otra cosa
#   solo_en: { letra: (desde x, hasta x) } para colores chiquitos que se pueden confundir con un borde de otro lado
#   ciudades: ciudades de los pueblos (en píxeles del dibujo). Se busca la casilla del pueblo más cercana.
#             Las que ya existían en el juego se ponen con su casilla (en data/ciudad.js) y se controlan en el navegador.
ETAPAS = {
    "punicas": {
        "dibujo": "mapa-punicas.png",
        "desplazamiento": (13, 15),
        "paleta": [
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
        ],
        "mismo_color": ("s", "n", 400),   # Esparta / Anuradhapura
        "ciudades": {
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
        },
    },
    "imperio": {
        "dibujo": "mapa-imperio.png",
        "desplazamiento": (17, 15),
        "paleta": [
            ((255, 255, 255), "~"),   # mar
            ((188, 188, 188), "-"),   # tierra de nadie
            ((237, 28, 36), "R"),     # Imperio romano
            ((0, 64, 128), "W"),      # Celtas
            ((0, 128, 128), "c"),     # Cántabros
            ((128, 128, 255), "G"),   # Germanos
            ((255, 242, 0), "D"),     # Dacios
            ((0, 162, 232), "X"),     # Reino odrisio
            ((128, 0, 64), "b"),      # Tribus del Bósforo
            ((181, 230, 29), "m"),    # Mauretania
            ((239, 228, 176), "Q"),   # Tribus bereberes
            ((153, 217, 234), "e"),   # Nabateos
            ((112, 146, 190), "V"),   # Kush
            ((34, 177, 76), "F"),     # Aksum
            ((255, 0, 255), "i"),     # Reino himyarita
            ((128, 64, 64), "a"),     # Saba
            ((255, 128, 64), "t"),    # Qataban
            ((0, 255, 0), "h"),       # Reino de Hadramaut
            ((255, 201, 14), "r"),    # Armenia
            ((63, 72, 204), "P"),     # Imperio parto
            ((255, 174, 201), "s"),   # Alanos
            ((185, 122, 87), "k"),    # Kangju
            ((136, 0, 21), "w"),      # Wusun
            ((200, 191, 231), "y"),   # Yuezhi
            ((0, 128, 192), "d"),     # Saka
            ((128, 128, 192), "O"),   # Dinastía Mahameghavahana
            ((0, 255, 64), "p"),      # Imperio Satavahana
            ((0, 255, 255), "g"),     # Kalinga
            ((128, 255, 0), "l"),     # Dinastía Chola
            ((255, 255, 0), "j"),     # Reino Pandya
            ((255, 128, 255), "n"),   # Anuradhapura
            ((255, 128, 128), "J"),   # Dinastía Han
            ((255, 255, 128), "o"),   # Goguryeo
            ((128, 255, 128), "u"),   # Okjeo
            ((0, 255, 128), "v"),     # Dongye
            ((0, 128, 255), "x"),     # Silla
            ((128, 255, 255), "z"),   # Confederación Mahan
            ((255, 128, 192), "q"),   # Confederación Byeonhan
        ],
        "ciudades": {
            "c": [("Amaya", 35, 119)],
            "m": [("Iol Caesarea", 75, 175), ("Volubilis", 45, 183)],
            "Q": [("Garama", 150, 215)],
            "e": [("Petra", 275, 210), ("Hegra", 285, 228)],
            "V": [("Meroe", 252, 285), ("Napata", 245, 265)],
            "F": [("Aksum", 280, 330), ("Adulis", 290, 310)],
            "i": [("Zafar", 325, 325)],
            "a": [("Marib", 333, 315)],
            "t": [("Timna", 343, 319)],
            "h": [("Shabwa", 365, 310)],
            "r": [("Artaxata", 340, 135), ("Tigranocerta", 326, 145)],
            "b": [("Panticapea", 292, 100)],
            "X": [("Seutópolis", 218, 123)],
            "s": [("Tanais", 370, 80)],
            "k": [("Bityan", 470, 95)],
            "w": [("Chigu", 515, 110)],
            "y": [("Lanshi", 470, 160)],
            "d": [("Sirkap", 497, 245)],
            "O": [("Pataliputra", 590, 255)],
            "p": [("Pratishthana", 520, 300)],
            "g": [("Kalinganagara", 553, 293)],
            "l": [("Uraiyur", 531, 344)],
            "j": [("Madurai", 527, 357)],
            "n": [("Anuradhapura", 547, 374)],
            "J": [("Chang'an", 700, 190), ("Luoyang", 720, 185), ("Linzi", 765, 170), ("Ji", 780, 135), ("Chengdu", 690, 210), ("Panyu", 740, 270)],
            "o": [("Jolbon", 812, 118), ("Gungnae", 818, 128)],
            "u": [("Okjeo", 835, 128)],
            "v": [("Dongye", 830, 150)],
            "x": [("Gyeongju", 836, 168)],
            "z": [("Mokji", 825, 168)],
            "q": [("Gimhae", 831, 173)],
        },
    },
    "crisis": {
        "dibujo": "mapa-crisis.png",
        "desplazamiento": (18, 11),
        "paleta": [
            ((255, 255, 255), "~"),   # mar
            ((188, 188, 188), "-"),   # tierra de nadie
            ((237, 28, 36), "R"),     # Imperio romano
            ((0, 128, 64), "W"),      # Celtas
            ((255, 127, 39), "B"),    # Imperio galo
            ((0, 0, 255), "G"),       # Germanos
            ((128, 0, 128), "c"),     # Alamanes
            ((128, 0, 255), "D"),     # Godos
            ((0, 0, 160), "b"),       # Reino del Bósforo
            ((0, 128, 0), "Q"),       # Tribus bereberes
            ((255, 201, 14), "p"),    # Imperio de Palmira
            ((128, 128, 255), "e"),   # Nabateos
            ((0, 128, 128), "V"),     # Kush
            ((0, 64, 128), "F"),      # Aksum
            ((128, 0, 64), "i"),      # Reino himyarita
            ((255, 0, 128), "a"),     # Saba
            ((255, 128, 0), "h"),     # Reino de Hadramaut
            ((63, 72, 204), "P"),     # Imperio sasánida
            ((239, 228, 176), "s"),   # Alanos
            ((153, 217, 234), "k"),   # Kangju
            ((200, 191, 231), "w"),   # Wusun
            ((112, 146, 190), "x"),   # Xiongnu del sur
            ((0, 162, 232), "f"),     # Imperio kushán
            ((255, 242, 0), "d"),     # Saka
            ((185, 122, 87), "O"),    # Dinastía Mahameghavahana
            ((136, 0, 21), "g"),      # Imperio Vakataka
            ((255, 128, 128), "l"),   # Dinastía Chola
            ((255, 255, 128), "j"),   # Reino Pandya
            ((128, 255, 128), "n"),   # Anuradhapura
            ((255, 255, 0), "J"),     # Cao Wei
            ((255, 128, 255), "m"),   # Shu Han
            ((255, 128, 192), "v"),   # Wu
            ((0, 128, 255), "t"),     # Champa
            ((128, 255, 255), "u"),   # Funan
            ((0, 255, 128), "y"),     # Langkasuka
            ((128, 255, 0), "o"),     # Goguryeo
            ((0, 255, 64), "z"),      # Okjeo del norte
            ((0, 255, 255), "q"),     # Okjeo del sur
            ((0, 128, 192), "r"),     # Dongye
            ((128, 128, 192), "1"),   # Baekje
            ((255, 0, 255), "2"),     # Confederación Mahan
            ((128, 64, 64), "3"),     # Silla
            ((255, 128, 64), "4"),    # Confederación Gaya
            ((0, 255, 0), "5"),       # Wa
        ],
        # (los colores de Corea son tan chicos que un borde de otro lado los podría imitar)
        "solo_en": {l: (790, 870) for l in "zqr1234"},
        "ciudades": {
            "W": [("Alt Clut", 35, 28)],
            "c": [("Agri Decumates", 165, 92)],
            "b": [("Panticapea", 290, 100)],
            "Q": [("Altava", 110, 202), ("Rusaddir", 135, 205)],
            "e": [("Petra", 274, 214), ("Bostra", 285, 205)],
            "V": [("Meroe", 250, 300), ("Napata", 245, 278)],
            "F": [("Aksum", 280, 342), ("Adulis", 290, 320)],
            "i": [("Zafar", 323, 334)],
            "a": [("Marib", 329, 326)],
            "h": [("Shabwa", 360, 318)],
            "s": [("Tanais", 380, 85)],
            "k": [("Bityan", 470, 100)],
            "w": [("Chigu", 525, 118)],
            "x": [("Longcheng", 559, 84)],
            "f": [("Purushapura", 500, 200), ("Bactra", 482, 150), ("Kapisa", 497, 175)],
            "d": [("Ujjayini", 505, 262), ("Barygaza", 490, 270)],
            "O": [("Pataliputra", 590, 250), ("Tamralipta", 605, 270)],
            "g": [("Nandivardhana", 525, 300)],
            "l": [("Uraiyur", 530, 345)],
            "j": [("Madurai", 525, 360)],
            "n": [("Anuradhapura", 546, 379)],
            "J": [("Luoyang", 722, 176), ("Ye", 735, 170), ("Chang'an", 703, 178), ("Ji", 775, 140), ("Dunhuang", 620, 125)],
            "m": [("Chengdu", 700, 225)],
            "v": [("Jianye", 765, 215), ("Panyu", 740, 280), ("Wuchang", 735, 235)],
            "t": [("Indrapura", 700, 315)],
            "u": [("Vyadhapura", 698, 350)],
            "y": [("Langkasuka", 660, 365)],
            "o": [("Gungnae", 812, 125), ("Jolbon", 808, 118)],
            "z": [("Okjeo del norte", 836, 134)],
            "q": [("Okjeo", 829, 142)],
            "r": [("Dongye", 831, 156)],
            "1": [("Wiryeseong", 827, 163)],
            "2": [("Mokji", 824, 174)],
            "3": [("Gyeongju", 835, 170)],
            "4": [("Gimhae", 830, 179)],
            "5": [("Yamatai", 860, 188), ("Izumo", 868, 180)],
        },
    },
    "reconquista": {
        "dibujo": "mapa-reconquista.png",
        "desplazamiento": (12, 20),
        "paleta": [
            ((255, 255, 255), "~"),   # mar
            ((188, 188, 188), "-"),   # tierra de nadie
            ((237, 28, 36), "R"),     # Imperio bizantino
            ((255, 255, 185), "W"),   # Irlanda
            ((0, 255, 255), "b"),     # Reino de Strathclyde
            ((128, 255, 0), "c"),     # Bernicia
            ((0, 128, 192), "d"),     # Deira (el mismo color que Pallava: se separan por dónde están)
            ((128, 255, 128), "e"),   # Reino de Mercia
            ((239, 228, 176), "f"),   # Heptarquía británica
            ((128, 128, 255), "g"),   # Reino de East Anglia
            ((32, 0, 32), "h"),       # Reino de Essex
            ((255, 174, 201), "i"),   # Wessex
            ((255, 128, 255), "j"),   # Kent
            ((255, 0, 128), "k"),     # Sussex
            ((128, 0, 128), "l"),     # Dumnonia
            ((63, 72, 204), "B"),     # Francos
            ((255, 128, 0), "m"),     # Burgundios
            ((112, 146, 190), "n"),   # Suevos
            ((0, 162, 232), "T"),     # Visigodos
            ((255, 201, 14), "K"),    # Vándalos
            ((255, 242, 0), "C"),     # Ostrogodos
            ((153, 217, 234), "D"),   # Gépidos
            ((181, 230, 29), "o"),    # Jázaros
            ((200, 191, 231), "p"),   # Nabateos
            ((128, 255, 255), "q"),   # Kinda
            ((255, 0, 255), "V"),     # Makuria
            ((136, 0, 21), "F"),      # Aksum
            ((128, 128, 0), "a"),     # Reino himyarita
            ((185, 122, 87), "P"),    # Imperio sasánida
            ((0, 128, 64), "r"),      # Heftalitas
            ((0, 128, 255), "s"),     # Maitraka
            ((128, 64, 64), "t"),     # Vardhana
            ((0, 0, 64), "u"),        # Kannauj
            ((255, 128, 128), "O"),   # Imperio Gupta
            ((163, 73, 164), "v"),    # Vakataka
            ((128, 128, 192), "w"),   # Nala
            ((128, 0, 64), "x"),      # Dinastía Ganga oriental
            ((64, 128, 128), "z"),    # Reino Pandya
            ((0, 0, 255), "1"),       # Dinastía Ganga occidental
            ((0, 255, 0), "2"),       # Kalabhra
            ((128, 0, 255), "3"),     # Anuradhapura
            ((255, 255, 0), "4"),     # Tuyuhun
            ((128, 64, 0), "J"),      # Wei del norte
            ((0, 64, 64), "5"),       # Liang
            ((255, 128, 64), "6"),    # Goguryeo
            ((0, 64, 128), "7"),      # Funan
            ((0, 0, 160), "8"),       # Langkasuka
        ],
        "mismo_color": ("d", "y", 300),   # Deira / Pallava
        # (Inglaterra está dibujada muy chiquita y borrosa: sus colores se aceptan menos parecidos, pero solo ahí)
        "tolerancia": {l: 45 for l in "bcdefghijkl"},
        "solo_en": {**{l: (0, 90) for l in "bcdefghijkl"}, "C": (0, 400), "4": (400, 900)},
        "isla_roma": 6,
        "ciudades": {
            "W": [("Tara", 21, 39)],
            "b": [("Alt Clut", 44, 24)],
            "c": [("Bamburgh", 58, 30)],
            "d": [("Eboracum", 65, 40)],
            "e": [("Tamworth", 62, 44)],
            "f": [("Deganwy", 50, 44)],
            "g": [("Rendlesham", 73, 46)],
            "h": [("Lundenwic", 69, 52)],
            "i": [("Venta", 60, 54)],
            "j": [("Cantwaraburg", 73, 55)],
            "k": [("Selsey", 67, 57)],
            "l": [("Tintagel", 45, 58)],
            "m": [("Lugdunum", 108, 95), ("Genava", 115, 88)],
            "n": [("Bracara", 24, 122)],
            "o": [("Tanais", 336, 88)],
            "p": [("Bostra", 287, 208)],
            "q": [("Qaryat al-Faw", 335, 245)],
            "r": [("Bactra", 488, 141), ("Panjikent", 480, 115)],
            "s": [("Valabhi", 495, 262)],
            "t": [("Thanesar", 549, 209)],
            "u": [("Kannauj", 550, 224)],
            "v": [("Nandivardhana", 530, 290)],
            "w": [("Pushkari", 560, 279)],
            "x": [("Kalinganagara", 573, 284)],
            "y": [("Kanchipuram", 542, 315)],
            "z": [("Madurai", 525, 341)],
            "1": [("Talakad", 533, 336)],
            "2": [("Kaveripattinam", 543, 350)],
            "3": [("Anuradhapura", 552, 369)],
            "4": [("Fuqi", 647, 137)],
            "J": [("Luoyang", 728, 160), ("Chang'an", 709, 165), ("Pingcheng", 735, 130), ("Ye", 741, 158)],
            "5": [("Jiankang", 771, 206), ("Jiangling", 740, 220), ("Panyu", 746, 271), ("Chengdu", 706, 216)],
            "6": [("Pyongyang", 828, 150), ("Gungnae", 818, 116)],
            "7": [("Vyadhapura", 704, 341)],
            "8": [("Langkasuka", 666, 356)],
        },
    },
}


def letra_de(c, x, e):
    mejor, dmin = None, 1e9
    for col, l in e["paleta"]:
        d = sum((a - b) ** 2 for a, b in zip(c, col))
        if d < dmin:
            mejor, dmin = l, d
    mismo = e.get("mismo_color")
    if mismo and mejor == mismo[0] and x > mismo[2]:
        mejor = mismo[1]
    zona = e.get("solo_en", {}).get(mejor)
    if zona and not zona[0] <= x <= zona[1]:
        return mejor, 1e9
    return mejor, math.sqrt(dmin)


def clasificar(im, e):
    """Letra de cada píxel del dibujo (los bordes borrosos toman la letra de al lado)."""
    w, h = im.size
    px = im.load()
    letra = [[None] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            l, d = letra_de(px[x, y], x, e)
            # (exigente: los bordes son mezcla de dos colores y se parecen a un tercero)
            if d < e.get("tolerancia", {}).get(l, 13):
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


def a_dibujo(hx, hy, e):
    """Píxel del dibujo que le toca a una casilla (hace el camino inverso de generar_mapa.py)."""
    vx, vy = g.a_imagen(hx, hy)
    # Sicilia se movió en el mapa del juego: se busca su lugar original en el dibujo
    x0, y0, x1, y1 = g.SICILIA
    mx, my = g.MOVER_SICILIA
    if x0 + mx <= vx <= x1 + mx + 1 and y0 + my <= vy <= y1 + my + 1:
        vx, vy = vx - mx, vy - my
    sx, sy, tx, ty = g.AJUSTE
    nx, ny = vx * sx + tx, vy * sy + ty   # píxel de mapa-mundo.png
    return nx - e["desplazamiento"][0], ny - e["desplazamiento"][1]


def leer_terreno():
    texto = (AQUI.parent / "data" / "mapa-mundo.js").read_text(encoding="utf8")
    bloque = texto.split("const MAPA_TERRENO = [")[1].split("];")[0]
    return re.findall(r'"([^"]*)"', bloque)


def generar(etapa):
    e = ETAPAS[etapa]
    im = Image.open(AQUI / e["dibujo"]).convert("RGB")
    w, h = im.size
    letra = clasificar(im, e)
    terreno = leer_terreno()
    H, W = len(terreno), len(terreno[0])
    duenos = [["~"] * W for _ in range(H)]
    for hy in range(H):
        for hx in range(W):
            if terreno[hy][hx] == "~":
                continue
            px, py = a_dibujo(hx, hy, e)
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

    # Roma es una isla dentro de otro pueblo (la ciudad de Roma es MAPA.roma en data/ciudad.js)
    if e.get("isla_roma"):
        def cubo(x, y):
            q = x - (y - (y & 1)) // 2
            return q, y, -q - y
        rq, rr, rs = cubo(*ROMA)
        for hy in range(H):
            for hx in range(W):
                q, r, s = cubo(hx, hy)
                if duenos[hy][hx] != "~" and max(abs(q - rq), abs(r - rr), abs(s - rs)) <= e["isla_roma"]:
                    duenos[hy][hx] = "R"

    # Ciudades: la casilla del pueblo más cercana al punto pedido
    print(f"--- {etapa} ---\nCiudades (columna, fila):")
    marcas = []
    for l, lista in e["ciudades"].items():
        for nombre, px, py in lista:
            # punto del dibujo → casilla aproximada
            sx, sy, tx, ty = g.AJUSTE
            vx, vy = (px + e["desplazamiento"][0] - tx) / sx, (py + e["desplazamiento"][1] - ty) / sy
            cx, cy = g.a_hex(vx, vy)
            mejor = min(((abs(x - cx) + abs(y - cy), x, y) for y in range(max(0, cy - 15), min(H, cy + 16))
                         for x in range(max(0, cx - 15), min(W, cx + 16)) if duenos[y][x] == l), default=None)
            if not mejor:
                print(f"  ¡{nombre} ({l}) no tiene territorio cerca!")
                continue
            marcas.append((mejor[1], mejor[2]))
            print(f'  {l} {{ nombre: "{nombre}", x: {mejor[1]}, y: {mejor[2]} }}')

    salida = AQUI.parent / "data" / f"mapa-{etapa}.js"
    with open(salida, "w", encoding="utf8") as f:
        f.write(f"// De quién es cada casilla al empezar la etapa \"{etapa}\" del Modo historia (sale de la imagen herramientas/{e['dibujo']}).\n")
        f.write("// Se genera con herramientas/generar_mapa_etapa.py: no tocarlo a mano.\n")
        f.write("// Mismas letras que MAPA_DUENOS (ver \"letra\" en ENEMIGOS y en los pueblos de la etapa en data/historia.js).\n")
        f.write("var MAPAS_HISTORIA = typeof MAPAS_HISTORIA === \"undefined\" ? {} : MAPAS_HISTORIA;\n")
        f.write(f"MAPAS_HISTORIA.{etapa} = [\n")
        for fila in duenos:
            f.write(f'  "{"".join(fila)}",\n')
        f.write("];\n")
    print(f"Mapa de {W} x {H}: {salida.name}")

    # Vista previa
    colores = {l: c for c, l in e["paleta"]}
    colores["~"] = (60, 120, 200)
    if e.get("mismo_color"):
        colores[e["mismo_color"][1]] = colores[e["mismo_color"][0]]
    prev = Image.new("RGB", (W, H))
    for y in range(H):
        for x in range(W):
            prev.putpixel((x, y), colores[duenos[y][x]])
    for x, y in marcas:
        prev.putpixel((x, y), (0, 0, 0))
    prev.save(AQUI / f"vista-{etapa}.png")


if __name__ == "__main__":
    # Sin nada: todas las etapas. Si no, las que se pidan (por ejemplo: py herramientas/generar_mapa_etapa.py imperio)
    for etapa in sys.argv[1:] or ETAPAS:
        generar(etapa)
