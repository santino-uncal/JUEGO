// Modo historia: partidas que arrancan en un momento real de la historia de Roma, con el mapa de esa época.
// Se juegan con las mismas reglas que "Rey de Roma"; solo cambia cómo empieza la partida.
//
// Cada etapa tiene:
//   nombre, icono, fecha (para el menú), anio: año en que empieza (negativo = antes de Cristo)
//   resumen: lo que se lee en el menú.  intro: lo que se cuenta al empezar.
//   objetivo: { texto, pueblos }: se gana al conquistar (o hacer vasallos) a esos pueblos.  victoria: texto al ganar.
//   periodo: 0 Monarquía, 1 República, 2 Imperio.
//   techs: tecnologías que ya tenés. Puede ser el id de un período ("monarquia", "republica") para tenerlas todas.
//   recursos, habitantes, apoyo, fama: cómo arranca Roma.
//   nivelRoma: nivel de la ciudad de Roma (cada nivel suma terrenos).  edificios: lo que ya está construido en Roma.
//   ejercito: soldados en casa.  barcos / naves: barcos de carga y de guerra.
//   conquistados: pueblos que ya son de Roma (sus tierras y ciudades son tuyas).
//   vasallos: pueblos que ya son tus reinos vasallos.
//   guerras: { pueblo: años } pueblos que están en guerra con Roma y en cuántos años llega su ejército.
//   pueblos: cambios a los pueblos en esta época (nombre, ciudad, desc, fuerza, capital en otro lugar con x/y,
//            ciudades: la lista nueva de sus otras ciudades). Solo hay que poner lo que cambia.
//   unir: { pueblo: otroPueblo } pueblos que en esta época no existen: sus tierras y ciudades pasan a otro.
//   tierras: [{ de, a, x: [desde, hasta], y: [desde, hasta] }] zonas del mapa que pasan de un pueblo a otro
//            ("roma" = Roma). Las ciudades que quedan adentro cambian de dueño también.
//   ciudadesRoma: ciudades romanas que no salen de ningún pueblo conquistado ({ nombre, x, y }).
//   conocido: rectángulo del mapa que ya conocés al empezar ({ x: [desde, hasta], y: [desde, hasta] }).
const HISTORIA = {
  punicas: {
    nombre: "Guerras púnicas", icono: "🐘", fecha: "264 a.C.", anio: -264,
    resumen: "Roma ya manda en casi toda Italia. Al otro lado del mar, Cartago domina el comercio y las islas. La ciudad de Mesina pide ayuda y estalla la guerra por Sicilia.",
    intro: "Año 264 a.C. Roma ya es dueña de Italia, desde el Lacio hasta Tarento. Cartago, la gran potencia del mar, no quiere a Roma en Sicilia: la guerra empieza ya. Vas a necesitar barcos (⛵ Navegación y 🛳️ Flota de guerra) para llegar a África.",
    objetivo: { texto: "Conquistar Cartago", pueblos: ["cartagineses"] },
    victoria: "Cartago cayó. Como dijo Catón: <i>Carthago delenda est</i>. Roma es la dueña del Mediterráneo occidental.",
    periodo: 1,
    techs: ["monarquia", "vias", "arqueria", "disciplina", "ingenieria", "derecho", "mercaderes", "astronomia"],
    recursos: { comida: 250, madera: 250, piedra: 150, oro: 300, ciencia: 0, poder: 120 },
    habitantes: 42, apoyo: 60, fama: 20,
    nivelRoma: 3,
    edificios: ["casa", "casa", "casa", "casa", "casa", "casa", "granja", "granja", "granja", "granja", "aserradero", "aserradero",
                "cantera", "biblioteca", "mercado", "templo", "cuartel", "muralla", "herreria", "establo", "foro", "acueducto", "taller"],
    ejercito: { lanceros: 30, arqueros: 20, caballeria: 10, general: 1 },
    conquistados: ["latinos", "etruscos", "umbros", "samnitas", "mesapios", "italos"],
    guerras: { cartagineses: 5 },
    // Tarento y la Magna Grecia ya son romanas; Siracusa (en Sicilia) sigue siendo griega
    tierras: [{ de: "liga", a: "roma", x: [200, 240], y: [200, 237] }],
    pueblos: {
      cartagineses: { fuerza: 400, crece: 6, desc: "La gran potencia del mar: tienen Cerdeña, Córcega, el oeste de Sicilia y la costa de África. Sus flotas no tienen rival… por ahora." },
      celtas: { fuerza: 120, crece: 3, desc: "Celtas del valle del Po. Todavía no son romanos y odian a Roma desde que la saquearon hace más de cien años." },
      liga: { nombre: "Reinos griegos", fuerza: 250, crece: 4, desc: "Macedonia, las ciudades de Grecia y Siracusa, en Sicilia. Herederos de Alejandro Magno." },
      persas: { nombre: "Imperio seléucida", desc: "El reino más grande de los que dejó Alejandro Magno: va de Anatolia y Egipto hasta la India." },
      indios: { nombre: "Imperio maurya", desc: "El gran imperio de la India, gobernado desde Pataliputra por el rey Ashoka." },
      zhou: { nombre: "Reinos combatientes", desc: "China está partida en reinos que pelean entre sí. Muy pronto Qin los va a unir a todos." },
    },
    conocido: { x: [20, 340], y: [120, 330] },
  },

  imperio: {
    nombre: "Inicio del Imperio", icono: "🦅", fecha: "27 a.C.", anio: -27,
    resumen: "Octavio ganó las guerras civiles y el Senado lo nombra Augusto. El Imperio rodea todo el Mediterráneo, pero más allá del Rin y del Danubio esperan los bárbaros.",
    intro: "Año 27 a.C. El Senado te da el nombre de Augusto: sos el primer emperador de Roma. El Mediterráneo es todo tuyo, el <i>Mare Nostrum</i>. Ahora toca llevar las fronteras más lejos: Germania, Britania y Dacia.",
    objetivo: { texto: "Conquistar Germania, Britania y Dacia", pueblos: ["germanos", "britanos", "dacios"] },
    victoria: "Las águilas romanas llegaron a Britania, a Germania y a los montes de Dacia. El Imperio está en su máxima extensión.",
    periodo: 2,
    techs: ["monarquia", "republica"],
    recursos: { comida: 600, madera: 500, piedra: 400, oro: 900, ciencia: 0, poder: 300 },
    habitantes: 100, apoyo: 70, fama: 60,
    nivelRoma: 5,
    edificios: ["casa", "casa", "casa", "casa", "casa", "casa", "casa", "casa", "casa", "granja", "granja", "granja", "granja", "granja",
                "aserradero", "aserradero", "cantera", "cantera", "biblioteca", "biblioteca", "mercado", "mercado", "templo", "templo",
                "cuartel", "muralla", "herreria", "establo", "taller", "acueducto", "acueducto", "puerto", "anfiteatro", "foro", "comerciante"],
    ejercito: { legionarios: 60, caballeria: 20, catapulta: 6, pretorianos: 10, general: 1 },
    barcos: 6, naves: 6,
    conquistados: ["latinos", "etruscos", "umbros", "samnitas", "mesapios", "italos", "celtas", "cartagineses", "liga", "galos",
                   "celtiberos", "lusitanos", "numidas", "ilirios", "peonios",
                   "masaliotas", "emporitanos", "gaditanos", "cireneos", "tirios", "rodios", "bizantinos", "sinopenses"],
    vasallos: ["tracios", "bosforo"],
    guerras: { germanos: 12 },
    // Anatolia, Siria y Egipto son romanas; del Éufrates para allá mandan los partos
    tierras: [{ de: "persas", a: "roma", x: [280, 391], y: [175, 380] }],
    ciudadesRoma: [{ nombre: "Sardes", x: 304, y: 235 }, { nombre: "Alejandría", x: 330, y: 347 }, { nombre: "Antioquía", x: 360, y: 262 }],
    pueblos: {
      persas: { nombre: "Imperio parto", ciudad: "Ctesifonte", x: 437, y: 310, fuerza: 1200, crece: 10,
                ciudades: [{ nombre: "Ecbatana", x: 460, y: 290 }, { nombre: "Persépolis", x: 503, y: 346 }, { nombre: "Bactra", x: 617, y: 256 }],
                desc: "Jinetes y arqueros que viven del Éufrates hasta la India. Destrozaron al ejército de Craso en Carras." },
      germanos: { fuerza: 700, crece: 10, desc: "Tribus de los bosques al otro lado del Rin. Muchos guerreros, pocas ciudades y ningún miedo a las legiones." },
      britanos: { fuerza: 400, crece: 5, desc: "Tribus de Britania e Hibernia. Julio César desembarcó dos veces, pero nunca se quedó." },
      dacios: { fuerza: 500, crece: 6, desc: "Montañeses ricos en oro, al norte del Danubio. Sus fortalezas en los Cárpatos son difíciles de tomar." },
      tracios: { nombre: "Reino odrisio", desc: "Reino tracio aliado y sometido a Roma." },
      indios: { nombre: "Reinos indios", desc: "Los reinos de la India, a orillas del Ganges, con elefantes de guerra." },
      zhou: { nombre: "Dinastía Han", desc: "El gran imperio de China, en el otro extremo de la Ruta de la Seda." },
    },
    conocido: { x: [20, 400], y: [80, 360] },
  },

  crisis: {
    nombre: "Crisis del siglo III", icono: "🔥", fecha: "260 d.C.", anio: 260,
    resumen: "El emperador Valeriano cayó prisionero de los persas. El Imperio se parte en tres: el Imperio galo en el oeste, Palmira en el este y Roma en el medio, con bárbaros en todas las fronteras.",
    intro: "Año 260 d.C. Los persas capturaron al emperador Valeriano. El oeste se separó como Imperio galo y Palmira se queda con el este. Los godos y los alamanes cruzan las fronteras y la gente está harta. ¡Salvá a Roma y volvé a unir el Imperio!",
    objetivo: { texto: "Reconquistar el Imperio galo y Palmira", pueblos: ["galos", "tirios"] },
    victoria: "Como Aureliano, el <i>Restitutor Orbis</i>: volviste a unir el Imperio. Roma sobrevivió a su peor crisis.",
    periodo: 2,
    techs: ["monarquia", "republica", "pax", "censo", "imperial", "urbanismo", "academia", "auxiliares", "limes"],
    recursos: { comida: 300, madera: 300, piedra: 250, oro: 250, ciencia: 0, poder: 150 },
    habitantes: 96, apoyo: 35, fama: 40,
    nivelRoma: 6,
    edificios: ["casa", "casa", "casa", "casa", "casa", "casa", "casa", "casa", "casa", "casa", "granja", "granja", "granja", "granja", "granja",
                "aserradero", "aserradero", "cantera", "cantera", "biblioteca", "biblioteca", "mercado", "mercado", "templo", "templo",
                "cuartel", "muralla", "herreria", "establo", "taller", "acueducto", "acueducto", "puerto", "anfiteatro", "foro", "comerciante", "termas"],
    ejercito: { legionarios: 50, auxiliares: 30, caballeria: 25, pretorianos: 10, catapulta: 4, general: 1 },
    barcos: 4, naves: 4,
    conquistados: ["latinos", "etruscos", "umbros", "samnitas", "mesapios", "italos", "celtas", "cartagineses", "liga",
                   "celtiberos", "lusitanos", "numidas", "ilirios", "peonios", "tracios", "britanos",
                   "masaliotas", "emporitanos", "gaditanos", "cireneos", "rodios", "bizantinos", "sinopenses"],
    vasallos: ["bosforo"],
    guerras: { persas: 4, germanos: 3, dacios: 6, galos: 8 },
    tierras: [
      { de: "persas", a: "roma", x: [280, 340], y: [175, 260] },          // Anatolia sigue siendo romana
      { de: "persas", a: "tirios", x: [280, 395], y: [255, 380] },        // Siria y Egipto son de Palmira
      { de: "persas", a: "tirios", x: [341, 395], y: [175, 254] },        // y el este de Anatolia también
    ],
    ciudadesRoma: [{ nombre: "Sardes", x: 304, y: 235 }],
    pueblos: {
      galos: { nombre: "Imperio galo", ciudad: "Lugdunum", fuerza: 1200, crece: 10, muro: 0.5,
               desc: "El general Póstumo se proclamó emperador en la Galia. Tiene sus propias legiones, igual de romanas que las tuyas." },
      tirios: { nombre: "Imperio de Palmira", ciudad: "Palmira", x: 375, y: 288, independiente: false, color: "#d4a373", icono: "🐫", fuerza: 1000, crece: 8, cada: 7,
                botin: { oro: 400, comida: 120 }, tributo: { oro: 15, comida: 4 },
                ciudades: [{ nombre: "Antioquía", x: 360, y: 262 }, { nombre: "Alejandría", x: 330, y: 347 }, { nombre: "Tiro", x: 351, y: 282 }],
                desc: "La reina Zenobia gobierna desde Palmira, la ciudad de las caravanas. Se quedó con Siria, Egipto y parte de Anatolia." },
      persas: { nombre: "Imperio sasánida", ciudad: "Ctesifonte", x: 437, y: 310, fuerza: 1800, crece: 12,
                ciudades: [{ nombre: "Ecbatana", x: 460, y: 290 }, { nombre: "Persépolis", x: 503, y: 346 }, { nombre: "Bactra", x: 617, y: 256 }],
                desc: "El rey Sapor I derrotó a tres emperadores romanos y tomó prisionero a Valeriano." },
      germanos: { nombre: "Alamanes y francos", fuerza: 700, crece: 8, desc: "Confederaciones de tribus germánicas que cruzan el Rin para saquear." },
      dacios: { nombre: "Godos", ciudad: "Sarmizegetusa", fuerza: 600, crece: 8, desc: "Pueblo germánico que llegó a orillas del Danubio. Saquearon Atenas y mataron al emperador Decio." },
      indios: { nombre: "Imperio kushán", desc: "Reino de la India y de Asia central, en la Ruta de la Seda." },
      zhou: { nombre: "Tres Reinos", desc: "China está partida en tres reinos que pelean entre sí." },
    },
    conocido: { x: [20, 420], y: [60, 360] },
  },

  reconquista: {
    nombre: "Reconquista", icono: "⚓", fecha: "527 d.C.", anio: 527,
    resumen: "Justiniano acaba de ser coronado emperador en Constantinopla y sueña con recuperar el oeste. Los vándalos tienen África, los ostrogodos toda Italia y los visigodos Hispania. Solo Roma, con su Senado, sigue fiel al emperador.",
    intro: "Año 527 d.C. Justiniano es el nuevo emperador. Tenés Oriente, Grecia y los Balcanes, y el Senado de Roma se levantó a tu favor: la ciudad es tuya, pero está rodeada de godos. Los vándalos dominan África desde Cartago. ¡Recuperá el viejo Imperio de Occidente!",
    objetivo: { texto: "Recuperar África de los vándalos, Italia de los ostrogodos e Hispania de los visigodos", pueblos: ["cartagineses", "celtas", "celtiberos"] },
    victoria: "África, Italia e Hispania vuelven a ser romanas. El sueño de Justiniano se cumplió: el Mediterráneo es otra vez el <i>Mare Nostrum</i>.",
    periodo: 2,
    techs: ["monarquia", "republica", "pax", "censo", "imperial", "urbanismo", "academia", "auxiliares", "limes", "comercio", "termas", "hormigon", "medicina"],
    recursos: { comida: 400, madera: 350, piedra: 300, oro: 600, ciencia: 0, poder: 200 },
    habitantes: 64, apoyo: 50, fama: 50,
    nivelRoma: 4,
    edificios: ["casa", "casa", "casa", "casa", "casa", "casa", "casa", "granja", "granja", "granja", "granja",
                "aserradero", "aserradero", "cantera", "biblioteca", "mercado", "templo", "templo",
                "cuartel", "muralla", "herreria", "establo", "taller", "acueducto", "foro"],
    ejercito: { auxiliares: 40, caballeria: 30, legionarios: 10, catapulta: 4, general: 1 },
    barcos: 8, naves: 6,
    conquistados: ["latinos", "liga", "peonios", "tracios", "ilirios",
                   "cireneos", "rodios", "bizantinos", "sinopenses", "tirios"],
    vasallos: ["bosforo"],
    guerras: { celtas: 4, persas: 10 },
    unir: { etruscos: "celtas", umbros: "celtas", samnitas: "celtas", mesapios: "celtas", italos: "celtas", lusitanos: "celtiberos", emporitanos: "celtiberos", gaditanos: "celtiberos", masaliotas: "galos" },
    tierras: [
      { de: "persas", a: "roma", x: [280, 391], y: [175, 380] },
      { de: "liga", a: "celtas", x: [195, 240], y: [195, 262] },   // Tarento y Siracusa son ostrogodas
      { de: "cartagineses", a: "celtiberos", x: [20, 120], y: [195, 261] },   // el sur de Hispania es visigodo
    ],
    ciudadesRoma: [{ nombre: "Sardes", x: 304, y: 235 }, { nombre: "Alejandría", x: 330, y: 347 }, { nombre: "Antioquía", x: 360, y: 262 }],
    pueblos: {
      liga: { ciudades: [{ nombre: "Esparta", x: 264, y: 251 }] },
      cartagineses: { nombre: "Reino vándalo", fuerza: 700, crece: 6, icono: "⚔️",
                      ciudades: [{ nombre: "Caralis", x: 170, y: 237 }, { nombre: "Lilibeo", x: 202, y: 249 }, { nombre: "Leptis Magna", x: 206, y: 306 }],
                      desc: "Los vándalos cruzaron desde Hispania y le quitaron África a Roma hace cien años. Desde Cartago dominan el mar, Cerdeña y Córcega." },
      celtas: { nombre: "Ostrogodos", ciudad: "Ravena", x: 196, y: 183, color: "#4b6cb7", icono: "🛡️", fuerza: 900, crece: 8, muro: 0.5,
                ciudades: [{ nombre: "Mediolanum", x: 178, y: 174 }, { nombre: "Verona", x: 185, y: 173 }, { nombre: "Augusta Taurinorum", x: 168, y: 178 },
                           { nombre: "Veyes", x: 189, y: 191 }, { nombre: "Volaterrae", x: 194, y: 187 }, { nombre: "Spoletium", x: 202, y: 202 }, { nombre: "Perusia", x: 203, y: 196 },
                           { nombre: "Beneventum", x: 210, y: 215 }, { nombre: "Tarento", x: 233, y: 221 }, { nombre: "Consentia", x: 223, y: 230 }, { nombre: "Siracusa", x: 214, y: 254 }],
                desc: "La reina Amalasunta gobierna desde Ravena toda Italia y Sicilia. Los godos son guerreros duros y no van a soltar Italia sin pelear." },
      celtiberos: { nombre: "Visigodos", ciudad: "Toletum", x: 64, y: 224, fuerza: 700, crece: 6,
                    ciudades: [{ nombre: "Numancia", x: 74, y: 206 }, { nombre: "Caesaraugusta", x: 80, y: 210 }, { nombre: "Olisipo", x: 32, y: 238 },
                               { nombre: "Emerita Augusta", x: 40, y: 239 }, { nombre: "Gades", x: 49, y: 256 }, { nombre: "Barcino", x: 116, y: 212 }],
                    desc: "Reino germánico que domina Hispania desde Toledo." },
      galos: { nombre: "Reino franco", ciudad: "Lutecia", x: 113, y: 139, fuerza: 900, crece: 8,
               ciudades: [{ nombre: "Augustodunum", x: 124, y: 158 }, { nombre: "Arvernis", x: 118, y: 170 }, { nombre: "Burdigala", x: 94, y: 179 }, { nombre: "Massalia", x: 130, y: 191 }],
               desc: "Los hijos del rey Clodoveo se reparten la Galia. Son católicos como vos, pero no son de fiar." },
      germanos: { nombre: "Sajones y turingios", desc: "Pueblos germánicos de los bosques del norte." },
      britanos: { nombre: "Anglosajones y britanos", desc: "Britania se la reparten los britanos y los anglos y sajones que llegaron del mar." },
      dacios: { nombre: "Gépidos", desc: "Pueblo germánico que se quedó con las tierras al norte del Danubio." },
      numidas: { nombre: "Reinos moros", desc: "Reinos bereberes de las montañas y los desiertos del norte de África." },
      persas: { nombre: "Imperio sasánida", ciudad: "Ctesifonte", x: 437, y: 310, fuerza: 1500, crece: 10,
                ciudades: [{ nombre: "Ecbatana", x: 460, y: 290 }, { nombre: "Persépolis", x: 503, y: 346 }, { nombre: "Bactra", x: 617, y: 256 }],
                desc: "El rey Cavades gobierna Persia y está en guerra con Roma por las tierras del Cáucaso." },
      kush: { nombre: "Reinos de Nubia", desc: "Reinos cristianos a orillas del Nilo, al sur de Egipto." },
      damot: { nombre: "Reino de Aksum", ciudad: "Aksum",
              ciudades: [{ nombre: "Adulis", x: 388, y: 460 }, { nombre: "Matara", x: 387, y: 469 }, { nombre: "Yeha", x: 379, y: 479 }],
              desc: "Reino cristiano del Cuerno de África, rico gracias al comercio del mar Rojo." },
      saba: { nombre: "Reino de Himyar", desc: "Reino del sur de Arabia, que vende incienso a todo el mundo." },
      indios: { nombre: "Imperio gupta", desc: "Reino de la India que se está desarmando por los ataques de los hunos." },
      zhou: { nombre: "China del Norte y del Sur", desc: "China está partida en dos: dinastías en el norte y en el sur." },
    },
    conocido: { x: [20, 420], y: [80, 360] },
  },
};
