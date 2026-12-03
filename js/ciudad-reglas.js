// Rey de Roma – reglas del juego (sin nada de pantalla, solo la lógica).
// Todo el estado de la partida vive en `estado`.

let estado = null;

// ---------- Partida nueva ----------

// historia (opcional): el id de una etapa del Modo historia (ver data/historia.js)
function partidaNueva(historia = null) {
  const lotes = Array(INICIO.lotes).fill(null);
  lotes[INICIO.loteRegia] = { tipo: "regia", falta: 0 };
  const ejercito = {};
  for (const u in UNIDADES) ejercito[u] = 0;
  const nueva = {
    turno: 1,
    rec: { ...INICIO.recursos },
    habitantes: INICIO.habitantes,
    lotes, techs: {}, ejercito, enemigos: {},
    colonias: [], ejercitosRoma: [], ocupadas: [],
    saqueos: 0, cansadas: {}, periodo: 0, apoyo: APOYO.inicio, fama: 0,
    log: [], terminado: false, resultado: null,
  };
  if (historia && HISTORIA[historia]) nueva.historia = historia;
  aplicarHistoria(nueva);   // (los pueblos de esa época, antes de armar sus ejércitos)
  for (const id in ENEMIGOS) nueva.enemigos[id] = enemigoNuevo(id);
  if (nueva.historia) armarEtapa(nueva);
  else prepararMapa(nueva);
  return nueva;
}

// ---------- Modo historia ----------
// Los pueblos tal como son en el juego normal, para volver a dejarlos así al cambiar de partida
const ENEMIGOS_BASE = JSON.parse(JSON.stringify(ENEMIGOS));
const etapa = (partida = estado) => (partida && partida.historia && HISTORIA[partida.historia]) || null;

// Deja los pueblos como son en la época de esa partida (nombres, capitales, ciudades, fuerza).
// Los pueblos que en esa época no existen (los de "unir" y "fuera") quedan sin capital ni ciudades: d.fuera = true.
// Los pueblos "nuevos" de la etapa solo existen en esa etapa.
function aplicarHistoria(partida) {
  const h = etapa(partida);
  mudarCapital(partida);
  const nuevos = (h && h.nuevos) || {};
  for (const id in ENEMIGOS) if (!ENEMIGOS_BASE[id]) delete ENEMIGOS[id];
  for (const id in { ...ENEMIGOS_BASE, ...nuevos }) {
    const d = ENEMIGOS[id] || (ENEMIGOS[id] = {});
    for (const k in d) delete d[k];
    Object.assign(d, JSON.parse(JSON.stringify(ENEMIGOS_BASE[id] || nuevos[id])));
    if (!h) continue;
    if (h.pueblos && h.pueblos[id]) Object.assign(d, JSON.parse(JSON.stringify(h.pueblos[id])));
    if ((h.unir && h.unir[id]) || (h.fuera && h.fuera.includes(id))) Object.assign(d, { fuera: true, x: -1000, y: -1000, ciudades: [] });
  }
  CIUDADES_EN.clear();
  for (const id in ENEMIGOS) ciudadesExtra(id).forEach((c, k) => CIUDADES_EN.set(c.y * MAPA_ANCHO + c.x, { id, k }));
}

// Arma una partida del Modo historia: el mapa de la época, Roma ya crecida, sus tecnologías y su ejército
function armarEtapa(p) {
  const h = etapa(p);
  for (const id of [...(h.conquistados || []), ...Object.keys(h.unir || {}), ...(h.fuera || [])]) p.enemigos[id].vivo = false;
  prepararMapa(p);
  // Ciudades romanas que no salen de ningún pueblo conquistado, y las de los pueblos vivos que quedaron en tierra romana
  for (const c of h.ciudadesRoma || []) {
    const lotes = Array(CONQUISTA.lotes).fill(null);
    lotes[CONQUISTA.lotePlaza] = { tipo: "plaza", falta: 0 };
    CONQUISTA.edificios.forEach((tipo, k) => { lotes[k] = { tipo, falta: 0 }; });
    p.colonias.push({ nombre: c.nombre, x: c.x, y: c.y, lotes, historica: true });
    p.duenos[c.y * MAPA_ANCHO + c.x] = "roma";
  }
  for (const id in ENEMIGOS)
    if (p.enemigos[id].vivo) ciudadesExtra(id).forEach((c, k) => { if (p.duenos[c.y * MAPA_ANCHO + c.x] === "roma") sumarCiudadConquistada(id, p, k); });
  // Roma
  p.periodo = h.periodo || 0;
  for (const t of h.techs || []) {
    if (PERIODOS.some((per) => per.id === t)) { for (const id in TECNOLOGIAS) if (TECNOLOGIAS[id].periodo === t) p.techs[id] = true; }
    else if (TECNOLOGIAS[t]) p.techs[t] = true;
  }
  p.rec = { ...INICIO.recursos, ...h.recursos };
  p.habitantes = h.habitantes || INICIO.habitantes;
  if (h.apoyo !== undefined) p.apoyo = h.apoyo;
  p.fama = h.fama || 0;
  p.lotes = Array(INICIO.lotes + NIVELES.terrenos * ((h.nivelRoma || 1) - 1)).fill(null);
  p.lotes[INICIO.loteRegia] = { tipo: "regia", falta: 0 };
  let i = 0;
  for (const tipo of h.edificios || []) {
    while (i < p.lotes.length && p.lotes[i]) i++;
    if (i < p.lotes.length) p.lotes[i] = { tipo, falta: 0 };
  }
  for (const u in h.ejercito || {}) p.ejercito[u] = h.ejercito[u];
  p.barcos = h.barcos || 0;
  p.flota = h.naves || 0;
  // Vasallos y guerras que ya están en marcha
  for (const id of h.vasallos || []) Object.assign(p.enemigos[id], { vasallo: 1, guerra: false, proximo: null });
  for (const id in h.guerras || {}) Object.assign(p.enemigos[id], { guerra: true, marcador: 0, proximo: 1 + h.guerras[id] });
  // Lo que ya conocés del mundo
  if (h.conocido) {
    for (let y = h.conocido.y[0]; y <= h.conocido.y[1]; y++)
      for (let x = h.conocido.x[0]; x <= h.conocido.x[1]; x++) if (dentro(x, y)) p.visto[y * MAPA_ANCHO + x] = 1;
  }
  revelarTerritorio(p);
  esconderMapas(p);
}

// Año de la historia real (en el Modo historia) o el año de tu reinado
function textoAnio(partida = estado) {
  const h = etapa(partida);
  if (!h) return `Año ${partida.turno}`;
  let a = h.anio + partida.turno - 1;
  if (h.anio < 0 && a >= 0) a++;   // (no existe el año 0)
  return a < 0 ? `${-a} a.C.` : `${a} d.C.`;
}

// Estado inicial de un pueblo
const enemigoNuevo = (id) => ({
  vivo: true, guerra: false, fuerza: ENEMIGOS[id].fuerza,
  proximo: ENEMIGOS[id].primerAtaque || null, cada: ENEMIGOS[id].cada, marcha: null,
});

// Agrega el mapa a una partida (también arregla las partidas guardadas con el mapa viejo)
function prepararMapa(partida) {
  aplicarHistoria(partida);
  const h = etapa(partida);
  // Pueblos: se borran los que ya no existen y se agregan los nuevos
  for (const id in partida.enemigos) if (!ENEMIGOS[id]) delete partida.enemigos[id];
  for (const id in ENEMIGOS) {
    const e = partida.enemigos[id] || (partida.enemigos[id] = enemigoNuevo(id));
    if (e.guerra === undefined) e.guerra = !!e.marcha || (e.proximo !== null && partida.turno >= e.proximo - 2);
  }
  if (!partida.duenos || partida.duenos.length !== MAPA_ANCHO * MAPA_ALTO || partida.versionMapa !== MAPA.version) {
    partida.versionMapa = MAPA.version;
    partida.independientes = [];
    // De quién es cada casilla al empezar (los pueblos ya conquistados pasan a ser tuyos)
    partida.duenos = [];
    for (let y = 0; y < MAPA_ALTO; y++) {
      for (let x = 0; x < MAPA_ANCHO; x++) {
        let id = duenoInicial(x, y, partida);
        if (h && h.unir && h.unir[id]) id = h.unir[id];   // (en el Modo historia, pueblos que en esa época son parte de otro)
        partida.duenos.push(id);
      }
    }
    // Modo historia: zonas que en esa época son de otro pueblo (o de Roma)
    for (const t of (h && h.tierras) || []) {
      for (let y = t.y[0]; y <= t.y[1]; y++)
        for (let x = t.x[0]; x <= t.x[1]; x++) {
          const i = y * MAPA_ANCHO + x;
          if (dentro(x, y) && partida.duenos[i] === t.de) partida.duenos[i] = t.a;
        }
    }
    // Las tierras de los pueblos ya conquistados son tuyas
    partida.duenos = partida.duenos.map((id) => (id && id !== "roma" && !partida.enemigos[id].vivo ? "roma" : id));
    // Las ciudades fundadas en el mapa viejo se mudan a un lugar libre de tu territorio
    const puestas = [];
    // (las conquistadas se quedan donde está la capital de su pueblo)
    for (const c of partida.colonias || []) {
      if (c.conquistada && ENEMIGOS[c.conquistada]) {
        const lugar = lugarConquistada(c.conquistada, c.ciudad);
        if (lugar) {
          c.x = lugar.x; c.y = lugar.y;
          partida.duenos[c.y * MAPA_ANCHO + c.x] = "roma";
        }
        puestas.push(c);
        continue;
      }
      const lugar = lugarParaColonia(partida, puestas, c);
      if (lugar) { c.x = lugar.x; c.y = lugar.y; }
      puestas.push(c);
    }
  }
  ponerIndependientes(partida);
  // Capitales conquistadas de ciudades independientes que se mudaron (Bizancio pasó al Bósforo): la ciudad se muda también
  for (const c of partida.colonias || []) {
    const d = c.conquistada && c.ciudad === undefined && ENEMIGOS[c.conquistada];
    if (!d || !d.independiente || d.fuera || (c.x === d.x && c.y === d.y)) continue;
    c.x = d.x; c.y = d.y;
    partida.duenos[c.y * MAPA_ANCHO + c.x] = "roma";
  }
  // Los pueblos que ya conquistaste te dan su ciudad (también en partidas guardadas de antes)
  partida.colonias = partida.colonias || [];
  for (const id in ENEMIGOS) if (!partida.enemigos[id].vivo && !ENEMIGOS[id].fuera) sumarCiudadesDelPueblo(id, partida);
  // Niebla: al empezar solo conocés tu territorio y lo que está pegado a él
  if (!partida.visto || partida.visto.length !== MAPA_ANCHO * MAPA_ALTO) {
    partida.visto = Array(MAPA_ANCHO * MAPA_ALTO).fill(0);
    partida.exploradores = [];
    revelarTerritorio(partida);
    partida.mapas = null;
  }
  partida.exploradores = partida.exploradores || [];
  partida.investigadores = partida.investigadores || [];
  partida.rutas = partida.rutas || [];
  // Ejércitos en el mapa y zonas ocupadas (el viejo "destino del ejército" ya no existe)
  partida.ejercitosRoma = partida.ejercitosRoma || [];
  partida.ocupadas = partida.ocupadas || [];
  delete partida.rumbo;
  // Los aliados te muestran su capital (también en partidas guardadas de antes)
  for (const id in ENEMIGOS) {
    const e = partida.enemigos[id];
    if (e && e.vivo && e.alianza) revelar(ENEMIGOS[id].x, ENEMIGOS[id].y, ALIANZA.verCapital, partida);
  }
  if (!partida.mapas) esconderMapas(partida);
}

// Las ciudades independientes se quedan con su casilla y las de alrededor (se hace una sola vez por partida,
// así también aparecen en las partidas guardadas de antes). Las casillas que ya son de Roma no se tocan.
function ponerIndependientes(partida) {
  partida.independientes = partida.independientes || [];
  for (const id in ENEMIGOS) {
    const d = ENEMIGOS[id];
    if (!d.independiente || d.fuera) continue;
    const dueno = partida.enemigos[id].vivo ? id : "roma";
    if (partida.independientes.includes(id)) {
      // Partidas guardadas de antes de que la ciudad se mudara (Bizancio pasó al Bósforo):
      // sus casillas viejas vuelven a quien las tenía en el mapa y la ciudad se pone en su lugar nuevo
      if (dueno !== id || partida.duenos[d.y * MAPA_ANCHO + d.x] === id) continue;
      partida.duenos.forEach((o, i) => {
        if (o !== id) return;
        const x = i % MAPA_ANCHO, y = Math.floor(i / MAPA_ANCHO);
        let otro = duenoInicial(x, y, partida);
        if (otro && otro !== "roma" && (!partida.enemigos[otro] || !partida.enemigos[otro].vivo)) otro = "roma";
        partida.duenos[i] = otro === id ? null : otro;
      });
      partida.independientes = partida.independientes.filter((o) => o !== id);
    }
    partida.duenos[d.y * MAPA_ANCHO + d.x] = dueno;
    for (const c of vecinas(d.x, d.y)) {
      const i = c.y * MAPA_ANCHO + c.x;
      if (!esTierra(c.x, c.y) || partida.duenos[i] === "roma" || lugarEn(c.x, c.y) || ciudadPuebloEn(c.x, c.y)) continue;
      partida.duenos[i] = dueno;
    }
    partida.independientes.push(id);
  }
}

// ---------- Mapas antiguos ----------

// Esconde los mapas en casillas de tierra que todavía no se ven, a cierta distancia de Roma
function esconderMapas(partida) {
  const M = EXPLORACION.mapas;
  const lugares = [];
  for (let y = 0; y < MAPA_ALTO; y++)
    for (let x = 0; x < MAPA_ANCHO; x++) {
      const d = distancia(x, y, MAPA.roma.x, MAPA.roma.y);
      if (esTierra(x, y) && !partida.visto[y * MAPA_ANCHO + x] && d >= M.cerca && d <= M.lejos) lugares.push({ x, y });
    }
  partida.mapas = [];
  for (let i = 0; i < M.cantidad && lugares.length; i++) {
    partida.mapas.push(lugares.splice(Math.floor(Math.random() * lugares.length), 1)[0]);
  }
}

// Si ya se ve algún lugar con un mapa escondido, lo encontrás y te muestra una zona lejana sin explorar
function buscarMapas() {
  const M = EXPLORACION.mapas;
  const quedan = [];
  for (const m of estado.mapas || []) {
    if (!vista(m.x, m.y)) { quedan.push(m); continue; }
    const opciones = [];
    for (let y = Math.max(0, m.y - M.alcance); y <= Math.min(MAPA_ALTO - 1, m.y + M.alcance); y++)
      for (let x = Math.max(0, m.x - M.alcance - 1); x <= Math.min(MAPA_ANCHO - 1, m.x + M.alcance + 1); x++)
        if (esTierra(x, y) && !vista(x, y) && distancia(x, y, m.x, m.y) <= M.alcance) opciones.push({ x, y });
    if (!opciones.length) { anotar("📜 Encontraste un mapa antiguo, pero muestra tierras que ya conocés."); continue; }
    const destino = opciones[Math.floor(Math.random() * opciones.length)];
    const antes = Object.keys(ENEMIGOS).filter(descubierto);
    revelar(destino.x, destino.y, M.radio);
    let texto = "📜 ¡Encontraste un mapa antiguo! Te muestra una zona lejana que nadie había explorado.";
    for (const id in ENEMIGOS) {
      if (descubierto(id) && !antes.includes(id)) texto += ` ¡Descubriste las tierras de los ${ENEMIGOS[id].nombre.toLowerCase()}!`;
    }
    anotar(texto, "bien");
  }
  estado.mapas = quedan;
}

// Muestra tus zonas y las que están pegadas a ellas
function revelarTerritorio(partida = estado) {
  for (let y = 0; y < MAPA_ALTO; y++)
    for (let x = 0; x < MAPA_ANCHO; x++)
      if (partida.duenos[y * MAPA_ANCHO + x] === "roma") revelar(x, y, 1, partida);
}

function revelar(x, y, radio, partida = estado) {
  for (let dy = -radio; dy <= radio; dy++)
    for (let dx = -radio - 1; dx <= radio + 1; dx++)
      if (dentro(x + dx, y + dy) && distancia(x, y, x + dx, y + dy) <= radio) partida.visto[(y + dy) * MAPA_ANCHO + x + dx] = 1;
}

const vista = (x, y) => dentro(x, y) && estado.visto[y * MAPA_ANCHO + x];
// Un pueblo está descubierto si ya viste alguna de sus zonas
const descubierto = (id) => estado.duenos.some((d, i) => d === id && estado.visto[i]);

// ---------- Exploración ----------

// Mejora de los exploradores por tecnologías ("velocidad", "radio" o "hallazgo")
function mejoraExploracion(clave) {
  let total = 0;
  for (const id in estado.techs) {
    const e = TECNOLOGIAS[id] && TECNOLOGIAS[id].efecto && TECNOLOGIAS[id].efecto.exploracion;
    if (e && e[clave]) total += e[clave];
  }
  return total;
}

// Cuánto tarda un explorador: 1 año por cada EXPLORACION.porTurno zonas desde la zona tuya más cercana
// (lejos de Roma las zonas son más grandes, así que se avanza más rápido)
function turnosViaje(x, y) {
  let d = Infinity, desde = MAPA.roma;
  estado.duenos.forEach((dueno, i) => {
    if (dueno !== "roma") return;
    const cx = i % MAPA_ANCHO, cy = Math.floor(i / MAPA_ANCHO);
    const dd = distancia(x, y, cx, cy);
    if (dd < d) { d = dd; desde = { x: cx, y: cy }; }
  });
  const zonas = distanciaViaje(desde.x, desde.y, x, y);
  return Math.max(1, Math.ceil(zonas / (EXPLORACION.porTurno + mejoraExploracion("velocidad")) - 1e-9));
}

function puedeExplorar(x, y) {
  if (vista(x, y)) return { ok: false, motivo: "Esta zona ya la conocés." };
  if (estado.exploradores.some((e) => e.x === x && e.y === y)) return { ok: false, motivo: "Ya hay un explorador yendo para allá." };
  if (!vecinas(x, y).some((c) => vista(c.x, c.y))) return { ok: false, motivo: "Queda muy lejos: primero explorá las zonas de al lado." };
  if (libres() < 1) return { ok: false, motivo: "Necesitás un habitante libre para mandar de explorador." };
  return { ok: true };
}

function explorar(x, y) {
  if (!puedeExplorar(x, y).ok) return false;
  const t = turnosViaje(x, y);
  estado.exploradores.push({ x, y, vuelve: estado.turno + t });
  anotar(`🧭 Un explorador sale hacia lo desconocido. Vuelve en ${t} año${t > 1 ? "s" : ""}.`);
  return true;
}

// Manda un explorador a cada casilla de la lista (mientras haya habitantes libres). Devuelve cuántos salieron.
function explorarVarias(casillas) {
  let salen = 0, min = Infinity, max = 0;
  for (const { x, y } of casillas) {
    if (!puedeExplorar(x, y).ok) continue;
    const t = turnosViaje(x, y);
    estado.exploradores.push({ x, y, vuelve: estado.turno + t });
    salen++; min = Math.min(min, t); max = Math.max(max, t);
  }
  if (salen === 1) anotar(`🧭 Un explorador sale hacia lo desconocido. Vuelve en ${min} año${min > 1 ? "s" : ""}.`);
  else if (salen > 1) {
    const anios = min === max ? `${min} año${min > 1 ? "s" : ""}` : `${min} a ${max} años`;
    anotar(`🧭 Salen ${salen} exploradores hacia lo desconocido. Vuelven en ${anios}.`);
  }
  return salen;
}

// Al conquistar un pueblo te quedás con sus mapas: se ve todo lo que está cerca de su territorio
// (el que tiene ahora y el que tenía al empezar). Devuelve el texto para la crónica.
function heredarMapas(id) {
  const radio = ENEMIGOS[id].conoce || EXPLORACION.conquista;
  const letra = ENEMIGOS[id].letra;
  const inicial = mapaDuenos();
  const antes = Object.keys(ENEMIGOS).filter(descubierto);
  // Se recorre de casilla en casilla desde todo su territorio, hasta "radio" pasos
  const dist = new Int16Array(MAPA_ANCHO * MAPA_ALTO).fill(-1);
  let frente = [];
  for (let y = 0; y < MAPA_ALTO; y++)
    for (let x = 0; x < MAPA_ANCHO; x++) {
      const i = y * MAPA_ANCHO + x;
      if (estado.duenos[i] === id || inicial[y][x] === letra) { dist[i] = 0; frente.push(i); }
    }
  let nuevas = 0;
  for (let paso = 0; frente.length; paso++) {
    const sig = [];
    for (const i of frente) {
      if (!estado.visto[i]) { estado.visto[i] = 1; nuevas++; }
      if (paso === radio) continue;
      const x = i % MAPA_ANCHO, y = Math.floor(i / MAPA_ANCHO);
      for (const [dx, dy] of direcciones(y)) {
        const j = (y + dy) * MAPA_ANCHO + x + dx;
        if (dentro(x + dx, y + dy) && dist[j] < 0) { dist[j] = paso + 1; sig.push(j); }
      }
    }
    frente = sig;
  }
  if (!nuevas) return "";
  const nuevos = Object.keys(ENEMIGOS).filter((o) => descubierto(o) && !antes.includes(o));
  return ` 🗺️ Te quedás con sus mapas y conocés ${nuevas} zonas nuevas${nuevos.length ? `: ¡descubriste ${nuevos.map((o) => pueblo(o)).join(", ")}!` : "."}`;
}

// Los exploradores que terminaron su viaje vuelven y cuentan lo que vieron
function volverExploradores() {
  const quedan = [];
  for (const ex of estado.exploradores) {
    if (estado.turno < ex.vuelve) { quedan.push(ex); continue; }
    const antes = Object.keys(ENEMIGOS).filter(descubierto);
    // (en las zonas grandes el explorador ve más lejos: el radio se cuenta en zonas)
    revelar(ex.x, ex.y, (EXPLORACION.radio + mejoraExploracion("radio")) * anchoZona(ex.x, ex.y));
    let texto = "🧭 Vuelve un explorador y dibuja una parte nueva del mapa.";
    for (const id in ENEMIGOS) {
      if (descubierto(id) && !antes.includes(id)) texto += ` ¡Descubrió las tierras de los ${ENEMIGOS[id].nombre.toLowerCase()}!`;
    }
    if (Math.random() < EXPLORACION.probHallazgo + mejoraExploracion("hallazgo")) {
      const h = EXPLORACION.hallazgos[Math.floor(Math.random() * EXPLORACION.hallazgos.length)];
      for (const r in h.efecto) estado.rec[r] += h.efecto[r];
      const premio = Object.entries(h.efecto).map(([r, v]) => `+${v} ${RECURSOS[r].icono}`).join(" ");
      texto += ` Además ${h.texto}: ${premio}.`;
    }
    anotar(texto, "bien");
  }
  estado.exploradores = quedan;
}

// ---------- Super investigadores ----------

const investigando = (id) => (estado.investigadores || []).find((v) => v.id === id);
// Zonas de un pueblo que todavía no ves
const zonasOcultas = (id) => estado.duenos.filter((d, i) => d === id && !estado.visto[i]).length;

function puedeMandarInvestigadores(id) {
  const e = estado.enemigos[id];
  if (!e || !e.vivo) return { ok: false, motivo: "Ya son tuyos." };
  if (!descubierto(id)) return { ok: false, motivo: "Todavía no los descubriste." };
  const v = investigando(id);
  if (v) return { ok: false, motivo: `Tus investigadores ya están en camino: vuelven en ${Math.max(1, v.vuelve - estado.turno)} año${v.vuelve - estado.turno > 1 ? "s" : ""}.` };
  if (!zonasOcultas(id)) return { ok: false, motivo: "Ya conocés todo su territorio." };
  if (libres() < INVESTIGADORES.personas) return { ok: false, motivo: `Necesitás ${INVESTIGADORES.personas} habitantes libres para la expedición.` };
  if (!alcanza(INVESTIGADORES.costo)) return { ok: false, motivo: `No te alcanza: cuesta ${textoRecursos(INVESTIGADORES.costo)}.` };
  return { ok: true };
}

function mandarInvestigadores(id) {
  if (!puedeMandarInvestigadores(id).ok) return false;
  pagar(INVESTIGADORES.costo);
  estado.investigadores.push({ id, vuelve: estado.turno + INVESTIGADORES.turnos, personas: INVESTIGADORES.personas });
  anotar(`🔎 Contratás super investigadores: ${INVESTIGADORES.personas} habitantes salen de expedición a las tierras ${dePueblo(id)}. Vuelven en ${INVESTIGADORES.turnos} años.`);
  return true;
}

// Los investigadores que terminaron vuelven y dibujan todo el territorio del pueblo
function volverInvestigadores() {
  const quedan = [];
  for (const v of estado.investigadores) {
    if (estado.turno < v.vuelve) { quedan.push(v); continue; }
    if (!estado.enemigos[v.id] || !estado.enemigos[v.id].vivo) {
      anotar(`🔎 Vuelven tus investigadores: ${pueblo(v.id)} ya no existe como pueblo, así que no hay nada nuevo que contar.`);
      continue;
    }
    const antes = Object.keys(ENEMIGOS).filter(descubierto);
    let nuevas = 0;
    estado.duenos.forEach((d, i) => {
      if (d !== v.id) return;
      const x = i % MAPA_ANCHO, y = Math.floor(i / MAPA_ANCHO);
      for (const c of [{ x, y }, ...vecinas(x, y)]) {
        const j = c.y * MAPA_ANCHO + c.x;
        if (dentro(c.x, c.y) && !estado.visto[j]) { estado.visto[j] = 1; nuevas++; }
      }
    });
    const nuevos = Object.keys(ENEMIGOS).filter((o) => descubierto(o) && !antes.includes(o));
    anotar(`🔎 ¡Vuelven tus super investigadores! Dibujaron todo el territorio ${dePueblo(v.id)}${nuevas ? ` (${nuevas} zonas nuevas)` : ""}. Mirá el 🗺️ Mapa.${nuevos.length ? ` De paso descubrieron ${nuevos.map((o) => pueblo(o)).join(", ")}.` : ""}`, "bien");
  }
  estado.investigadores = quedan;
}

// ---------- Rutas comerciales ----------

const valorCarga = (lleva) => Object.values(lleva).reduce((a, b) => a + b, 0);
const distanciaRuta = (id) => distancia(MAPA.roma.x, MAPA.roma.y, ENEMIGOS[id].x, ENEMIGOS[id].y);
// (los años se cuentan en zonas: las grandes, lejos de Roma, se cruzan más rápido)
const aniosRuta = (id) => Math.max(COMERCIO.minimo, Math.ceil(distanciaViaje(MAPA.roma.x, MAPA.roma.y, ENEMIGOS[id].x, ENEMIGOS[id].y) / COMERCIO.velocidad - 1e-9));
const rutaCon = (id) => (estado.rutas || []).find((r) => r.id === id);
// Comerciantes que están en Roma esperando una ruta (uno por cada Casa del comerciante terminada)
const comerciantesLibres = () => Math.max(0, cuenta("comerciante") - (estado.rutas || []).length);

function puedeRuta(id, carga) {
  const e = estado.enemigos[id];
  if (!tiene("mercaderes")) return { ok: false, motivo: "Necesitás la tecnología Comercio." };
  if (!e || !e.vivo) return { ok: false, motivo: "Ya son tuyos." };
  if (!descubierto(id)) return { ok: false, motivo: "Todavía no los descubriste." };
  if (e.guerra) return { ok: false, motivo: "Están en guerra con Roma: no aceptan comerciantes." };
  const r = rutaCon(id);
  if (r) return { ok: false, motivo: `Ya tenés un comerciante con ellos: vuelve en ${Math.max(1, r.vuelve - estado.turno)} año${r.vuelve - estado.turno > 1 ? "s" : ""}.` };
  if (!cuenta("comerciante")) return { ok: false, motivo: "Necesitás una Casa del comerciante terminada." };
  if (!comerciantesLibres()) return { ok: false, motivo: "Todos tus comerciantes están de viaje: construí otra Casa del comerciante o esperá a que vuelvan." };
  if (carga && !alcanza(COMERCIO.cargas[carga].lleva)) return { ok: false, motivo: `No te alcanza: lleva ${textoRecursos(COMERCIO.cargas[carga].lleva)}.` };
  return { ok: true };
}

function armarRuta(id, carga) {
  if (!puedeRuta(id, carga).ok) return false;
  const lleva = { ...COMERCIO.cargas[carga].lleva };
  pagar(lleva);
  const anios = aniosRuta(id);
  estado.rutas.push({ id, lleva, vuelve: estado.turno + anios });
  anotar(`🐪 Un comerciante sale hacia las tierras ${dePueblo(id)} con ${textoRecursos(lleva)}. Vuelve en ${anios} año${anios > 1 ? "s" : ""}.`);
  return true;
}

// Chance de cada resultado para una ruta (los malos pesan más cuanto más lejos)
function chancesRuta(id) {
  const extra = 1 + distanciaRuta(id) * COMERCIO.riesgo;
  const pesos = COMERCIO.resultados.map((r) => r.peso * (r.malo ? extra : 1));
  const total = pesos.reduce((a, b) => a + b, 0);
  return pesos.map((p) => p / total);
}

// Los comerciantes que terminaron su viaje vuelven con lo que les tocó
function volverComerciantes() {
  const quedan = [];
  for (const ruta of estado.rutas) {
    if (estado.turno < ruta.vuelve) { quedan.push(ruta); continue; }
    const e = estado.enemigos[ruta.id];
    if (e && e.vivo && e.guerra) {
      anotar(`🐪 Tu comerciante quedó atrapado en la guerra con ${pueblo(ruta.id)}: vuelve con las manos vacías.`, "mal");
      continue;
    }
    const chances = chancesRuta(ruta.id);
    let tiro = Math.random(), k = 0;
    while (k < chances.length - 1 && tiro >= chances[k]) { tiro -= chances[k]; k++; }
    const res = COMERCIO.resultados[k];
    const valor = valorCarga(ruta.lleva);
    const bonus = 1 + distanciaRuta(ruta.id) * COMERCIO.lejos;
    const gana = {};
    if (res.tipo === "oro") gana.oro = Math.round(valor * res.veces * bonus);
    else if (res.tipo === "recursos") {
      const parte = Math.round(valor * res.veces * bonus / 3);
      gana.comida = parte; gana.madera = parte; gana.piedra = parte;
    } else if (res.tipo === "vuelve") {
      Object.assign(gana, ruta.lleva);
      const extra = Math.round(valor * res.veces * bonus);
      if (extra) gana.oro = (gana.oro || 0) + extra;
    }
    for (const r in gana) estado.rec[r] += gana[r];
    let texto = `🐪 Vuelve tu comerciante de las tierras ${dePueblo(ruta.id)}. ${res.texto}`;
    if (Object.keys(gana).length) texto += ` Trae ${textoRecursos(gana)}.`;
    if (res.tipo === "deuda") {
      const multa = Math.min(estado.rec.oro, res.multa);
      estado.rec.oro -= multa;
      if (multa) texto += ` Pagás ${multa} 💰.`;
    }
    if (!res.malo && res.veces > 0 && e && e.vivo) texto += cambiarRelacion(ruta.id, COMERCIO.relacion);
    anotar(texto, res.malo ? "mal" : "bien");
  }
  estado.rutas = quedan;
}

function lugarParaColonia(partida, puestas, cerca) {
  let mejor = null;
  for (let y = 0; y < MAPA_ALTO; y++) {
    for (let x = 0; x < MAPA_ANCHO; x++) {
      if (partida.duenos[y * MAPA_ANCHO + x] !== "roma" || FUNDACION.prohibidos.includes(terreno(x, y))) continue;
      const otras = [MAPA.roma, ...Object.values(ENEMIGOS), ...puestas];
      if (otras.some((o) => distancia(x, y, o.x, o.y) < FUNDACION.distancia)) continue;
      const d = distancia(x, y, cerca.x, cerca.y);
      if (!mejor || d < mejor.d) mejor = { x, y, d };
    }
  }
  return mejor;
}

// ---------- Mapa ----------

const MAPA_ANCHO = MAPA.filas[0].length;
const MAPA_ALTO = MAPA.filas.length;
const terreno = (x, y) => MAPA.filas[y][x];
// Las casillas son hexágonos: las filas impares están corridas medio hexágono a la derecha.
// Distancia = cuántos pasos de hexágono en hexágono hay entre dos casillas.
const cubo = (x, y) => { const q = x - (y - (y & 1)) / 2; return [q, y, -q - y]; };
const distancia = (x1, y1, x2, y2) => {
  const a = cubo(x1, y1), b = cubo(x2, y2);
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
};
const dentro = (x, y) => x >= 0 && y >= 0 && x < MAPA_ANCHO && y < MAPA_ALTO;
const esTierra = (x, y) => dentro(x, y) && terreno(x, y) !== "~";

// ---------- Tamaño de las zonas (ver TAMANO_ZONAS) ----------
// Cerca de Roma cada hexágono es una zona chica; más lejos las zonas son medianas o grandes:
// juntan un bloque de hexágonos, se cruzan más rápido y se ocupan de una sola vez.
const tamanoPorDistancia = (d) => TAMANO_ZONAS.find((t) => t.hasta === undefined || d < t.hasta) || TAMANO_ZONAS[TAMANO_ZONAS.length - 1];
// Ancho de la zona de cada casilla (se calcula en calcularZonas, al cargar y cada vez que se muda la capital)
const ANCHO_ZONA = new Uint8Array(MAPA_ANCHO * MAPA_ALTO);
const anchoZona = (x, y) => ANCHO_ZONA[y * MAPA_ANCHO + x] || 1;
const tamanoZona = (x, y) => TAMANO_ZONAS.find((t) => t.ancho === anchoZona(x, y)) || TAMANO_ZONAS[0];
// Radio del bloque: 0 = un solo hexágono, 1 = el hexágono y sus 6 vecinos, 3 = 37 hexágonos...
const radioZona = (x, y) => (anchoZona(x, y) - 1) >> 1;
// Cuántos hexágonos tiene un bloque de ese radio
const hexagonosBloque = (r) => 3 * r * r + 3 * r + 1;
// Cuánto vale una casilla como "zona" (en una zona grande, cada hexágono es un pedacito)
const pesoCasilla = (i) => 1 / hexagonosBloque((ANCHO_ZONA[i] - 1) >> 1);
// Cuántas zonas son estas casillas (lista de índices), contando las grandes como una sola
const contarZonas = (lista) => {
  let t = 0;
  for (const i of lista) t += pesoCasilla(i);
  return lista.length ? Math.max(1, Math.round(t)) : 0;
};
// Pasos de un ejército: se cuentan en fracciones de PASO_ZONA (para que cruzar 7 hexágonos de 1/7 dé justo 1)
const PASO_ZONA = TAMANO_ZONAS.reduce((m, t) => { const mcd = (a, b) => (b ? mcd(b, a % b) : a); return m * t.ancho / mcd(m, t.ancho); }, 1);
const redondearPasos = (p) => Math.round(p * PASO_ZONA) / PASO_ZONA;

// Las zonas medianas y grandes son bloques fijos de hexágonos que encajan como baldosas (hexágonos de hexágonos).
// BLOQUE dice a qué bloque pertenece cada casilla (un número que identifica el centro del bloque).
// Los centros forman una red alrededor de Roma: dos centros vecinos están a 2r+1 hexágonos.
const centroBloque = (q, s, r) => {
  // coordenadas (q, s) relativas a Roma, en "axiales". Base de la red: (2r+1, -r) y (r, r+1)
  const det = 3 * r * r + 3 * r + 1;
  const a = ((r + 1) * q - r * s) / det, b = (r * q + (2 * r + 1) * s) / det;
  let mejor = null, dmin = Infinity;
  for (let ia = Math.floor(a) - 1; ia <= Math.floor(a) + 2; ia++)
    for (let ib = Math.floor(b) - 1; ib <= Math.floor(b) + 2; ib++) {
      const cq = ia * (2 * r + 1) + ib * r, cs = -ia * r + ib * (r + 1);
      const dq = q - cq, ds = s - cs;
      const d = Math.max(Math.abs(dq), Math.abs(ds), Math.abs(dq + ds));
      if (d < dmin) { dmin = d; mejor = [cq, cs]; }
    }
  return mejor;
};
const BLOQUE = new Int32Array(MAPA_ANCHO * MAPA_ALTO);
// Arma las zonas alrededor de la capital (MAPA.roma): chicas cerca, medianas y grandes lejos
function calcularZonas() {
  for (let y = 0; y < MAPA_ALTO; y++)
    for (let x = 0; x < MAPA_ANCHO; x++) ANCHO_ZONA[y * MAPA_ANCHO + x] = tamanoPorDistancia(distancia(x, y, MAPA.roma.x, MAPA.roma.y)).ancho;
  const rc = cubo(MAPA.roma.x, MAPA.roma.y);
  for (let y = 0; y < MAPA_ALTO; y++)
    for (let x = 0; x < MAPA_ANCHO; x++) {
      const i = y * MAPA_ANCHO + x;
      const r = (ANCHO_ZONA[i] - 1) >> 1;
      if (!r) { BLOQUE[i] = -1; continue; }
      const c = cubo(x, y);
      const [cq, cs] = centroBloque(c[0] - rc[0], c[1] - rc[1], r);
      BLOQUE[i] = (cq + 3000) * 6000 + (cs + 3000);
    }
}
calcularZonas();

// La capital del jugador: Roma, o la que diga la etapa del Modo historia (por ejemplo Constantinopla en la Reconquista).
// Todo el juego la busca en MAPA.roma; si se muda, las zonas se vuelven a armar alrededor de ella.
const CAPITAL_BASE = { ...MAPA.roma };
const nombreCapital = (partida = estado) => { const h = etapa(partida); return (h && h.capital && h.capital.nombre) || "Roma"; };
function mudarCapital(partida) {
  const h = etapa(partida);
  const c = h && h.capital ? h.capital : CAPITAL_BASE;
  if (c.x === MAPA.roma.x && c.y === MAPA.roma.y) return;
  MAPA.roma = { x: c.x, y: c.y };
  calcularZonas();
}
// Centro (x, y) del bloque de una casilla
function centroDeBloque(x, y) {
  const k = BLOQUE[y * MAPA_ANCHO + x];
  if (k < 0) return { x, y };
  const rc = cubo(MAPA.roma.x, MAPA.roma.y);
  const q = Math.floor(k / 6000) - 3000 + rc[0], s = (k % 6000) - 3000 + rc[1];
  return { x: q + (s - (s & 1)) / 2, y: s };
}

// Las casillas de la zona de (x, y) que cumplen "sirve", empezando por (x, y).
// Zona chica: solo esa casilla (o, con r, las que están a r pasos). Mediana o grande: todo su bloque.
function bloqueDe(x, y, sirve, r = 0) {
  const lista = [{ x, y }];
  const k = BLOQUE[y * MAPA_ANCHO + x];
  const c = k < 0 ? { x, y } : centroDeBloque(x, y);
  const rr = k < 0 ? r : radioZona(x, y);
  for (let dy = -rr; dy <= rr; dy++)
    for (let dx = -rr - 1; dx <= rr + 1; dx++) {
      const cx = c.x + dx, cy = c.y + dy;
      if ((cx === x && cy === y) || !dentro(cx, cy) || distancia(c.x, c.y, cx, cy) > rr) continue;
      if (k >= 0 && BLOQUE[cy * MAPA_ANCHO + cx] !== k) continue;
      if (sirve(cx, cy)) lista.push({ x: cx, y: cy });
    }
  return lista;
}

// Distancia "de viaje" en línea recta: cuántas zonas hay que cruzar (las grandes cuentan como una sola).
function distanciaViaje(x1, y1, x2, y2) {
  const d = distancia(x1, y1, x2, y2);
  if (!d) return 0;
  const a = cubo(x1, y1), b = cubo(x2, y2), r = cubo(MAPA.roma.x, MAPA.roma.y);
  const n = Math.min(d, 200);
  let suma = 0;
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    const p = [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * t);
    const dr = Math.round(Math.max(Math.abs(p[0] - r[0]), Math.abs(p[1] - r[1]), Math.abs(p[2] - r[2])));
    suma += 1 / tamanoPorDistancia(dr).ancho;
  }
  return suma * d / n;
}
// Lo mismo pero siguiendo un camino (lista de índices de casillas, la primera es donde se sale)
function largoViaje(camino) {
  let t = 0;
  for (let k = 1; k < camino.length; k++) t += 1 / ANCHO_ZONA[camino[k]];
  return t;
}

// De quién es cada casilla al empezar: el mapa de siempre, o el de la etapa si tiene uno propio (data/mapa-<etapa>.js)
function mapaDuenos(partida = estado) {
  const h = etapa(partida);
  return (h && typeof MAPAS_HISTORIA !== "undefined" && MAPAS_HISTORIA[partida.historia]) || MAPA.duenos;
}

// Letra del mapa → "roma", el id del pueblo, o null (mar o tierra de nadie)
function duenoInicial(x, y, partida = estado) {
  const letra = mapaDuenos(partida)[y][x];
  if (letra === "R") return "roma";
  return Object.keys(ENEMIGOS).find((id) => ENEMIGOS[id].letra === letra) || null;
}
const duenoDe = (x, y) => (dentro(x, y) ? estado.duenos[y * MAPA_ANCHO + x] : null);
const esMia = (x, y) => duenoDe(x, y) === "roma";
// Cuántas zonas tiene un pueblo (las medianas y grandes cuentan como una sola, aunque tengan varios hexágonos)
const zonasDe = (id) => { let t = 0, hay = false; estado.duenos.forEach((d, i) => { if (d === id) { t += pesoCasilla(i); hay = true; } }); return hay ? Math.max(1, Math.round(t)) : 0; };

// Los 6 vecinos de un hexágono: derecha, abajo a la derecha, abajo a la izquierda, izquierda, arriba a la izquierda, arriba a la derecha
const DIRS_IMPAR = [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]];
const DIRS_PAR = [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];
const direcciones = (y) => (y & 1 ? DIRS_IMPAR : DIRS_PAR);
const vecinas = (x, y) => {
  const v = [];
  for (const [dx, dy] of direcciones(y)) if (dentro(x + dx, y + dy)) v.push({ x: x + dx, y: y + dy });
  return v;
};
const pegadaAMi = (x, y) => vecinas(x, y).some((c) => esMia(c.x, c.y));
const costera = (x, y) => vecinas(x, y).some((c) => !esTierra(c.x, c.y));

// Qué hay en una casilla: Roma, la capital de un pueblo o nada
function lugarEn(x, y) {
  if (x === MAPA.roma.x && y === MAPA.roma.y) return "roma";
  for (const id in ENEMIGOS) if (ENEMIGOS[id].x === x && ENEMIGOS[id].y === y) return id;
  return null;
}
const esCapital = (x, y) => { const l = lugarEn(x, y); return l && l !== "roma" ? l : null; };

// Las otras ciudades de cada pueblo (las que no son su capital)
const ciudadesExtra = (id) => ENEMIGOS[id].ciudades || [];
const CIUDADES_EN = new Map();   // casilla -> { id: de qué pueblo es, k: cuál de sus ciudades }
for (const id in ENEMIGOS) ciudadesExtra(id).forEach((c, k) => CIUDADES_EN.set(c.y * MAPA_ANCHO + c.x, { id, k }));
const ciudadPuebloEn = (x, y) => CIUDADES_EN.get(y * MAPA_ANCHO + x) || null;
// Si en esa casilla hay una ciudad (no capital) que todavía es de su pueblo: { id, k, nombre }
function ciudadEnemigaEn(x, y) {
  const c = ciudadPuebloEn(x, y);
  return c && duenoDe(x, y) === c.id ? { ...c, nombre: ciudadesExtra(c.id)[c.k].nombre } : null;
}

// Cuántas ciudades tiene un pueblo en total (con la capital) y cuántas ya le tomaste
const totalCiudades = (id) => 1 + ciudadesExtra(id).length;
const ciudadesTomadas = (id) => ciudadesExtra(id).filter((c) => duenoDe(c.x, c.y) === "roma").length;
const masDeLaMitad = (id) => ciudadesTomadas(id) > totalCiudades(id) / 2;

// ---------- Guerra y conquista de zonas ----------

function puedeDeclararGuerra(id) {
  const e = estado.enemigos[id];
  if (!e.vivo) return { ok: false, motivo: "Ya son tuyos." };
  if (e.guerra) return { ok: false, motivo: "Ya están en guerra." };
  if (e.vasallo) return { ok: false, motivo: "Es tu reino vasallo: no se le puede declarar la guerra. Si querés sus tierras, anexalo." };
  if (e.alianza) return { ok: false, motivo: "Es tu aliado. Para pelear con ellos, primero tenés que romper la alianza." };
  if (!descubierto(id)) return { ok: false, motivo: "Todavía no los descubriste." };
  if (enTregua(id)) return { ok: false, motivo: `Firmaron la paz: hay tregua por ${e.tregua - estado.turno} año${e.tregua - estado.turno > 1 ? "s" : ""} más.` };
  if (!alcanza(costoGuerra(id))) return { ok: false, motivo: `Te falta ⚖️ poder político: declarar la guerra cuesta ${costoGuerra(id).poder} y tenés ${Math.floor(estado.rec.poder)}.` };
  return { ok: true };
}

function declararGuerra(id) {
  if (!puedeDeclararGuerra(id).ok) return false;
  const e = estado.enemigos[id];
  const costo = costoGuerra(id);
  pagar(costo);
  e.guerra = true;
  e.ofensiva = true;
  e.marcador = 0;
  e.propuesta = null;
  // Ellos también van a venir a pelear
  if (!e.proximo || e.proximo < estado.turno + 3) e.proximo = estado.turno + e.cada;
  anotar(`⚔️ ¡Roma le declara la guerra ${aPueblo(id)}! Pagaste ${costo.poder} ⚖️. Mandá un ejército ⚔️ (pestaña ⚔️ Ejército) para atacar sus zonas.${cambiarRelacion(id, RELACIONES.sucesos.guerra)}`, "mal");
  return true;
}

// ---------- Negociar el fin de una guerra ----------
// Todo depende del marcador de la guerra (ver PAZ en data/ciudad.js).

const enTregua = (id) => (estado.enemigos[id].tregua || 0) > estado.turno;
// ¿La guerra la empezó Roma (ofensiva) o te la declararon (defensiva)?
// En partidas viejas no se sabe: si es un pueblo que nunca ataca solo, la tuviste que empezar vos.
const guerraOfensiva = (id) => estado.enemigos[id].ofensiva ?? !ENEMIGOS[id].primerAtaque;

// Se termina la guerra: su ejército vuelve a casa y por unos años nadie puede volver a declarar la guerra
function cerrarGuerra(id) {
  const e = estado.enemigos[id];
  e.guerra = false;
  e.marcha = null;
  e.propuesta = null;
  e.marcador = 0;
  e.tregua = estado.turno + PAZ.tregua;
  // Las zonas que tenías ocupadas vuelven a su dueño (si ganaste, antes se llamó a anexarOcupadas)
  limpiarOcupadas();
  // Los pueblos que atacan solos vuelven a intentarlo recién después de la tregua
  e.proximo = ENEMIGOS[id].primerAtaque ? Math.max(e.proximo || 0, e.tregua + e.cada) : null;
}

// Lo que tenés que dar para que acepten la paz blanca ({} = nada: la aceptan gratis)
function costoPazBlanca(id) {
  const falta = Math.max(0, PAZ.pazBlanca - marcador(id));
  if (!falta) return {};
  const c = conFama({ poder: Math.round(PAZ.poderBase + falta * PAZ.poderPunto) });
  for (const r in PAZ.recursosPunto) c[r] = Math.round(falta * PAZ.recursosPunto[r]);
  return c;
}

function puedePazBlanca(id) {
  const e = estado.enemigos[id];
  if (!e.vivo) return { ok: false, motivo: "Ya son tuyos." };
  if (!e.guerra) return { ok: false, motivo: "No están en guerra." };
  const c = costoPazBlanca(id);
  if (!alcanza(c)) return { ok: false, motivo: `No te alcanza: para que acepten tenés que darles ${textoRecursos(c)}.` };
  return { ok: true };
}

// Paz blanca: nadie gana nada, cada uno se queda con lo que tiene ahora
function pedirPazBlanca(id) {
  if (!puedePazBlanca(id).ok) return false;
  const c = costoPazBlanca(id);
  const paga = Object.keys(c).length > 0;
  pagar(c);
  cerrarGuerra(id);
  anotar(`🕊️ Roma y ${pueblo(id)} firman la paz blanca${paga ? `: les diste ${textoRecursos(c)} para que acepten` : ` y ${verbo(id, "aceptan", "acepta")} enseguida`}. Cada uno se queda con lo que tiene y hay tregua por ${PAZ.tregua} años.${cambiarRelacion(id, RELACIONES.sucesos.paz)}`, "bien");
  return true;
}

// Zonas de "de" más cerca del territorio de "hacia" (para repartir tierras en un tratado).
// sirve(x, y) dice si esa zona se puede entregar. Si no hay frontera (por ejemplo, del otro lado del mar),
// se eligen las más cercanas a la capital del que las recibe.
// n se cuenta en zonas: en las zonas medianas y grandes entran varios hexágonos por zona.
// Devuelve la lista de casillas (índices).
function zonasCercanas(de, hacia, n, sirve) {
  const W = MAPA_ANCHO;
  const elegidas = [];
  let suma = 0;
  const falta = () => suma < n - 1e-9;
  const elegir = (j) => { elegidas.push(j); suma += pesoCasilla(j); };
  let frente = [];
  estado.duenos.forEach((d, i) => { if (d === hacia) frente.push(i); });
  const vistos = new Set(frente);
  while (frente.length && falta()) {
    const sig = [];
    for (const i of frente) for (const c of vecinas(i % W, Math.floor(i / W))) {
      const j = c.y * W + c.x;
      if (vistos.has(j) || estado.duenos[j] !== de) continue;
      vistos.add(j);
      sig.push(j);
    }
    for (const j of sig) if (falta() && sirve(j % W, Math.floor(j / W))) elegir(j);
    frente = sig;
  }
  if (falta()) {
    const centro = hacia === "roma" ? MAPA.roma : ENEMIGOS[hacia];
    const ya = new Set(elegidas);
    const resto = [];
    estado.duenos.forEach((d, i) => {
      if (d === de && !ya.has(i) && sirve(i % W, Math.floor(i / W))) resto.push(i);
    });
    resto.sort((a, b) => distancia(a % W, Math.floor(a / W), centro.x, centro.y) - distancia(b % W, Math.floor(b / W), centro.x, centro.y));
    for (const j of resto) { if (!falta()) break; elegir(j); }
  }
  return elegidas;
}

// Las zonas que te llevás de un pueblo en una guerra defensiva ganada (sin capital ni ciudades)
function zonasExigibles(id) {
  const n = Math.min(PAZ.zonasMax, Math.max(PAZ.zonasMin, Math.round(zonasDe(id) * PAZ.zonas)));
  return zonasCercanas(id, "roma", n, (x, y) => !esCapital(x, y) && !ciudadPuebloEn(x, y));
}
// Las zonas tuyas que se lleva un pueblo si te gana una guerra que empezaste vos (nunca una ciudad)
function zonasQueTeQuitan(id) {
  const n = Math.min(PAZ.zonasMax, Math.max(PAZ.zonasMin, Math.round(zonasDe("roma") * PAZ.zonas * PAZ.teQuitan)));
  return zonasCercanas("roma", id, n, (x, y) => lugarEn(x, y) !== "roma" && !coloniaEn(x, y));
}
// Qué zonas están en juego en una guerra:
//   ganas:  las que te llevás si la ganás (guerra ofensiva: todo su territorio; defensiva: las que podés exigir)
//   perdes: las que te sacan si la perdés (guerra ofensiva: algunas tuyas; defensiva: todo, porque toman Roma)
function zonasEnJuego(id) {
  const ofensiva = guerraOfensiva(id);
  const ganas = [], perdes = [];
  if (ofensiva) estado.duenos.forEach((d, i) => { if (d === id) ganas.push(i); });
  else ganas.push(...zonasExigibles(id));
  if (ofensiva) perdes.push(...zonasQueTeQuitan(id));
  else estado.duenos.forEach((d, i) => { if (d === "roma") perdes.push(i); });
  return { ofensiva, ganas, perdes };
}
// ⚖️ que cuesta quedarte con esas zonas
function costoTerritorio(id, zonas = zonasExigibles(id)) {
  // (cada hexágono de una zona grande paga solo su pedacito)
  const poder = zonas.reduce((t, i) => t + costoZona(i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO)).poder * pesoCasilla(i), 0);
  return { poder: Math.max(1, Math.round(poder * PAZ.poderZona)) };
}
// Recursos que te llevás en una guerra defensiva ganada
function recursosExigibles(id) {
  const r = {};
  for (const k in ENEMIGOS[id].botin) r[k] = Math.round(ENEMIGOS[id].botin[k] * PAZ.botinVeces);
  return r;
}

// que: "todo" (guerra ofensiva) o "recursos" / "territorio" / "ambos" (guerra defensiva)
function puedeExigir(id, que) {
  const e = estado.enemigos[id];
  if (!e.vivo) return { ok: false, motivo: "Ya son tuyos." };
  if (!e.guerra) return { ok: false, motivo: "No están en guerra." };
  if (marcador(id) < PAZ.exigir) return { ok: false, motivo: `Tenés que ganar la guerra: el marcador tiene que llegar a +${PAZ.exigir}% (vas ${marcador(id) > 0 ? "+" : ""}${marcador(id)}%).` };
  const ofensiva = guerraOfensiva(id);
  if (que === "todo" && !ofensiva) return { ok: false, motivo: "Te declararon la guerra ellos: podés pedir recursos y/o territorio." };
  if (que !== "todo" && ofensiva) return { ok: false, motivo: "La guerra la empezaste vos: te quedás con todo su territorio." };
  if (que === "territorio" || que === "ambos") {
    const zonas = zonasExigibles(id);
    if (!zonas.length) return { ok: false, motivo: "No les quedan zonas para darte (sin contar sus ciudades)." };
    const c = costoTerritorio(id, zonas);
    if (!alcanza(c)) return { ok: false, motivo: `Te falta ⚖️ poder político: quedarte con esas ${contarZonas(zonas)} zonas cuesta ${c.poder} y tenés ${Math.floor(estado.rec.poder)}.` };
  }
  return { ok: true };
}

// El pueblo entero pasa a ser de Roma (al tomar su capital o al ganar una guerra ofensiva)
function quedarseConPueblo(id) {
  const e = estado.enemigos[id];
  e.vivo = false;
  e.guerra = false;
  e.marcha = null;
  e.propuesta = null;
  const zonas = zonasDe(id);
  const mapas = heredarMapas(id);
  estado.duenos = estado.duenos.map((d) => (d === id ? "roma" : d));
  revelarTerritorio();
  sumarCiudadesDelPueblo(id);
  limpiarOcupadas();
  return { zonas, mapas };
}

function exigir(id, que) {
  if (!puedeExigir(id, que).ok) return false;
  const datos = ENEMIGOS[id];
  if (que === "todo") {
    const { zonas, mapas } = quedarseConPueblo(id);
    for (const rec in datos.botin) estado.rec[rec] += datos.botin[rec];
    anotar(`🏆 ¡${mayuscula(pueblo(id))} ${verbo(id, "se rinden", "se rinde")}! Ganaste la guerra que empezaste y te quedás con todo: sus ${zonas} zonas y ${datos.ciudad} pasan a ser de Roma. Botín: ${textoRecursos(datos.botin)}. Ahora te pagan tributo.${mapas}${cambiarApoyo(APOYO.sucesos.conquista)}${cambiarFama(FAMA.sucesos.conquista)}`, "bien");
    revisarFin();
    return true;
  }
  const partes = [];
  if (que === "recursos" || que === "ambos") {
    const r = recursosExigibles(id);
    for (const k in r) estado.rec[k] += r[k];
    partes.push(textoRecursos(r));
  }
  if (que === "territorio" || que === "ambos") {
    const zonas = zonasExigibles(id);
    pagar(costoTerritorio(id, zonas));
    for (const i of zonas) {
      estado.duenos[i] = "roma";
      revelar(i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO), 1);
    }
    estado.enemigos[id].fuerza = Math.max(1, estado.enemigos[id].fuerza * (1 - MAPA.perdidaZona * contarZonas(zonas)));
    partes.push(`${contarZonas(zonas)} zona${contarZonas(zonas) > 1 ? "s" : ""}`);
  }
  // Ganaste: las zonas que tus ejércitos tenían ocupadas también pasan a ser tuyas
  const ocupadas = anexarOcupadas(id);
  if (ocupadas) partes.push(`las ${ocupadas} zona${ocupadas > 1 ? "s" : ""} que tenías ocupadas`);
  cerrarGuerra(id);
  anotar(`📜 ¡Ganaste la guerra que te declararon ${pueblo(id)}! Firman la paz y te entregan ${partes.join(" y ")}. Hay tregua por ${PAZ.tregua} años.${cambiarRelacion(id, RELACIONES.sucesos.zona)}${cambiarApoyo(APOYO.sucesos.rechazo)}${cambiarFama(FAMA.sucesos.rechazo)}`, "bien");
  return true;
}

// ----- Lo que hace tu rival -----

// Lo que te ofrece un rival que va perdiendo, a cambio de la paz blanca
// (lo mismo que pagarías vos si estuvieras en su lugar)
function ofertaRival(id) {
  const falta = PAZ.pazBlanca + marcador(id);
  const r = {};
  for (const k in PAZ.recursosPunto) r[k] = Math.round(falta * PAZ.recursosPunto[k]);
  return r;
}

function aceptarPropuesta(id) {
  const e = estado.enemigos[id];
  if (!e.vivo || !e.guerra || !e.propuesta) return false;
  const r = e.propuesta.recursos;
  for (const k in r) estado.rec[k] += r[k];
  cerrarGuerra(id);
  anotar(`🕊️ Aceptás la oferta ${dePueblo(id)}: te dan ${textoRecursos(r)} y firman la paz blanca. Hay tregua por ${PAZ.tregua} años.${cambiarRelacion(id, RELACIONES.sucesos.paz)}`, "bien");
  return true;
}
function rechazarPropuesta(id) {
  const e = estado.enemigos[id];
  if (!e.propuesta) return false;
  e.propuesta = null;
  anotar(`✋ Rechazás la oferta de paz ${dePueblo(id)}. La guerra sigue.`);
  return true;
}

// Ganaron la guerra (tu marcador llegó a -100%): te imponen sus condiciones
function teImponen(id) {
  const datos = ENEMIGOS[id];
  if (!guerraOfensiva(id)) {
    // La guerra la empezaron ellos: se quedan con todo
    estado.terminado = true;
    estado.resultado = "conquista";
    estado.conquistadoPor = id;
    estado.rendicion = true;
    anotar(`💀 ¡${mayuscula(pueblo(id))} te ${verbo(id, "ganaron", "ganó")} la guerra! Entran en ${nombreCapital()} y saquean la Regia 👑: sin el palacio, ${nombreCapital()} cae al instante. Tu reinado terminó.`, "mal");
    return;
  }
  // La guerra la empezaste vos: se llevan recursos y/o territorio
  const que = ["recursos", "territorio", "ambos"][Math.floor(Math.random() * 3)];
  const partes = [];
  if (que !== "territorio") {
    const r = {};
    for (const k of ["comida", "madera", "piedra", "oro"]) {
      r[k] = Math.floor(estado.rec[k] * PAZ.teQuitan);
      estado.rec[k] -= r[k];
    }
    partes.push(textoRecursos(r));
  }
  if (que !== "recursos") {
    const zonas = zonasQueTeQuitan(id);
    for (const i of zonas) estado.duenos[i] = id;
    if (zonas.length) partes.push(`${contarZonas(zonas)} zona${contarZonas(zonas) > 1 ? "s" : ""} de tu territorio`);
  }
  cerrarGuerra(id);
  anotar(`📜 ¡Perdiste la guerra contra ${pueblo(id)}! Te obligan a firmar la paz y se llevan ${partes.join(" y ") || "lo poco que tenías"}. Hay tregua por ${PAZ.tregua} años.${cambiarApoyo(APOYO.sucesos.derrota)}${cambiarFama(FAMA.sucesos.zonaPerdida)}`, "mal");
}

// Cada año, en cada guerra: si te ganaron, te imponen condiciones; si van perdiendo, a veces ofrecen pagar por la paz
function negociacionesDelAnio() {
  for (const id of guerrasActivas()) {
    const e = estado.enemigos[id];
    if (e.propuesta && estado.turno > e.propuesta.hasta) e.propuesta = null;
    const p = marcador(id);
    if (p <= -PAZ.exigir) {
      teImponen(id);
      if (estado.terminado) return;
      continue;
    }
    if (p > 0 && !e.propuesta && Math.random() < PAZ.propone) {
      e.propuesta = { recursos: ofertaRival(id), hasta: estado.turno + 1 };
      anotar(`📜 ${mayuscula(pueblo(id))} ${verbo(id, "van", "va")} perdiendo la guerra y te ${verbo(id, "ofrecen", "ofrece")} ${textoRecursos(e.propuesta.recursos)} a cambio de la paz blanca. Tocá la guerra en el cuadro ⚔️ Cómo va la guerra para aceptar o rechazar (tenés hasta el año que viene).`);
    }
  }
}

// ---------- Reinos vasallos ----------

const esVasallo = (id) => !!(estado.enemigos[id] && estado.enemigos[id].vivo && estado.enemigos[id].vasallo);
// Fuerza de todo tu ejército (para ver si un pueblo te teme)
const fuerzaRoma = () => poderAtaque(todaLaTropa());

function puedeVasallaje(id) {
  const e = estado.enemigos[id];
  const d = ENEMIGOS[id];
  if (!e.vivo) return { ok: false, motivo: "Ya son tuyos." };
  if (e.vasallo) return { ok: false, motivo: "Ya es tu vasallo." };
  if (d.independiente) return { ok: false, motivo: "Las ciudades independientes no aceptan ser vasallas." };
  if (!descubierto(id)) return { ok: false, motivo: "Todavía no los descubriste." };
  if (e.marcha) return { ok: false, motivo: "Su ejército está en marcha contra Roma: primero frenalo." };
  const ganando = e.guerra && masDeLaMitad(id);
  const falta = VASALLAJE.veces * e.fuerza;
  if (!ganando && fuerzaRoma() < falta) {
    return { ok: false, motivo: `No te temen: tu ejército (~${estimar(fuerzaRoma())}) tiene que ser al menos ${VASALLAJE.veces} veces más fuerte que el suyo (~${estimar(e.fuerza)}). O ganales la guerra y tomales más de la mitad de sus ciudades.` };
  }
  if (!alcanza({ poder: VASALLAJE.costo })) return { ok: false, motivo: `Te falta ⚖️ poder político: cuesta ${VASALLAJE.costo} y tenés ${Math.floor(estado.rec.poder)}.` };
  return { ok: true };
}

// El pueblo se somete: conserva su rey y sus tierras, pero paga tributo y no ataca más
function hacerVasallo(id) {
  if (!puedeVasallaje(id).ok) return false;
  const e = estado.enemigos[id];
  pagar({ poder: VASALLAJE.costo });
  // Si se someten en plena guerra, la ganaste: te quedás con las zonas que tenías ocupadas
  const ocupadas = e.guerra ? anexarOcupadas(id) : 0;
  e.vasallo = estado.turno;
  e.alianza = null;
  e.guerra = false;
  limpiarOcupadas();
  e.marcha = null;
  e.proximo = null;
  anotar(`👑 ${mayuscula(pueblo(id))} ${verbo(id, "se someten", "se somete")} a Roma: ${ENEMIGOS[id].ciudad} es ahora un reino vasallo. Conserva su rey y sus tierras, te paga tributo y no te ataca más.${ocupadas ? (ocupadas === 1 ? " La zona que tenías ocupada pasa a ser de Roma." : ` Las ${ocupadas} zonas que tenías ocupadas pasan a ser de Roma.`) : ""}${cambiarFama(VASALLAJE.fama)}`, "bien");
  return true;
}

// Años que lleva siendo vasallo
const aniosVasallo = (id) => estado.turno - estado.enemigos[id].vasallo;

function puedeAnexar(id) {
  if (!esVasallo(id)) return { ok: false, motivo: "No es tu vasallo." };
  const faltan = VASALLAJE.anexarTras - aniosVasallo(id);
  if (faltan > 0) return { ok: false, motivo: `Todavía no confían en Roma: podés anexarlo en ${faltan} año${faltan > 1 ? "s" : ""}.` };
  if (!alcanza({ poder: costoAnexar() })) return { ok: false, motivo: `Te falta ⚖️ poder político: cuesta ${costoAnexar()} y tenés ${Math.floor(estado.rec.poder)}.` };
  return { ok: true };
}

// El vasallo pasa a ser parte de Roma, como si lo hubieras conquistado (pero sin pelear)
function anexar(id) {
  if (!puedeAnexar(id).ok) return false;
  pagar({ poder: costoAnexar() });
  const e = estado.enemigos[id];
  const datos = ENEMIGOS[id];
  e.vivo = false;
  e.vasallo = null;
  e.proximo = null;
  const zonas = zonasDe(id);
  const mapas = heredarMapas(id);
  estado.duenos = estado.duenos.map((d) => (d === id ? "roma" : d));
  revelarTerritorio();
  sumarCiudadesDelPueblo(id);
  anotar(`🦅 Roma anexa el reino vasallo de ${datos.ciudad}: sus ${zonas} zonas pasan a ser tuyas, te pagan el tributo completo y ya podés construir en ${datos.ciudad}.${mapas}${cambiarApoyo(APOYO.sucesos.zona)}`, "bien");
  revisarFin();
  return true;
}

// ¿Se puede llegar a esa casilla? Por tierra, si está pegada a tu territorio.
// Por mar (islas o costas lejanas), si tenés un Puerto (que pide Navegación).
function alcanzable(x, y) {
  if (pegadaAMi(x, y)) return true;
  return tiene(MAPA.tecMar) && costera(x, y) && cuenta(BARCOS.edificio) > 0;
}
// Se llega solo por mar: hacen falta barcos para llevar a los soldados
const porMar = (x, y) => !pegadaAMi(x, y);


// ---------- Relaciones y alianzas ----------

// Relación de Roma con un pueblo, de -100 (se odian) a +100 (muy amigos).
// Las partidas guardadas de antes arrancan con la relación inicial (o con la amistad que tenía el aliado).
function relacion(id) {
  const e = estado.enemigos[id];
  if (e.relacion === undefined) {
    e.relacion = e.alianza && e.alianza.amistad !== undefined ? e.alianza.amistad
      : ENEMIGOS[id].primerAtaque ? RELACIONES.inicialAtacan : RELACIONES.inicial;
  }
  return e.relacion;
}

// Suma o resta relación con un pueblo y lo cuenta en la crónica
function cambiarRelacion(id, n) {
  if (!n || !estado.enemigos[id] || !estado.enemigos[id].vivo) return "";
  const antes = relacion(id);
  estado.enemigos[id].relacion = Math.max(-100, Math.min(100, Math.round(antes + n)));
  const real = estado.enemigos[id].relacion - antes;
  return real ? ` (${real > 0 ? "+" : ""}${real} 🤝 relación con ${pueblo(id)})` : "";
}

// Cara y nombre de cómo están las cosas con un pueblo
function caraRelacion(id) {
  const r = relacion(id);
  if (r >= RELACIONES.alianza) return "😄 muy buena";
  if (r >= 30) return "🙂 buena";
  if (r > RELACIONES.enemistad) return "😐 normal";
  return "😠 los odian";
}

const esAliado = (id) => !!(estado.enemigos[id] && estado.enemigos[id].vivo && estado.enemigos[id].alianza);
const aliados = () => Object.keys(estado.enemigos).filter(esAliado);

function puedeAliarse(id) {
  const e = estado.enemigos[id];
  if (!e.vivo) return { ok: false, motivo: "Ya son tuyos." };
  if (e.alianza) return { ok: false, motivo: "Ya son tus aliados." };
  if (e.vasallo) return { ok: false, motivo: "Es tu vasallo." };
  if (!descubierto(id)) return { ok: false, motivo: "Todavía no los descubriste." };
  if (e.guerra) return { ok: false, motivo: "Están en guerra con Roma: primero firmá la paz." };
  if (e.marcha) return { ok: false, motivo: "Su ejército está en marcha contra Roma." };
  if ((e.sinAlianza || 0) > estado.turno) return { ok: false, motivo: `No confían en Roma desde que se rompió la alianza: esperá ${e.sinAlianza - estado.turno} año${e.sinAlianza - estado.turno > 1 ? "s" : ""}.` };
  if (relacion(id) < RELACIONES.alianza) return { ok: false, motivo: `Todavía no confían tanto en Roma: la relación tiene que ser de ${RELACIONES.alianza} o más (ahora es ${relacion(id)}). Subila con regalos.` };
  if (!alcanza(costoAlianza())) return { ok: false, motivo: `Te falta ⚖️ poder político: la alianza cuesta ${costoAlianza().poder} y tenés ${Math.floor(estado.rec.poder)}.` };
  return { ok: true };
}

function aliarse(id) {
  if (!puedeAliarse(id).ok) return false;
  const e = estado.enemigos[id];
  const costo = costoAlianza();
  pagar(costo);
  e.alianza = { desde: estado.turno };
  e.proximo = null;   // los aliados no atacan a Roma
  // Se muestran las capitales: vos ves la suya (y lo que la rodea) y ellos la tuya
  const d = ENEMIGOS[id];
  const yaVista = vista(d.x, d.y);
  revelar(d.x, d.y, ALIANZA.verCapital);
  const capital = yaVista ? "" : ` 🏛️ Te muestran su capital, ${d.ciudad}, y vos les mostrás Roma.`;
  anotar(`🤝 ¡Roma y ${pueblo(id)} firman una alianza! Pagaste ${costo.poder} ⚖️.${capital} No te van a atacar y te ayudan en tus guerras. Cuidá la relación con regalos: si baja de ${ALIANZA.minimo}, la alianza se rompe.`, "bien");
  return true;
}

// Regalos: a cualquier pueblo en paz con Roma (uno por año a cada pueblo)
function puedeRegalar(id, tipo) {
  const e = estado.enemigos[id];
  const R = RELACIONES.regalos[tipo];
  if (!e.vivo) return { ok: false, motivo: "Ya son tuyos." };
  if (!descubierto(id)) return { ok: false, motivo: "Todavía no los descubriste." };
  if (e.guerra) return { ok: false, motivo: "Están en guerra con Roma: no aceptan regalos." };
  if (tipo === "mapas" && !e.alianza) return { ok: false, motivo: "Los mapas solo se comparten con aliados: primero tienen que firmar una alianza." };
  if (tipo === "mapas" && (e.mapas || (e.alianza && e.alianza.mapas))) return { ok: false, motivo: "Ya compartieron los mapas." };
  if (e.regalo === estado.turno) return { ok: false, motivo: "Ya les hiciste un regalo este año." };
  if (relacion(id) >= 100) return { ok: false, motivo: "La relación ya está al máximo." };
  if (R.costo && !alcanza(R.costo)) return { ok: false, motivo: `No te alcanza: cuesta ${textoRecursos(R.costo)}.` };
  return { ok: true };
}

function regalar(id, tipo) {
  if (!puedeRegalar(id, tipo).ok) return false;
  const e = estado.enemigos[id];
  const R = RELACIONES.regalos[tipo];
  e.regalo = estado.turno;
  if (R.costo) pagar(R.costo);
  let texto;
  if (tipo === "mapas") {
    e.mapas = true;
    texto = `🗺️ Roma y ${pueblo(id)} se muestran sus mapas.${heredarMapas(id) || " Sus mapas no muestran nada que no conocieras."}`;
  } else {
    texto = `${R.icono} ${verbo(id, "Les", "Le")} regalás ${textoRecursos(R.costo)} ${aPueblo(id)}.`;
  }
  anotar(texto + cambiarRelacion(id, R.relacion), "bien");
  return true;
}

function romperAlianza(id) {
  if (!esAliado(id)) return false;
  const e = estado.enemigos[id];
  e.alianza = null;
  e.sinAlianza = estado.turno + ALIANZA.espera;
  if (ENEMIGOS[id].primerAtaque) e.proximo = estado.turno + e.cada;
  anotar(`💔 Roma rompe su alianza con ${pueblo(id)}. El mundo ve que Roma no cumple su palabra.${cambiarRelacion(id, RELACIONES.sucesos.romper)}${cambiarFama(ALIANZA.romper)}`, "mal");
  return true;
}

// Cuando otro pueblo invade a un aliado, te pide ayuda.
// modo: "guerra" (le declarás la guerra al invasor sin pagar poder político) u "oro" (pagás soldados para ellos)
function puedeAyudar(id, modo) {
  if (!esAliado(id) || !estado.enemigos[id].alianza.pedido) return { ok: false, motivo: "No te pidieron ayuda." };
  if (modo === "oro") {
    if (!alcanza(ALIANZA.ayudaOro)) return { ok: false, motivo: `No te alcanza: cuesta ${textoRecursos(ALIANZA.ayudaOro)}.` };
    return { ok: true };
  }
  const contra = estado.enemigos[id].alianza.pedido.contra;
  const ec = estado.enemigos[contra];
  if (!ec.vivo) return { ok: false, motivo: "Ese pueblo ya es tuyo." };
  if (ec.guerra) return { ok: false, motivo: "Ya estás en guerra con ellos." };
  if (ec.alianza) return { ok: false, motivo: "El invasor también es tu aliado." };
  if (ec.vasallo) return { ok: false, motivo: "El invasor es tu vasallo." };
  if (enTregua(contra)) return { ok: false, motivo: "Tenés una tregua con el invasor." };
  return { ok: true };
}

function ayudarAliado(id, modo) {
  if (!puedeAyudar(id, modo).ok) return false;
  const e = estado.enemigos[id];
  const contra = e.alianza.pedido.contra;
  e.alianza.pedido = null;
  if (modo === "oro") {
    pagar(ALIANZA.ayudaOro);
    e.fuerza *= 1 + ALIANZA.ayudaFuerza;
    anotar(`💰 Mandás ${textoRecursos(ALIANZA.ayudaOro)} ${aPueblo(id)} para pagar soldados contra ${pueblo(contra)}: su ejército se hace un ${Math.round(ALIANZA.ayudaFuerza * 100)}% más fuerte.${cambiarRelacion(id, ALIANZA.ayudar)}`, "bien");
  } else {
    const ec = estado.enemigos[contra];
    if (!ec.guerra) { ec.marcador = 0; ec.ofensiva = true; ec.propuesta = null; }
    ec.guerra = true;
    if (!ec.proximo || ec.proximo < estado.turno + 3) ec.proximo = estado.turno + ec.cada;
    anotar(`⚔️ ¡Roma defiende a sus aliados y le declara la guerra ${aPueblo(contra)}! No te costó poder político. Mandá un ejército ⚔️ (pestaña ⚔️ Ejército) para atacar sus zonas.${cambiarRelacion(id, ALIANZA.ayudar)}${cambiarRelacion(contra, RELACIONES.sucesos.guerra)}`, "mal");
  }
  return true;
}

// Un aliado invadido por otro pueblo le pide ayuda a Roma (lo llama guerrasEntrePueblos)
function pedirAyuda(id, contra) {
  if (!esAliado(id) || esAliado(contra)) return;
  const a = estado.enemigos[id].alianza;
  if (a.pedido) return;
  if (estado.enemigos[contra].guerra) {
    anotar(`🤝 ${mayuscula(pueblo(contra))} ${verbo(contra, "invadieron", "invadió")} a tus aliados, ${pueblo(id)}: ¡ahora pelean contra un enemigo en común!`);
    return;
  }
  a.pedido = { contra, hasta: estado.turno + ALIANZA.pedido };
  anotar(`🆘 ¡${mayuscula(pueblo(id))} te ${verbo(id, "piden", "pide")} ayuda! ${mayuscula(pueblo(contra))} los ${verbo(contra, "invadieron", "invadió")}. Tenés ${ALIANZA.pedido} años para ayudarlos (pestaña 🗺️ Vecinos): declarándole la guerra al invasor o mandándoles oro.`, "mal");
}

// Lo que pasa con las relaciones y los aliados cada año
function relacionesDelAnio() {
  for (const id in estado.enemigos) {
    const e = estado.enemigos[id];
    if (!e.vivo || e.alianza) continue;
    const r = relacion(id);
    if (e.guerra) cambiarRelacion(id, RELACIONES.sucesos.enGuerra);
    // En paz, de a poco se olvidan de lo bueno y de lo malo
    else if (r > 0) e.relacion = Math.max(0, r - RELACIONES.vuelve);
    else if (r < 0) e.relacion = Math.min(0, r + RELACIONES.vuelve);
  }
  for (const id of aliados()) {
    const e = estado.enemigos[id];
    const a = e.alianza;
    // No los ayudaste a tiempo
    if (a.pedido && estado.turno >= a.pedido.hasta) {
      a.pedido = null;
      anotar(`😞 ${mayuscula(pueblo(id))} ${verbo(id, "esperaron", "esperó")} la ayuda de Roma y nunca llegó.${cambiarRelacion(id, ALIANZA.ignorar)}`, "mal");
    }
    e.relacion = Math.max(-100, relacion(id) - ALIANZA.baja);
    if (e.relacion < ALIANZA.minimo) {
      e.alianza = null;
      e.sinAlianza = estado.turno + ALIANZA.espera;
      anotar(`💔 La relación con ${pueblo(id)} se enfrió demasiado: ya no son tus aliados.`, "mal");
      continue;
    }
    // Te ayudan en tus guerras: atacan a uno de tus enemigos
    const enemigos = Object.keys(estado.enemigos).filter((o) => o !== id && estado.enemigos[o].vivo && estado.enemigos[o].guerra);
    if (enemigos.length && Math.random() < ALIANZA.probAyuda * e.relacion / 100) {
      const o = enemigos[Math.floor(Math.random() * enemigos.length)];
      const eo = estado.enemigos[o];
      const golpe = azar(ALIANZA.golpe[0], ALIANZA.golpe[1]);
      eo.fuerza = Math.max(1, eo.fuerza * (1 - golpe));
      if (eo.marcha) eo.marcha.fuerza = Math.max(1, Math.round(eo.marcha.fuerza * (1 - golpe)));
      anotar(`🤝 ¡Tus aliados, ${pueblo(id)}, ${verbo(id, "atacan", "ataca")} ${aPueblo(o)} para ayudar a Roma! Su ejército pierde un ${Math.round(golpe * 100)}%${eo.marcha ? ", también el que marcha contra vos" : ""}.`, "bien");
    }
    // Los muy amigos a veces te mandan un regalo
    if (e.relacion >= ALIANZA.amigos && Math.random() < ALIANZA.regaloAliado) {
      const regalo = {};
      for (const r in ENEMIGOS[id].tributo) regalo[r] = ENEMIGOS[id].tributo[r] * ALIANZA.regaloVeces;
      for (const r in regalo) estado.rec[r] += regalo[r];
      anotar(`🎁 ¡Tus amigos, ${pueblo(id)}, te mandan un regalo: ${textoRecursos(regalo)}!`, "bien");
    }
  }
}

// ---------- Barcos ----------

const barcos = () => estado.barcos || 0;
const barcosListos = () => Math.max(0, barcos() - (estado.barcosUsados || 0));

function puedeConstruirBarco(n = 1) {
  if (!tiene(MAPA.tecMar)) return { ok: false, motivo: `Necesitás ⛵ ${TECNOLOGIAS[MAPA.tecMar].nombre}.` };
  if (cuenta(BARCOS.edificio) === 0) return { ok: false, motivo: `Necesitás un ${EDIFICIOS[BARCOS.edificio].nombre} terminado.` };
  if (!alcanza(multiplicar(BARCOS.costo, n))) return { ok: false, motivo: "No te alcanzan los recursos." };
  return { ok: true };
}

function construirBarco(n = 1) {
  if (!puedeConstruirBarco(n).ok) return false;
  pagar(multiplicar(BARCOS.costo, n));
  estado.barcos = barcos() + n;
  anotar(`${BARCOS.icono} Botás ${n} ${(n > 1 ? BARCOS.plural : BARCOS.nombre).toLowerCase()} al mar.`);
  return true;
}

// ---------- Barcos de guerra ----------

const flota = () => estado.flota || 0;
const flotaLista = () => Math.max(0, flota() - (estado.flotaUsada || 0));

function puedeConstruirNave(n = 1) {
  const B = BARCOS_GUERRA;
  if (!tiene(B.requiere)) return { ok: false, motivo: `Necesitás ${TECNOLOGIAS[B.requiere].icono} ${TECNOLOGIAS[B.requiere].nombre}.` };
  if (cuenta(B.edificio) === 0) return { ok: false, motivo: `Necesitás un ${EDIFICIOS[B.edificio].nombre} terminado.` };
  if (!alcanza(multiplicar(B.costo, n))) return { ok: false, motivo: "No te alcanzan los recursos." };
  return { ok: true };
}

function construirNave(n = 1) {
  if (!puedeConstruirNave(n).ok) return false;
  pagar(multiplicar(BARCOS_GUERRA.costo, n));
  estado.flota = flota() + n;
  anotar(`${BARCOS_GUERRA.icono} Botás ${n} ${(n > 1 ? BARCOS_GUERRA.plural : BARCOS_GUERRA.nombre).toLowerCase()} de guerra al mar.`);
  return true;
}

// Cuánto suman los barcos de guerra al atacar una zona (solo si está en la costa)
const ataqueNaval = (x, y) => (costera(x, y) ? flotaLista() * BARCOS_GUERRA.ataque * bonusAtaque() : 0);
// Cuánto suman al defender un lugar tuyo en la costa
const defensaNaval = (x, y) => (costera(x, y) ? flota() * BARCOS_GUERRA.defensa * bonusDefensa() : 0);

function puedeAtacarZona(x, y) {
  const id = duenoDe(x, y);
  if (!id || id === "roma") return { ok: false, motivo: "Acá no hay a quién atacar." };
  const e = estado.enemigos[id];
  if (!vista(x, y)) return { ok: false, motivo: "Primero explorá esta zona." };
  if (!e.guerra) return { ok: false, motivo: `No estás en guerra con los ${ENEMIGOS[id].nombre.toLowerCase()}.` };
  if (ocupada(x, y)) return { ok: false, motivo: "Ya la ocupan tus ejércitos." };
  // Por tierra se ataca con los ejércitos del mapa; desde Roma solo se sale por mar
  if (!porMar(x, y)) return { ok: false, motivo: "Por tierra se ataca con un ejército ⚔️: armalo en la pestaña ⚔️ Ejército y mandalo hasta acá desde el mapa." };
  if (!alcanzable(x, y)) {
    let motivo = "Queda lejos de tu territorio: mandá un ejército ⚔️ por tierra (se arma en la pestaña ⚔️ Ejército).";
    if (costera(x, y) && !tiene(MAPA.tecMar)) motivo = `Queda lejos de tu territorio: mandá un ejército ⚔️ por tierra, o investigá ⛵ ${TECNOLOGIAS[MAPA.tecMar].nombre} para llegar por mar.`;
    else if (costera(x, y)) motivo = `Mandá un ejército ⚔️ por tierra, o para llegar por mar necesitás un ⚓ ${EDIFICIOS[BARCOS.edificio].nombre} terminado y barcos.`;
    return { ok: false, motivo };
  }
  if (porMar(x, y) && barcosListos() === 0) {
    return { ok: false, motivo: barcos() === 0
      ? `Por mar hacen falta ${BARCOS.icono} ${BARCOS.plural.toLowerCase()} (pestaña ⚔️ Ejército; cada uno lleva ${BARCOS.lleva} soldados). Por tierra, mandá un ejército ⚔️.`
      : "Tus barcos ya navegaron este año. El año que viene vuelven a estar listos." };
  }
  if ((esCapital(x, y) || ciudadEnemigaEn(x, y)) && !alcanza(costoZona(x, y))) return { ok: false, motivo: `Te falta ⚖️ poder político: quedarte con esta ciudad cuesta ${costoZona(x, y).poder} y tenés ${Math.floor(estado.rec.poder)}.` };
  if (soldados() === 0) return { ok: false, motivo: "No tenés soldados. Entrenalos en la pestaña ⚔️ Ejército." };
  if (soldadosListos() === 0) return { ok: false, motivo: "Todos tus soldados ya pelearon este año y descansan. El año que viene vuelven a estar listos." };
  return { ok: true };
}

// Ocupar una zona de tierra de nadie: no hay que pelear, solo llegar y pagar
function puedeOcupar(x, y) {
  if (!esTierra(x, y) || duenoDe(x, y)) return { ok: false, motivo: "Esta zona no es tierra de nadie." };
  if (esRutaComercial(x, y)) return { ok: false, motivo: `Por acá solo pasan las caravanas de la ${RUTAS_COMERCIALES.nombre}: no se puede ocupar.` };
  if (!vista(x, y)) return { ok: false, motivo: "Primero explorá esta zona." };
  if (!tiene(MAPA.tecOcupar)) {
    const t = TECNOLOGIAS[MAPA.tecOcupar];
    return { ok: false, motivo: `Para ocupar tierra de nadie primero investigá ${t.icono} ${t.nombre} (en 🌳 Tecnologías).` };
  }
  if (!alcanzable(x, y)) {
    let motivo = "Queda lejos: tiene que estar pegada a tu territorio.";
    if (costera(x, y) && !tiene(MAPA.tecMar)) motivo = `Queda lejos de tu territorio. Investigá ⛵ ${TECNOLOGIAS[MAPA.tecMar].nombre} para llegar por mar, o ocupá las zonas del medio.`;
    else if (costera(x, y)) motivo = `Para llegar por mar necesitás un ⚓ ${EDIFICIOS[BARCOS.edificio].nombre} terminado y barcos.`;
    return { ok: false, motivo };
  }
  if (porMar(x, y) && barcosListos() === 0) {
    return { ok: false, motivo: barcos() === 0
      ? `Solo se llega por mar: construí ${BARCOS.icono} ${BARCOS.plural.toLowerCase()} en la pestaña ⚔️ Ejército.`
      : "Tus barcos ya navegaron este año. El año que viene vuelven a estar listos." };
  }
  if (!alcanza(costoOcupar())) return { ok: false, motivo: "No te alcanzan los recursos." };
  return { ok: true };
}

// Pasa a Roma la zona de tierra de nadie de (x, y): si es mediana o grande, todo su bloque. Devuelve cuántos hexágonos.
function tomarTierraDeNadie(x, y) {
  const bloque = bloqueDe(x, y, (cx, cy) => esTierra(cx, cy) && !duenoDe(cx, cy) && !esRutaComercial(cx, cy));
  for (const c of bloque) estado.duenos[c.y * MAPA_ANCHO + c.x] = "roma";
  revelar(x, y, radioZona(x, y) + 1);
  return bloque.length;
}

function ocupar(x, y) {
  if (!puedeOcupar(x, y).ok) return false;
  if (porMar(x, y)) estado.barcosUsados = (estado.barcosUsados || 0) + 1;
  pagar(costoOcupar());
  const n = tomarTierraDeNadie(x, y);
  anotar(`🚩 Ocupaste una zona ${n > 1 ? `${tamanoZona(x, y).nombre} (${n} hexágonos) ` : ""}de ${MAPA.terrenos[terreno(x, y)].nombre.toLowerCase()} que no era de nadie. Ahora es territorio romano.`, "bien");
  return true;
}

// Ocupa varias zonas en orden (cada una puede estar pegada a la anterior). Anota un solo renglón en la crónica.
// Devuelve { ocupadas, fallan, motivo } (motivo: por qué no se pudo ocupar la primera que falló)
function ocuparVarias(casillas) {
  let ocupadas = 0, fallan = 0, motivo = "";
  for (const { x, y } of casillas) {
    if (esMia(x, y)) continue;   // ya entró en el bloque de una zona grande ocupada recién
    const p = puedeOcupar(x, y);
    if (!p.ok) { fallan++; motivo = motivo || p.motivo; continue; }
    if (porMar(x, y)) estado.barcosUsados = (estado.barcosUsados || 0) + 1;
    pagar(costoOcupar());
    tomarTierraDeNadie(x, y);
    ocupadas++;
  }
  if (ocupadas === 1) anotar("🚩 Ocupaste una zona que no era de nadie. Ahora es territorio romano.", "bien");
  else if (ocupadas > 1) anotar(`🚩 Ocupaste ${ocupadas} zonas que no eran de nadie. Ahora son territorio romano.`, "bien");
  return { ocupadas, fallan, motivo };
}

// ¿Bactra (donde empieza la Ruta de la Seda) es tuya? Entonces las caravanas te dejan oro cada año
const esPuertaRuta = (x, y) => x === RUTAS_COMERCIALES.puerta.x && y === RUTAS_COMERCIALES.puerta.y;
const tenesRuta = () => duenoDe(RUTAS_COMERCIALES.puerta.x, RUTAS_COMERCIALES.puerta.y) === "roma";

// Tierra de nadie de las rutas comerciales de Asia: no se puede ocupar
function esRutaComercial(x, y) {
  const z = RUTAS_COMERCIALES.zona;
  return esTierra(x, y) && !duenoDe(x, y) && x >= z.x[0] && x <= z.x[1] && y >= z.y[0] && y <= z.y[1];
}

// ⚖️ Poder político que cuesta quedarse con una zona (los reinos con "costoPoder" cuestan varias veces más)
function costoZona(x, y) {
  const id = duenoDe(x, y);
  const veces = ENEMIGOS[id].costoPoder || 1;
  if (esCapital(x, y) === id) return conFama({ poder: veces * Math.min(MAPA.poder.maxCapital, MAPA.poder.capital + MAPA.poder.porZona * (zonasDe(id) - 1)) });
  if (ciudadEnemigaEn(x, y)) return conFama({ poder: veces * CIUDADES_PUEBLO.poder });
  return conFama({ poder: veces * MAPA.poder.zona });
}

// Defensa de una zona: la capital la defiende todo el ejército que está en casa (con murallas);
// las otras zonas, una parte del ejército más la ayuda del terreno.
function defensaZona(x, y, catapultas = 0) {
  const id = duenoDe(x, y);
  if (esCapital(x, y) === id) return defensaEnemiga(id, catapultas);
  const e = estado.enemigos[id];
  const enCasa = e.fuerza - (e.marcha ? e.marcha.fuerza : 0);
  const bonus = MAPA.bonusTerreno[terreno(x, y)] || 0;
  // Sus otras ciudades: más soldados y la mitad de sus murallas (las catapultas las bajan)
  if (ciudadEnemigaEn(x, y)) {
    const muro = Math.max(0, ENEMIGOS[id].muro / 2 - catapultas * 0.1);
    return Math.max(2, enCasa * CIUDADES_PUEBLO.defensa) * (1 + bonus + muro);
  }
  return Math.max(1, enCasa * MAPA.defensaZona) * (1 + bonus);
}

// ---------- Utilidades ----------

const azar = (min, max) => min + Math.random() * (max - min);
const tiene = (tech) => !!estado.techs[tech];
const redondeoAzar = (x) => Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0);

function anotar(texto, clase = "") {
  estado.log.unshift({ texto, clase });
  estado.log = estado.log.slice(0, 60);
}

// Edificios terminados de un tipo (o en obra, si incluirObras)
// ---------- Efectos de las tecnologías ----------

// Suma un efecto simple (impuestos, ataque, crecimiento...) de todas las tecnologías que tenés
// (también suma el bonus de los períodos a los que ya llegaste)
function efecto(clave) {
  let total = 0;
  for (const id in estado.techs) {
    const e = TECNOLOGIAS[id] && TECNOLOGIAS[id].efecto;
    if (TECNOLOGIAS[id] && TECNOLOGIAS[id].necesita && cuenta(TECNOLOGIAS[id].necesita) === 0) continue;
    if (e && e[clave]) total += e[clave];
  }
  for (let i = 0; i <= periodoActual(); i++) {
    const e = PERIODOS[i].efecto;
    if (e && e[clave]) total += e[clave];
  }
  return total;
}

// Producción extra de un edificio por tecnologías
function mejoraEdificio(tipo, recurso) {
  let total = 0;
  for (const id in estado.techs) {
    const m = TECNOLOGIAS[id] && TECNOLOGIAS[id].efecto && TECNOLOGIAS[id].efecto.mejora;
    if (m && m[tipo] && m[tipo][recurso]) total += m[tipo][recurso];
  }
  return total;
}

// Lugar extra para vivir que da un edificio por tecnologías
function capacidadExtra(tipo) {
  let total = 0;
  for (const id in estado.techs) {
    const c = TECNOLOGIAS[id] && TECNOLOGIAS[id].efecto && TECNOLOGIAS[id].efecto.capacidad;
    if (c && c[tipo]) total += c[tipo];
  }
  return total;
}

// Lo que cuesta un soldado (con descuentos)
function costoUnidad(tipo) {
  const desc = Math.min(0.75, efecto("descuentoTropas"));
  const c = {};
  for (const r in UNIDADES[tipo].costo) c[r] = Math.round(UNIDADES[tipo].costo[r] * (1 - desc));
  return c;
}

function cuenta(tipo, incluirObras = false) {
  return todosLotes().filter((l) => l && l.tipo === tipo && (incluirObras || l.falta === 0)).length;
}

function soldados() {
  let n = 0;
  for (const u in estado.ejercito) n += estado.ejercito[u];
  for (const ej of estado.ejercitosRoma || []) n += totalEnvio(ej.tropas);
  return n;
}

// Soldados que todavía no pelearon este año (los que pelearon descansan hasta el año siguiente)
const listos = (u) => Math.max(0, estado.ejercito[u] - ((estado.cansadas || {})[u] || 0));
function soldadosListos() {
  let n = 0;
  for (const u in estado.ejercito) n += listos(u);
  return n;
}
// Cuántos soldados de un tipo tenés en total: en casa y en los ejércitos del mapa
const tropa = (u) => (estado.ejercito[u] || 0) + (estado.ejercitosRoma || []).reduce((s, ej) => s + (ej.tropas[u] || 0), 0);
// Todos tus soldados juntos { milicia: 3, ... } (los de casa y los de los ejércitos)
function todaLaTropa() {
  const t = {};
  for (const u in UNIDADES) t[u] = tropa(u);
  return t;
}

function capacidad() {
  let c = 0;
  for (const l of todosLotes()) if (l && l.falta === 0) c += Math.round((EDIFICIOS[l.tipo].capacidad || 0) * factorNivel(l, "capacidad")) + capacidadExtra(l.tipo);
  return c;
}

// Trabajadores que necesita un edificio (algunas tecnologías, como Riego, los bajan)
function trabajadoresDe(tipo) {
  let n = EDIFICIOS[tipo].trabajadores || 0;
  if (!n) return 0;
  for (const id in estado.techs) {
    const t = TECNOLOGIAS[id] && TECNOLOGIAS[id].efecto && TECNOLOGIAS[id].efecto.trabajadores;
    if (t && t[tipo]) n += t[tipo];
  }
  return Math.max(1, n);
}

// Habitantes que necesitan todos los edificios (también los que están en obra)
function trabajosOcupados() {
  let n = 0;
  for (const l of todosLotes()) if (l) n += trabajadoresLote(l);
  return n;
}

// Habitantes que están en Roma (los exploradores y los investigadores andan de viaje)
const deViaje = () => estado.exploradores.length + (estado.investigadores || []).reduce((n, v) => n + v.personas, 0);
const enRoma = () => Math.max(0, estado.habitantes - deViaje());

const libres = () => Math.max(0, enRoma() - trabajosOcupados());

// Si falta gente, los edificios rinden menos
function eficiencia() {
  const t = trabajosOcupados();
  return t === 0 ? 1 : Math.min(1, enRoma() / t);
}

function alcanza(costo) {
  for (const r in costo) if ((estado.rec[r] || 0) < costo[r]) return false;
  return true;
}

function pagar(costo) {
  for (const r in costo) estado.rec[r] -= costo[r];
}

function multiplicar(costo, n) {
  const c = {};
  for (const r in costo) c[r] = costo[r] * n;
  return c;
}

// ---------- Apoyo popular ----------

const limitarApoyo = (x) => Math.max(0, Math.min(100, Math.round(x)));
// Partidas guardadas de antes del apoyo arrancan con el apoyo inicial
const apoyo = () => (estado.apoyo === undefined ? APOYO.inicio : estado.apoyo);

// El apoyo al que vuelve Roma con el tiempo: la base más lo que dan los edificios y tecnologías
function apoyoBase() {
  let b = APOYO.base + efecto("apoyo") + Math.floor(fama() / FAMA.apoyoCada);
  for (const l of todosLotes()) if (l && l.falta === 0) b += APOYO.edificios[l.tipo] || 0;
  return limitarApoyo(b);
}

// Cuánto rinde todo según el apoyo: 1 = normal, 1.2 = +20%
const productividad = () => APOYO.minimo + (APOYO.maximo - APOYO.minimo) * apoyo() / 100;

// Suma o resta apoyo y lo cuenta en la crónica
function cambiarApoyo(n) {
  if (!n) return "";
  const antes = apoyo();
  estado.apoyo = limitarApoyo(antes + n);
  if (estado.apoyo <= APOYO.derrocado) estado.rebelion = true;   // aunque después se recupere un poco, ya se rebelaron
  const real = estado.apoyo - antes;
  return real ? ` (${real > 0 ? "+" : ""}${real} 😊 apoyo)` : "";
}

// ---------- Fama ----------

// Partidas guardadas de antes de la fama arrancan en 0
const fama = () => estado.fama || 0;

// Suma o resta fama y lo cuenta en la crónica
function cambiarFama(n) {
  if (!n) return "";
  const antes = fama();
  estado.fama = Math.max(0, Math.min(100, antes + n));
  const real = estado.fama - antes;
  return real ? ` (${real > 0 ? "+" : ""}${real} 🌟 fama)` : "";
}

// La fama abarata el ⚖️ poder político de guerras y anexiones (con 100 de fama, FAMA.descuento menos)
const descuentoFama = () => FAMA.descuento * fama() / 100;
function conFama(costo) {
  const c = { ...costo };
  if (c.poder) c.poder = Math.max(1, Math.round(c.poder * (1 - descuentoFama())));
  return c;
}
// Declarar la guerra: más barato con fama, y un poco más barato si ese pueblo odia a Roma
function costoGuerra(id) {
  const c = conFama(DECLARAR_GUERRA);
  if (id && relacion(id) <= RELACIONES.enemistad) c.poder = Math.max(1, Math.round(c.poder * (1 - RELACIONES.descuentoGuerra)));
  return c;
}
const costoOcupar = () => conFama(MAPA.ocupar);
const costoAnexar = () => conFama({ poder: VASALLAJE.anexar }).poder;
const costoAlianza = () => conFama({ poder: ALIANZA.costo });

// ---------- Acciones del gobierno ----------

// Lo que recibís con una acción (lo fijo más lo que depende de los habitantes)
function ganaAccion(id) {
  const a = ACCIONES[id];
  const g = { ...(a.da || {}) };
  for (const r in a.porHabitante || {}) g[r] = (g[r] || 0) + a.porHabitante[r] * estado.habitantes;
  return g;
}

// Turno a partir del cual se puede volver a hacer
const accionLista = (id) => (estado.acciones && estado.acciones[id]) || 0;

function puedeAccion(id) {
  const a = ACCIONES[id];
  if (a.requiere && cuenta(a.requiere) === 0) return { ok: false, motivo: `Necesitás ${articuloEd(a.requiere)} ${EDIFICIOS[a.requiere].nombre} terminado.` };
  const faltan = accionLista(id) - estado.turno;
  if (faltan > 0) return { ok: false, motivo: `Podés repetirla en ${faltan} año${faltan > 1 ? "s" : ""}.` };
  if (a.costo && !alcanza(a.costo)) return { ok: false, motivo: "No te alcanzan los recursos." };
  return { ok: true };
}

const articuloEd = (tipo) => (EDIFICIOS[tipo].nombre.endsWith("a") ? "una" : "un");

function hacerAccion(id) {
  if (!puedeAccion(id).ok) return false;
  const a = ACCIONES[id];
  if (a.costo) pagar(a.costo);
  const g = ganaAccion(id);
  for (const r in g) estado.rec[r] += g[r];
  estado.acciones = estado.acciones || {};
  estado.acciones[id] = estado.turno + a.espera;
  const premio = Object.entries(g).map(([r, v]) => `+${v} ${RECURSOS[r].icono}`).join(" ");
  anotar(`${a.icono} ${a.nombre}.${premio ? " " + premio + "." : ""}${cambiarApoyo(a.apoyo)}`, a.apoyo >= 0 ? "bien" : "mal");
  return true;
}

// ---------- Producción ----------

// Devuelve lo que entra y sale por año, recurso por recurso
function balance() {
  const b = { comida: 0, madera: 0, piedra: 0, oro: 0, ciencia: 0, poder: 0 };
  const efi = eficiencia() * productividad();
  for (let i = 0; i <= estado.colonias.length; i++) {
    for (const l of lotesDe(i)) {
      if (!l || l.falta > 0) continue;
      const ed = EDIFICIOS[l.tipo];
      const factor = ed.trabajadores ? efi : productividad();
      for (const r in b) {
        const valor = (((ed.produce && ed.produce[r]) || 0) + mejoraEdificio(l.tipo, r)) * factorNivel(l, "produce") + extraAlrededor(i, l.tipo, r);
        b[r] += valor * factor;
      }
    }
  }
  // Impuestos: cada 3 habitantes pagan 1 de oro
  b.oro += Math.floor(estado.habitantes / 3) * (1 + efecto("impuestos")) * productividad();
  // Comerciantes que atrae la fama
  b.oro += Math.floor(fama() / FAMA.oroCada);
  // Las caravanas de la Ruta de la Seda, si Bactra es tuya
  if (tenesRuta()) b.oro += RUTAS_COMERCIALES.oro;
  // Tributos de pueblos conquistados
  for (const id in estado.enemigos) {
    // (los vasallos pagan solo una parte)
    const parte = ENEMIGOS[id].fuera ? 0 : !estado.enemigos[id].vivo ? 1 : esVasallo(id) ? VASALLAJE.tributo : 0;
    if (!parte) continue;
    const t = ENEMIGOS[id].tributo;
    for (const r in t) b[r] += t[r] * parte * (1 + efecto("tributo"));
  }
  // Lo que come la gente: medio por habitante, uno por soldado
  b.comida -= Math.ceil(estado.habitantes / 2) + soldados();
  // Sueldo de los mercenarios
  b.oro -= mercenarios() * MERCENARIOS.sueldo;
  for (const r in b) b[r] = Math.floor(b[r]);
  return b;
}

// ---------- Construir ----------

// Dice si se puede construir y, si no, por qué
// ciudad: en cuál se quiere construir (los edificios únicos son uno por ciudad)
function puedeConstruir(tipo, ciudad = 0) {
  const ed = EDIFICIOS[tipo];
  if (ed.fijo) return { ok: false, motivo: "No se puede construir." };
  if (ed.requiere && !tiene(ed.requiere)) return { ok: false, motivo: `Necesitás investigar ${TECNOLOGIAS[ed.requiere].nombre}.` };
  if (ed.unico && (lotesDe(ciudad) || []).some((l) => l && l.tipo === tipo)) return { ok: false, motivo: `Ya hay uno en ${nombreCiudad(ciudad)}.` };
  if (ed.maravilla && cuenta(tipo, true) > 0) return { ok: false, motivo: `Ya tenés ${articuloEd(tipo) === "una" ? "la" : "el"} ${ed.nombre}: hay uno solo en todo el reino.` };
  if (ed.maravilla && ciudad !== 0) return { ok: false, motivo: `Esta gran obra solo se puede construir en ${nombreCapital()}.` };
  if (trabajadoresDe(tipo) > libres()) return { ok: false, motivo: `Necesita ${trabajadoresDe(tipo)} habitantes libres (tenés ${libres()}).` };
  if (!alcanza(ed.costo)) return { ok: false, motivo: "No te alcanzan los recursos." };
  return { ok: true };
}

// ciudad: 0 = Roma, 1 en adelante = las ciudades que fundaste
function construir(ciudad, lote, tipo) {
  const lotes = lotesDe(ciudad);
  if (!lotes || lotes[lote] || !puedeConstruir(tipo, ciudad).ok) return false;
  const ed = EDIFICIOS[tipo];
  pagar(ed.costo);
  lotes[lote] = { tipo, falta: ed.turnos };
  anotar(`🚧 Empieza la obra en ${nombreCiudad(ciudad)}: ${ed.nombre} (${ed.turnos} año${ed.turnos > 1 ? "s" : ""}).`);
  return true;
}

// Cambia de lugar dos terrenos de la misma ciudad (si uno está vacío, el edificio se muda ahí).
// Es gratis y no cambia nada del juego: solo cómo se ve la ciudad.
function moverLote(ciudad, de, a) {
  const lotes = lotesDe(ciudad);
  if (!lotes || de === a || !lotes[de] || a < 0 || a >= lotes.length) return false;
  [lotes[de], lotes[a]] = [lotes[a], lotes[de]];
  return true;
}

function demoler(ciudad, lote) {
  const lotes = lotesDe(ciudad);
  const l = lotes && lotes[lote];
  if (!l || EDIFICIOS[l.tipo].fijo) return false;
  lotes[lote] = null;
  anotar(`🔨 Demolés en ${nombreCiudad(ciudad)}: ${EDIFICIOS[l.tipo].nombre}.`);
  return true;
}

// ---------- Mejorar edificios ----------

const nivelDe = (l) => (l && l.nivel) || 1;
// Cuánto rinde un edificio por su nivel (clave: "produce" o "capacidad" de MEJORAS)
const factorNivel = (l, clave) => 1 + (nivelDe(l) - 1) * MEJORAS[clave];
// Trabajadores extra por nivel (solo en los edificios que llevan trabajadores)
const trabajadoresNivel = (tipo, nivel) => (EDIFICIOS[tipo].trabajadores ? Math.floor((nivel - 1) / MEJORAS.trabajadoresCada) : 0);
// Trabajadores de un terreno: si se está mejorando, ya cuenta los del nivel nuevo
function trabajadoresLote(l) {
  return trabajadoresDe(l.tipo) + trabajadoresNivel(l.tipo, nivelDe(l) + (l.mejora > 0 ? 1 : 0));
}
// Lo que cuesta subirlo al nivel siguiente: su costo × el nivel nuevo, más 💡 conocimiento
function costoMejora(l) {
  const n = nivelDe(l) + 1;
  const c = {};
  for (const r in EDIFICIOS[l.tipo].costo || {}) c[r] = EDIFICIOS[l.tipo].costo[r] * n;
  c.ciencia = (c.ciencia || 0) + MEJORAS.ciencia * n;
  return c;
}

function puedeMejorar(ciudad, lote) {
  const l = (lotesDe(ciudad) || [])[lote];
  if (!l || !MEJORAS.edificios.includes(l.tipo)) return { ok: false, motivo: "Este edificio no se puede mejorar." };
  if (l.falta > 0) return { ok: false, motivo: "Todavía se está construyendo." };
  if (l.mejora > 0) return { ok: false, motivo: `Ya se está mejorando: faltan ${l.mejora} año${l.mejora > 1 ? "s" : ""}.` };
  if (nivelDe(l) >= MEJORAS.maximo) return { ok: false, motivo: `Ya está en el nivel máximo (${MEJORAS.maximo}).` };
  const mas = trabajadoresNivel(l.tipo, nivelDe(l) + 1) - trabajadoresNivel(l.tipo, nivelDe(l));
  if (mas > libres()) return { ok: false, motivo: `El nivel ${nivelDe(l) + 1} necesita ${mas} habitante${mas > 1 ? "s" : ""} libre${mas > 1 ? "s" : ""} más (tenés ${libres()}).` };
  const costo = costoMejora(l);
  if (!alcanza(costo)) return { ok: false, motivo: `No te alcanza: cuesta ${textoRecursos(costo)}.` };
  return { ok: true };
}

function mejorar(ciudad, lote) {
  if (!puedeMejorar(ciudad, lote).ok) return false;
  const l = lotesDe(ciudad)[lote];
  const ed = EDIFICIOS[l.tipo];
  const costo = costoMejora(l);
  pagar(costo);
  l.mejora = ed.turnos || 1;
  anotar(`⬆️ Empieza la mejora en ${nombreCiudad(ciudad)}: ${ed.nombre} a nivel ${nivelDe(l) + 1} (${l.mejora} año${l.mejora > 1 ? "s" : ""}). Pagaste ${textoRecursos(costo)}.`);
  return true;
}

// ---------- Ciudades nuevas ----------

// Todos los terrenos de todas tus ciudades (Roma y las que fundaste)
const todosLotes = () => estado.lotes.concat(...(estado.colonias || []).map((c) => c.lotes));
// Terrenos de una ciudad: 0 = Roma, 1 en adelante = las fundadas
const lotesDe = (i) => (i === 0 ? estado.lotes : estado.colonias[i - 1] && estado.colonias[i - 1].lotes);
const nombreCiudad = (i) => (i === 0 ? nombreCapital() : estado.colonias[i - 1].nombre);

// Número de la ciudad fundada en esa casilla (1, 2...) o 0 si no hay ninguna
function coloniaEn(x, y) {
  return (estado.colonias || []).findIndex((c) => c.x === x && c.y === y) + 1;
}

// ---------- Lo que rodea a cada ciudad (bosques, montañas) ----------

// Dónde está una ciudad en el mapa: 0 = Roma, 1 en adelante = fundadas y conquistadas
const posCiudad = (i) => (i === 0 ? MAPA.roma : estado.colonias[i - 1]);

// Cuántas casillas de un terreno hay cerca de (x, y)
function contarAlrededor(x, y, letra, radio = ALREDEDORES.radio) {
  let n = 0;
  for (let dy = -radio; dy <= radio; dy++)
    for (let dx = -radio - 1; dx <= radio + 1; dx++)
      if (dentro(x + dx, y + dy) && distancia(x, y, x + dx, y + dy) <= radio && terreno(x + dx, y + dy) === letra) n++;
  return n;
}

// Lo que un edificio de una ciudad produce de más por lo que tiene alrededor (en un lugar del mapa)
function extraEnLugar(x, y, tipo, recurso) {
  const a = ALREDEDORES.edificios[tipo];
  if (!a || a.recurso !== recurso) return 0;
  let total = 0;
  for (const t in a.terrenos) total += contarAlrededor(x, y, t) * a.terrenos[t];
  return Math.min(a.maximo, Math.floor(total));
}
const extraAlrededor = (i, tipo, recurso) => {
  const p = posCiudad(i);
  return p ? extraEnLugar(p.x, p.y, tipo, recurso) : 0;
};

// Ícono de cada ciudad (Roma, fundada o conquistada)
const iconoCiudad = (i) => ICONOS_CIUDAD[i === 0 ? "roma" : esConquistada(i) ? "conquistada" : "fundada"];

// Cuántas ciudades fundaste vos (sin contar las conquistadas)
const fundadas = () => (estado.colonias || []).filter((c) => !c.conquistada && !c.historica).length;
// (las ciudades romanas con las que arranca una etapa del Modo historia cuentan como conquistadas)
const esConquistada = (i) => i > 0 && !!(estado.colonias[i - 1] && (estado.colonias[i - 1].conquistada || estado.colonias[i - 1].historica));

// Nombre que le pusiste a una ciudad conquistada (o null si todavía no es tuya)
function nombreConquistada(id, k) {
  const c = (estado.colonias || []).find((c) => c.conquistada === id && c.ciudad === k);
  return c ? c.nombre : null;
}

// Cambiarle el nombre a una ciudad tuya (Roma no: es Roma). Devuelve el nombre que quedó o "" si no se pudo.
function renombrarCiudad(i, nombre) {
  if (!(i > 0) || !estado.colonias[i - 1]) return "";
  // Sin símbolos raros (< > & ") y no muy largo
  const limpio = String(nombre || "").replace(/[<>&"]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
  if (!limpio) return "";
  const viejo = estado.colonias[i - 1].nombre;
  if (limpio === viejo) return limpio;
  estado.colonias[i - 1].nombre = limpio;
  anotar(`✏️ ${viejo} ahora se llama ${limpio}.`);
  return limpio;
}

// Dónde está una ciudad de un pueblo: k = cuál de sus otras ciudades (sin k = la capital)
function lugarConquistada(id, k) {
  const d = ENEMIGOS[id];
  return k === undefined ? { nombre: d.ciudad, x: d.x, y: d.y } : ciudadesExtra(id)[k];
}

// Una ciudad que le tomás a un pueblo (su capital, o la otra número k) pasa a ser tuya y podés construir en ella
function sumarCiudadConquistada(id, partida = estado, k) {
  partida.colonias = partida.colonias || [];
  if (partida.colonias.some((c) => c.conquistada === id && c.ciudad === k)) return;
  const lugar = lugarConquistada(id, k);
  if (!lugar) return;
  const lotes = Array(CONQUISTA.lotes).fill(null);
  lotes[CONQUISTA.lotePlaza] = { tipo: "plaza", falta: 0 };
  let i = 0;
  for (const tipo of CONQUISTA.edificios) {
    while (lotes[i]) i++;
    if (i < lotes.length) lotes[i] = { tipo, falta: 0 };
  }
  const c = { nombre: lugar.nombre, x: lugar.x, y: lugar.y, lotes, conquistada: id };
  if (k !== undefined) c.ciudad = k;
  partida.colonias.push(c);
}

// Cuando un pueblo se rinde, todas sus ciudades pasan a ser tuyas
function sumarCiudadesDelPueblo(id, partida = estado) {
  sumarCiudadConquistada(id, partida);
  ciudadesExtra(id).forEach((_, k) => sumarCiudadConquistada(id, partida, k));
}

// Cada ciudad nueva cuesta más que la anterior
function costoFundar() {
  const n = fundadas();
  const c = {};
  for (const r in FUNDACION.costo) c[r] = Math.round(FUNDACION.costo[r] * (1 + FUNDACION.aumento * n));
  return c;
}

function puedeFundar(x, y) {
  if (!esMia(x, y)) return { ok: false, motivo: "Solo podés fundar ciudades en tu territorio." };
  if (FUNDACION.prohibidos.includes(terreno(x, y))) return { ok: false, motivo: `No se puede fundar una ciudad en ${MAPA.terrenos[terreno(x, y)].nombre.toLowerCase()}.` };
  if (fundadas() >= FUNDACION.nombres.length) return { ok: false, motivo: "Ya fundaste todas las ciudades posibles." };
  const otras = [MAPA.roma, ...Object.values(ENEMIGOS), ...Object.keys(ENEMIGOS).flatMap(ciudadesExtra), ...estado.colonias];
  if (otras.some((o) => distancia(x, y, o.x, o.y) < FUNDACION.distancia)) {
    return { ok: false, motivo: "Está muy pegada a otra ciudad: dejá al menos una casilla en el medio." };
  }
  if (FUNDACION.colonos > libres()) return { ok: false, motivo: `Necesitás ${FUNDACION.colonos} habitantes libres que se muden (tenés ${libres()}).` };
  if (!alcanza(costoFundar())) return { ok: false, motivo: "No te alcanzan los recursos." };
  return { ok: true };
}

function fundarCiudad(x, y) {
  if (!puedeFundar(x, y).ok) return 0;
  pagar(costoFundar());
  const nombre = FUNDACION.nombres[fundadas()];
  const lotes = Array(FUNDACION.lotes).fill(null);
  lotes[FUNDACION.lotePlaza] = { tipo: "plaza", falta: 0 };
  estado.colonias.push({ nombre, x, y, lotes });
  anotar(`🏘️ ¡${FUNDACION.colonos} familias romanas fundan ${nombre}! Ya podés construir en sus terrenos.${cambiarFama(FAMA.sucesos.ciudad)}`, "bien");
  return estado.colonias.length;
}

// ---------- Niveles de las ciudades ----------

// Con cuántos terrenos empieza una ciudad, su nivel (1, 2...) y hasta qué nivel puede llegar.
// El nivel sale de cuántos terrenos tiene: así las partidas guardadas de antes andan solas.
const lotesIniciales = (i) => (i === 0 ? INICIO.lotes : esConquistada(i) ? CONQUISTA.lotes : FUNDACION.lotes);
const nivelCiudad = (i) => 1 + Math.round((lotesDe(i).length - lotesIniciales(i)) / NIVELES.terrenos);
const nivelMaximo = (i) => (i === 0 ? NIVELES.maximo.roma : NIVELES.maximo.ciudad);
const gente = () => estado.habitantes + soldados();
const genteParaNivel = (nivel) => nivel * NIVELES.habitantes;

// Lo que cuesta pasar al nivel siguiente: cada nivel sale más caro
function costoNivel(i) {
  const factor = 1 + NIVELES.aumento * (nivelCiudad(i) - 1);
  const c = {};
  for (const r in NIVELES.costo) c[r] = Math.round(NIVELES.costo[r] * factor);
  return c;
}

function puedeSubirNivel(i) {
  if (!lotesDe(i)) return { ok: false, motivo: "Esa ciudad no existe." };
  if (nivelCiudad(i) >= nivelMaximo(i)) return { ok: false, motivo: `${nombreCiudad(i)} ya está en su nivel más alto.` };
  const falta = genteParaNivel(nivelCiudad(i) + 1);
  if (gente() < falta) return { ok: false, motivo: `Tu reino necesita ${falta} habitantes (tenés ${gente()}).` };
  if (!alcanza(costoNivel(i))) return { ok: false, motivo: "No te alcanzan los recursos." };
  return { ok: true };
}

function subirNivel(i) {
  if (!puedeSubirNivel(i).ok) return false;
  pagar(costoNivel(i));
  for (let k = 0; k < NIVELES.terrenos; k++) lotesDe(i).push(null);
  anotar(`🏗️ ¡${nombreCiudad(i)} crece y pasa a nivel ${nivelCiudad(i)}! Suma ${NIVELES.terrenos} terrenos nuevos.`, "bien");
  return true;
}

// ---------- Tecnologías ----------

function puedeInvestigar(id) {
  const t = TECNOLOGIAS[id];
  if (tiene(id)) return { ok: false, motivo: "Ya la tenés." };
  const per = periodoTec(id);
  if (per > periodoActual()) return { ok: false, motivo: `Solo se puede investigar en ${articulo(per)} ${PERIODOS[per].nombre}.` };
  const faltan = (t.requiere || []).filter((r) => !tiene(r));
  if (faltan.length) return { ok: false, motivo: "Primero: " + faltan.map((r) => TECNOLOGIAS[r].nombre).join(" y ") + "." };
  if (estado.rec.ciencia < t.costo) return { ok: false, motivo: "Te falta conocimiento." };
  return { ok: true };
}

function investigar(id) {
  if (!puedeInvestigar(id).ok) return false;
  estado.rec.ciencia -= TECNOLOGIAS[id].costo;
  estado.techs[id] = true;
  anotar(`💡 Descubrís ${TECNOLOGIAS[id].nombre}. ${TECNOLOGIAS[id].desc}`, "bien");
  if (estado.meta && tiene(estado.meta)) estado.meta = null;
  return true;
}

// Columna de cada tecnología dentro del árbol de su período: 0 si no requiere
// nada de su mismo período; si no, una más que la más avanzada de esas.
function columnaTec(id) {
  const req = (TECNOLOGIAS[id].requiere || []).filter((r) => TECNOLOGIAS[r].periodo === TECNOLOGIAS[id].periodo);
  return req.length ? 1 + Math.max(...req.map(columnaTec)) : 0;
}

// Todo lo que falta investigar para llegar a `meta` (incluida ella), en orden
function faltanPara(meta) {
  const lista = [];
  const visitar = (id) => {
    if (tiene(id) || lista.includes(id)) return;
    (TECNOLOGIAS[id].requiere || []).forEach(visitar);
    lista.push(id);
  };
  visitar(meta);
  return lista;
}

// Meta de investigación: apenas alcanza el conocimiento, se investiga sola
// la próxima tecnología del camino (la más barata que ya se pueda).
function elegirMeta(id) {
  estado.meta = id && !tiene(id) ? id : null;
  avanzarMeta();
}

function avanzarMeta() {
  while (estado.meta) {
    const meta = estado.meta;
    const listas = faltanPara(meta).filter((t) => puedeInvestigar(t).ok);
    if (!listas.length) return;
    listas.sort((a, b) => TECNOLOGIAS[a].costo - TECNOLOGIAS[b].costo);
    investigar(listas[0]);
    if (!estado.meta) anotar(`🎯 ¡Llegaste a tu meta: ${TECNOLOGIAS[meta].nombre}!`, "bien");
  }
}

// ---------- Períodos: Monarquía, República, Imperio ----------

// Partidas viejas no tienen período guardado: arrancan en la Monarquía
const periodoActual = () => estado.periodo || 0;
const articulo = (i) => (PERIODOS[i].nombre.endsWith("a") ? "la" : "el");   // "la República", "el Imperio"

// A qué período pertenece una tecnología (0 Monarquía, 1 República, 2 Imperio)
function periodoTec(id) {
  const i = PERIODOS.findIndex((p) => p.id === TECNOLOGIAS[id].periodo);
  return i < 0 ? 0 : i;
}

// La tecnología que te deja pasar al período siguiente (por ejemplo, Democracia)
function tecCierre(periodo) {
  const sig = PERIODOS[periodo + 1];
  return sig && sig.requisitos ? sig.requisitos.tecnologia : null;
}

// Lista de requisitos para pasar al próximo período: [{ texto, ok }]
function requisitosPeriodo() {
  const sig = PERIODOS[periodoActual() + 1];
  if (!sig) return [];
  const r = sig.requisitos || {};
  const lista = [];
  if (r.tecnologia) {
    lista.push({ texto: `Investigar ${TECNOLOGIAS[r.tecnologia].icono} ${TECNOLOGIAS[r.tecnologia].nombre}`, ok: tiene(r.tecnologia) });
  }
  if (r.tecnologias) {
    const delPeriodo = Object.keys(TECNOLOGIAS).filter((id) => periodoTec(id) === periodoActual());
    const n = delPeriodo.filter(tiene).length;
    const todas = r.tecnologias === "todas";
    const hacen = todas ? delPeriodo.length : r.tecnologias;
    const nombre = `${articulo(periodoActual())} ${PERIODOS[periodoActual()].nombre}`;
    lista.push({ texto: todas ? `Investigar todas las tecnologías de ${nombre} (tenés ${n} de ${hacen})` : `${hacen} tecnologías de ${nombre} (tenés ${n})`, ok: n >= hacen });
  }
  if (r.habitantes) {
    lista.push({ texto: `${r.habitantes} habitantes (tenés ${estado.habitantes})`, ok: estado.habitantes >= r.habitantes });
  }
  if (r.conquistas) {
    const n = Object.keys(estado.enemigos).filter((id) => !estado.enemigos[id].vivo && !ENEMIGOS[id].fuera).length;
    lista.push({ texto: `Conquistar ${r.conquistas} pueblos vecinos (llevás ${n})`, ok: n >= r.conquistas });
  }
  for (const id of r.pueblos || []) {
    const e = ENEMIGOS[id];
    lista.push({ texto: `Conquistar ${e.icono} ${e.ciudad} (${e.nombre})`, ok: !estado.enemigos[id].vivo });
  }
  if (r.costo) {
    const txt = Object.entries(r.costo).map(([k, v]) => `${v} ${RECURSOS[k].icono}`).join(" ");
    lista.push({ texto: `Pagar ${txt}`, ok: alcanza(r.costo) });
  }
  return lista;
}

function puedeAvanzarPeriodo() {
  if (!PERIODOS[periodoActual() + 1]) return false;
  return requisitosPeriodo().every((r) => r.ok);
}

function avanzarPeriodo() {
  if (!puedeAvanzarPeriodo()) return false;
  const sig = PERIODOS[periodoActual() + 1];
  if (sig.requisitos && sig.requisitos.costo) pagar(sig.requisitos.costo);
  estado.periodo = periodoActual() + 1;
  anotar(`${sig.icono} ¡Comienza ${articulo(estado.periodo)} ${sig.nombre}! ${sig.desc} Ahora sos ${sig.titulo}.${cambiarFama(FAMA.sucesos.periodo)}`, "bien");
  avanzarMeta();
  return true;
}

// ---------- Ejército ----------

// Tropa de una época anterior: una tecnología nueva la reemplazó y ya no se entrena
const anticuada = (tipo) => !!(UNIDADES[tipo].vieja && tiene(UNIDADES[tipo].vieja));

function puedeEntrenar(tipo, n = 1) {
  const u = UNIDADES[tipo];
  if (u.regalo) return { ok: false, motivo: `No se entrena: cada ${GRANDES_GENERALES.cada} años llega uno solo.` };
  if (anticuada(tipo)) return { ok: false, motivo: `Ya no se entrenan: con ${TECNOLOGIAS[u.vieja].icono} ${TECNOLOGIAS[u.vieja].nombre} quedaron anticuados. Los que ya tenés siguen peleando.` };
  if (u.requiere && !tiene(u.requiere)) return { ok: false, motivo: `Necesitás ${TECNOLOGIAS[u.requiere].nombre}.` };
  if (u.maximo && tropa(tipo) + n > u.maximo) return { ok: false, motivo: `Podés tener ${u.maximo === 1 ? "uno solo" : "hasta " + u.maximo}.` };
  if (u.mercenario) {
    const quedan = mercenariosDisponibles();
    if (quedan < n) return { ok: false, motivo: quedan ? `Este año solo quedan ${quedan} para contratar.` : "Este año ya no quedan mercenarios para contratar. El año que viene llegan más." };
    if (lugarLibre() < n) return { ok: false, motivo: "No hay lugar en las casas para alojarlos: construí casas." };
    if (!alcanza(multiplicar(costoUnidad(tipo), n))) return { ok: false, motivo: "No te alcanza el oro." };
    return { ok: true };
  }
  if (cuenta(u.edificio) === 0) return { ok: false, motivo: `Necesitás un ${EDIFICIOS[u.edificio].nombre} terminado.` };
  if (libres() < n) return { ok: false, motivo: "No hay habitantes libres para alistar." };
  if (!alcanza(multiplicar(costoUnidad(tipo), n))) return { ok: false, motivo: "No te alcanzan los recursos." };
  return { ok: true };
}

function entrenar(tipo, n = 1) {
  if (!puedeEntrenar(tipo, n).ok) return false;
  pagar(multiplicar(costoUnidad(tipo), n));
  estado.ejercito[tipo] += n;
  if (UNIDADES[tipo].mercenario) {
    estado.contratados = { turno: estado.turno, n: (estado.contratados && estado.contratados.turno === estado.turno ? estado.contratados.n : 0) + n };
    anotar(`🪙 Contratás ${n} ${plural(n, "mercenario", "mercenarios")}. Cobran ${MERCENARIOS.sueldo} 💰 por año cada uno.`);
    return true;
  }
  estado.habitantes -= n;            // el habitante pasa a ser soldado
  anotar(`Entrenás ${n} ${UNIDADES[tipo].nombre.toLowerCase()}.`);
  return true;
}

// ---------- Mercenarios ----------

const mercenarios = () => (UNIDADES.mercenarios ? tropa("mercenarios") : 0);
// Cuántos se pueden contratar todavía este año
const mercenariosDisponibles = () => MERCENARIOS.porAnio - (estado.contratados && estado.contratados.turno === estado.turno ? estado.contratados.n : 0);

// Después de pagar los sueldos: si el oro quedó en negativo, los que no cobraron se van
function pagarMercenarios() {
  if (estado.rec.oro >= 0 || !mercenarios()) return;
  const seVan = Math.min(mercenarios(), Math.ceil(-estado.rec.oro / MERCENARIOS.sueldo));
  estado.rec.oro = Math.max(0, estado.rec.oro + seVan * MERCENARIOS.sueldo);
  // Se van primero los que están en casa y después los de los ejércitos
  let faltan = seVan;
  const enCasa = Math.min(faltan, estado.ejercito.mercenarios || 0);
  estado.ejercito.mercenarios -= enCasa;
  faltan -= enCasa;
  for (const ej of estado.ejercitosRoma) {
    const m = Math.min(faltan, ej.tropas.mercenarios || 0);
    ej.tropas.mercenarios = (ej.tropas.mercenarios || 0) - m;
    faltan -= m;
  }
  estado.ejercitosRoma = estado.ejercitosRoma.filter((ej) => totalEnvio(ej.tropas) > 0);
  if (estado.cansadas && estado.cansadas.mercenarios) estado.cansadas.mercenarios = Math.min(estado.cansadas.mercenarios, estado.ejercito.mercenarios);
  anotar(`🪙 ¡No alcanzó el oro para los sueldos! ${seVan === 1 ? "Un mercenario se va" : `${seVan} mercenarios se van`} sin cobrar.`, "mal");
}

const bonusAtaque = () => 1 + efecto("ataque");
const bonusDefensa = () => 1 + efecto("defensa");

// Cada ciudad se defiende con su propia muralla (0 = Roma, 1... = las fundadas)
function bonusMuralla(ciudad = 0) {
  const lotes = lotesDe(ciudad) || [];
  if (!lotes.some((l) => l && l.tipo === "muralla" && l.falta === 0)) return 0;
  return 0.5 + efecto("muralla");
}

// Fuerza para defender una ciudad: soldados + los habitantes que agarran palos.
// Roma tiene a todos sus habitantes; las ciudades fundadas, una parte.
function poderDefensa(ciudad = 0) {
  let p = 0;
  for (const u in estado.ejercito) p += estado.ejercito[u] * UNIDADES[u].defensa;
  const vecinos = estado.habitantes * 0.3 * (ciudad === 0 ? 1 : ATAQUES_ENEMIGOS.genteColonia);
  const pos = posCiudad(ciudad) || MAPA.roma;
  p = p * bonusDefensa() + 2 + vecinos + defensaNaval(pos.x, pos.y);   // los barcos de guerra ayudan si está en la costa
  return p * (1 + bonusMuralla(ciudad));
}

// Defensa de una zona tuya que no es ciudad: va una parte del ejército, con ayuda del terreno
function poderDefensaZona(x, y) {
  let p = 0;
  for (const u in estado.ejercito) p += estado.ejercito[u] * UNIDADES[u].defensa;
  p = (p * bonusDefensa() + 1) * ATAQUES_ENEMIGOS.ejercitoZona;
  return p * (1 + (MAPA.bonusTerreno[terreno(x, y)] || 0)) * (1 + bonusGeneral(estado.ejercito, x, y)) + defensaNaval(x, y);
}

// Bonus de los generales según el terreno de la batalla (si alguno pelea ahí). Se usa el mejor.
function bonusGeneral(grupo, x, y) {
  if (x === undefined) return 0;
  let b = 0;
  for (const u in grupo) {
    const bt = UNIDADES[u] && UNIDADES[u].bonusTerreno;
    if (bt && grupo[u] > 0) b = Math.max(b, bt[terreno(x, y)] || 0);
  }
  return b;
}

// x, y (opcional): dónde es la batalla, para el bonus del general y los barcos de guerra
function poderAtaque(envio, x, y) {
  let p = 0;
  for (const u in envio) p += (envio[u] || 0) * UNIDADES[u].ataque;
  return p * bonusAtaque() * (1 + bonusGeneral(envio, x, y)) + (x === undefined ? 0 : ataqueNaval(x, y));
}

// Defensa de una ciudad enemiga (si su ejército salió a marchar, queda menos gente)
function defensaEnemiga(id, catapultas = 0) {
  const e = estado.enemigos[id];
  const enCasa = e.fuerza - (e.marcha ? e.marcha.fuerza : 0);
  const muro = Math.max(0, ENEMIGOS[id].muro - catapultas * 0.1);
  return Math.max(1, enCasa) * (1 + muro);
}

// Lo que se muestra al jugador: un número aproximado
const estimar = (x) => Math.max(5, Math.round(x / 5) * 5);

// Una batalla: cada lado tira su suerte (±15%). Gana el más fuerte.
// El ganador pierde más tropas cuanto más pareja fue la pelea.
function choque(poderA, poderB) {
  const a = poderA * azar(0.85, 1.15);
  const b = poderB * azar(0.85, 1.15);
  const ganaA = a > b;
  const parejo = ganaA ? b / a : a / b;   // entre 0 y 1
  return { ganaA, perdidaGanador: 0.6 * parejo * parejo, a, b };
}

function aplicarBajas(grupo, fraccion) {
  let muertos = 0;
  for (const u in grupo) {
    if (UNIDADES[u] && UNIDADES[u].regalo) continue;   // los grandes generales no mueren en batalla
    const m = Math.min(grupo[u], redondeoAzar(grupo[u] * fraccion));
    grupo[u] -= m;
    muertos += m;
  }
  return muertos;
}

// El jugador ataca una zona de otro pueblo. envio = { lanceros: 3, ... }
// Si es la capital y gana, el pueblo entero se rinde y todo su territorio pasa a ser de Roma.
// ---------- Marchas forzadas ----------

const marchasHechas = () => estado.marchas || 0;
const marchasQuedan = () => Math.max(0, MARCHA_FORZADA.maximo - marchasHechas());
const totalEnvio = (envio) => Object.values(envio).reduce((s, n) => s + (n || 0), 0);
const costoMarcha = (envio) => ({ comida: totalEnvio(envio) * MARCHA_FORZADA.comida });

// ¿Va algún general (común o gran general) en este grupo?
const conGeneral = (envio) => (envio.general || 0) > 0 || (envio.granGeneral || 0) > 0;
const conGranGeneral = (envio) => (envio.granGeneral || 0) > 0;
// Primer año en que se puede volver a hacer marcha forzada (después de descansar)
function anioProximaMarcha(gran) {
  if (estado.ultimaMarcha === undefined || estado.ultimaMarcha === null) return 0;
  return estado.ultimaMarcha + (gran ? MARCHA_FORZADA.descansoGran : MARCHA_FORZADA.descanso) + 1;
}
// ¿Este año ya se marchó? (entonces se pueden seguir haciendo hasta el máximo del año)
const marchoEsteAnio = () => estado.ultimaMarcha === estado.turno;

// Todo menos la comida: general, descanso y máximo por año
function marchaDisponible(envio) {
  if (!conGeneral(envio)) return { ok: false, motivo: "Solo se puede si un ⭐ General o un 🌟 Gran general va en el ataque." };
  if (marchoEsteAnio()) {
    if (!marchasQuedan()) return { ok: false, motivo: `Ya hiciste ${MARCHA_FORZADA.maximo} marchas forzadas este año.` };
    return { ok: true };
  }
  const anio = anioProximaMarcha(conGranGeneral(envio));
  if (estado.turno < anio) {
    let motivo = `La tropa descansa de la última marcha forzada: podés volver a hacerla en el año ${anio}.`;
    if (!conGranGeneral(envio) && estado.turno >= anioProximaMarcha(true)) motivo += " Con un 🌟 Gran general al frente, ya podrías.";
    return { ok: false, motivo };
  }
  return { ok: true };
}

function puedeMarchaForzada(envio) {
  const d = marchaDisponible(envio);
  if (!d.ok) return d;
  if (!alcanza(costoMarcha(envio))) return { ok: false, motivo: `Te falta comida: la marcha cuesta ${costoMarcha(envio).comida} 🌾.` };
  return { ok: true };
}

function anotarMarcha() {
  estado.marchas = marchasHechas() + 1;
  estado.ultimaMarcha = estado.turno;
}

// ---------- Grandes generales ----------
// Con la tecnología del General, cada tantos años llega un general famoso.
const grandesGenerales = () => estado.grandes || [];

function llegaGranGeneral() {
  if (!UNIDADES.granGeneral || !tiene("general")) return;
  if (!estado.proximoGran) { estado.proximoGran = estado.turno + GRANDES_GENERALES.cada; return; }
  if (estado.turno < estado.proximoGran) return;
  estado.proximoGran = estado.turno + GRANDES_GENERALES.cada;
  const nombre = GRANDES_GENERALES.nombres[grandesGenerales().length];
  if (!nombre) return;
  estado.grandes = [...grandesGenerales(), nombre];
  estado.ejercito.granGeneral = (estado.ejercito.granGeneral || 0) + 1;
  anotar(`🌟 ¡${nombre} se pone al frente de tus legiones! Es un gran general: el ejército pelea mejor y, con él, las marchas forzadas se pueden hacer un año sí y otro no.`, "bien");
}

function atacarZona(x, y, envio, forzada = false) {
  if (!puedeAtacarZona(x, y).ok) return null;
  const grupo = {};
  let total = 0;
  for (const u in UNIDADES) {
    grupo[u] = Math.max(0, Math.min(listos(u), Math.floor(envio[u] || 0)));
    total += grupo[u];
  }
  if (total === 0) return null;
  // Por mar: hacen falta barcos para todos los que van
  const naves = porMar(x, y) ? Math.ceil(total / BARCOS.lleva) : 0;
  if (naves > barcosListos()) return null;
  // Marcha forzada: el general tiene que ir, cuesta comida y pelean un poco cansados
  if (forzada && !puedeMarchaForzada(grupo).ok) forzada = false;
  if (forzada) { pagar(costoMarcha(grupo)); anotarMarcha(); }
  estado.barcosUsados = (estado.barcosUsados || 0) + naves;

  for (const u in grupo) estado.ejercito[u] -= grupo[u];
  const poder = poderAtaque(grupo, x, y) * (forzada ? 1 - MARCHA_FORZADA.cansancio : 1);
  // Si es en la costa, van todos los barcos de guerra listos (después descansan hasta el año que viene)
  const deGuerra = costera(x, y) ? flotaLista() : 0;
  estado.flotaUsada = (estado.flotaUsada || 0) + deGuerra;
  const r = pelearZona(x, y, grupo, poder, 0.75);
  if (!r.gano) {
    // Los barcos de guerra cuidan a las trirremes, pero algunos se hunden
    const hundidos = Math.max(0, Math.min(naves, Math.ceil(naves * BARCOS.hundidos) - deGuerra * BARCOS_GUERRA.protege));
    if (hundidos) { estado.barcos -= hundidos; estado.barcosUsados -= hundidos; }
    const hundidasGuerra = Math.min(deGuerra, Math.floor(deGuerra * BARCOS_GUERRA.hundidos));
    if (hundidasGuerra) { estado.flota -= hundidasGuerra; estado.flotaUsada -= hundidasGuerra; }
    if (hundidos) estado.log[0].texto += ` Se hundieron ${hundidos} ${BARCOS.icono}.`;
    if (hundidasGuerra) estado.log[0].texto += ` Se hundieron ${hundidasGuerra} ${BARCOS_GUERRA.icono}.`;
  }
  // Los que vuelven quedan cansados hasta el año siguiente; los que se quedaron en casa pueden seguir atacando.
  // Con marcha forzada y victoria, no descansan: pueden seguir avanzando este mismo año.
  const sigue = forzada && r.gano;
  if (sigue) estado.log[0].texto += (` 🥾 ¡Marcha forzada! El general no deja descansar a la tropa: pueden seguir avanzando este año${marchasQuedan() ? ` (te queda${marchasQuedan() > 1 ? "n" : ""} ${marchasQuedan()} marcha${marchasQuedan() > 1 ? "s" : ""} forzada${marchasQuedan() > 1 ? "s" : ""})` : " (era la última marcha forzada del año)"}.`);
  estado.cansadas = estado.cansadas || {};
  for (const u in grupo) {
    estado.ejercito[u] += grupo[u];
    if (!sigue) estado.cansadas[u] = (estado.cansadas[u] || 0) + grupo[u];
  }
  revisarFin();
  return { gano: r.gano, enviados: total, muertos: r.muertos, naves, forzada };
}

// Batalla por una zona enemiga (desde Roma por mar o con un ejército del mapa).
// grupo: los soldados que pelean (se les restan los muertos). poder: su fuerza de ataque. bajas: qué parte muere si pierden.
// Si ganan, una ciudad o la capital pasa a ser de Roma (pagando ⚖️ poder político);
// una zona común queda ocupada hasta que termine la guerra. Anota lo que pasó y devuelve { gano, muertos }.
function pelearZona(x, y, grupo, poder, bajas) {
  const id = duenoDe(x, y);
  const e = estado.enemigos[id];
  const datos = ENEMIGOS[id];
  const capital = esCapital(x, y) === id;
  const otraCiudad = !capital && ciudadEnemigaEn(x, y);
  const enviados = totalEnvio(grupo);
  const r = choque(poder, defensaZona(x, y, grupo.catapulta || 0));
  const lugar = capital ? datos.ciudad : otraCiudad ? otraCiudad.nombre : `una zona ${dePueblo(id)}`;
  let muertos;

  if (r.ganaA && (capital || otraCiudad)) pagar(costoZona(x, y));
  if (r.ganaA && capital) {
    muertos = aplicarBajas(grupo, r.perdidaGanador);
    const { zonas, mapas } = quedarseConPueblo(id);
    for (const rec in datos.botin) estado.rec[rec] += datos.botin[rec];
    anotar(`🏆 ¡Conquistaste ${datos.ciudad}! ${mayuscula(pueblo(id))} ${verbo(id, "se rinden", "se rinde")} y sus ${zonas} zonas pasan a ser de Roma. Botín: ${textoRecursos(datos.botin)}. Ahora te pagan tributo y podés construir en ${datos.ciudad}.${mapas}${cambiarApoyo(APOYO.sucesos.conquista)}${cambiarFama(FAMA.sucesos.conquista)}`, "bien");
  } else if (r.ganaA && otraCiudad) {
    // Otra ciudad del pueblo: te quedás con ella y con las zonas suyas que la rodean
    muertos = aplicarBajas(grupo, r.perdidaGanador);
    estado.duenos[y * MAPA_ANCHO + x] = "roma";
    // (las zonas de alrededor: los 6 vecinos, o todo el bloque si es una zona mediana o grande)
    const cerca = bloqueDe(x, y, (cx, cy) => duenoDe(cx, cy) === id && !esCapital(cx, cy) && !ciudadPuebloEn(cx, cy), 1).slice(1);
    for (const c of cerca) estado.duenos[c.y * MAPA_ANCHO + c.x] = "roma";
    const alrededor = contarZonas(cerca.map((c) => c.y * MAPA_ANCHO + c.x));
    revelar(x, y, radioZona(x, y) + 2);
    e.fuerza = Math.max(1, e.fuerza * (1 - CIUDADES_PUEBLO.perdida));
    const botin = {};
    for (const rec in datos.botin) botin[rec] = Math.round(datos.botin[rec] * CIUDADES_PUEBLO.botin);
    for (const rec in botin) estado.rec[rec] += botin[rec];
    sumarCiudadConquistada(id, estado, otraCiudad.k);
    sumarMarcador(id, MARCADOR_GUERRA.ciudad);
    let texto = `🏰 ¡Tomaste ${lugar}! La ciudad${alrededor ? ` y ${alrededor} zona${alrededor > 1 ? "s" : ""} de alrededor pasan` : " pasa"} a ser de Roma y ya podés construir en ella. Botín: ${textoRecursos(botin)}.`;
    texto += ` Ya le tomaste ${ciudadesTomadas(id)} de sus ${totalCiudades(id)} ciudades ${aPueblo(id)}.`;
    if (esPuertaRuta(x, y)) texto += ` 🐫 ¡Ahora controlás el comienzo de la ${RUTAS_COMERCIALES.nombre}! Las caravanas te dejan +${RUTAS_COMERCIALES.oro} 💰 por año.`;
    anotar(texto + cambiarRelacion(id, RELACIONES.sucesos.zona) + cambiarApoyo(APOYO.sucesos.ciudad) + cambiarFama(FAMA.sucesos.ciudad), "bien");
  } else if (r.ganaA) {
    // Zona común: queda ocupada (rayada) hasta que termine la guerra.
    // Si es una zona mediana o grande, se ocupa todo el bloque de hexágonos de ese pueblo (sin sus ciudades).
    muertos = aplicarBajas(grupo, r.perdidaGanador);
    const bloque = bloqueDe(x, y, (cx, cy) => duenoDe(cx, cy) === id && !esCapital(cx, cy) && !ciudadPuebloEn(cx, cy));
    for (const c of bloque) ocuparZona(c.x, c.y);
    revelar(x, y, radioZona(x, y) + 1);
    sumarMarcador(id, MARCADOR_GUERRA.zona);
    e.fuerza = Math.max(1, e.fuerza * (1 - MAPA.perdidaZona));
    const botin = {};
    for (const rec in datos.botin) botin[rec] = Math.round(datos.botin[rec] * MAPA.botinZona);
    for (const rec in botin) estado.rec[rec] += botin[rec];
    anotar(`🚩 ¡Ganaste ${lugar}${bloque.length > 1 ? ` (una zona ${tamanoZona(x, y).nombre} de ${bloque.length} hexágonos)` : ""}! Tus soldados la ocupan hasta que termine la guerra: si la ganás, pasa a ser de Roma. Botín: ${textoRecursos(botin)}.${cambiarRelacion(id, RELACIONES.sucesos.zona)}${cambiarApoyo(APOYO.sucesos.zona)}${cambiarFama(FAMA.sucesos.zona)}`, "bien");
  } else {
    muertos = aplicarBajas(grupo, bajas);
    sumarMarcador(id, MARCADOR_GUERRA.derrota);
    e.fuerza = Math.max(1, e.fuerza * (1 - r.perdidaGanador * 0.8));
    anotar(`💀 Derrota en ${lugar}. Quedan ${enviados - muertos} de ${enviados} soldados.${cambiarApoyo(APOYO.sucesos.derrota)}${cambiarFama(FAMA.sucesos.derrota)}`, "mal");
  }
  return { gano: r.ganaA, muertos };
}

// ---------- Ejércitos romanos en el mapa ----------
// Se arman con soldados de Roma (pestaña ⚔️ Ejército) y aparecen en el mapa como una ficha ⚔️.
// Tocás la ficha y elegís un destino: cada año avanzan EJERCITOS_ROMA.pasos zonas por el camino más corto.
// Al entrar en una zona de un pueblo en guerra, pelean: si ganan, la zona queda ocupada (rayada) hasta que termine la guerra.

// ¿Esta zona la tienen ocupada tus ejércitos? (sigue siendo del pueblo, pero en guerra la controla Roma)
// (con las zonas grandes puede haber miles de casillas ocupadas: se buscan en un Set, que es mucho más rápido)
let ocupadasCache = { lista: null, n: -1, set: new Set() };
function setOcupadas() {
  const c = ocupadasCache;
  if (c.lista !== estado.ocupadas || c.n !== estado.ocupadas.length) ocupadasCache = { lista: estado.ocupadas, n: estado.ocupadas.length, set: new Set(estado.ocupadas) };
  return ocupadasCache.set;
}
function ocupada(x, y) {
  const d = duenoDe(x, y);
  return !!d && d !== "roma" && !!estado.enemigos[d].guerra && setOcupadas().has(y * MAPA_ANCHO + x);
}
function ocuparZona(x, y) {
  const i = y * MAPA_ANCHO + x;
  if (!setOcupadas().has(i)) estado.ocupadas.push(i);
}
// Zonas que tenés ocupadas de un pueblo
const ocupadasDe = (id) => contarZonas(estado.ocupadas.filter((i) => estado.duenos[i] === id && estado.enemigos[id].guerra));

// Ganaste la guerra: las zonas ocupadas de ese pueblo pasan a ser de Roma. Devuelve cuántas eran.
function anexarOcupadas(id) {
  let n = 0;
  for (const i of estado.ocupadas) {
    if (estado.duenos[i] !== id) continue;
    estado.duenos[i] = "roma";
    revelar(i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO), 1);
    n++;
  }
  limpiarOcupadas();
  return n;
}

// Se borran las ocupaciones que ya no valen (la guerra terminó o la zona ya es de Roma).
// Los ejércitos que quedaron en tierra de un pueblo en paz vuelven a la zona tuya más cercana.
function limpiarOcupadas() {
  estado.ocupadas = estado.ocupadas.filter((i) => ocupada(i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO)));
  for (const ej of estado.ejercitosRoma) {
    if (puedePisar(ej.x, ej.y)) continue;
    const lugar = zonaMiaCercana(ej.x, ej.y);
    ej.x = lugar.x; ej.y = lugar.y;
    ej.destino = null;
  }
}

function zonaMiaCercana(x, y) {
  let mejor = { x: MAPA.roma.x, y: MAPA.roma.y }, dist = Infinity;
  estado.duenos.forEach((d, i) => {
    if (d !== "roma") return;
    const cx = i % MAPA_ANCHO, cy = Math.floor(i / MAPA_ANCHO);
    const dd = distancia(x, y, cx, cy);
    if (dd < dist) { dist = dd; mejor = { x: cx, y: cy }; }
  });
  return mejor;
}

// ¿Un ejército puede estar en esta zona sin pelear? Tu territorio, tierra de nadie, tierra de aliados y zonas ocupadas.
function puedePisar(x, y) {
  if (!esTierra(x, y) || esRutaComercial(x, y)) return false;
  const d = duenoDe(x, y);
  if (!d || d === "roma") return true;
  if (esAliado(d)) return true;   // los aliados te dejan pasar
  return ocupada(x, y);
}
// ¿Es una zona de un pueblo en guerra con vos, donde hay que pelear para entrar?
function zonaParaPelear(x, y) {
  const d = duenoDe(x, y);
  if (!d || d === "roma" || !esTierra(x, y)) return false;
  const e = estado.enemigos[d];
  return !!e.guerra && !esVasallo(d) && !esAliado(d) && !ocupada(x, y);
}

// Nombre de un ejército: Ejército I, Ejército II...
function numeroRomano(n) {
  let s = "";
  for (const [v, l] of [[50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]) while (n >= v) { s += l; n -= v; }
  return s;
}
const nombreEjercito = (ej) => `Ejército ${numeroRomano(ej.num)}`;
const ejercitoNum = (num) => estado.ejercitosRoma.find((ej) => ej.num === +num) || null;
// Tus ejércitos que están en una zona
const misEjercitosEn = (x, y) => estado.ejercitosRoma.filter((ej) => ej.x === x && ej.y === y);
// Zonas por año: con un general al frente, alguna más
const pasosPorAnio = (tropas) => EJERCITOS_ROMA.pasos + (conGeneral(tropas) ? EJERCITOS_ROMA.pasosGeneral : 0);
// Ataque de un ejército en el mapa (sin los barcos de guerra: esos solo van cuando salís por mar)
const ataqueEjercito = (tropas, x, y) => poderAtaque(tropas, x, y) - ataqueNaval(x, y);
// Roma o una ciudad tuya: ahí se arman los ejércitos y se les suman soldados
const enCiudadMia = (x, y) => lugarEn(x, y) === "roma" || !!coloniaEn(x, y);

function puedeFormarEjercito(envio) {
  if (estado.terminado) return { ok: false, motivo: "La partida terminó." };
  if (!totalEnvio(envio)) return { ok: false, motivo: "Elegí al menos un soldado." };
  for (const u in envio) {
    if ((envio[u] || 0) > listos(u)) return { ok: false, motivo: `No tenés tantos ${UNIDADES[u].nombre.toLowerCase()} listos en casa.` };
  }
  return { ok: true };
}

// Arma un ejército nuevo con soldados que están en casa. Aparece en Roma.
function formarEjercito(envio) {
  if (!puedeFormarEjercito(envio).ok) return null;
  const tropas = {};
  for (const u in UNIDADES) {
    const n = Math.max(0, Math.floor(envio[u] || 0));
    if (!n) continue;
    tropas[u] = n;
    estado.ejercito[u] -= n;
  }
  let num = 1;
  while (estado.ejercitosRoma.some((ej) => ej.num === num)) num++;
  const ej = { num, x: MAPA.roma.x, y: MAPA.roma.y, tropas, destino: null, pasos: pasosPorAnio(tropas) };
  estado.ejercitosRoma.push(ej);
  anotar(`${EJERCITOS_ROMA.icono} Formás el ${nombreEjercito(ej)} con ${totalEnvio(tropas)} soldados. Ya aparece en el 🗺️ Mapa, en ${nombreCapital()}: tocalo y elegí a dónde va.`);
  return ej;
}

function puedeReforzar(ej) {
  if (!ej) return { ok: false, motivo: "Ese ejército ya no está." };
  if (!enCiudadMia(ej.x, ej.y)) return { ok: false, motivo: "Solo se le suman soldados cuando está en Roma o en una ciudad tuya." };
  if (!soldadosListos()) return { ok: false, motivo: "No tenés soldados listos en casa." };
  return { ok: true };
}

// Suma soldados de casa a un ejército que está en una ciudad tuya
function reforzarEjercito(num, envio) {
  const ej = ejercitoNum(num);
  if (!puedeReforzar(ej).ok || !puedeFormarEjercito(envio).ok) return false;
  for (const u in UNIDADES) {
    const n = Math.max(0, Math.floor(envio[u] || 0));
    if (!n) continue;
    ej.tropas[u] = (ej.tropas[u] || 0) + n;
    estado.ejercito[u] -= n;
  }
  anotar(`${EJERCITOS_ROMA.icono} Sumás ${totalEnvio(envio)} soldados al ${nombreEjercito(ej)}.`);
  return true;
}

function puedeDisolver(ej) {
  if (!ej) return { ok: false, motivo: "Ese ejército ya no está." };
  if (!esMia(ej.x, ej.y)) return { ok: false, motivo: "Para volver a casa tiene que estar en tu territorio." };
  return { ok: true };
}

// Los soldados del ejército vuelven a casa (y vuelven a defender Roma)
function disolverEjercito(num) {
  const ej = ejercitoNum(num);
  if (!puedeDisolver(ej).ok) return false;
  estado.cansadas = estado.cansadas || {};
  for (const u in ej.tropas) {
    estado.ejercito[u] = (estado.ejercito[u] || 0) + ej.tropas[u];
    // si pelearon este año, descansan hasta el que viene
    if (ej.peleo === estado.turno) estado.cansadas[u] = (estado.cansadas[u] || 0) + ej.tropas[u];
  }
  estado.ejercitosRoma = estado.ejercitosRoma.filter((o) => o !== ej);
  anotar(`🏠 El ${nombreEjercito(ej)} vuelve a casa: sus ${totalEnvio(ej.tropas)} soldados otra vez defienden Roma.`);
  return true;
}

// Camino del ejército hasta (hx, hy): lista de zonas en orden, sin la zona donde está. null si no hay camino por tierra.
// Pasa por las zonas que puede pisar y por las de pueblos en guerra (donde pelea). Prefiere no pelear si hay otro camino parecido.
// También cruza zonas sin explorar: las va descubriendo a medida que avanza.
function caminoEjercito(ej, hx, hy) {
  const N = MAPA_ANCHO * MAPA_ALTO;
  const ini = ej.y * MAPA_ANCHO + ej.x, fin = hy * MAPA_ANCHO + hx;
  if (ini === fin) return [];
  const dist = new Int32Array(N).fill(1e9);
  const previo = new Int32Array(N).fill(-1);
  dist[ini] = 0;
  const baldes = [[ini]];   // baldes[d] = zonas a distancia d
  // (se sigue hasta que no quede ningún camino más barato que el que ya llegó)
  for (let dd = 0; dd < baldes.length && dd < dist[fin]; dd++) {
    for (const i of baldes[dd] || []) {
      if (dist[i] !== dd) continue;
      const x = i % MAPA_ANCHO, y = Math.floor(i / MAPA_ANCHO);
      for (const c of vecinas(x, y)) {
        const j = c.y * MAPA_ANCHO + c.x;
        const pelea = zonaParaPelear(c.x, c.y);
        if (!pelea && !puedePisar(c.x, c.y)) continue;
        // cada hexágono cuesta 1/ancho de paso (las zonas grandes se cruzan más rápido), contado en fracciones de PASO_ZONA
        const d = dd + (PASO_ZONA / ANCHO_ZONA[j]) * (pelea ? 3 : 1);
        if (d < dist[j]) { dist[j] = d; previo[j] = i; (baldes[d] = baldes[d] || []).push(j); }
      }
    }
  }
  if (dist[fin] === 1e9) return null;
  const lista = [];
  for (let i = fin; i !== ini; i = previo[i]) lista.push({ x: i % MAPA_ANCHO, y: Math.floor(i / MAPA_ANCHO) });
  return lista.reverse();
}

function puedeMandar(ej, x, y) {
  if (!ej) return { ok: false, motivo: "Ese ejército ya no está." };
  if (estado.terminado) return { ok: false, motivo: "La partida terminó." };
  if (!vista(x, y)) return { ok: false, motivo: "Primero explorá esta zona." };
  if (!esTierra(x, y)) return { ok: false, motivo: "Es mar: los ejércitos van por tierra." };
  if (esRutaComercial(x, y)) return { ok: false, motivo: "Por la Ruta de la Seda no pasan ejércitos." };
  if (ej.x === x && ej.y === y) return { ok: false, motivo: "Ya está acá." };
  const d = duenoDe(x, y);
  if (!puedePisar(x, y) && !zonaParaPelear(x, y)) {
    return { ok: false, motivo: esVasallo(d) ? `${mayuscula(pueblo(d))} ${verbo(d, "son", "es")} tu vasallo: no se puede invadir.`
      : `Estás en paz con ${pueblo(d)}: para entrar, primero declarales la guerra.` };
  }
  if (!caminoEjercito(ej, x, y)) return { ok: false, motivo: "No hay camino por tierra hasta acá (los ejércitos no cruzan el mar ni las tierras de pueblos en paz)." };
  return { ok: true };
}

// Le das un destino a un ejército: sale enseguida con los pasos que le quedan este año
function mandarEjercito(num, x, y) {
  const ej = ejercitoNum(num);
  if (!puedeMandar(ej, x, y).ok) return false;
  ej.destino = { x, y };
  moverEjercito(ej);
  return true;
}

function frenarEjercito(num) {
  const ej = ejercitoNum(num);
  if (ej) ej.destino = null;
}

// El ejército avanza hacia su destino lo que pueda este año
function moverEjercito(ej) {
  const nombre = nombreEjercito(ej);
  // El camino se calcula una vez y se sigue (solo cambia cuando hay una pelea, y ahí el ejército se frena)
  let camino = null, k = 0;
  while (ej.destino && ej.pasos > 0 && !estado.terminado) {
    if (ej.x === ej.destino.x && ej.y === ej.destino.y) break;
    if (!camino || k >= camino.length) { camino = caminoEjercito(ej, ej.destino.x, ej.destino.y); k = 0; }
    if (!camino || !camino.length) {
      anotar(`${EJERCITOS_ROMA.icono} El ${nombre} no encuentra camino hasta su destino y se queda donde está.`);
      ej.destino = null;
      break;
    }
    const { x, y } = camino[k++];
    // Un ejército enemigo en esa zona: pelean en el campo
    const rival = ejercitosEn(x, y).find((id) => estado.enemigos[id].guerra);
    if (rival) {
      chocarConMarcha(rival, ej.tropas, ataqueContraMarcha(rival, ej.tropas), nombreZona(x, y));
      estado.log[0].texto = `${nombre}: ${estado.log[0].texto}`;
      ej.pasos = 0;
      ej.peleo = estado.turno;
      break;
    }
    if (zonaParaPelear(x, y)) {
      const ciudad = esCapital(x, y) || ciudadEnemigaEn(x, y);
      if (ciudad && !alcanza(costoZona(x, y))) {
        anotar(`${EJERCITOS_ROMA.icono} El ${nombre} espera frente a ${nombreZona(x, y)}: para quedarte con la ciudad necesitás ${costoZona(x, y).poder} ⚖️ poder político y tenés ${Math.floor(estado.rec.poder)}.`);
        ej.pasos = 0;
        break;
      }
      const r = pelearZona(x, y, ej.tropas, ataqueEjercito(ej.tropas, x, y), EJERCITOS_ROMA.bajasDerrota);
      estado.log[0].texto = `${nombre}: ${estado.log[0].texto}`;
      ej.pasos = 0;
      ej.peleo = estado.turno;
      if (r.gano) { ej.x = x; ej.y = y; }
      break;
    }
    ej.x = x; ej.y = y;
    // en una zona grande cada hexágono es un pedacito de paso
    ej.pasos = redondearPasos(ej.pasos - 1 / anchoZona(x, y));
    revelar(x, y, radioZona(x, y) + 1);
  }
  if (ej.destino && ej.x === ej.destino.x && ej.y === ej.destino.y) {
    anotar(`${EJERCITOS_ROMA.icono} El ${nombre} llegó a destino: ${nombreZona(ej.x, ej.y)}.`, "bien");
    ej.destino = null;
  }
  // Si murieron todos, el ejército desaparece
  if (!totalEnvio(ej.tropas)) {
    estado.ejercitosRoma = estado.ejercitosRoma.filter((o) => o !== ej);
    anotar(`💀 El ${nombre} fue destruido: no quedó ningún soldado.`, "mal");
  }
  limpiarOcupadas();
  revisarFin();
}

// Cada año: los ejércitos recuperan sus pasos y siguen solos hacia su destino
function ejercitosDelAnio() {
  for (const ej of estado.ejercitosRoma) ej.pasos = pasosPorAnio(ej.tropas);
  for (const ej of [...estado.ejercitosRoma]) {
    if (estado.terminado) break;
    if (ej.destino && estado.ejercitosRoma.includes(ej)) moverEjercito(ej);
  }
}

// Nombre de una zona para los avisos ("Alba Longa", "una zona de los galos", ...)
const nombreZona = (x, y) => {
  const d = duenoDe(x, y);
  const cap = esCapital(x, y);
  if (cap) return ENEMIGOS[cap].ciudad;
  const c = ciudadEnemigaEn(x, y);
  if (c) return c.nombre;
  if (lugarEn(x, y) === "roma") return "Roma";
  const col = coloniaEn(x, y);
  if (col) return estado.colonias[col - 1].nombre;
  if (!d) return "una zona de tierra de nadie";
  if (d === "roma") return "una zona romana";
  return `una zona ${dePueblo(d)}`;
};

const textoRecursos = (rec) => Object.entries(rec).map(([r, v]) => `${v} ${RECURSOS[r].icono}`).join(", ");

// ---------- Ataques de los enemigos ----------

// A dónde marcha un pueblo: { ciudad: 0 } = Roma, { ciudad: 2 } = la 2ª ciudad fundada,
// { x, y } = una zona tuya pegada a su territorio (para recuperarla).
function elegirObjetivo(id) {
  const datos = ENEMIGOS[id];
  const A = ATAQUES_ENEMIGOS;
  // Zonas tuyas (sin ciudad) pegadas a su territorio
  const zonas = [];
  estado.duenos.forEach((d, i) => {
    if (d !== "roma") return;
    const x = i % MAPA_ANCHO, y = Math.floor(i / MAPA_ANCHO);
    if (lugarEn(x, y) === "roma" || coloniaEn(x, y)) return;
    if (vecinas(x, y).some((c) => duenoDe(c.x, c.y) === id)) zonas.push({ x, y });
  });
  if (zonas.length && Math.random() < A.probZona) return zonas[Math.floor(Math.random() * zonas.length)];
  // Ciudades: casi siempre la más cercana a su capital; a veces cualquiera
  const ciudades = [{ ciudad: 0, ...MAPA.roma }, ...estado.colonias.map((c, i) => ({ ciudad: i + 1, x: c.x, y: c.y }))];
  ciudades.sort((a, b) => distancia(a.x, a.y, datos.x, datos.y) - distancia(b.x, b.y, datos.x, datos.y));
  const elegida = Math.random() < A.probCercana ? ciudades[0] : ciudades[Math.floor(Math.random() * ciudades.length)];
  return { ciudad: elegida.ciudad };
}

// Nombre del lugar al que marchan ("Roma", "Ostia", "una zona de tu territorio")
function nombreObjetivo(marcha) {
  const o = marcha.objetivo;
  if (!o || o.ciudad === 0) return nombreCapital();
  if (o.ciudad) return lotesDe(o.ciudad) ? nombreCiudad(o.ciudad) : nombreCapital();
  return "una zona de tu territorio";
}

// Fuerza con la que defendés el lugar al que marchan
function defensaObjetivo(marcha) {
  const o = marcha.objetivo;
  if (o && o.ciudad === undefined) return poderDefensaZona(o.x, o.y);
  return poderDefensa(o && lotesDe(o.ciudad) ? o.ciudad : 0);
}

// Un ejército enemigo llega a su objetivo
function defenderse(id) {
  const o = estado.enemigos[id].marcha.objetivo;
  if (o && o.ciudad === undefined) return defenderZona(id, o.x, o.y);
  if (o && o.ciudad && lotesDe(o.ciudad)) return defenderColonia(id, o.ciudad);
  return defenderRoma(id);
}

// ---------- Marcador de cada guerra ----------
// Va de -100 (vas perdiendo feo) a +100 (vas ganando por mucho). Arranca en 0 cuando empieza la guerra.
const marcador = (id) => Math.round(estado.enemigos[id].marcador || 0);
function sumarMarcador(id, n) {
  const e = estado.enemigos[id];
  if (!e) return;
  e.marcador = Math.max(-100, Math.min(100, (e.marcador || 0) + n));
}
// Guerras que tenés ahora (sin contar vasallos ni aliados)
const guerrasActivas = () => Object.keys(estado.enemigos).filter((id) => {
  const e = estado.enemigos[id];
  return e.vivo && e.guerra && !e.vasallo && !e.alianza;
});

// ---------- Ejércitos rivales en el mapa ----------

// Casilla a la que va un ejército enemigo
function casillaObjetivo(marcha) {
  const o = marcha.objetivo;
  if (o && o.ciudad === undefined) return { x: o.x, y: o.y };
  if (o && o.ciudad && lotesDe(o.ciudad)) { const c = estado.colonias[o.ciudad - 1]; return { x: c.x, y: c.y }; }
  return { x: MAPA.roma.x, y: MAPA.roma.y };
}

// Camino por tierra desde (x, y) hasta el objetivo (lista de índices de casillas). Sin camino por tierra, van por mar: [salida, llegada].
function caminoEntre(x, y, hasta) {
  const N = MAPA_ANCHO * MAPA_ALTO;
  const ini = y * MAPA_ANCHO + x, fin = hasta.y * MAPA_ANCHO + hasta.x;
  const previo = new Int32Array(N).fill(-2);
  previo[ini] = -1;
  const cola = [ini];
  for (let k = 0; k < cola.length && previo[fin] === -2; k++) {
    const i = cola[k];
    for (const c of vecinas(i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO))) {
      const j = c.y * MAPA_ANCHO + c.x;
      if (previo[j] !== -2 || !esTierra(c.x, c.y) || esRutaComercial(c.x, c.y)) continue;
      previo[j] = i;
      cola.push(j);
    }
  }
  if (previo[fin] === -2) return [ini, fin];
  const lista = [];
  for (let i = fin; i >= 0; i = previo[i]) lista.push(i);
  return lista.reverse();
}

// Arma el camino de una marcha que todavía no lo tiene (las de partidas viejas, también)
function prepararMarcha(id) {
  const m = estado.enemigos[id].marcha;
  if (!m || m.camino) return m;
  const d = ENEMIGOS[id];
  m.camino = caminoEntre(d.x, d.y, casillaObjetivo(m));
  m.sale = Math.min(estado.turno, m.llega - 1);
  // Si el camino es largo, tardan más (avanzan EJERCITOS_RIVALES.velocidad zonas por año; las grandes se cruzan rápido)
  m.llega = Math.max(m.llega, m.sale + Math.ceil(largoViaje(m.camino) / EJERCITOS_RIVALES.velocidad - 1e-9));
  return m;
}

// Dónde está hoy el ejército que marcha (null si no marcha)
function posMarcha(id) {
  const m = prepararMarcha(id);
  if (!m) return null;
  const total = Math.max(1, m.llega - m.sale);
  const hecho = Math.min(1, Math.max(0, (estado.turno - m.sale) / total));
  // Se avanza por el camino hasta cubrir esa parte del viaje (contado en zonas, no en hexágonos)
  const meta = largoViaje(m.camino) * hecho;
  let k = 0, t = 0;
  while (k < m.camino.length - 1 && t + 1 / ANCHO_ZONA[m.camino[k + 1]] / 2 <= meta) { t += 1 / ANCHO_ZONA[m.camino[k + 1]]; k++; }
  const i = m.camino[k];
  return { x: i % MAPA_ANCHO, y: Math.floor(i / MAPA_ANCHO) };
}

// Los ejércitos enemigos que están en una casilla
function ejercitosEn(x, y) {
  const lista = [];
  for (const id in estado.enemigos) {
    const e = estado.enemigos[id];
    if (!e.vivo || !e.marcha) continue;
    const p = posMarcha(id);
    if (p.x === x && p.y === y) lista.push(id);
  }
  return lista;
}

// Fuerza del ejército que marcha si peleás en esa casilla: en su tierra, con la ayuda del terreno
function fuerzaMarchaEn(id) {
  const m = estado.enemigos[id].marcha;
  const p = posMarcha(id);
  const enCasa = duenoDe(p.x, p.y) === id ? EJERCITOS_RIVALES.bonusCasa + (MAPA.bonusTerreno[terreno(p.x, p.y)] || 0) : 0;
  return m.fuerza * (1 + enCasa);
}

// Tu ataque contra el ejército que marcha: si pelean en tu tierra, también te ayuda el terreno
function ataqueContraMarcha(id, grupo) {
  const p = posMarcha(id);
  const enCasa = esMia(p.x, p.y) ? EJERCITOS_RIVALES.bonusCasa + (MAPA.bonusTerreno[terreno(p.x, p.y)] || 0) : 0;
  return poderAtaque(grupo, p.x, p.y) * (1 + enCasa);
}

function puedeCombatirMarcha(id) {
  const e = estado.enemigos[id];
  if (estado.terminado) return { ok: false, motivo: "La partida terminó." };
  if (!e || !e.vivo || !e.marcha) return { ok: false, motivo: "Ese ejército ya no está." };
  const p = posMarcha(id);
  if (!vista(p.x, p.y)) return { ok: false, motivo: "No sabés dónde está." };
  if (!esMia(p.x, p.y) && !pegadaAMi(p.x, p.y)) return { ok: false, motivo: "Está lejos: solo podés salir a pelearlo cuando entre en tu territorio o pase pegado a él." };
  if (soldados() === 0) return { ok: false, motivo: "No tenés soldados. Entrenalos en la pestaña ⚔️ Ejército." };
  let n = 0;
  for (const u in UNIDADES) n += listos(u);
  if (!n) return { ok: false, motivo: "Tus soldados están cansados: pueden volver a pelear el año que viene." };
  return { ok: true };
}

// Batalla en el campo contra un ejército enemigo en marcha (desde Roma o con un ejército del mapa).
// grupo: tus soldados (se les restan los muertos). Anota lo que pasó y devuelve { gano, muertos }.
function chocarConMarcha(id, grupo, poder, lugar) {
  const e = estado.enemigos[id];
  const m = e.marcha;
  const R = EJERCITOS_RIVALES;
  const total = totalEnvio(grupo);
  const r = choque(poder, fuerzaMarchaEn(id));
  let muertos;
  if (r.ganaA) {
    muertos = aplicarBajas(grupo, r.perdidaGanador);
    e.fuerza = Math.max(1, e.fuerza - m.fuerza * R.destruido);
    e.marcha = null;
    sumarMarcador(id, MARCADOR_GUERRA.campo);
    // Hasta que se rearmen, tardan como después de cualquier ataque
    e.proximo = estado.turno + e.cada + Math.floor(azar(-1, 2));
    anotar(`🏆 ¡Saliste al encuentro del ejército ${dePueblo(id)} en ${lugar} y lo derrotaste! Los que quedaron vivos huyen a su casa. Perdiste ${muertos} de ${total} soldados.${cambiarApoyo(APOYO.sucesos.rechazo)}${cambiarFama(FAMA.sucesos.rechazo)}`, "bien");
  } else {
    muertos = aplicarBajas(grupo, R.bajasDerrota);
    sumarMarcador(id, MARCADOR_GUERRA.campoDerrota);
    m.fuerza = Math.max(1, Math.round(m.fuerza * (1 - R.golpeDerrota)));
    e.fuerza = Math.max(1, e.fuerza - m.fuerza * R.golpeDerrota);
    anotar(`💀 Saliste a frenar al ejército ${dePueblo(id)} en ${lugar} y perdiste. Quedan ${total - muertos} de ${total} soldados. Ellos también sufrieron: ahora tienen ~${estimar(m.fuerza)} de fuerza y siguen hacia ${nombreObjetivo(m)}.${cambiarApoyo(APOYO.sucesos.derrota)}`, "mal");
  }
  return { gano: r.ganaA, muertos };
}

// Salís a pelear contra el ejército que marcha hacia vos. envio = { lanceros: 3, ... }
function combatirMarcha(id, envio) {
  if (!puedeCombatirMarcha(id).ok) return null;
  const grupo = {};
  let total = 0;
  for (const u in UNIDADES) {
    grupo[u] = Math.max(0, Math.min(listos(u), Math.floor(envio[u] || 0)));
    total += grupo[u];
  }
  if (!total) return null;
  const p = posMarcha(id);
  const lugar = esMia(p.x, p.y) && !lugarEn(p.x, p.y) && !coloniaEn(p.x, p.y) ? "tu territorio" : nombreZona(p.x, p.y);
  for (const u in grupo) estado.ejercito[u] -= grupo[u];
  const { gano, muertos } = chocarConMarcha(id, grupo, ataqueContraMarcha(id, grupo), lugar);
  estado.cansadas = estado.cansadas || {};
  for (const u in grupo) {
    estado.ejercito[u] += grupo[u];
    estado.cansadas[u] = (estado.cansadas[u] || 0) + grupo[u];
  }
  return { gano, enviados: total, muertos };
}

// ---------- Guerras entre los otros pueblos ----------

// Para cada pueblo vivo, las zonas de cada vecino que tocan su territorio: fronteras[a][b] = [índices de casillas de b]
function fronterasPueblos() {
  const f = {};
  estado.duenos.forEach((b, i) => {
    if (!b || b === "roma" || !estado.enemigos[b] || !estado.enemigos[b].vivo || estado.enemigos[b].vasallo || ENEMIGOS[b].independiente) return;
    const x = i % MAPA_ANCHO, y = Math.floor(i / MAPA_ANCHO);
    if (lugarEn(x, y) === b || ciudadPuebloEn(x, y)) return;   // las ciudades no se pueden tomar
    for (const c of vecinas(x, y)) {
      const a = duenoDe(c.x, c.y);
      if (!a || a === "roma" || a === b || !estado.enemigos[a] || !estado.enemigos[a].vivo || estado.enemigos[a].vasallo || ENEMIGOS[a].independiente) continue;
      f[a] = f[a] || {};
      f[a][b] = f[a][b] || [];
      if (!f[a][b].includes(i)) f[a][b].push(i);
    }
  });
  return f;
}

// Cada año, algunos pueblos invaden a un vecino y le sacan zonas
function guerrasEntrePueblos() {
  const G = GUERRAS_PUEBLOS;
  const fronteras = fronterasPueblos();
  const yaPelearon = new Set();
  for (const a in fronteras) {
    const ea = estado.enemigos[a];
    if (yaPelearon.has(a) || ea.marcha || Math.random() >= G.prob) continue;
    // Elige a quién invadir: casi siempre al vecino más débil
    const vecinos = Object.keys(fronteras[a]).filter((b) => !yaPelearon.has(b));
    if (!vecinos.length) continue;
    vecinos.sort((p, q) => estado.enemigos[p].fuerza - estado.enemigos[q].fuerza);
    const b = Math.random() < 0.7 ? vecinos[0] : vecinos[Math.floor(Math.random() * vecinos.length)];
    const eb = estado.enemigos[b];
    yaPelearon.add(a); yaPelearon.add(b);

    const enCasaB = eb.fuerza - (eb.marcha ? eb.marcha.fuerza : 0);
    const r = choque(ea.fuerza * G.ejercito, Math.max(1, enCasaB) * G.defensa * (1 + G.bonusCasa));
    const ganador = r.ganaA ? a : b, perdedor = r.ganaA ? b : a;
    const eg = estado.enemigos[ganador], ep = estado.enemigos[perdedor];
    eg.fuerza = Math.max(1, eg.fuerza * (1 - G.perdidaGanador));
    ep.fuerza = Math.max(1, ep.fuerza * (1 - G.perdidaPerdedor));
    const conocidos = descubierto(a) || descubierto(b);
    const invadio = `⚔️ ${mayuscula(pueblo(a))} ${verbo(a, "invadieron", "invadió")} ${aPueblo(b)}`;
    pedirAyuda(b, a);
    if (!r.ganaA) {
      if (conocidos) anotar(`${invadio}, pero ${verbo(a, "perdieron", "perdió")} la batalla.`);
      continue;
    }
    // Ganó el que invadió: se queda con algunas zonas de la frontera
    const zonas = fronteras[a][b].sort(() => Math.random() - 0.5);
    const cuantas = Math.min(zonas.length, Math.floor(azar(G.zonas[0], G.zonas[1] + 1)));
    for (let k = 0; k < cuantas; k++) estado.duenos[zonas[k]] = a;
    ea.fuerza += cuantas * G.fuerzaPorZona;
    if (conocidos) anotar(`${invadio} y ${verbo(b, "les", "le")} ${verbo(a, "quitaron", "quitó")} ${cuantas} zona${cuantas > 1 ? "s" : ""}. Mirá el 🗺️ Mapa.`);
  }
}

// "los samnitas" / "la liga griega", y el verbo que corresponde
// Cómo se nombra a un pueblo en una frase. El artículo sale del nombre (así también anda cuando una etapa le cambia el nombre):
//   "Reino de Kush" → "el reino de Kush", "Dinastía Han" → "la dinastía Han", "Tribus germanas" → "las tribus germanas",
//   "Epiro" → "el Epiro", un reino con nombre propio ("Bernicia", "Qin") va sin artículo, y los pueblos ("Ostrogodos") → "los ostrogodos".
const PALABRAS_PUEBLO = { Reino: "el", Imperio: "el", Liga: "la", "Confederación": "la", "Dinastía": "la", "Heptarquía": "la", Tribus: "las" };
const CON_ARTICULO = { Epiro: "el", Ponto: "el", Egipto: "el" };
function partesPueblo(id) {
  const d = ENEMIGOS[id], n = d.nombre, primera = n.split(" ")[0];
  if (PALABRAS_PUEBLO[primera]) return { art: PALABRAS_PUEBLO[primera], texto: primera.toLowerCase() + n.slice(primera.length), plural: primera === "Tribus" };
  if (CON_ARTICULO[primera]) return { art: CON_ARTICULO[primera], texto: n, plural: false };
  if (d.singular) return { art: "", texto: n, plural: false };
  return { art: "los", texto: n.toLowerCase(), plural: true };
}
const pueblo = (id) => { const p = partesPueblo(id); return p.art ? `${p.art} ${p.texto}` : p.texto; };
// "a" y "de" delante del pueblo: "al reino de Kush", "del Epiro", "a Bernicia", "de los godos"
const aPueblo = (id) => { const t = pueblo(id); return t.startsWith("el ") ? `al ${t.slice(3)}` : `a ${t}`; };
const dePueblo = (id) => { const t = pueblo(id); return t.startsWith("el ") ? `del ${t.slice(3)}` : `de ${t}`; };
const verbo = (id, plural, singular) => (partesPueblo(id).plural ? plural : singular);
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Atacan una zona tuya: si ganan, se la quedan y avanzan sobre alguna zona pegada
function defenderZona(id, x, y) {
  const e = estado.enemigos[id];
  const datos = ENEMIGOS[id];
  const atacantes = e.marcha.fuerza;
  e.marcha = null;
  if (!esMia(x, y)) return;   // la zona ya no es tuya: se vuelven
  const r = choque(poderDefensaZona(x, y), atacantes);
  if (r.ganaA) {
    const muertos = aplicarBajas(estado.ejercito, r.perdidaGanador * 0.5);
    sumarMarcador(id, MARCADOR_GUERRA.rechazoZona);
    e.fuerza = Math.max(1, e.fuerza - atacantes * 0.8);
    anotar(`🛡️ ¡${mayuscula(pueblo(id))} ${verbo(id, "quisieron", "quiso")} quitarte una zona y ${verbo(id, "los", "lo")} echaste! Perdiste ${muertos} soldado(s).${cambiarApoyo(APOYO.sucesos.rechazo / 2)}${cambiarFama(FAMA.sucesos.rechazo)}`, "bien");
  } else {
    aplicarBajas(estado.ejercito, 0.2);
    sumarMarcador(id, MARCADOR_GUERRA.zonaPerdida);
    e.fuerza = Math.max(1, e.fuerza - atacantes * 0.2);
    estado.duenos[y * MAPA_ANCHO + x] = id;
    // Avanzan: se quedan también con zonas tuyas pegadas (sin ciudad)
    let extra = 0;
    for (const c of vecinas(x, y).sort(() => Math.random() - 0.5)) {
      if (extra >= ATAQUES_ENEMIGOS.zonasExtra) break;
      if (!esMia(c.x, c.y) || lugarEn(c.x, c.y) === "roma" || coloniaEn(c.x, c.y)) continue;
      estado.duenos[c.y * MAPA_ANCHO + c.x] = id;
      extra++;
    }
    anotar(`🏳️ ¡${mayuscula(pueblo(id))} te ${verbo(id, "conquistaron", "conquistó")} ${extra ? `${1 + extra} zonas` : "una zona"} de tu territorio!${cambiarApoyo(APOYO.sucesos.zonaPerdida)}${cambiarFama(FAMA.sucesos.zonaPerdida)}`, "mal");
  }
}

// Atacan una ciudad que fundaste: si ganan, la saquean
function defenderColonia(id, ciudad) {
  const e = estado.enemigos[id];
  const datos = ENEMIGOS[id];
  const nombre = nombreCiudad(ciudad);
  const atacantes = e.marcha.fuerza;
  e.marcha = null;
  const r = choque(poderDefensa(ciudad), atacantes);
  if (r.ganaA) {
    const muertos = aplicarBajas(estado.ejercito, r.perdidaGanador * 0.7);
    sumarMarcador(id, MARCADOR_GUERRA.rechazo);
    e.fuerza = Math.max(1, e.fuerza - atacantes * 0.8);
    anotar(`🛡️ ¡${nombre} rechazó ${aPueblo(id)}! Perdiste ${muertos} soldado(s).${cambiarApoyo(APOYO.sucesos.rechazo)}${cambiarFama(FAMA.sucesos.rechazo)}`, "bien");
    return;
  }
  aplicarBajas(estado.ejercito, 0.3);
  sumarMarcador(id, MARCADOR_GUERRA.saqueoCiudad);
  e.fuerza = Math.max(1, e.fuerza - atacantes * 0.3);
  for (const rec of ["comida", "madera", "piedra", "oro"]) estado.rec[rec] = Math.floor(estado.rec[rec] * 0.75);
  const perdidos = Math.min(estado.habitantes - 1, Math.ceil(estado.habitantes * 0.1));
  estado.habitantes -= perdidos;
  const lotes = lotesDe(ciudad);
  const edificios = lotes.map((l, i) => (l && !EDIFICIOS[l.tipo].fijo ? i : -1)).filter((i) => i >= 0);
  let quemado = "";
  if (edificios.length) {
    const i = edificios[Math.floor(Math.random() * edificios.length)];
    quemado = ` Incendiaron: ${EDIFICIOS[lotes[i].tipo].nombre}.`;
    lotes[i] = null;
  }
  anotar(`🔥 ¡${mayuscula(pueblo(id))} ${verbo(id, "saquearon", "saqueó")} ${nombre}! Se llevaron un cuarto de tus recursos y murieron ${perdidos} habitantes.${quemado}${cambiarApoyo(APOYO.sucesos.saqueoColonia)}${cambiarFama(FAMA.sucesos.saqueoColonia)}`, "mal");
}

// Un pueblo enemigo llega a las puertas de Roma
function defenderRoma(id) {
  const e = estado.enemigos[id];
  const datos = ENEMIGOS[id];
  const atacantes = e.marcha.fuerza;
  const r = choque(poderDefensa(), atacantes);
  e.marcha = null;

  if (r.ganaA) {
    const muertos = aplicarBajas(estado.ejercito, r.perdidaGanador * 0.7);
    sumarMarcador(id, MARCADOR_GUERRA.rechazo);
    e.fuerza = Math.max(1, e.fuerza - atacantes * 0.8);
    anotar(`🛡️ ¡Rechazaste ${aPueblo(id)}! Perdiste ${muertos} soldado(s).${cambiarApoyo(APOYO.sucesos.rechazo)}${cambiarFama(FAMA.sucesos.rechazo)}`, "bien");
  } else if (r.b >= r.a * ATAQUES_ENEMIGOS.aplastante) {
    // Los arrasaron: toman Roma y se termina la partida
    estado.terminado = true;
    estado.resultado = "conquista";
    estado.conquistadoPor = id;
    anotar(`💀 ¡${mayuscula(pueblo(id))} ${verbo(id, "arrasaron", "arrasó")} con tus defensas y ${verbo(id, "tomaron", "tomó")} ${nombreCapital()}! Tu reinado terminó.`, "mal");
  } else {
    aplicarBajas(estado.ejercito, 0.5);
    sumarMarcador(id, MARCADOR_GUERRA.saqueoRoma);
    e.fuerza = Math.max(1, e.fuerza - atacantes * 0.3);
    estado.saqueos++;
    for (const rec of ["comida", "madera", "piedra", "oro"]) estado.rec[rec] = Math.floor(estado.rec[rec] / 2);
    const perdidos = Math.ceil(estado.habitantes * 0.25);
    estado.habitantes -= perdidos;
    const edificios = estado.lotes.map((l, i) => (l && !EDIFICIOS[l.tipo].fijo ? i : -1)).filter((i) => i >= 0);
    let quemado = "";
    if (edificios.length) {
      const i = edificios[Math.floor(Math.random() * edificios.length)];
      quemado = ` Incendiaron: ${EDIFICIOS[estado.lotes[i].tipo].nombre}.`;
      estado.lotes[i] = null;
    }
    anotar(`🔥 ¡${mayuscula(pueblo(id))} ${verbo(id, "saquearon", "saqueó")} ${nombreCapital()}! Te robaron la mitad de todo y murieron ${perdidos} habitantes.${quemado} El pueblo pierde la confianza en vos${cambiarApoyo(APOYO.sucesos.saqueo)}.${cambiarFama(FAMA.sucesos.saqueo)}`, "mal");
  }
}


// ---------- Inmigración ----------

const lugarLibre = () => capacidad() - estado.habitantes - soldados();

function puedeInmigracion() {
  if (estado.inmigroEsteTurno) return { ok: false, motivo: "Ya lo hiciste este año." };
  if (lugarLibre() <= 0) return { ok: false, motivo: "No hay lugar: construí casas." };
  if (!alcanza(INMIGRACION.costo)) return { ok: false, motivo: "No te alcanza el oro." };
  return { ok: true };
}

function incitarInmigracion() {
  if (!puedeInmigracion().ok) return false;
  pagar(INMIGRACION.costo);
  const llegan = Math.min(INMIGRACION.habitantes, lugarLibre());
  estado.habitantes += llegan;
  estado.inmigroEsteTurno = true;
  anotar(`📣 Tus pregoneros prometen tierras y trabajo: llegan ${llegan} habitante(s) nuevos a Roma.`, "bien");
  return true;
}

// ---------- Fin de año ----------

function terminarTurno() {
  if (estado.terminado) return;
  const b = balance();

  // 1) Producción
  for (const r in b) estado.rec[r] += b[r];
  pagarMercenarios();
  avanzarMeta();

  // 2) Hambre
  if (estado.rec.comida < 0) {
    estado.rec.comida = 0;
    const enojo = cambiarApoyo(APOYO.sucesos.hambre);
    if (soldados() > 0) {
      const tipos = Object.keys(estado.ejercito).filter((u) => estado.ejercito[u] > 0 && !(UNIDADES[u] && UNIDADES[u].regalo));
      if (tipos.length) { estado.ejercito[tipos[0]]--; anotar(`🍂 ¡No hay comida! Un soldado deserta.${enojo}`, "mal"); }
      else anotar(`🍂 ¡No hay comida! El ejército pasa hambre.${enojo}`, "mal");
    } else if (estado.habitantes > 1) {
      estado.habitantes--;
      anotar(`🍂 ¡No hay comida! Un habitante se va de Roma.${enojo}`, "mal");
    } else {
      anotar(`🍂 ¡No hay comida! El pueblo pasa hambre.${enojo}`, "mal");
    }
  } else if (b.comida >= 0) {
    // 3) Crecimiento: si hay comida y lugar, llega gente
    const lugar = capacidad() - estado.habitantes - soldados();
    const llegan = Math.min(lugar, 1 + Math.floor(cuenta("casa") / 2) + efecto("crecimiento") + Math.floor(fama() / FAMA.habitantesCada));
    if (llegan > 0) estado.habitantes += llegan;
  }

  // 4) Obras (las que le gustan al pueblo suben el apoyo al terminarse)
  for (const l of todosLotes()) {
    if (l && l.falta > 0) {
      l.falta--;
      if (l.falta === 0) anotar(`✅ Terminó la obra: ${EDIFICIOS[l.tipo].nombre}.${cambiarApoyo(APOYO.edificios[l.tipo])}${cambiarFama(FAMA.edificios[l.tipo])}`, "bien");
    } else if (l && l.mejora > 0) {
      l.mejora--;
      if (l.mejora === 0) {
        l.nivel = nivelDe(l) + 1;
        delete l.mejora;
        anotar(`⬆️ Terminó la mejora: ${EDIFICIOS[l.tipo].nombre} ya es nivel ${l.nivel}.`, "bien");
      }
    }
  }

  // 4b) Con el tiempo el apoyo vuelve de a poco a su nivel normal
  const base = apoyoBase();
  if (apoyo() < base) estado.apoyo = Math.min(base, apoyo() + APOYO.vuelve);
  else if (apoyo() > base) estado.apoyo = Math.max(base, apoyo() - APOYO.vuelve);

  // 5) Enemigos: crecen, marchan y atacan
  estado.turno++;
  volverExploradores();
  volverInvestigadores();
  volverComerciantes();
  buscarMapas();
  for (const id in estado.enemigos) {
    const e = estado.enemigos[id];
    if (!e.vivo) continue;
    const datos = ENEMIGOS[id];
    e.fuerza += datos.crece;
    if (e.vasallo || e.alianza) continue;   // los vasallos y los aliados no atacan a Roma
    if (e.marcha && estado.turno >= e.marcha.llega) {
      defenderse(id);
      if (estado.terminado) break;
      e.cada = Math.max(5, e.cada - 1);
      e.proximo = estado.turno + e.cada + Math.floor(azar(-1, 2));
    } else if (!e.marcha && e.proximo && estado.turno >= e.proximo - 2 && !enTregua(id)) {
      if (!e.guerra) { e.marcador = 0; e.ofensiva = false; e.propuesta = null; }
      if (!e.guerra) anotar(`⚔️ ¡${mayuscula(pueblo(id))} le ${verbo(id, "declaran", "declara")} la guerra a Roma!${cambiarRelacion(id, RELACIONES.sucesos.teDeclaran)}`, "mal");
      e.guerra = true;
      e.marcha = { fuerza: Math.round(e.fuerza * 0.6), llega: e.proximo, objetivo: elegirObjetivo(id) };
      prepararMarcha(id);
      anotar(`⚠️ ¡${mayuscula(pueblo(id))} ${verbo(id, "marchan", "marcha")} hacia ${nombreObjetivo(e.marcha)}! Llegan en ${e.marcha.llega - estado.turno} años con unos ${estimar(e.marcha.fuerza)} de fuerza. Su ejército ya aparece en el 🗺️ Mapa: cuando entre en tu territorio o pase pegado a él, podés salir a pelearlo antes de que llegue.`, "mal");
      if (!vista(datos.x, datos.y)) {
        revelar(datos.x, datos.y, 1);
        anotar(`👀 Tus vigías siguen las huellas y descubren de dónde vienen: ${datos.ciudad}. Ya aparece en el mapa.`);
      }
    }
  }
  if (!estado.terminado) { guerrasEntrePueblos(); relacionesDelAnio(); negociacionesDelAnio(); }
  estado.cansadas = {};
  estado.marchas = 0;
  estado.barcosUsados = 0;
  estado.flotaUsada = 0;
  estado.inmigroEsteTurno = false;
  if (revisarFin()) return;

  anotar(`— Año ${estado.turno} de tu reinado —`, "turno");
  llegaGranGeneral();
  if (apoyo() <= APOYO.aviso)
    anotar(`😡 ¡El pueblo está furioso! Si el apoyo baja a ${APOYO.derrocado}, se rebelan y te echan del trono.`, "mal");

  // 6) Evento al azar
  if (estado.turno > 2 && Math.random() < 0.25) {
    const ev = EVENTOS_CIUDAD[Math.floor(Math.random() * EVENTOS_CIUDAD.length)];
    if (ev.efecto) for (const r in ev.efecto) estado.rec[r] = Math.max(0, estado.rec[r] + ev.efecto[r]);
    if (ev.habitantes) {
      const lugar = capacidad() - estado.habitantes - soldados();
      estado.habitantes = Math.max(1, estado.habitantes + Math.min(ev.habitantes, lugar));
    }
    const bueno = ev.habitantes ? ev.habitantes > 0 : Object.values(ev.efecto)[0] > 0;
    anotar("📜 " + ev.texto, bueno ? "bien" : "mal");
  }

  // 7) Los ejércitos del mapa siguen solos hacia su destino
  limpiarOcupadas();
  ejercitosDelAnio();
}

// ---------- Fin de partida ----------

function revisarFin() {
  if (estado.terminado) return true;
  if (estado.resultado === "conquista") { estado.terminado = true; return true; }
  if (estado.rebelion || apoyo() <= APOYO.derrocado) {
    estado.terminado = true;
    estado.resultado = "descontento";
    anotar(`🔥 ¡Revuelta en Roma! El pueblo, harto de tu gobierno, asalta el palacio y te echa del trono.`, "mal");
    return true;
  }
  // Se gana al conquistar a todos los pueblos del Mediterráneo (los lejanos y las ciudades independientes no hacen falta).
  // Si ya ganaste y elegiste seguir jugando (estado.gano = año de la victoria), no se vuelve a avisar.
  // En el Modo historia se gana al cumplir el objetivo de la etapa (conquistar esos pueblos o hacerlos vasallos).
  const h = etapa();
  const gano = h ? h.objetivo.pueblos.every((id) => !estado.enemigos[id].vivo || estado.enemigos[id].vasallo)
                 : Object.keys(ENEMIGOS).every((id) => ENEMIGOS[id].lejano || ENEMIGOS[id].independiente || !estado.enemigos[id].vivo);
  if (!estado.gano && gano) {
    estado.terminado = true;
    estado.resultado = "victoria";
    return true;
  }
  return false;
}
