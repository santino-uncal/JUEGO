// Rey de Roma – pantalla (dibuja todo y responde a los clics).
// Las reglas están en js/ciudad-reglas.js.

const CLAVE_GUARDADO = "imperium_ciudad";
let loteElegido = null;
let moviendo = null;            // terreno cuyo edificio se está mudando con el botón "Mover"
let ciudadVista = 0;           // ciudad que se está mirando: 0 = Roma, 1... = las fundadas
let pestania = "construir";
let vistaActual = "ciudad";     // "ciudad" o "mapa"
let casillaElegida = null;      // { x, y } en el mapa
let guerraEnMapa = null;        // pueblo cuya guerra se está mirando en el mapa (zonas en juego marcadas)
let ejercitoElegido = null;     // número del ejército romano elegido en el mapa
let eligiendoDestino = false;   // true = el próximo toque en el mapa es el destino del ejército elegido
let varias = null;              // modo "elegir varias zonas" (explorar u ocupar): Set de índices de casillas (null = apagado)
let variasTipo = "explorar";   // "explorar" u "ocupar"
let variasMar = new Set();     // (ocupar) las marcadas a las que se llega en barco
let variasMover = false;       // en el modo "elegir varias": true = arrastrar mueve el mapa en vez de marcar
let tecElegida = null;          // tecnología tocada en el árbol

const $ = (id) => document.getElementById(id);

// El mapa tiene cientos de miles de casillas: para que la partida entre en el navegador, las listas
// de casillas se guardan "comprimidas" (cada valor con cuántas veces se repite seguido).
// Ejemplo: [null, null, null, "roma", "roma"] → { rle: [null, 3, "roma", 2] }
function comprimir(lista) {
  const rle = [];
  for (let i = 0; i < lista.length; i++) {
    if (rle.length && rle[rle.length - 2] === lista[i]) rle[rle.length - 1]++;
    else rle.push(lista[i], 1);
  }
  return { rle };
}
function descomprimir(c) {
  if (!c || !c.rle) return c;
  const lista = [];
  for (let i = 0; i < c.rle.length; i += 2) for (let k = 0; k < c.rle[i + 1]; k++) lista.push(c.rle[i]);
  return lista;
}

// Partida → texto para guardar, y al revés
const empaquetar = (p) => JSON.stringify({ ...p, duenos: comprimir(p.duenos), visto: comprimir(p.visto) });

function guardar() { localStorage.setItem(CLAVE_GUARDADO, empaquetar(estado)); }

function cargar() { return desempaquetar(localStorage.getItem(CLAVE_GUARDADO)); }

function desempaquetar(texto) {
  try {
    const d = JSON.parse(texto);
    if (d) { d.duenos = descomprimir(d.duenos); d.visto = descomprimir(d.visto); }
    if (d && d.lotes && d.lotes.length >= INICIO.lotes) {
      for (const id in d.techs) if (!TECNOLOGIAS[id]) delete d.techs[id];
      if (d.meta && !TECNOLOGIAS[d.meta]) d.meta = null;
      if (d.apoyo === undefined) d.apoyo = APOYO.inicio;
      if (d.rec.poder === undefined) d.rec.poder = INICIO.recursos.poder;
      d.colonias = d.colonias || [];
      for (const u in UNIDADES) d.ejercito[u] = d.ejercito[u] || 0;   // tropas nuevas (p. ej. el General)
      // Ya no se pierde por saqueos: las partidas que habían terminado así siguen
      if (d.resultado === "derrota") { d.terminado = false; d.resultado = null; }
      prepararMapa(d);
      return d;
    }
  } catch (e) { /* partida rota: se empieza de cero */ }
  return null;
}

// "15 madera 10 💰" (con sus íconos)
function textoCosto(costo) {
  return Object.entries(costo).map(([r, v]) => {
    const falta = (estado.rec[r] || 0) < v;
    return `<span class="${falta ? "falta" : ""}">${v} ${RECURSOS[r].icono}</span>`;
  }).join(" ");
}

// l (opcional): el edificio construido, para mostrar lo que da según su nivel
function textoProduce(ed, l) {
  const partes = [];
  const redondo = (n) => Math.round(n * 10) / 10;
  if (ed.produce) for (const r in ed.produce) partes.push(`+${redondo(ed.produce[r] * factorNivel(l, "produce"))} ${RECURSOS[r].icono}`);
  if (ed.capacidad) partes.push(`+${Math.round(ed.capacidad * factorNivel(l, "capacidad"))} 🏠 lugar`);
  const tipo = Object.keys(EDIFICIOS).find((k) => EDIFICIOS[k] === ed);
  if (APOYO.edificios[tipo]) partes.push(`+${APOYO.edificios[tipo]} 😊 apoyo`);
  return partes.join(" · ");
}

// Lo que un edificio produce de más por los bosques o montañas cerca de un lugar del mapa
function textoExtraLugar(x, y, tipo) {
  const a = ALREDEDORES.edificios[tipo];
  if (!a) return "";
  const extra = extraEnLugar(x, y, tipo, a.recurso);
  const letras = Object.keys(a.terrenos);
  const tiene = letras.filter((t) => contarAlrededor(x, y, t) > 0).map((t) => `${contarAlrededor(x, y, t)} ${simboloTerreno(t)}`);
  return extra > 0
    ? `+${extra} ${RECURSOS[a.recurso].icono} más por tener ${tiene.join(" y ")} cerca`
    : `sin ${letras.map((t) => `${simboloTerreno(t)} ${MAPA.terrenos[t].nombre.toLowerCase()}`).join(" ni ")} cerca: no rinde de más`;
}
const textoExtra = (tipo, ciudad) => { const p = posCiudad(ciudad); return p ? textoExtraLugar(p.x, p.y, tipo) : ""; };
const simboloTerreno = (t) => MAPA.terrenos[t].simbolo || MAPA.terrenos[t].icono;

// Bosques, colinas y montañas alrededor de un lugar, p. ej. "🌲 5 · ⛰️ 0 · 🏔️ 1"
function textoEntorno(x, y) {
  const letras = [...new Set(Object.values(ALREDEDORES.edificios).flatMap((a) => Object.keys(a.terrenos)))];
  return letras.map((t) => `${simboloTerreno(t)} ${contarAlrededor(x, y, t)}`).join(" · ");
}

const signo = (n) => (n > 0 ? "+" + n : "" + n);

// ---------- Dibujo ----------

function dibujarRecursos() {
  const b = balance();
  let html = `<span>📅 <b>${textoAnio()}</b></span>`;
  for (const r in RECURSOS) {
    const clase = b[r] < 0 ? "neg" : "";
    html += `<span title="${RECURSOS[r].nombre}">${RECURSOS[r].icono} <b>${Math.floor(estado.rec[r])}</b> <small class="${clase}">${signo(b[r])}</small></span>`;
  }
  const cap = capacidad();
  html += `<span title="Habitantes / lugar para vivir. Libres: los que no trabajan en ningún edificio.">👥 <b>${estado.habitantes + soldados()}</b>/${cap} <small>(${libres()} libres)</small></span>`;
  html += `<span title="Tu ejército: ${soldados()} soldados. Fuerza de ataque si salen todos: ${Math.round(poderAtaque(estado.ejercito))}">⚔️ <b>${soldados()}</b> <small>ataque ${Math.round(poderAtaque(estado.ejercito))}</small></span>`;
  html += `<span title="Defensa de Roma">🛡️ <b>${Math.round(poderDefensa())}</b></span>`;
  const ap = apoyo();
  const cara = ap >= 75 ? "😄" : ap >= 50 ? "🙂" : ap >= 25 ? "😟" : "😠";
  const prod = Math.round((productividad() - 1) * 100);
  const base = apoyoBase();
  const tendencia = base > ap ? " ↑" : base < ap ? " ↓" : "";
  html += `<span title="Apoyo popular (0 a 100). Cambia cuánto rinden los edificios y los impuestos: ahora ${prod >= 0 ? "+" : ""}${prod}%. Con el tiempo vuelve a ${base}. Lo suben la muralla, templos y grandes obras, la 🌟 fama, rechazar ataques y conquistar; lo bajan saqueos, derrotas y hambre. ¡Si llega a ${APOYO.derrocado}, el pueblo se rebela y perdés!">${cara} <b>${ap}</b>${tendencia} <small class="${prod < 0 ? "neg" : ""}">${prod >= 0 ? "+" : ""}${prod}%</small></span>`;
  const fa = fama();
  const extraGente = Math.floor(fa / FAMA.habitantesCada), extraOro = Math.floor(fa / FAMA.oroCada);
  html += `<span title="Fama de Roma (0 a 100): qué tan conocida es en el mundo. La suben las conquistas, rechazar ataques, las grandes obras (¡el Coliseo!) y los nuevos períodos; la bajan los saqueos y las derrotas. Ahora atrae +${extraGente} habitante(s) y +${extraOro} de oro por año, suma +${Math.floor(fa / FAMA.apoyoCada)} al apoyo del pueblo y hace que declarar la guerra, quedarte con zonas, anexar y hacer alianzas cueste ${Math.round(descuentoFama() * 100)}% menos de ⚖️ poder político.">🌟 <b>${fa}</b></span>`;
  $("recursos").innerHTML = html;
}

// Grupo de una ciudad: "roma", "fundadas" o "conquistadas"
const grupoCiudad = (i) => (i === 0 ? "roma" : esConquistada(i) ? "conquistadas" : "fundadas");
const ciudadesDelGrupo = (g) => estado.colonias.map((_, k) => k + 1).filter((i) => grupoCiudad(i) === g);
const ultimaVista = { fundadas: null, conquistadas: null };   // a qué ciudad volver al tocar cada grupo

function botonesCiudades() {
  if (!estado.colonias.length) return "";
  const g = grupoCiudad(ciudadVista);
  if (g !== "roma") ultimaVista[g] = ciudadVista;
  const fund = ciudadesDelGrupo("fundadas"), conq = ciudadesDelGrupo("conquistadas");
  const grupo = (id, icono, texto, lista) => `<button data-accion="ver-grupo" data-grupo="${id}" class="${g === id ? "activa" : ""}" ${lista && !lista.length ? "disabled" : ""}>
    ${icono} ${texto}${lista ? ` <small>(${lista.length})</small>` : ""}</button>`;
  let html = `<div class="grupos-ciudades">
    ${grupo("roma", ICONOS_CIUDAD.roma, nombreCapital())}
    ${grupo("fundadas", ICONOS_CIUDAD.fundada, "Ciudades fundadas", fund)}
    ${grupo("conquistadas", ICONOS_CIUDAD.conquistada, "Ciudades conquistadas", conq)}
  </div>`;
  if (g !== "roma") {
    html += `<div class="lista-ciudades">${(g === "fundadas" ? fund : conq).map((i) =>
      `<button data-accion="ver-ciudad" data-ciudad="${i}" class="${i === ciudadVista ? "activa" : ""}">${iconoCiudad(i)} ${nombreCiudad(i)}</button>`).join("")}</div>`;
  }
  return html;
}

function dibujarCiudad() {
  // Botones para pasar de una ciudad a otra: arriba Roma / Fundadas / Conquistadas, abajo las ciudades de ese grupo
  if (!lotesDe(ciudadVista)) ciudadVista = 0;
  $("ciudades").innerHTML = botonesCiudades();

  // Nivel de la ciudad y botón para agrandarla
  const nivel = nivelCiudad(ciudadVista);
  const maximo = nivelMaximo(ciudadVista);
  const pn = puedeSubirNivel(ciudadVista);
  $("nivel-ciudad").innerHTML = `<span>${iconoCiudad(ciudadVista)} <b>${nombreCiudad(ciudadVista)}</b>${ciudadVista > 0
      ? ` <button data-accion="renombrar" class="claro mini" title="Cambiarle el nombre">✏️</button>` : ""} · nivel <b>${nivel}</b> de ${maximo}
      · ${lotesDe(ciudadVista).length} terrenos
      · <span title="Bosques, colinas y montañas cerca de la ciudad: hacen rendir más a las granjas, los aserraderos y las canteras">cerca: ${textoEntorno(posCiudad(ciudadVista).x, posCiudad(ciudadVista).y)}</span></span>` +
    (nivel >= maximo ? `<small>Llegó a su tamaño máximo.</small>` :
      `<button data-accion="subir-nivel" ${pn.ok && !estado.terminado ? "" : "disabled"}>⬆️ Agrandar a nivel ${nivel + 1}
        <small>(+${NIVELES.terrenos} terrenos · ${textoCosto(costoNivel(ciudadVista))} · 👥 ${genteParaNivel(nivel + 1)})</small></button>` +
      (pn.ok ? "" : `<small class="motivo">${pn.motivo}</small>`));

  const c = $("ciudad");
  c.innerHTML = "";
  lotesDe(ciudadVista).forEach((l, i) => {
    const div = document.createElement("div");
    div.className = "lote";
    if (i === loteElegido) div.classList.add("elegido");
    if (!l) {
      div.classList.add("vacio");
      div.innerHTML = `<span class="icono">＋</span><span class="nombre">Terreno</span>`;
    } else {
      const ed = EDIFICIOS[l.tipo];
      if (l.falta > 0) {
        div.classList.add("obra");
        div.innerHTML = `<span class="icono">🚧</span><span class="nombre">${ed.nombre}</span><span class="falta-turnos">${l.falta} año${l.falta > 1 ? "s" : ""}</span>`;
      } else {
        if (ed.fijo) div.classList.add("regia");
        div.innerHTML = `<span class="icono">${ed.icono}</span><span class="nombre">${ed.nombre}</span>`
          + (l.mejora > 0 ? `<span class="falta-turnos">⬆️ ${l.mejora} año${l.mejora > 1 ? "s" : ""}</span>` : "")
          + (nivelDe(l) > 1 ? `<span class="nivel" title="Nivel ${nivelDe(l)}">Nv ${nivelDe(l)}</span>` : "");
      }
    }
    if (moviendo === i) div.classList.add("moviendo");
    div.addEventListener("click", () => tocarLote(i));
    // Arrastrar un edificio a otro terreno (con el mouse)
    if (l && !estado.terminado) {
      div.draggable = true;
      div.addEventListener("dragstart", (ev) => { ev.dataTransfer.setData("text/plain", String(i)); div.classList.add("moviendo"); });
      div.addEventListener("dragend", () => div.classList.remove("moviendo"));
    }
    div.addEventListener("dragover", (ev) => { ev.preventDefault(); div.classList.add("destino"); });
    div.addEventListener("dragleave", () => div.classList.remove("destino"));
    div.addEventListener("drop", (ev) => {
      ev.preventDefault();
      const de = +ev.dataTransfer.getData("text/plain");
      if (moverLote(ciudadVista, de, i)) { loteElegido = i; moviendo = null; trasAccion(); }
      else div.classList.remove("destino");
    });
    c.appendChild(div);
  });

  // Avisos de ejércitos en camino
  const avisos = [];
  for (const id in estado.enemigos) {
    const e = estado.enemigos[id];
    if (e.vivo && e.marcha) {
      const n = e.marcha.llega - estado.turno;
      avisos.push(`⚠️ <b>${ENEMIGOS[id].nombre}</b> marchan hacia <b>${nombreObjetivo(e.marcha)}</b> con ~${estimar(e.marcha.fuerza)} de fuerza. Llegan ${n <= 1 ? "<b>el próximo año</b>" : `en ${n} años`}. Tu defensa ahí: ${Math.round(defensaObjetivo(e.marcha))}.
        ${puedeCombatirMarcha(id).ok ? "<b>¡Está a tu alcance: podés salir a pelearlo!</b>" : ""} <button data-accion="ver-ejercito" data-enemigo="${id}" class="claro">🗺️ Ver en el mapa</button>`);
    }
  }
  for (const id of guerrasActivas()) {
    const o = estado.enemigos[id].propuesta;
    if (o) avisos.push(`📜 <b>${ENEMIGOS[id].nombre}</b> te ${verbo(id, "ofrecen", "ofrece")} ${textoRecursos(o.recursos)} a cambio de la paz blanca. <button data-accion="ver-guerra" data-enemigo="${id}" class="claro">🕊️ Ver la oferta</button>`);
  }
  if (eficiencia() < 1) avisos.push(`👷 Faltan habitantes: tus edificios trabajan al ${Math.round(eficiencia() * 100)}%. Construí casas o demolé algo.`);
  if (balance().comida < 0) avisos.push(`🍂 Estás gastando más comida de la que producís. ¡Construí granjas!`);
  $("alertas").innerHTML = avisos.map((a) => `<div class="alerta">${a}</div>`).join("");
}

function dibujarPanel() {
  document.querySelectorAll(".pestanias button").forEach((b) => b.classList.toggle("activa", b.dataset.pestania === pestania));
  const fn = { construir: panelConstruir, acciones: panelAcciones, ejercito: panelEjercito, vecinos: panelVecinos }[pestania];
  const buscando = document.activeElement && document.activeElement.id === "buscador";
  $("contenido").innerHTML = fn();
  aplicarFiltro();
  // Si estabas escribiendo en el buscador, seguís escribiendo después de redibujar
  const b = $("buscador");
  if (b && buscando) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
}

// Filtro (todos / disponibles) y texto del buscador de las pestañas Construir, Acciones, Ejército y Vecinos
const filtros = { construir: { ver: "todos", texto: "" }, acciones: { ver: "todos", texto: "" }, ejercito: { ver: "todos", texto: "" }, vecinos: { ver: "todos", texto: "" } };

// Saca tildes y mayúsculas para que "construccion" encuentre "Construcción"
const normalizar = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const escaparAtributo = (t) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Barra con los botones TODOS / DISPONIBLES y el buscador
function barraFiltro(placeholder) {
  const f = filtros[pestania];
  const boton = (valor, texto) =>
    `<button data-accion="filtro" data-valor="${valor}" class="${f.ver === valor ? "activa" : ""}">${texto}</button>`;
  return `<div class="filtros">
      <div class="filtro-botones">${boton("todos", "Todos")}${boton("disponibles", "Disponibles")}</div>
      <input id="buscador" type="search" placeholder="🔍 ${placeholder}" value="${escaparAtributo(f.texto)}" autocomplete="off">
    </div>`;
}

// Muestra u oculta los ítems de la lista según el filtro y lo escrito (sin redibujar todo)
function aplicarFiltro() {
  const f = filtros[pestania];
  const lista = document.querySelector("#contenido .lista[data-filtrable]");
  if (!f || !lista) return;
  const palabras = normalizar(f.texto).split(/\s+/).filter(Boolean);
  let visibles = 0;
  lista.querySelectorAll(".item").forEach((it) => {
    const ok = (f.ver === "todos" || it.dataset.ok === "1") && palabras.every((p) => it.dataset.busca.includes(p));
    it.classList.toggle("oculto", !ok);
    if (ok) visibles++;
  });
  lista.querySelector(".sin-resultados").classList.toggle("oculto", visibles > 0);
}

// Lo que se escribe en el buscador filtra al instante
document.addEventListener("input", (ev) => {
  if (ev.target.id !== "buscador" || !filtros[pestania]) return;
  filtros[pestania].texto = ev.target.value;
  aplicarFiltro();
});

function panelConstruir() {
  if (loteElegido === null) return `<p class="ayuda">Tocá un terreno de la ciudad para construir o ver un edificio.</p>`;
  const l = lotesDe(ciudadVista)[loteElegido];
  if (l) {
    const ed = EDIFICIOS[l.tipo];
    const mejorable = MEJORAS.edificios.includes(l.tipo);
    let html = `<h3>${ed.icono} ${ed.nombre}${mejorable ? ` <small>· nivel ${nivelDe(l)} de ${MEJORAS.maximo}</small>` : ""}</h3><p>${ed.desc}</p>`;
    const prod = textoProduce(ed, l);
    const trab = trabajadoresDe(l.tipo) + trabajadoresNivel(l.tipo, nivelDe(l));
    if (prod) html += `<p>Da: <b>${prod}</b>${ed.trabajadores ? ` (con ${trab} trabajador${trab > 1 ? "es" : ""})` : ""}</p>`;
    if (mejorable && l.falta === 0 && moviendo === null) {
      if (l.mejora > 0) html += `<p class="ayuda">⬆️ Se está mejorando a nivel ${nivelDe(l) + 1}: faltan ${l.mejora} año${l.mejora > 1 ? "s" : ""}. Mientras tanto sigue andando como antes.</p>`;
      else if (nivelDe(l) < MEJORAS.maximo) {
        const sig = { tipo: l.tipo, nivel: nivelDe(l) + 1 };
        const p = puedeMejorar(ciudadVista, loteElegido);
        const masTrab = trabajadoresNivel(l.tipo, sig.nivel) - trabajadoresNivel(l.tipo, nivelDe(l));
        html += `<div class="caja-mejora"><b>⬆️ Nivel ${sig.nivel}:</b> da ${textoProduce(ed, sig)}${masTrab ? ` · 👷 +${masTrab} trabajador` : ""}
          <br><small>Cuesta ${textoCosto(costoMejora(l))} · tarda ${ed.turnos || 1} año${(ed.turnos || 1) > 1 ? "s" : ""}</small>
          <br><button data-accion="mejorar" ${p.ok && !estado.terminado ? "" : "disabled"} title="${escaparAtributo(p.ok ? "Sube de nivel: produce más en el mismo terreno." : p.motivo)}">⬆️ Mejorar a nivel ${sig.nivel}</button>
          ${p.ok ? "" : `<small class="motivo">${p.motivo}</small>`}</div>`;
      } else html += `<p class="ayuda">🏅 Está en el nivel máximo.</p>`;
    }
    if (ALREDEDORES.edificios[l.tipo]) html += `<p class="ayuda">${textoExtra(l.tipo, ciudadVista)}.</p>`;
    if (l.falta > 0) html += `<p class="ayuda">En obra: faltan ${l.falta} año(s).</p>`;
    if (moviendo !== null) {
      html += `<p class="ayuda">↔️ Tocá el terreno al que lo querés llevar. Si ahí hay otro edificio, cambian de lugar.</p>
        <button data-accion="mover-cancelar" class="claro">Cancelar</button>`;
      return html;
    }
    html += `<div class="fila"><button data-accion="mover" title="También podés arrastrarlo con el mouse">↔️ Mover</button>`;
    if (!ed.fijo) html += ` <button data-accion="demoler">🔨 Demoler</button>`;
    return html + `</div>`;
  }
  let html = `<h3>¿Qué construís acá?</h3>${barraFiltro("Buscar edificio…")}<div class="lista" data-filtrable>
    <p class="ayuda sin-resultados oculto">No hay nada que coincida.</p>`;
  for (const tipo in EDIFICIOS) {
    const ed = EDIFICIOS[tipo];
    if (ed.fijo) continue;
    const p = puedeConstruir(tipo, ciudadVista);
    const bloqueado = ed.requiere && !tiene(ed.requiere);
    html += `
      <div class="item ${bloqueado ? "bloqueado" : ""}" data-ok="${p.ok ? 1 : 0}" data-busca="${escaparAtributo(normalizar(ed.nombre + " " + ed.desc))}">
        <div class="item-icono">${bloqueado ? "🔒" : ed.icono}</div>
        <div class="item-texto">
          <b>${ed.nombre}</b> <small>· ${ed.turnos} año${ed.turnos > 1 ? "s" : ""}${ed.trabajadores ? ` · 👷 ${trabajadoresDe(tipo)}` : ""}</small><br>
          <small>${ed.desc}${textoProduce(ed) ? " <b>" + textoProduce(ed) + "</b>" : ""}${ALREDEDORES.edificios[tipo] ? ` <i>(${textoExtra(tipo, ciudadVista)})</i>` : ""}</small><br>
          <small>Cuesta: ${textoCosto(ed.costo)}</small>
          ${p.ok ? "" : `<br><small class="motivo">${p.motivo}</small>`}
        </div>
        <button data-accion="construir" data-tipo="${tipo}" ${p.ok ? "" : "disabled"}>Construir</button>
      </div>`;
  }
  return html + "</div>";
}

function panelAcciones() {
  const ap = apoyo();
  let html = `<p>😊 Apoyo popular: <b>${ap}</b> de 100 · todo rinde <b>${Math.round(productividad() * 100)}%</b></p>
    <p class="ayuda">Ganarte al pueblo cuesta recursos; exprimirlo te da recursos pero baja el apoyo. Cada acción tarda unos años en poder repetirse.</p>
    ${barraFiltro("Buscar acción…")}
    <div class="lista" data-filtrable>
    <p class="ayuda sin-resultados oculto">No hay nada que coincida.</p>`;
  for (const id in ACCIONES) {
    const a = ACCIONES[id];
    const p = puedeAccion(id);
    const bloqueado = a.requiere && cuenta(a.requiere) === 0;
    const gana = Object.entries(ganaAccion(id)).map(([r, v]) => `+${v} ${RECURSOS[r].icono}`).join(" ");
    const partes = [];
    if (a.costo) partes.push(`Cuesta: ${textoCosto(a.costo)}`);
    if (gana) partes.push(`Da: ${gana}`);
    html += `
      <div class="item ${bloqueado ? "bloqueado" : ""}" data-ok="${p.ok && !estado.terminado ? 1 : 0}" data-busca="${escaparAtributo(normalizar(a.nombre + " " + a.desc))}">
        <div class="item-icono">${bloqueado ? "🔒" : a.icono}</div>
        <div class="item-texto">
          <b>${a.nombre}</b> <small class="${a.apoyo >= 0 ? "bien" : "mal"}">${a.apoyo >= 0 ? "+" : ""}${a.apoyo} 😊</small><br>
          <small>${a.desc}</small><br>
          <small>${partes.join(" · ") || "Gratis"} · se repite cada ${a.espera} años</small>
          ${p.ok ? "" : `<br><small class="motivo">${p.motivo}</small>`}
        </div>
        <button data-accion="gobierno" data-id="${id}" ${p.ok && !estado.terminado ? "" : "disabled"}>Hacer</button>
      </div>`;
  }
  return html + "</div>";
}

function panelEjercito() {
  let html = `<p>🛡️ Defensa de Roma: <b>${Math.round(poderDefensa())}</b>
    <small>(soldados + habitantes${bonusMuralla() ? ` + muralla +${bonusMuralla() * 100}%` : ""}${efecto("defensa") ? ` + tecnologías +${Math.round(efecto("defensa") * 100)}%` : ""})</small></p>
    <p>👥 Habitantes libres para alistar: <b>${libres()}</b></p>
    <h3>${EJERCITOS_ROMA.icono} Ejércitos en el mapa</h3>
    <p class="ayuda">Armá un ejército con tus soldados: aparece en ${nombreCapital()} como una ficha ⚔️ y lo movés por el mapa.
      Por tierra, las zonas enemigas solo se atacan así: las que gana quedan rayadas en rojo (ocupadas) hasta que termine la guerra.
      Mientras están afuera, esos soldados no defienden Roma.</p>
    ${estado.ejercitosRoma.map((ej) => tarjetaEjercito(ej, false)).join("")}
    <div class="fila"><button data-accion="ejercito-formar-ventana" ${soldadosListos() && !estado.terminado ? "" : "disabled"}>➕ Formar un ejército</button>
      ${soldadosListos() ? "" : `<small class="motivo">${soldados() ? "No tenés soldados listos en casa." : "Primero entrená soldados (acá abajo)."}</small>`}</div>
    <h3>🏛️ Soldados en casa</h3>
    ${barraFiltro("Buscar tropa o barco…")}
    <div class="lista" data-filtrable>
    <p class="ayuda sin-resultados oculto">No hay nada que coincida.</p>`;
  for (const tipo in UNIDADES) {
    const u = UNIDADES[tipo];
    if (anticuada(tipo) && !estado.ejercito[tipo]) continue;   // anticuada y sin soldados: ya no se muestra
    if (u.regalo) {
      // Grandes generales: no se entrenan, llegan solos. Se muestran solo si tenés alguno.
      if (!estado.ejercito[tipo]) continue;
      html += `
      <div class="item" data-ok="0" data-busca="${escaparAtributo(normalizar(u.nombre + " " + grandesGenerales().join(" ") + " " + u.desc))}">
        <div class="item-icono">${u.icono}</div>
        <div class="item-texto">
          <b>${estado.ejercito[tipo] > 1 ? "Grandes generales" : u.nombre}</b> <span class="cantidad">× ${estado.ejercito[tipo]}</span>${listos(tipo) < estado.ejercito[tipo] ? ` <small>(${estado.ejercito[tipo] - listos(tipo)} descansando)</small>` : ""}<br>
          <small>${grandesGenerales().join(", ")}</small><br>
          <small>⚔️ Ataque ${u.ataque} · 🛡️ Defensa ${u.defensa} · ${u.desc}</small>
        </div>
      </div>`;
      continue;
    }
    const p1 = puedeEntrenar(tipo, 1);
    const p5 = puedeEntrenar(tipo, 5);
    const bloqueado = (u.requiere && !tiene(u.requiere)) || anticuada(tipo);
    html += `
      <div class="item ${bloqueado ? "bloqueado" : ""}" data-ok="${p1.ok ? 1 : 0}" data-busca="${escaparAtributo(normalizar(u.nombre + " " + (u.desc || "")))}">
        <div class="item-icono">${anticuada(tipo) ? u.icono : bloqueado ? "🔒" : u.icono}</div>
        <div class="item-texto">
          <b>${u.nombre}</b> <span class="cantidad">× ${estado.ejercito[tipo]}</span>${tropa(tipo) > estado.ejercito[tipo] ? ` <small>(+${tropa(tipo) - estado.ejercito[tipo]} en ejércitos)</small>` : ""}${listos(tipo) < estado.ejercito[tipo] ? ` <small>(${estado.ejercito[tipo] - listos(tipo)} descansando)</small>` : ""}<br>
          <small>⚔️ Ataque ${u.ataque} · 🛡️ Defensa ${u.defensa}${u.desc ? " · " + u.desc : ""}</small><br>
          <small>Cuesta: ${textoCosto(costoUnidad(tipo))}${u.mercenario ? ` · Sueldo: ${MERCENARIOS.sueldo} 💰 por año cada uno · Este año quedan ${mercenariosDisponibles()} para contratar` : ""}</small>
          ${p1.ok ? "" : `<br><small class="motivo">${p1.motivo}</small>`}
        </div>
        <div class="botones">
          <button data-accion="entrenar" data-unidad="${tipo}" data-n="1" ${p1.ok ? "" : "disabled"}>+1</button>
          <button data-accion="entrenar" data-unidad="${tipo}" data-n="5" ${p5.ok ? "" : "disabled"}>+5</button>
        </div>
      </div>`;
  }
  // Barcos
  const b1 = puedeConstruirBarco(1), b5 = puedeConstruirBarco(5);
  const sinBarcos = !tiene(MAPA.tecMar);
  html += `
      <div class="item ${sinBarcos ? "bloqueado" : ""}" data-ok="${b1.ok ? 1 : 0}" data-busca="${escaparAtributo(normalizar(BARCOS.plural + " barco " + BARCOS.desc))}">
        <div class="item-icono">${sinBarcos ? "🔒" : BARCOS.icono}</div>
        <div class="item-texto">
          <b>${BARCOS.plural}</b> <span class="cantidad">× ${barcos()}</span>${barcosListos() < barcos() ? ` <small>(${barcos() - barcosListos()} ya navegaron este año)</small>` : ""}<br>
          <small>${BARCOS.desc} Cada uno lleva ${BARCOS.lleva} soldados para atacar zonas a las que solo se llega por mar. Si perdés, se hunde la mitad.</small><br>
          <small>Cuesta: ${textoCosto(BARCOS.costo)}</small>
          ${b1.ok ? "" : `<br><small class="motivo">${b1.motivo}</small>`}
        </div>
        <div class="botones">
          <button data-accion="barco" data-n="1" ${b1.ok ? "" : "disabled"}>+1</button>
          <button data-accion="barco" data-n="5" ${b5.ok ? "" : "disabled"}>+5</button>
        </div>
      </div>`;
  // Barcos de guerra
  const G = BARCOS_GUERRA;
  const g1 = puedeConstruirNave(1), g5 = puedeConstruirNave(5);
  const sinGuerra = !tiene(G.requiere);
  html += `
      <div class="item ${sinGuerra ? "bloqueado" : ""}" data-ok="${g1.ok ? 1 : 0}" data-busca="${escaparAtributo(normalizar(G.plural + " barco " + G.desc))}">
        <div class="item-icono">${sinGuerra ? "🔒" : G.icono}</div>
        <div class="item-texto">
          <b>${G.plural}</b> <span class="cantidad">× ${flota()}</span>${flotaLista() < flota() ? ` <small>(${flota() - flotaLista()} ya pelearon este año)</small>` : ""}<br>
          <small>${G.desc} Cuando atacás una zona en la costa, van todas las listas: cada una suma <b>${G.ataque} ⚔️</b> y cuida ${G.protege} ${BARCOS.plural.toLowerCase()} para que no se hundan.
            Cuando te atacan una ciudad o zona en la costa, cada una suma <b>${G.defensa} 🛡️</b>. No ocupan habitantes.</small><br>
          <small>Cuesta: ${textoCosto(G.costo)}</small>
          ${g1.ok ? "" : `<br><small class="motivo">${g1.motivo}</small>`}
        </div>
        <div class="botones">
          <button data-accion="nave" data-n="1" ${g1.ok ? "" : "disabled"}>+1</button>
          <button data-accion="nave" data-n="5" ${g5.ok ? "" : "disabled"}>+5</button>
        </div>
      </div>`;
  return html + "</div>";
}

function panelVecinos() {
  const cansados = soldados() - soldadosListos();
  let html = cansados ? `<p class="ayuda">😴 ${cansados} soldado${cansados > 1 ? "s" : ""} ya pelearon este año y descansan. ${soldadosListos() ? `Te quedan ${soldadosListos()} listos para atacar.` : "El año que viene vuelven a estar listos."}</p>` : "";
  html += `<p class="ayuda">Cada pueblo tiene su territorio en el 🗺️ Mapa. Declarale la guerra y después tocá en el mapa una zona suya pegada a la tuya para atacarla. Si tomás su capital, se rinde entero. Cada pueblo tiene además otras ciudades: si le tomás más de la mitad, firmar la paz te sale mucho más barato. Las ciudades 🛡️ independientes no son de ningún pueblo y nunca atacan primero.</p>
    <p class="ayuda">👑 Si tu ejército es ${VASALLAJE.veces} veces más fuerte que el de un pueblo (o en la guerra ya le tomaste más de la mitad de sus ciudades), podés hacerlo tu <b>reino vasallo</b> sin pelear: conserva su rey y sus tierras, te paga parte del tributo y no te ataca más. Después de ${VASALLAJE.anexarTras} años lo podés anexar.</p>`;
  const conocidos = Object.keys(ENEMIGOS).filter(descubierto);
  const ocultos = Object.keys(ENEMIGOS).length - conocidos.length;
  html += `${barraFiltro("Buscar pueblo o ciudad…")}<div class="lista" data-filtrable>
    <p class="ayuda sin-resultados oculto">No hay nada que coincida.</p>${conocidos.map(tarjetaEnemigo).join("")}`;
  if (ocultos) {
    html += `<div class="item bloqueado" data-ok="0" data-busca="sin descubrir pueblos"><div class="item-icono">❓</div><div class="item-texto">
      <b>${ocultos} pueblo${ocultos > 1 ? "s" : ""} sin descubrir</b><br>
      <small>Abrí el 🗺️ Mapa y mandá exploradores para encontrarlos.</small></div></div>`;
  }
  return html + "</div>";
}

// Botón que abre la ventana de la guerra (paz blanca, exigencias, ofertas del rival)
function botonPaz(id) {
  const oferta = estado.enemigos[id].propuesta;
  return `<button data-accion="ver-guerra" data-enemigo="${id}" ${estado.terminado ? "disabled" : ""} title="Paz blanca, exigencias y ofertas de tu rival">🕊️ Negociar${oferta ? " 📜" : ""}</button>`;
}

// Explicación corta de cómo va la guerra y qué se puede negociar
const textoMarcador = (p) => `${p > 0 ? "Ganando" : p < 0 ? "Perdiendo" : "Empatando"} ${p > 0 ? "+" : ""}${p}%`;
function textoPaz(id) {
  const p = marcador(id);
  return `Cómo va la guerra: ${textoMarcador(p)}. Con +${PAZ.pazBlanca}% te aceptan la paz blanca gratis; con +${PAZ.exigir}% ganaste y les imponés condiciones.`;
}

// ---------- Ventana de una guerra ----------
function barraMarcador(p) {
  const color = p > 0 ? "#2e9e4f" : "#c0392b";
  const relleno = p >= 0 ? `left:50%;width:${p / 2}%` : `right:50%;width:${-p / 2}%`;
  return `<div class="barra"><div class="relleno" style="${relleno};background:${color}"></div></div>`;
}

// Un botón de la ventana de la guerra (con el motivo si no se puede)
function botonNegociar(accion, extra, texto, p, ayuda) {
  return `<button data-accion="${accion}" ${extra} ${p.ok && !estado.terminado ? "" : "disabled"} title="${escaparAtributo(p.ok ? ayuda : p.motivo)}">${texto}</button>`;
}

function ventanaGuerra(id) {
  const e = estado.enemigos[id];
  const d = ENEMIGOS[id];
  if (!e || !e.vivo || !e.guerra) { cerrarModal(); return; }
  const p = marcador(id);
  const ofensiva = guerraOfensiva(id);
  const clase = p > 0 ? "ganando" : p < 0 ? "perdiendo" : "empatando";
  let html = `<h2>${d.icono} Guerra con ${pueblo(id)}</h2>
    <p>${ofensiva ? "⚔️ <b>Guerra ofensiva:</b> se la declaraste vos." : "🛡️ <b>Guerra defensiva:</b> te la declararon ellos."}</p>
    <div class="marcador-grande"><div class="renglon"><span>Cómo va</span><b class="${clase}">${textoMarcador(p)}</b></div>${barraMarcador(p)}</div>`;

  // Oferta de tu rival
  if (e.propuesta) {
    html += `<div class="alerta"><h3>📜 Te ofrecen la paz</h3>
      <p>${mayuscula(pueblo(id))} te ${verbo(id, "dan", "da")} <b>${textoRecursos(e.propuesta.recursos)}</b> a cambio de la paz blanca.</p>
      <div class="fila"><button data-accion="aceptar-oferta" data-enemigo="${id}">✔️ Aceptar</button>
      <button data-accion="rechazar-oferta" data-enemigo="${id}" class="claro">✖️ Rechazar</button></div></div>`;
  }

  // Paz blanca
  const costo = costoPazBlanca(id);
  const gratis = !Object.keys(costo).length;
  html += `<h3>🕊️ Paz blanca</h3>
    <p class="ayuda">Se termina la guerra y cada uno se queda con lo que tiene ahora. Hay tregua por ${PAZ.tregua} años.
    ${gratis ? `<br>Vas ${textoMarcador(p)}: <b>la aceptan gratis.</b>` : `<br>Hace falta +${PAZ.pazBlanca}% para que la acepten gratis (vas ${p > 0 ? "+" : ""}${p}%). Si no, tenés que darles: ${textoCosto(costo)}`}</p>
    ${botonNegociar("paz-blanca", `data-enemigo="${id}"`, gratis ? "🕊️ Pedir la paz blanca" : "🕊️ Pedir la paz blanca pagando", puedePazBlanca(id), "Se termina la guerra.")}`;

  // Exigencias
  html += `<h3>📜 Exigir condiciones</h3>`;
  if (ofensiva) {
    html += `<p class="ayuda">Si ganás la guerra (+${PAZ.exigir}%), como la empezaste vos te quedás con <b>todo su territorio</b> y su capital, ${d.ciudad}, como si la hubieras tomado.</p>
      ${botonNegociar("exigir", `data-enemigo="${id}" data-que="todo"`, `🦅 Quedarte con todo (${zonasDe(id)} zonas)`, puedeExigir(id, "todo"), "Todo su territorio pasa a ser de Roma.")}`;
  } else {
    const zonas = zonasExigibles(id);
    const ct = zonas.length ? costoTerritorio(id, zonas) : { poder: 0 };
    html += `<p class="ayuda">Si ganás la guerra (+${PAZ.exigir}%), como te la declararon ellos podés pedir:
      <br>💰 <b>Recursos:</b> ${textoRecursos(recursosExigibles(id))}
      <br>🚩 <b>Territorio:</b> ${contarZonas(zonas)} zona${contarZonas(zonas) === 1 ? "" : "s"} (las más pegadas a lo tuyo, sin ciudades), por ${textoCosto(ct)}
      <br>o las dos cosas.</p>
      <div class="fila">
      ${botonNegociar("exigir", `data-enemigo="${id}" data-que="recursos"`, "💰 Recursos", puedeExigir(id, "recursos"), "Te dan recursos y se termina la guerra.")}
      ${botonNegociar("exigir", `data-enemigo="${id}" data-que="territorio"`, "🚩 Territorio", puedeExigir(id, "territorio"), "Te dan zonas y se termina la guerra.")}
      ${botonNegociar("exigir", `data-enemigo="${id}" data-que="ambos"`, "💰🚩 Las dos cosas", puedeExigir(id, "ambos"), "Te dan recursos y zonas y se termina la guerra.")}</div>`;
  }
  if (p < PAZ.exigir) html += `<p class="motivo"><small>Para exigir tenés que llegar a +${PAZ.exigir}% (vas ${p > 0 ? "+" : ""}${p}%).</small></p>`;

  // Zonas en juego
  const j = zonasEnJuego(id);
  const ganasVistas = contarZonas(j.ganas.filter((i) => estado.visto[i]));
  html += `<h3>🗺️ Zonas en juego</h3>
    <p class="ayuda">🟩 <b>Si ganás:</b> ${j.ofensiva ? `todo su territorio (${contarZonas(j.ganas)} zonas)` : `${contarZonas(j.ganas)} zona${contarZonas(j.ganas) === 1 ? "" : "s"} suyas`}${ganasVistas < contarZonas(j.ganas) ? ` (${ganasVistas} a la vista)` : ""}.
    <br>🟧 <b>Si perdés:</b> ${j.ofensiva ? `pueden sacarte ${contarZonas(j.perdes)} zona${contarZonas(j.perdes) === 1 ? "" : "s"} tuyas` : `todo tu territorio (${contarZonas(j.perdes)} zonas), Roma incluida`}.</p>
    <button data-accion="ver-zonas-guerra" data-enemigo="${id}" class="claro">🗺️ Ver en el mapa</button>`;

  // Lo que puede hacer tu rival
  html += `<h3>⚠️ Si perdés la guerra (-${PAZ.exigir}%)</h3>
    <p class="ayuda${p <= PAZ.aviso ? " motivo" : ""}">${ofensiva
      ? `Como la empezaste vos, ${pueblo(id)} te ${verbo(id, "quitan", "quita")} recursos y/o zonas de tu territorio y te ${verbo(id, "obligan", "obliga")} a firmar la paz.`
      : `Como la empezaron ${pueblo(id)}, ${verbo(id, "saquean", "saquea")} la Regia 👑 y Roma cae al instante: perdés la partida.`}
    ${p > 0 ? `<br>Mientras vayan perdiendo, a veces te van a ofrecer recursos a cambio de la paz blanca.` : ""}</p>
    <div class="fila centrado"><button data-accion="cerrar" class="claro">Cerrar</button></div>`;
  abrirModal(html);
}

// Cartelito arriba del mapa que explica los colores de las zonas en juego
function dibujarAvisoGuerra(j) {
  const caja = $("mapa-guerra");
  caja.classList.toggle("oculto", !j);
  if (!j) return;
  const d = ENEMIGOS[guerraEnMapa];
  caja.innerHTML = `<b>${d.icono} Guerra con ${pueblo(guerraEnMapa)}</b>
    <span><i class="muestra" style="background:#2ebe50"></i> Si ganás, te llevás estas (${contarZonas(j.ganas)})</span>
    <span><i class="muestra" style="background:#ff9600"></i> Si perdés, te sacan ${j.ofensiva ? `estas (${contarZonas(j.perdes)})` : "todo"}</span>
    <span class="botones"><button data-accion="ver-guerra" data-enemigo="${guerraEnMapa}" class="claro">🕊️ Negociar</button>
    <button data-accion="dejar-zonas-guerra" class="claro">✖️ Dejar de marcar</button></span>`;
}

// Mueve el mapa para que entren todas las zonas en juego
function encuadrarZonas(zonas) {
  if (!zonas.length) return;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const i of zonas) {
    const x = i % MAPA_ANCHO, y = Math.floor(i / MAPA_ANCHO);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const cv = $("mapa");
  const escala = Math.min(30, cv.clientWidth / (x1 - x0 + 4), cv.clientHeight / ((y1 - y0 + 4) * FILA_HEX));
  centrarMapa(Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2), escala);
}

// ----- Reinos vasallos -----
const textoTributo = (id, parte = 1) => Object.entries(ENEMIGOS[id].tributo).map(([r, v]) => `+${Math.floor(v * parte * (1 + efecto("tributo")))} ${RECURSOS[r].icono}`).join(" ");

function textoVasallo(id) {
  return `👑 Reino vasallo de Roma desde hace ${aniosVasallo(id)} año${aniosVasallo(id) === 1 ? "" : "s"}: conserva su rey y sus tierras,
    te paga ${textoTributo(id, VASALLAJE.tributo)} por año (el ${Math.round(VASALLAJE.tributo * 100)}% del tributo) y no te ataca. Roma lo protege: los otros pueblos no lo invaden.
    <br><small>Para ganar la partida o pasar al Imperio no cuenta como conquistado: tenés que anexarlo (cuesta ${costoAnexar()} ⚖️).</small>
    ${puedeAnexar(id).ok ? "" : `<br><small class="motivo">${puedeAnexar(id).motivo}</small>`}`;
}

// Botón "Pedir vasallaje" o, si ya es vasallo, "Anexar"
function botonVasallaje(id) {
  if (esVasallo(id)) {
    const p = puedeAnexar(id);
    return `<button data-accion="anexar" data-enemigo="${id}" ${p.ok && !estado.terminado ? "" : "disabled"} title="${p.ok ? `Sus tierras pasan a ser de Roma, como si lo conquistaras, y te paga el tributo completo.` : p.motivo}">🦅 Anexar: ${costoAnexar()} ⚖️</button>`;
  }
  const p = puedeVasallaje(id);
  return `<button data-accion="vasallo" data-enemigo="${id}" ${p.ok && !estado.terminado ? "" : "disabled"} title="${p.ok ? "Se someten a Roma sin pelear: conservan su rey y sus tierras, te pagan la mitad del tributo y no te atacan más." : p.motivo}">👑 Vasallo: ${VASALLAJE.costo} ⚖️</button>`;
}

// ----- Relaciones y alianzas -----
function botonAlianza(id) {
  const p = puedeAliarse(id);
  return `<button data-accion="alianza" data-enemigo="${id}" ${p.ok && !estado.terminado ? "" : "disabled"} title="${p.ok ? "Se hacen aliados de Roma: no te atacan y te ayudan en tus guerras." : p.motivo}">🤝 Alianza: ${costoAlianza().poder} ⚖️</button>`;
}

// Botón para mandar super investigadores (muestran todo su territorio)
function botonInvestigar(id) {
  const p = puedeMandarInvestigadores(id);
  const v = investigando(id);
  const texto = v ? `🔎 Investigando (${Math.max(1, v.vuelve - estado.turno)} años)` : `🔎 Investigadores: ${textoCosto(INVESTIGADORES.costo)} 👥${INVESTIGADORES.personas}`;
  return `<button data-accion="investigadores" data-enemigo="${id}" ${p.ok && !estado.terminado ? "" : "disabled"} title="${escaparAtributo(p.ok ? `Una expedición de ${INVESTIGADORES.personas} habitantes viaja ${INVESTIGADORES.turnos} años y vuelve con el mapa de todo su territorio.` : p.motivo)}">${texto}</button>`;
}

// Botón de ruta comercial (solo con la tecnología Comercio)
function botonRuta(id) {
  if (!tiene("mercaderes")) return "";
  const p = puedeRuta(id);
  const r = rutaCon(id);
  const texto = r ? `🐪 Comerciando (${Math.max(1, r.vuelve - estado.turno)} años)` : "🐪 Ruta comercial";
  return `<button data-accion="ver-ruta" data-enemigo="${id}" ${p.ok && !estado.terminado ? "" : "disabled"} title="${escaparAtributo(p.ok ? "Mandás un comerciante con oro o mercaderías: puede volver con mucho más… o perderlo todo." : p.motivo)}">${texto}</button>`;
}

// Ventana para elegir qué lleva el comerciante
function ventanaRuta(id) {
  const d = ENEMIGOS[id];
  const anios = aniosRuta(id);
  const bonus = Math.round(distanciaRuta(id) * COMERCIO.lejos * 100);
  const chances = chancesRuta(id);
  const malo = Math.round(COMERCIO.resultados.reduce((t, r, k) => t + (r.malo ? chances[k] : 0), 0) * 100);
  let html = `<h2>🐪 Ruta comercial con ${pueblo(id)}</h2>
    <p>Tu comerciante viaja hasta ${d.ciudad} y vuelve en <b>${anios} año${anios > 1 ? "s" : ""}</b>. Tenés ${comerciantesLibres()} ${plural(comerciantesLibres(), "comerciante libre", "comerciantes libres")}.</p>
    <p class="ayuda">Puede volver con mucho oro, con los carros llenos de recursos, con lo mismo… o perder toda la carga (y a veces con deudas).
    ${bonus ? `Por la distancia, si sale bien gana un <b>${bonus}% más</b>, pero también hay más peligro (cuanto más lejos, más ganancia y más riesgo).` : ""}
    Chance de que salga mal: <b>${malo}%</b>.</p>
    <div class="lista">`;
  for (const c in COMERCIO.cargas) {
    const C = COMERCIO.cargas[c];
    const p = puedeRuta(id, c);
    html += `<div class="item" data-ok="${p.ok ? 1 : 0}"><div class="item-icono">${C.icono}</div><div class="item-texto">
      <b>Llevar ${C.nombre.toLowerCase()}</b><br><small>Lleva: ${textoCosto(C.lleva)}</small>${p.ok ? "" : `<br><small class="motivo">${p.motivo}</small>`}</div>
      <div class="botones"><button data-accion="ruta" data-enemigo="${id}" data-carga="${c}" ${p.ok && !estado.terminado ? "" : "disabled"}>🐪 Mandar</button></div></div>`;
  }
  html += `</div><div class="fila"><button data-accion="cerrar" class="claro">Cerrar</button></div>`;
  abrirModal(html);
}

// Botones de regalos (para cualquier pueblo en paz)
function botonesRegalos(id) {
  return Object.keys(RELACIONES.regalos).map((t) => {
    const R = RELACIONES.regalos[t];
    const p = puedeRegalar(id, t);
    const costo = R.costo ? textoCosto(R.costo) : "una vez";
    const ayuda = t === "mapas" ? "Ellos ven tus mapas y vos los suyos: conocés las tierras que ellos conocen." : `Les regalás ${Object.entries(R.costo).map(([r, v]) => `${v} de ${RECURSOS[r].nombre.toLowerCase()}`).join(", ")}.`;
    return `<button data-accion="regalo" data-enemigo="${id}" data-tipo="${t}" ${p.ok && !estado.terminado ? "" : "disabled"} title="${p.ok ? `${ayuda} +${R.relacion} 🤝 relación.` : p.motivo}">${R.icono} Regalar ${R.nombre.toLowerCase()}: ${costo}</button>`;
  }).join("");
}

// Botones de un aliado: regalos, pedido de ayuda y romper la alianza
function botonesAliado(id) {
  const html = [botonesRegalos(id)];
  const a = estado.enemigos[id].alianza;
  if (a.pedido) {
    const pg = puedeAyudar(id, "guerra"), po = puedeAyudar(id, "oro");
    html.push(`<button data-accion="ayudar" data-enemigo="${id}" data-modo="guerra" ${pg.ok && !estado.terminado ? "" : "disabled"} title="${pg.ok ? `Le declarás la guerra ${aPueblo(a.pedido.contra)} sin pagar poder político. +${ALIANZA.ayudar} 🤝 relación.` : pg.motivo}">⚔️ Defenderlos</button>`);
    html.push(`<button data-accion="ayudar" data-enemigo="${id}" data-modo="oro" ${po.ok && !estado.terminado ? "" : "disabled"} title="${po.ok ? `Su ejército se hace un ${Math.round(ALIANZA.ayudaFuerza * 100)}% más fuerte. +${ALIANZA.ayudar} 🤝 relación.` : po.motivo}">💰 Mandar oro: ${textoCosto(ALIANZA.ayudaOro)}</button>`);
  }
  html.push(`<button data-accion="romper" data-enemigo="${id}" class="claro" ${estado.terminado ? "disabled" : ""} title="Dejan de ser tus aliados. Perdés ${-ALIANZA.romper} 🌟 fama, la relación baja ${-RELACIONES.sucesos.romper} y no van a querer aliarse de nuevo por ${ALIANZA.espera} años.">💔 Romper alianza</button>`);
  return html.join("");
}

// Renglón con la relación de Roma con un pueblo
function textoRelacion(id) {
  const r = relacion(id);
  let t = `🤝 Relación con Roma: <b>${r > 0 ? "+" : ""}${r}</b> (${caraRelacion(id)}).`;
  if (esAliado(id)) return t;
  if (r <= RELACIONES.enemistad) t += ` Los odian: declararles la guerra cuesta ${Math.round(RELACIONES.descuentoGuerra * 100)}% menos.`;
  else if (r >= RELACIONES.alianza) t += " ¡Confían en Roma: les podés proponer una alianza!";
  else t += ` Con ${RELACIONES.alianza} o más les podés proponer una alianza (subila con regalos).`;
  return t;
}

function textoAliado(id) {
  const a = estado.enemigos[id].alianza;
  const r = relacion(id);
  let t = `🤝 Aliado de Roma: no te ataca y te ayuda en tus guerras atacando a tus enemigos. ${textoRelacion(id)} Baja ${ALIANZA.baja} por año: cuidala con regalos. Si baja de ${ALIANZA.minimo}, la alianza se rompe.`;
  if (r >= ALIANZA.amigos) t += " Son muy amigos: a veces te mandan regalos.";
  if (a.pedido) t += `<br><span class="motivo">🆘 ¡${mayuscula(pueblo(a.pedido.contra))} los ${verbo(a.pedido.contra, "invadieron", "invadió")}! Te piden ayuda: tenés ${Math.max(1, a.pedido.hasta - estado.turno)} año${a.pedido.hasta - estado.turno > 1 ? "s" : ""}.</span>`;
  return t;
}

// Ficha de un pueblo (se usa en la pestaña Vecinos y en el mapa)
function tarjetaEnemigo(id) {
  const d = ENEMIGOS[id];
  const e = estado.enemigos[id];
  // Texto para el buscador: nombre, ciudades y descripción
  const busca = `data-busca="${escaparAtributo(normalizar([d.nombre, d.ciudad, ...(d.independiente ? [] : ciudadesExtra(id).map((c) => c.nombre)), d.desc].join(" ")))}"`;
  const muestra = `<span class="muestra" style="background:${d.color}"></span>`;
  if (!e.vivo) {
    const trib = Object.entries(d.tributo).map(([r, v]) => `+${v} ${RECURSOS[r].icono}`).join(" ");
    const col = coloniaEn(d.x, d.y);
    return `<div class="item hecha" data-ok="0" ${busca}><div class="item-icono">🦅</div><div class="item-texto"><b>${d.nombre}</b> – conquistados<br><small>Te pagan ${trib} por año.</small></div>
      ${col ? `<button data-accion="ver-ciudad" data-ciudad="${col}">🏛️ Ver ${d.ciudad}</button>` : ""}</div>`;
  }
  if (e.vasallo) {
    return `<div class="item hecha" data-ok="0" ${busca}><div class="item-icono">${d.icono}</div><div class="item-texto">
        <b>${muestra} ${d.nombre}</b> <small>· capital: ${d.ciudad} · ${zonasDe(id)} zonas</small><br>
        <small>${textoVasallo(id)}</small></div>
      <div class="botones-pueblo"><button data-accion="ver-mapa" data-enemigo="${id}">🗺️ Ver</button>${botonVasallaje(id)}${botonRuta(id)}${botonInvestigar(id)}</div></div>`;
  }
  if (e.alianza) {
    return `<div class="item pueblo aliado" data-ok="1" ${busca}><div class="item-icono">${d.icono}</div><div class="item-texto">
        <b>${muestra} ${d.nombre}</b> <small>· ${d.independiente ? `🛡️ ciudad independiente: ${d.ciudad}` : `capital: ${d.ciudad}`} · ${zonasDe(id)} zonas</small><br>
        <small>${d.desc}</small><br>
        <small>Ejército: ~${estimar(e.fuerza)}</small><br>
        <small>${textoAliado(id)}</small></div>
      <div class="botones-pueblo"><button data-accion="ver-mapa" data-enemigo="${id}">🗺️ Ver</button>${botonesAliado(id)}${botonRuta(id)}${botonInvestigar(id)}</div></div>`;
  }
  let estadoTexto;
  if (e.marcha) estadoTexto = `<span class="motivo">⚠️ Su ejército marcha hacia ${nombreObjetivo(e.marcha)}: ¡sus zonas quedaron poco defendidas!</span>`;
  else if (e.guerra) estadoTexto = `<small class="mal">⚔️ En guerra con Roma.${e.proximo ? ` Próximo ataque: en unos ${Math.max(1, e.proximo - estado.turno)} años.` : ""}</small>`;
  else if (enTregua(id)) estadoTexto = `<small>🕊️ En paz con Roma: firmaron una tregua que dura ${e.tregua - estado.turno} año${e.tregua - estado.turno > 1 ? "s" : ""} más.</small>`;
  else estadoTexto = `<small>🕊️ En paz con Roma.${e.proximo ? ` Pero te van a atacar en unos ${Math.max(1, e.proximo - estado.turno)} años.` : ""}</small>`;
  const tomadas = ciudadesTomadas(id);
  const ciudadesTexto = d.independiente ? "" : `<small>🏰 Ciudades: ${[d.ciudad, ...ciudadesExtra(id).map((c) => c.nombre)].join(", ")}${tomadas ? ` · ya le tomaste ${tomadas} de ${totalCiudades(id)}` : ""}</small><br>`;
  const pd = puedeDeclararGuerra(id);
  const boton = e.guerra
    ? `<div class="botones-pueblo"><button data-accion="ver-mapa" data-enemigo="${id}">🗺️ Ver</button>${botonPaz(id)}${d.independiente ? "" : botonVasallaje(id)}${botonInvestigar(id)}</div>`
    : `<div class="botones-pueblo"><button data-accion="guerra" data-enemigo="${id}" ${estado.terminado || !pd.ok ? "disabled" : ""} ${pd.ok ? "" : `title="${pd.motivo}"`}>⚔️ Declarar guerra: ${costoGuerra(id).poder} ⚖️</button>${botonAlianza(id)}${d.independiente ? "" : botonVasallaje(id)}${botonesRegalos(id)}${botonRuta(id)}${botonInvestigar(id)}</div>`;
  // "Disponible" = estás en guerra con él o le podés declarar la guerra
  const ok = !estado.terminado && (e.guerra || pd.ok);
  return `
    <div class="item pueblo" data-ok="${ok ? 1 : 0}" ${busca}>
      <div class="item-icono">${d.icono}</div>
      <div class="item-texto">
        <b>${muestra} ${d.nombre}</b> <small>· ${d.independiente ? `🛡️ ciudad independiente: ${d.ciudad}` : `capital: ${d.ciudad}`} · ${zonasDe(id)} zonas</small><br>
        <small>${d.desc}</small><br>
        ${ciudadesTexto}
        ${d.lejano ? `<small>🌍 Queda lejos del Mediterráneo: no hace falta conquistarlo para ganar.</small><br>` : ""}
        ${d.independiente ? `<small>🛡️ No es de ningún pueblo: nunca ataca primero y no hace falta conquistarla para ganar. Si la tomás, te paga tributo.</small><br>` : ""}
        ${d.costoPoder ? `<small>⚖️ Es enorme: quedarte con sus tierras cuesta ${d.costoPoder} veces más poder político.</small><br>` : ""}
        <small>Ejército: ~${estimar(e.fuerza)} · Defensa de ${d.independiente ? "la ciudad" : "su capital"}: ~${estimar(defensaEnemiga(id))}${d.muro ? ` (murallas +${d.muro * 100}%)` : ""}</small><br>
        ${estadoTexto}<br>
        <small>${textoRelacion(id)}</small>
        ${e.guerra && !d.independiente ? `<br><small>${textoPaz(id)}</small>` : ""}
      </div>
      ${boton}
    </div>`;
}

// ---------- Mapa ----------

const colorDe = (dueno) => (dueno === "roma" ? MAPA.colorRoma : dueno ? ENEMIGOS[dueno].color : MAPA.colorNadie);

// El mapa se dibuja en un <canvas> y se puede acercar y alejar (rueda del mouse, pellizco o botones ＋ －)
// y mover arrastrando. "camara" dice qué parte se ve: escala = píxeles por casilla, ox/oy = corrimiento.
let camara = null;
let capaMapa = null;    // lo que hay que pintar en cada casilla (se recalcula cuando cambia la partida)
const ESCALA_MAX = 48;

// Geometría de los hexágonos (con punta arriba). Con escala e: cada hexágono mide e de ancho,
// las filas están a FILA_HEX * e una de otra y las filas impares se corren medio hexágono.
const FILA_HEX = Math.sqrt(3) / 2;
const RADIO_HEX = 1 / Math.sqrt(3);
const anchoMapa = (e) => (MAPA_ANCHO + 0.5) * e;
const altoMapa = (e) => ((MAPA_ALTO - 1) * FILA_HEX + 2 * RADIO_HEX) * e;
// Centro de un hexágono en la pantalla
const centroHexX = (x, y) => camara.ox + (x + 0.5 + (y & 1) * 0.5) * camara.escala;
const centroHexY = (y) => camara.oy + (RADIO_HEX + y * FILA_HEX) * camara.escala;

function escalaMin() {
  const cv = $("mapa");
  return Math.min(cv.clientWidth / anchoMapa(1), cv.clientHeight / altoMapa(1));
}

// Mueve la cámara para que la casilla (x, y) quede en el medio
function centrarMapa(x, y, escala) {
  const cv = $("mapa");
  if (!camara) camara = { escala: 14, ox: 0, oy: 0 };
  if (escala) camara.escala = escala;
  camara.ox = cv.clientWidth / 2 - (x + 0.5 + (y & 1) * 0.5) * camara.escala;
  camara.oy = cv.clientHeight / 2 - (RADIO_HEX + y * FILA_HEX) * camara.escala;
  limitarCamara();
}

// Que no se pueda alejar de más ni perder el mapa de vista
function limitarCamara() {
  const cv = $("mapa");
  const w = cv.clientWidth, h = cv.clientHeight;
  camara.escala = Math.min(ESCALA_MAX, Math.max(escalaMin(), camara.escala));
  const ancho = anchoMapa(camara.escala), alto = altoMapa(camara.escala);
  camara.ox = ancho <= w ? (w - ancho) / 2 : Math.min(0, Math.max(w - ancho, camara.ox));
  camara.oy = alto <= h ? (h - alto) / 2 : Math.min(0, Math.max(h - alto, camara.oy));
}

// Qué hexágono hay en un punto de la pantalla (el de centro más cercano)
function casillaEnPantalla(px, py) {
  const e = camara.escala;
  const fila = Math.floor((py - camara.oy) / e / FILA_HEX);
  let mejor = null, dmin = Infinity;
  for (let y = fila - 1; y <= fila + 1; y++) {
    const col = Math.round((px - camara.ox) / e - 0.5 - (y & 1) * 0.5);
    for (let x = col - 1; x <= col + 1; x++) {
      if (!dentro(x, y)) continue;
      const d = (centroHexX(x, y) - px) ** 2 + (centroHexY(y) - py) ** 2;
      if (d < dmin) { dmin = d; mejor = { x, y }; }
    }
  }
  return mejor;
}

// Acerca (factor > 1) o aleja (factor < 1) dejando quieto el punto (px, py) de la pantalla
function zoomMapa(factor, px, py) {
  const cv = $("mapa");
  if (px === undefined) { px = cv.clientWidth / 2; py = cv.clientHeight / 2; }
  const antes = camara.escala;
  camara.escala = Math.min(ESCALA_MAX, Math.max(escalaMin(), antes * factor));
  const f = camara.escala / antes;
  camara.ox = px - (px - camara.ox) * f;
  camara.oy = py - (py - camara.oy) * f;
  limitarCamara();
  pintarMapa();
}

// Casilla de mar que tiene alguna tierra vista al lado
const esCosta = (x, y) => direcciones(y).some(([dx, dy]) => vista(x + dx, y + dy) && esTierra(x + dx, y + dy));

// Calcula qué color y qué marcas lleva cada casilla. Se llama cada vez que cambia la partida.
function dibujarMapa() {
  const n = MAPA_ANCHO * MAPA_ALTO;
  const capa = { color: new Array(n), atacables: [], ocupadas: [], explorables: [], viajes: [], lugares: [] };
  const viajes = new Set(estado.exploradores.map((ex) => ex.y * MAPA_ANCHO + ex.x));
  const juntoAVisto = (x, y) => direcciones(y).some(([dx, dy]) => vista(x + dx, y + dy));
  for (let y = 0; y < MAPA_ALTO; y++) {
    for (let x = 0; x < MAPA_ANCHO; x++) {
      const i = y * MAPA_ANCHO + x;
      if (!estado.visto[i]) {
        const viajando = viajes.has(i);
        if (viajando) capa.viajes.push(i);
        // (primero se mira si está pegada a algo visto: es lo más rápido y descarta casi todas)
        if (viajando || (juntoAVisto(x, y) && puedeExplorar(x, y).ok)) { capa.color[i] = "#4a3d2e"; capa.explorables.push(i); }
        else capa.color[i] = "#2a231b";
        continue;
      }
      // Mar: el que toca la costa es más clarito (agua baja), así se distingue bien la orilla
      if (!esTierra(x, y)) { capa.color[i] = esCosta(x, y) ? "#c4e8f4" : "#9fd3ea"; continue; }
      const dueno = duenoDe(x, y);
      capa.color[i] = esRutaComercial(x, y) ? RUTAS_COMERCIALES.color : colorDe(dueno);
      if (soloMapa || !dueno || dueno === "roma") continue;
      if (ocupada(x, y)) capa.ocupadas.push(i);
      else if (estado.enemigos[dueno].guerra && alcanzable(x, y)) capa.atacables.push(i);
    }
  }
  // Ciudades: Roma, las fundadas y las capitales que ya viste
  capa.lugares.push({ x: MAPA.roma.x, y: MAPA.roma.y, icono: ICONOS_CIUDAD.roma, nombre: nombreCapital(), mio: true, capital: true });
  estado.colonias.forEach((c) => { if (!c.conquistada) capa.lugares.push({ x: c.x, y: c.y, icono: ICONOS_CIUDAD[c.historica ? "conquistada" : "fundada"], nombre: c.nombre, mio: true }); });
  for (const id in ENEMIGOS) {
    const d = ENEMIGOS[id];
    if (d.fuera || !vista(d.x, d.y)) continue;
    const vivo = estado.enemigos[id].vivo;
    capa.lugares.push({ x: d.x, y: d.y, icono: ICONOS_CIUDAD[!vivo ? "conquistada" : d.independiente ? "independiente" : "enemiga"], nombre: (esVasallo(id) ? "👑 " : "") + ((!vivo && nombreConquistada(id)) || d.ciudad), mio: !vivo, vasallo: esVasallo(id), capital: vivo && !d.independiente });
  }
  for (const id in ENEMIGOS) {
    for (const c of ciudadesExtra(id)) {
      if (!vista(c.x, c.y)) continue;
      const mia = duenoDe(c.x, c.y) === "roma";
      capa.lugares.push({ x: c.x, y: c.y, icono: ICONOS_CIUDAD[mia ? "conquistada" : "enemiga"], nombre: (mia && nombreConquistada(id, ciudadesExtra(id).indexOf(c))) || c.nombre, mio: mia });
    }
  }
  // Paradas de las caravanas de la Ruta de la Seda
  for (const p of RUTAS_COMERCIALES.camino) {
    if (p.nombre && vista(p.x, p.y)) capa.lugares.push({ x: p.x, y: p.y, icono: "🐫", nombre: p.nombre, ruta: true });
  }
  // De lejos el mapa se pinta como una imagen (mucho más rápido que dibujar cada hexágono):
  // cada casilla son 2 píxeles de ancho y las filas impares se corren 1 píxel, como los hexágonos.
  const img = document.createElement("canvas");
  const anchoImg = 2 * MAPA_ANCHO + 1;
  img.width = anchoImg; img.height = MAPA_ALTO;
  const ictx = img.getContext("2d");
  const datos = ictx.createImageData(anchoImg, MAPA_ALTO);
  const pixeles = new Uint32Array(datos.data.buffer);   // un número por píxel (rojo, verde, azul y opacidad juntos)
  const valor = new Map();
  for (const c of new Set(capa.color)) {
    const [r, g, b] = [1, 3, 5].map((k) => parseInt(c.substr(k, 2), 16));
    valor.set(c, (255 << 24 | b << 16 | g << 8 | r) >>> 0);
  }
  for (let y = 0; y < MAPA_ALTO; y++) {
    for (let x = 0; x < MAPA_ANCHO; x++) {
      const v = valor.get(capa.color[y * MAPA_ANCHO + x]);
      const p = y * anchoImg + 2 * x + (y & 1);
      pixeles[p] = v; pixeles[p + 1] = v;
    }
  }
  ictx.putImageData(datos, 0, 0);
  capa.imagen = img;
  // Ejércitos enemigos que marchan contra vos (solo los que están en zonas que ves)
  capa.ejercitos = [];
  if (!soloMapa) {
    for (const id in estado.enemigos) {
      const ee = estado.enemigos[id];
      if (!ee.vivo || !ee.marcha) continue;
      const p = posMarcha(id);
      if (!vista(p.x, p.y)) continue;
      const m = ee.marcha;
      const resto = m.camino.slice(m.camino.indexOf(p.y * MAPA_ANCHO + p.x));
      capa.ejercitos.push({ id, x: p.x, y: p.y, fuerza: estimar(m.fuerza), color: ENEMIGOS[id].color, icono: ENEMIGOS[id].icono, camino: resto, alcance: puedeCombatirMarcha(id).ok });
    }
  }
  // Tus ejércitos: dónde están y el camino que les falta hasta su destino
  capa.misEjercitos = [];
  if (!soloMapa) {
    if (ejercitoElegido !== null && !ejercitoNum(ejercitoElegido)) { ejercitoElegido = null; eligiendoDestino = false; }
    for (const ej of estado.ejercitosRoma) {
      const camino = ej.destino ? caminoEjercito(ej, ej.destino.x, ej.destino.y) || [] : [];
      capa.misEjercitos.push({ num: ej.num, x: ej.x, y: ej.y, n: totalEnvio(ej.tropas), destino: ej.destino, camino: [{ x: ej.x, y: ej.y }].concat(camino) });
    }
  }
  // Zonas en juego de la guerra que se está mirando (solo las que ya viste)
  const eg = guerraEnMapa && estado.enemigos[guerraEnMapa];
  if (!eg || !eg.vivo || !eg.guerra || soloMapa || estado.terminado) guerraEnMapa = null;
  capa.enJuego = guerraEnMapa ? zonasEnJuego(guerraEnMapa) : null;
  if (capa.enJuego) capa.enJuego.ganas = capa.enJuego.ganas.filter((i) => estado.visto[i]);
  dibujarAvisoGuerra(capa.enJuego);
  capaMapa = capa;
  pintarMapa();
  $("mapa-info").innerHTML = infoCasilla();
}

// Molde de la grilla: un pedazo de 1 casilla de ancho y 2 filas de alto con los bordes de los hexágonos.
// Se rehace solo cuando cambia el zoom; al mover el mapa alcanza con correrlo.
const MOLDE_ANCHO = 48, MOLDE_ALTO = Math.round(2 * FILA_HEX * 48);
let moldeGrilla = null;
function patronGrilla(ctx, e) {
  if (!moldeGrilla || moldeGrilla.e !== e) {
    const c = document.createElement("canvas");
    c.width = MOLDE_ANCHO; c.height = MOLDE_ALTO;
    const m = c.getContext("2d");
    m.scale(MOLDE_ANCHO, MOLDE_ALTO / (2 * FILA_HEX));   // de acá en adelante se mide en casillas
    // de lejos la línea es más suave, para no oscurecer todo el mapa
    const opacidad = Math.min(0.22, 0.07 + (e - 3) * 0.04);
    m.strokeStyle = `rgba(20,14,8,${opacidad})`;
    m.lineWidth = 1 / e;   // 1 píxel en pantalla
    m.beginPath();
    // centros de los hexágonos que tocan el molde (fila par en x = 0,5; fila impar en x = 0 y 1)
    const centros = [];
    for (const fila of [-2, -1, 0, 1, 2]) {
      const desde = (fila & 1) ? 0 : -0.5;
      for (let x = desde; x <= 1.5; x++) centros.push([x, RADIO_HEX + fila * FILA_HEX]);
    }
    for (const [cx, cy] of centros) {
      for (let k = 0; k <= 6; k++) {
        const g = (-90 + 60 * k) * Math.PI / 180;
        const px = cx + Math.cos(g) * RADIO_HEX, py = cy + Math.sin(g) * RADIO_HEX;
        k ? m.lineTo(px, py) : m.moveTo(px, py);
      }
    }
    m.stroke();
    moldeGrilla = { e, patron: ctx.createPattern(c, "repeat") };
  }
  moldeGrilla.patron.setTransform(new DOMMatrix()
    .translate(camara.ox, camara.oy)
    .scale(e / MOLDE_ANCHO, 2 * FILA_HEX * e / MOLDE_ALTO));
  return moldeGrilla.patron;
}

// Pinta en pantalla la parte del mapa que se ve (se llama al mover o acercar, sin recalcular nada)
function pintarMapa() {
  const cv = $("mapa");
  if (!capaMapa || !cv.clientWidth) return;   // el mapa está oculto
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  if (!camara) centrarMapa(MAPA.roma.x, MAPA.roma.y, 14);
  limitarCamara();
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#2a231b";
  ctx.fillRect(0, 0, w, h);
  const e = camara.escala;
  const y0 = Math.max(0, Math.floor(-camara.oy / e / FILA_HEX) - 1);
  const y1 = Math.min(MAPA_ALTO - 1, Math.ceil((h - camara.oy) / e / FILA_HEX) + 1);
  const x0 = Math.max(0, Math.floor(-camara.ox / e) - 1);
  const x1 = Math.min(MAPA_ANCHO - 1, Math.ceil((w - camara.ox) / e) + 1);
  const enPantalla = (i) => { const x = i % MAPA_ANCHO, y = Math.floor(i / MAPA_ANCHO); return x >= x0 && x <= x1 && y >= y0 && y <= y1; };

  // Las 6 puntas del hexágono, empezando arriba y girando como el reloj
  const r = RADIO_HEX * e;
  const puntas = [-90, -30, 30, 90, 150, 210].map((g) => [Math.cos(g * Math.PI / 180), Math.sin(g * Math.PI / 180)]);
  const hexagono = (path, x, y, agrandar = 1) => {
    const cx = centroHexX(x, y), cy = centroHexY(y), rr = r * agrandar;
    path.moveTo(cx + puntas[0][0] * rr, cy + puntas[0][1] * rr);
    for (let k = 1; k < 6; k++) path.lineTo(cx + puntas[k][0] * rr, cy + puntas[k][1] * rr);
    path.closePath();
  };
  // Muy de lejos los hexágonos son tan chiquitos que alcanza con cuadraditos (es más rápido)
  const lejos = e < 4;
  const forma = (path, x, y) => (lejos
    ? path.rect(centroHexX(x, y) - e / 2, centroHexY(y) - e * 0.5, e + 0.5, e * FILA_HEX + 0.8)
    : hexagono(path, x, y, 1.04));

  // Colores de cada casilla (se juntan las del mismo color para pintar más rápido)
  // (hasta un zoom mediano se usa la imagen; de cerca, hexágonos de verdad)
  if (e < 10) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(capaMapa.imagen, camara.ox, camara.oy + (RADIO_HEX - FILA_HEX / 2) * e, (MAPA_ANCHO + 0.5) * e, MAPA_ALTO * FILA_HEX * e);
  } else {
    const porColor = new Map();
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = capaMapa.color[y * MAPA_ANCHO + x];
        if (!porColor.has(c)) porColor.set(c, new Path2D());
        forma(porColor.get(c), x, y);
      }
    }
    for (const [c, path] of porColor) { ctx.fillStyle = c; ctx.fill(path); }
  }

  // Grilla de hexágonos: una línea finita en el borde de cada casilla, para que se note la forma
  // también de lejos. Se pinta con un "molde" que se repite (rapidísimo, aunque haya miles de casillas).
  if (e >= 3) {
    ctx.fillStyle = patronGrilla(ctx, e);
    ctx.fillRect(0, 0, w, h);
  }

  // Íconos del terreno (solo bien de cerca)
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (e >= 22) {
    ctx.font = `${Math.round(e * 0.5)}px sans-serif`;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!vista(x, y) || !esTierra(x, y)) continue;
        const ic = MAPA.terrenos[terreno(x, y)].icono;
        if (ic) ctx.fillText(ic, centroHexX(x, y), centroHexY(y));
      }
    }
  }

  // Fronteras: una línea oscura en el lado del hexágono donde cambia el dueño.
  // Se miran 3 vecinos (derecha, abajo a la derecha, abajo a la izquierda) para no dibujar cada lado dos veces.
  // Lado compartido con cada uno: entre las puntas 1-2, 2-3 y 3-4.
  if (!lejos) {
    const borde = new Path2D();
    const bordeZona = new Path2D();   // bordes de las zonas medianas y grandes (bloques de hexágonos)
    for (let y = y0; y <= y1; y++) {
      const dirs = direcciones(y);
      for (let x = x0; x <= x1; x++) {
        if (!vista(x, y) || !esTierra(x, y)) continue;
        const d = duenoDe(x, y);
        const b = BLOQUE[y * MAPA_ANCHO + x];
        const cx = centroHexX(x, y), cy = centroHexY(y);
        for (let k = 0; k < 3; k++) {
          const vx = x + dirs[k][0], vy = y + dirs[k][1];
          if (!vista(vx, vy) || !esTierra(vx, vy)) continue;
          const path = duenoDe(vx, vy) !== d ? borde : (b >= 0 || BLOQUE[vy * MAPA_ANCHO + vx] >= 0) && BLOQUE[vy * MAPA_ANCHO + vx] !== b ? bordeZona : null;
          if (!path) continue;
          path.moveTo(cx + puntas[k + 1][0] * r, cy + puntas[k + 1][1] * r);
          path.lineTo(cx + puntas[k + 2][0] * r, cy + puntas[k + 2][1] * r);
        }
      }
    }
    ctx.strokeStyle = "rgba(40,28,16,.45)";
    ctx.lineWidth = Math.max(1, e / 14);
    ctx.stroke(bordeZona);
    ctx.strokeStyle = "#3b2f22";
    ctx.lineWidth = Math.max(1, e / 8);
    ctx.stroke(borde);
  }

  // Costas: espuma blanca justo en la orilla y, de cerca, olitas en el agua que se van alejando de la tierra.
  // Se recorre cada casilla de mar y se mira cuál de sus 6 lados toca tierra (el lado k va de la punta k+1 a la k+2).
  if (!lejos) {
    const espuma = new Path2D(), olas = new Path2D(), olasLejos = new Path2D();
    const conOlas = e >= 10;   // de más lejos son tan chiquitas que no se ven
    // Una ola: línea ondulada con centro en (ox, oy), paralela a la costa.
    // (px, py) es la dirección "hacia el mar" (de largo 1); la ola corre de costado a esa dirección.
    const ola = (path, ox, oy, px, py, ancho) => {
      const tx = -py, ty = px, alto = e * 0.06;
      for (let s = 0; s <= 12; s++) {
        const t = s / 12 - 0.5;
        const onda = Math.sin(s / 12 * 1.5 * Math.PI * 2) * alto;
        const x = ox + tx * t * ancho + px * onda, y = oy + ty * t * ancho + py * onda;
        s ? path.lineTo(x, y) : path.moveTo(x, y);
      }
    };
    for (let y = y0; y <= y1; y++) {
      const dirs = direcciones(y);
      for (let x = x0; x <= x1; x++) {
        if (!vista(x, y) || esTierra(x, y)) continue;
        const cx = centroHexX(x, y), cy = centroHexY(y);
        const lados = [];
        for (let k = 0; k < 6; k++) {
          const vx = x + dirs[k][0], vy = y + dirs[k][1];
          if (!vista(vx, vy) || !esTierra(vx, vy)) continue;
          const [p1, p2] = [puntas[(k + 1) % 6], puntas[(k + 2) % 6]];
          const lado = [cx + p1[0] * r, cy + p1[1] * r, cx + p2[0] * r, cy + p2[1] * r];
          espuma.moveTo(lado[0], lado[1]); espuma.lineTo(lado[2], lado[3]);
          lados.push(lado);
        }
        if (!conOlas || !lados.length) continue;
        // Una sola ola por casilla, paralela a la costa: se mira para qué lado queda la tierra en promedio
        let dx = 0, dy = 0;
        for (const [ax, ay, bx, by] of lados) { dx += cx - (ax + bx) / 2; dy += cy - (ay + by) / 2; }
        const largo = Math.hypot(dx, dy);
        if (largo < r * 0.3) { ola(olas, cx, cy, 0, 1, r * 0.9); continue; }   // bahía: tierra por todos lados
        const px = dx / largo, py = dy / largo;
        ola(olas, cx - px * r * 0.15, cy - py * r * 0.15, px, py, r * 0.9);
        ola(olasLejos, cx + px * r * 0.45, cy + py * r * 0.45, px, py, r * 0.7);
      }
    }
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(255,255,255,.85)";
    ctx.lineWidth = Math.max(1.5, e / 7);
    ctx.stroke(espuma);
    if (conOlas) {
      ctx.lineWidth = Math.max(1, e / 13);
      ctx.strokeStyle = "rgba(40,120,170,.75)";
      ctx.stroke(olas);
      ctx.strokeStyle = "rgba(40,120,170,.4)";
      ctx.stroke(olasLejos);
    }
    ctx.lineCap = "butt"; ctx.lineJoin = "miter";
  }

  // Zonas que se pueden explorar: borde dorado
  if (e >= 5) {
    const path = new Path2D();
    for (const i of capaMapa.explorables) if (enPantalla(i)) hexagono(path, i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO), 0.85);
    ctx.strokeStyle = "#d4a017";
    ctx.lineWidth = Math.max(1, e / 10);
    ctx.stroke(path);
  }

  // Zonas que podés atacar: titilan
  const brillo = (Math.sin(Date.now() / 220) + 1) / 2;
  const atac = new Path2D();
  for (const i of capaMapa.atacables) if (enPantalla(i)) forma(atac, i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO));
  ctx.fillStyle = `rgba(255,255,255,${0.15 + 0.35 * brillo})`;
  ctx.fill(atac);

  // Zonas en juego de una guerra: verde las que te llevás si ganás, naranja las que te sacan si perdés
  if (capaMapa.enJuego) {
    for (const [zonas, relleno, borde] of [
      [capaMapa.enJuego.ganas, "rgba(46,190,80,.45)", "#0f6b2a"],
      [capaMapa.enJuego.perdes, "rgba(255,150,0,.6)", "#6b3500"],
    ]) {
      const path = new Path2D();
      for (const i of zonas) if (enPantalla(i)) forma(path, i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO));
      ctx.fillStyle = relleno;
      ctx.fill(path);
      if (e >= 5) {
        const bordes = new Path2D();
        for (const i of zonas) if (enPantalla(i)) hexagono(bordes, i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO), 0.8);
        ctx.strokeStyle = borde;
        ctx.lineWidth = Math.max(1.5, e / 9);
        ctx.stroke(bordes);
      }
    }
  }

  // Zonas ocupadas por tus ejércitos: rayas del color de Roma sobre el color del pueblo (hasta que termine la guerra)
  if (capaMapa.ocupadas.length) {
    const path = new Path2D();
    let hay = false;
    for (const i of capaMapa.ocupadas) if (enPantalla(i)) { forma(path, i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO)); hay = true; }
    if (hay) {
      ctx.save();
      ctx.clip(path);
      const sep = Math.max(4, e * 0.28);   // distancia entre rayas
      ctx.strokeStyle = MAPA.colorRoma;
      ctx.lineWidth = sep * 0.45;
      ctx.beginPath();
      for (let k = -h; k < w + h; k += sep) { ctx.moveTo(k, 0); ctx.lineTo(k + h, h); }
      ctx.stroke();
      ctx.restore();
      if (!lejos) {
        ctx.strokeStyle = MAPA.colorRoma;
        ctx.lineWidth = Math.max(1, e / 12);
        ctx.stroke(path);
      }
    }
  }

  // Exploradores de viaje
  ctx.font = `${Math.max(10, Math.round(e * 0.7))}px sans-serif`;
  for (const i of capaMapa.viajes) {
    if (enPantalla(i)) ctx.fillText("🧭", centroHexX(i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO)), centroHexY(Math.floor(i / MAPA_ANCHO)));
  }

  // Dónde empiezan las zonas medianas y grandes: un hexágono enorme alrededor de Roma, con línea de puntos blanca
  {
    const rc = cubo(MAPA.roma.x, MAPA.roma.y);
    const pantalla = (q, r) => [camara.ox + (q + r / 2 + 0.5) * e, camara.oy + (RADIO_HEX + r * FILA_HEX) * e];
    const DIRS_CUBO = [[1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1]];   // (q, r) de las 6 puntas
    ctx.save();
    ctx.setLineDash([Math.max(3, e * 0.6), Math.max(4, e * 0.6)]);
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = Math.max(1.5, e / 6);
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.font = `bold ${Math.max(11, Math.min(18, Math.round(e * 0.9)))}px sans-serif`;
    for (const t of TAMANO_ZONAS.slice(0, -1)) {
      const R = t.hasta - 0.5;   // justo en el borde entre un tamaño y el siguiente
      ctx.beginPath();
      DIRS_CUBO.forEach(([dq, dr], k) => {
        const [px, py] = pantalla(rc[0] + dq * R, rc[1] + dr * R);
        k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      });
      ctx.closePath();
      // (primero una línea oscura abajo, para que la blanca se vea también sobre tierra clara)
      ctx.strokeStyle = "rgba(40,28,16,.35)";
      ctx.lineWidth = Math.max(3, e / 3);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.8)";
      ctx.lineWidth = Math.max(1.5, e / 6);
      ctx.stroke();
      // cartelito arriba: desde acá, zonas del tamaño siguiente
      const sig = TAMANO_ZONAS[TAMANO_ZONAS.indexOf(t) + 1];
      const [lx, ly] = pantalla(rc[0] + R / 2, rc[1] - R);
      ctx.fillText(`↑ zonas ${sig.nombre === "grande" ? "grandes" : sig.nombre + "s"}`, lx, ly - Math.max(8, e * 0.6));
    }
    ctx.restore();
  }

  // Ruta de la Seda: línea punteada entre las paradas que ya viste
  const camino = RUTAS_COMERCIALES.camino;
  ctx.save();
  ctx.setLineDash([Math.max(4, e * 0.8), Math.max(3, e * 0.5)]);
  ctx.strokeStyle = "#8a5a14";
  ctx.lineWidth = Math.max(2, e / 4);
  for (let k = 0; k + 1 < camino.length; k++) {
    const a = camino[k], b = camino[k + 1];
    if (!vista(a.x, a.y) || !vista(b.x, b.y)) continue;
    ctx.beginPath();
    ctx.moveTo(centroHexX(a.x, a.y), centroHexY(a.y));
    ctx.lineTo(centroHexX(b.x, b.y), centroHexY(b.y));
    ctx.stroke();
  }
  ctx.restore();

  // Camino de tus ejércitos hasta su destino: línea roja punteada y una 🎯 en la meta
  for (const ej of capaMapa.misEjercitos || []) {
    if (ej.camino.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = ej.num === ejercitoElegido ? "rgba(200,30,30,.95)" : "rgba(200,30,30,.55)";
    ctx.lineWidth = Math.max(2, e * 0.12);
    ctx.setLineDash([Math.max(4, e * 0.3), Math.max(3, e * 0.2)]);
    ctx.beginPath();
    ej.camino.forEach((c, k) => (k ? ctx.lineTo : ctx.moveTo).call(ctx, centroHexX(c.x, c.y), centroHexY(c.y)));
    ctx.stroke();
    ctx.restore();
  }

  // Ciudades con su nombre
  const tam = Math.max(e < 5 ? 10 : 12, Math.min(30, e * 0.9));
  for (const l of capaMapa.lugares) {
    const cx = centroHexX(l.x, l.y), cy = centroHexY(l.y);
    if (cx < -60 || cy < -30 || cx > w + 60 || cy > h + 30) continue;
    ctx.font = `${tam}px sans-serif`;
    ctx.fillText(l.icono, cx, cy);
    if (l.capital) {   // la capital de cada pueblo lleva una estrella arriba del castillo
      ctx.font = `${Math.round(tam * 0.75)}px sans-serif`;
      ctx.fillText("⭐", cx, cy - tam * 0.9);
    }
    if (e < 5 && !(l.mio && l.capital)) continue;   // muy de lejos los nombres se pisan
    ctx.font = "bold 11px sans-serif";
    const tw = ctx.measureText(l.nombre).width + 8;
    const ty = cy + tam / 2 + 8;
    ctx.fillStyle = l.ruta ? "#8a5a14" : l.vasallo ? "#b8860b" : l.mio ? "#22783a" : "#b02a2a";
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(cx - tw / 2, ty - 7, tw, 14, 4) : ctx.rect(cx - tw / 2, ty - 7, tw, 14);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(l.nombre, cx, ty + 1);
  }

  // Ejércitos enemigos en marcha: el camino que les falta (punteado negro) y una ficha con su color y su fuerza
  for (const ej of capaMapa.ejercitos || []) {
    if (ej.camino.length > 1) {
      ctx.save();
      ctx.strokeStyle = "rgba(20,20,20,.75)";
      ctx.lineWidth = Math.max(2, e * 0.1);
      ctx.setLineDash([Math.max(3, e * 0.2), Math.max(3, e * 0.2)]);
      ctx.beginPath();
      ej.camino.forEach((i, k) => {
        const cx = i % MAPA_ANCHO, cy = Math.floor(i / MAPA_ANCHO);
        (k ? ctx.lineTo : ctx.moveTo).call(ctx, centroHexX(cx, cy), centroHexY(cy));
      });
      ctx.stroke();
      ctx.restore();
    }
    const cx = centroHexX(ej.x, ej.y), cy = centroHexY(ej.y);
    if (cx < -60 || cy < -60 || cx > w + 60 || cy > h + 60) continue;
    const rad = Math.max(9, Math.min(22, e * 0.55));
    const corrida = lugarEn(ej.x, ej.y) || ciudadEnemigaEn(ej.x, ej.y) || coloniaEn(ej.x, ej.y) ? rad : 0;
    const ex = cx - corrida, ey = cy - corrida;
    // Late si lo podés atacar
    const late = ej.alcance ? 1 + 0.12 * Math.sin(Date.now() / 180) : 1;
    ctx.beginPath();
    ctx.arc(ex, ey, rad * late, 0, 2 * Math.PI);
    ctx.fillStyle = ej.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ej.alcance ? "#ffd700" : "#222";
    ctx.stroke();
    ctx.font = `${Math.round(rad * 1.1)}px sans-serif`;
    ctx.fillStyle = "#000";
    ctx.fillText("⚔️", ex, ey + 1);
    ctx.font = "bold 11px sans-serif";
    const txt = `~${ej.fuerza}`;
    const tw = ctx.measureText(txt).width + 8;
    ctx.fillStyle = "#222";
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(ex - tw / 2, ey + rad + 2, tw, 14, 4) : ctx.rect(ex - tw / 2, ey + rad + 2, tw, 14);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(txt, ex, ey + rad + 10);
  }

  // Tus ejércitos: ficha roja con ⚔️, su nombre y cuántos soldados lleva. Si hay una ciudad, la ficha va corrida para no taparla.
  const yaPuestos = new Map();   // casilla → cuántas fichas ya se dibujaron ahí (para que no se pisen)
  for (const ej of capaMapa.misEjercitos || []) {
    const i = ej.y * MAPA_ANCHO + ej.x;
    const k = yaPuestos.get(i) || 0;
    yaPuestos.set(i, k + 1);
    const rad = Math.max(9, Math.min(22, e * 0.55));
    const enCiudad = lugarEn(ej.x, ej.y) || ciudadEnemigaEn(ej.x, ej.y) || coloniaEn(ej.x, ej.y);
    const ex = centroHexX(ej.x, ej.y) + (enCiudad ? rad : 0) + k * rad * 1.3, ey = centroHexY(ej.y) + (enCiudad ? rad * 0.6 : 0);
    if (ex < -60 || ey < -60 || ex > w + 60 || ey > h + 60) continue;
    const elegido = ej.num === ejercitoElegido;
    const late = elegido ? 1 + 0.12 * Math.sin(Date.now() / 180) : 1;
    ctx.beginPath();
    ctx.arc(ex, ey, rad * late, 0, 2 * Math.PI);
    ctx.fillStyle = MAPA.colorRoma;
    ctx.fill();
    ctx.lineWidth = elegido ? 4 : 2.5;
    ctx.strokeStyle = elegido ? "#ffd700" : "#fff";
    ctx.stroke();
    ctx.font = `${Math.round(rad * 1.1)}px sans-serif`;
    ctx.fillStyle = "#000";
    ctx.fillText(EJERCITOS_ROMA.icono, ex, ey + 1);
    if (e >= 5 || elegido) {
      ctx.font = "bold 11px sans-serif";
      const txt = `${numeroRomano(ej.num)} · ${ej.n}`;
      const tw = ctx.measureText(txt).width + 8;
      ctx.fillStyle = "#7a1010";
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(ex - tw / 2, ey + rad + 2, tw, 14, 4) : ctx.rect(ex - tw / 2, ey + rad + 2, tw, 14);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(txt, ex, ey + rad + 10);
    }
    // La 🎯 en el destino
    if (ej.destino) {
      const tam = Math.max(14, Math.round(e * 0.8));
      const corrida = lugarEn(ej.destino.x, ej.destino.y) || ciudadEnemigaEn(ej.destino.x, ej.destino.y) ? tam * 0.7 : 0;
      ctx.font = `${tam}px sans-serif`;
      ctx.fillText("🎯", centroHexX(ej.destino.x, ej.destino.y) + corrida, centroHexY(ej.destino.y) - corrida);
    }
  }

  // Zonas marcadas en el modo "elegir varias" (para explorar: ✔️; para ocupar: 🚩)
  if (varias && varias.size) {
    const path = new Path2D();
    const agrandar = e < 8 ? 8 / e : 1;
    for (const i of varias) hexagono(path, i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO), agrandar);
    ctx.fillStyle = "rgba(240,190,40,.85)";
    ctx.fill(path);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke(path);
    if (e >= 8) {
      ctx.font = `${Math.round(e * 0.6)}px sans-serif`;
      for (const i of varias) ctx.fillText(variasTipo === "ocupar" ? "🚩" : "✔️", centroHexX(i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO)), centroHexY(Math.floor(i / MAPA_ANCHO)));
    }
  }

  // Casilla elegida
  if (casillaElegida && !varias) {
    const path = new Path2D();
    const agrandar = e < 8 ? 8 / e : 1;
    hexagono(path, casillaElegida.x, casillaElegida.y, agrandar);
    ctx.strokeStyle = "#ffd700";
    ctx.lineWidth = 3;
    ctx.stroke(path);
  }
}

// Las zonas atacables titilan: se repinta solo mientras el mapa está a la vista y hay algo que titile
setInterval(() => {
  if (vistaActual === "mapa" && capaMapa && (capaMapa.atacables.length || ejercitoElegido !== null || (capaMapa.ejercitos || []).some((ej) => ej.alcance)) && !document.hidden) pintarMapa();
}, 120);
window.addEventListener("resize", () => { if (vistaActual === "mapa") pintarMapa(); });

// ----- Mover y acercar el mapa con el mouse o los dedos -----
(function () {
  const cv = $("mapa");
  const dedos = new Map();     // punteros apretados: id → {x, y}
  let movido = false, inicio = null, pellizco = null;
  let pintar = null;           // (modo "elegir varias") arrastrar marca las zonas por las que pasás: { modo, ultima }
  const local = (ev) => { const r = cv.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  // Marca (o desmarca) todas las zonas que hay en la línea entre dos puntos de la pantalla
  const pintarLinea = (a, b) => {
    const paso = Math.max(2, camara.escala * 0.4);
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / paso));
    for (let k = 0; k <= n; k++) {
      const c = casillaEnPantalla(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n);
      if (!c) continue;
      const i = c.y * MAPA_ANCHO + c.x;
      if (i === pintar.ultima) continue;
      pintar.ultima = i;
      if (!pintar.modo) { pintar.modo = varias.has(i) ? "desmarcar" : "marcar"; avisoVarias = ""; }
      marcarVarias(c.x, c.y, pintar.modo);
    }
  };
  cv.addEventListener("contextmenu", (ev) => ev.preventDefault());   // el botón derecho sirve para mover el mapa

  cv.addEventListener("pointerdown", (ev) => {
    cv.setPointerCapture(ev.pointerId);
    dedos.set(ev.pointerId, local(ev));
    if (dedos.size === 1) {
      movido = false; inicio = local(ev);
      // Con el botón izquierdo (o un dedo) se marca arrastrando; con el derecho o la rueda apretada se mueve el mapa
      pintar = varias && !variasMover && ev.button === 0 ? { modo: null, ultima: -1 } : null;
    } else pintar = null;   // dos dedos: mover y acercar
    pellizco = null;
  });
  cv.addEventListener("pointermove", (ev) => {
    if (!dedos.has(ev.pointerId)) return;
    const antes = dedos.get(ev.pointerId);
    const ahora = local(ev);
    dedos.set(ev.pointerId, ahora);
    if (dedos.size === 1) {
      if (!movido && Math.abs(ahora.x - inicio.x) + Math.abs(ahora.y - inicio.y) < 6) return;
      if (pintar && varias) { pintarLinea(movido ? antes : inicio, ahora); movido = true; return; }
      movido = true;
      camara.ox += ahora.x - antes.x;
      camara.oy += ahora.y - antes.y;
      limitarCamara();
      pintarMapa();
    } else if (dedos.size === 2) {
      movido = true;
      const [a, b] = [...dedos.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (pellizco) {
        camara.ox += medio.x - pellizco.medio.x;
        camara.oy += medio.y - pellizco.medio.y;
        zoomMapa(dist / pellizco.dist, medio.x, medio.y);
      }
      pellizco = { dist, medio };
    }
  });
  const soltar = (ev) => {
    if (!dedos.has(ev.pointerId)) return;
    dedos.delete(ev.pointerId);
    pellizco = null;
    const pinto = pintar; pintar = null;
    if (dedos.size || movido || ev.type === "pointercancel") return;
    if (ev.button !== 0 && !pinto) return;   // botón derecho sin mover: nada
    // Fue un toque sin mover: elegir la casilla
    const p = local(ev);
    const c = casillaEnPantalla(p.x, p.y);
    if (!c) return;
    const { x, y } = c;
    if (varias) { marcarVarias(x, y); return; }
    if (eligiendoDestino) { elegirDestino(x, y); return; }
    const misma = casillaElegida && casillaElegida.x === x && casillaElegida.y === y;
    // Si hay ejércitos tuyos, queda elegido uno (tocando otra vez, el siguiente)
    const mios = misEjercitosEn(x, y);
    if (mios.length) {
      const k = mios.findIndex((ej) => ej.num === ejercitoElegido);
      ejercitoElegido = mios[(k + 1) % mios.length].num;
      casillaElegida = { x, y };
      dibujarMapa();
      return;
    }
    ejercitoElegido = null;
    casillaElegida = misma ? null : { x, y };
    pintarMapa();
    $("mapa-info").innerHTML = infoCasilla();
  };
  cv.addEventListener("pointerup", soltar);
  cv.addEventListener("pointercancel", soltar);
  cv.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const p = local(ev);
    zoomMapa(ev.deltaY < 0 ? 1.2 : 1 / 1.2, p.x, p.y);
  }, { passive: false });
  document.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => {
    const z = +b.dataset.zoom;
    if (z === 0) { centrarMapa(MAPA.roma.x, MAPA.roma.y, 14); pintarMapa(); }
    else if (z === 2) { camara.escala = escalaMin(); limitarCamara(); pintarMapa(); }
    else zoomMapa(z > 0 ? 1.5 : 1 / 1.5);
  }));
  $("btn-varias").addEventListener("click", () => modoVarias(varias && variasTipo === "explorar" ? null : "explorar"));
  $("btn-varias-ocupar").addEventListener("click", () => modoVarias(varias && variasTipo === "ocupar" ? null : "ocupar"));
})();

// ----- Elegir varias zonas de una: para mandar exploradores o para ocuparlas -----
let avisoVarias = "";          // explica por qué no se pudo marcar la última zona tocada
const plural = (n, uno, varios) => (n === 1 ? uno : varios);

function modoVarias(tipo) {
  varias = tipo ? new Set() : null;
  variasTipo = tipo || variasTipo;
  variasMar = new Set();
  avisoVarias = "";
  $("btn-varias").classList.toggle("activo", !!varias && variasTipo === "explorar");
  $("btn-varias-ocupar").classList.toggle("activo", !!varias && variasTipo === "ocupar");
  pintarMapa();
  $("mapa-info").innerHTML = infoCasilla();
}

// Por qué no se puede marcar esta zona ("" = se puede). Si el motivo es que ya no te da para más
// (habitantes, recursos o barcos), deja motivoEsTope = true: al arrastrar solo se avisan esos.
let motivoEsTope = false;
function motivoNoMarcar(x, y) {
  motivoEsTope = false;
  const tope = (m) => { motivoEsTope = true; return m; };
  if (variasTipo === "explorar") {
    const p = puedeExplorar(x, y);
    if (!p.ok) return p.motivo;
    if (varias.size >= libres()) return tope(`Solo tenés ${libres()} ${plural(libres(), "habitante libre", "habitantes libres")}: no podés mandar más exploradores.`);
    return "";
  }
  // Ocupar: también vale si está pegada a otra zona marcada (se ocupan en orden, una detrás de otra)
  const pegadaAMarcada = vecinas(x, y).some((c) => varias.has(c.y * MAPA_ANCHO + c.x));
  const p = puedeOcupar(x, y);
  if (!p.ok) {
    const soloLejos = esTierra(x, y) && !duenoDe(x, y) && vista(x, y) && !esRutaComercial(x, y) && tiene(MAPA.tecOcupar);
    if (!(pegadaAMarcada && soloLejos)) return p.motivo;
  }
  if (!alcanza(multiplicar(costoOcupar(), varias.size + 1))) return tope(`No te alcanzan los recursos para ocupar ${varias.size + 1} zonas (cada una cuesta ${textoCosto(costoOcupar())}).`);
  if (!pegadaAMarcada && porMar(x, y) && variasMar.size >= barcosListos()) {
    return tope(`Ya usaste todos tus barcos listos (${barcosListos()}) en las zonas marcadas: a esta solo se llega por mar.`);
  }
  return "";
}

function marcarUna(i) {
  varias.add(i);
  const x = i % MAPA_ANCHO, y = Math.floor(i / MAPA_ANCHO);
  if (variasTipo === "ocupar" && porMar(x, y) && !vecinas(x, y).some((c) => varias.has(c.y * MAPA_ANCHO + c.x))) variasMar.add(i);
}

// modo: "alternar" (un toque: marca o desmarca), "marcar" o "desmarcar" (al arrastrar por encima de varias)
function marcarVarias(x, y, modo = "alternar") {
  const i = y * MAPA_ANCHO + x;
  if (modo === "alternar") avisoVarias = "";
  const marcada = varias.has(i);
  if (marcada && modo !== "marcar") {
    varias.delete(i); variasMar.delete(i);
    // (ocupar) las que solo se alcanzaban pasando por esta también se desmarcan
    if (variasTipo === "ocupar") {
      const quedan = new Set();
      for (const j of varias) {
        const jx = j % MAPA_ANCHO, jy = Math.floor(j / MAPA_ANCHO);
        if (variasMar.has(j) || pegadaAMi(jx, jy) || vecinas(jx, jy).some((c) => quedan.has(c.y * MAPA_ANCHO + c.x))) quedan.add(j);
      }
      if (quedan.size < varias.size) avisoVarias = `También se desmarcaron ${varias.size - quedan.size} zona(s) que solo se alcanzaban pasando por esa.`;
      varias = quedan;
    }
  } else if (!marcada && modo !== "desmarcar") {
    const m = motivoNoMarcar(x, y);
    if (!m) marcarUna(i);
    else if (modo === "alternar" || (motivoEsTope && !avisoVarias)) avisoVarias = m;
    else return;
  } else return;
  pintarMapa();
  $("mapa-info").innerHTML = infoCasilla();
}

// Manda un explorador a cada zona que se pueda explorar (las más rápidas de ir primero), hasta quedarte sin habitantes libres
function mandarTodosExploradores() {
  const lista = capaMapa.explorables
    .map((i) => ({ x: i % MAPA_ANCHO, y: Math.floor(i / MAPA_ANCHO) }))
    .filter((c) => puedeExplorar(c.x, c.y).ok)
    .map((c) => ({ ...c, t: turnosViaje(c.x, c.y), d: distancia(MAPA.roma.x, MAPA.roma.y, c.x, c.y) }))
    .sort((a, b) => a.t - b.t || a.d - b.d)
    .slice(0, libres());
  return explorarVarias(lista);
}

// Marca de una todas las zonas que se pueden y entran en pantalla (las más cercanas al centro primero)
function marcarTodasVarias() {
  avisoVarias = "";
  const cv = $("mapa");
  const w = cv.clientWidth, h = cv.clientHeight;
  const centro = casillaEnPantalla(w / 2, h / 2) || MAPA.roma;
  let candidatas;
  if (variasTipo === "explorar") {
    candidatas = capaMapa.explorables.filter((i) => !estado.exploradores.some((ex) => ex.y * MAPA_ANCHO + ex.x === i));
  } else {
    candidatas = [];
    for (let y = 0; y < MAPA_ALTO; y++) {
      const cy = centroHexY(y);
      if (cy < 0 || cy > h) continue;
      for (let x = 0; x < MAPA_ANCHO; x++) {
        const cx = centroHexX(x, y);
        if (cx < 0 || cx > w || !vista(x, y) || !esTierra(x, y) || duenoDe(x, y)) continue;
        candidatas.push(y * MAPA_ANCHO + x);
      }
    }
  }
  candidatas = candidatas
    .filter((i) => !varias.has(i))
    .map((i) => ({ i, d: distancia(centro.x, centro.y, i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO)) }))
    .sort((a, b) => a.d - b.d)
    .map((c) => c.i);
  // Varias pasadas: al marcar una zona, las de al lado (para ocupar) pasan a poder marcarse
  let agrego = true, antes = varias.size;
  while (agrego) {
    agrego = false;
    for (const i of candidatas) {
      if (varias.has(i) || motivoNoMarcar(i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO))) continue;
      marcarUna(i);
      agrego = true;
    }
  }
  if (varias.size === antes) avisoVarias = "No hay más zonas en pantalla que puedas marcar (o no te alcanza para más).";
  pintarMapa();
  $("mapa-info").innerHTML = infoCasilla();
}

function infoVarias() {
  const n = varias.size;
  const botones = (accion, texto, ok) => `<div class="fila">
      <button data-accion="${accion}" ${n && ok && !estado.terminado ? "" : "disabled"}>${texto}</button>
      <button data-accion="marcar-todas" class="claro">✨ Marcar las de la pantalla</button>
      <button data-accion="varias-cancelar" class="claro">Cancelar</button>
    </div>
    <div class="fila">
      <button data-accion="varias-mover" class="claro">${variasMover ? "🖌️ Volver a marcar arrastrando" : "✋ Arrastrar para mover el mapa"}</button>
    </div>
    <p class="ayuda">${variasMover ? "Ahora arrastrar mueve el mapa. Tocá las zonas de a una o volvé a marcar arrastrando."
      : "Arrastrá por encima de las zonas para marcar muchas de una (si empezás en una marcada, desmarca). Para mover el mapa: arrastrá con el botón derecho o con dos dedos."}</p>`;
  const aviso = avisoVarias ? `<p class="motivo">${avisoVarias}</p>` : "";
  if (variasTipo === "ocupar") {
    return `<h3>🚩 Elegir varias zonas para ocupar</h3>
      <p>Tocá zonas de tierra de nadie para marcarlas (tocá de nuevo para desmarcar). Tienen que estar pegadas a tu territorio
        o a otra zona marcada: se ocupan en el orden en que las marcaste.</p>
      <p>Marcadas: <b>${n}</b>${n ? ` · cuesta ${textoCosto(multiplicar(costoOcupar(), n))}` : ` · cada una cuesta ${textoCosto(costoOcupar())}`}${variasMar.size ? ` y ${variasMar.size} ${BARCOS.icono} ${plural(variasMar.size, "barco", "barcos")}` : ""}.</p>
      ${aviso}${botones("ocupar-varias", `🚩 Ocupar ${n} ${plural(n, "zona", "zonas")}`, alcanza(multiplicar(costoOcupar(), n)))}`;
  }
  let maxT = 0;
  for (const i of varias) maxT = Math.max(maxT, turnosViaje(i % MAPA_ANCHO, Math.floor(i / MAPA_ANCHO)));
  return `<h3>🧭 Elegir varias zonas para explorar</h3>
    <p>Tocá las zonas oscuras con borde dorado para marcarlas (tocá de nuevo para desmarcar). Cada una se lleva un habitante libre.</p>
    <p>Marcadas: <b>${n}</b> de ${libres()} ${plural(libres(), "habitante libre", "habitantes libres")}${n ? ` · vuelven en ${maxT} ${plural(maxT, "año", "años")} como mucho` : ""}.</p>
    <div class="fila"><button data-accion="explorar-todos" ${libres() && capaMapa.explorables.length && !estado.terminado ? "" : "disabled"}>🧭 Mandar todos los exploradores posibles</button></div>
    ${aviso}${botones("explorar-varias", `🧭 Mandar ${n} ${plural(n, "explorador", "exploradores")}`, true)}`;
}

function infoCasilla() {
  // Mapa abierto desde el menú: no hay partida, así que no se muestran exploradores ni habitantes
  if (soloMapa) return casillaElegida ? infoZona()
    : `<p class="ayuda">Así es el mundo de Rey de Roma, todo descubierto. En rojo, Roma; cada color es un pueblo distinto.
      Tocá una zona para ver de quién es. Cuando juegues, al principio vas a ver solo lo que tenés cerca y vas a tener que explorar el resto.</p>`;
  const pie = `<p class="ayuda">🧭 Exploradores de viaje: ${estado.exploradores.length} ·${estado.investigadores.length ? ` 🔎 Expediciones: ${estado.investigadores.length} ·` : ""} 👥 Habitantes libres: ${libres()}</p>`;
  if (varias) return infoVarias() + pie;
  if (eligiendoDestino) return infoDestino() + pie;
  return infoMisEjercitos() + infoEjercitos() + infoZona() + botonesMandar() + pie;
}

// ----- Tus ejércitos en el mapa -----
let avisoDestino = "";   // por qué no se pudo mandar el ejército a la última zona tocada

// Mientras elegís el destino del ejército
function infoDestino() {
  const ej = ejercitoNum(ejercitoElegido);
  if (!ej) return "";
  return `<div class="alerta"><h3>🎯 ¿A dónde va el ${nombreEjercito(ej)}?</h3>
    <p>Tocá una zona del mapa. Va por el camino más corto, ${pasosPorAnio(ej.tropas)} zonas por año.
      Si en el camino hay zonas de un pueblo en guerra con vos, pelea para entrar: si gana, la zona queda ocupada (rayada) hasta que termine la guerra.</p>
    ${avisoDestino ? `<p class="motivo">${avisoDestino}</p>` : ""}
    <button data-accion="ejercito-destino-cancelar" class="claro">✖️ Cancelar</button></div>`;
}

function elegirDestino(x, y) {
  const ej = ejercitoNum(ejercitoElegido);
  const p = puedeMandar(ej, x, y);
  if (!p.ok) { avisoDestino = p.motivo; $("mapa-info").innerHTML = infoCasilla(); return; }
  eligiendoDestino = false;
  avisoDestino = "";
  ordenarEjercito(ej.num, x, y);
}

// Manda el ejército y cuenta lo que pasó en el primer tramo (puede haber batallas)
function ordenarEjercito(num, x, y) {
  const ultimo = estado.log[0];
  mandarEjercito(num, x, y);
  const ej = ejercitoNum(num);
  ejercitoElegido = ej ? num : null;
  casillaElegida = ej ? { x: ej.x, y: ej.y } : null;
  trasAccion();
  const hasta = estado.log.indexOf(ultimo);
  const nuevos = estado.log.slice(0, hasta < 0 ? estado.log.length : hasta).reverse();
  if (nuevos.length && !estado.terminado) abrirModal(`<h2>${EJERCITOS_ROMA.icono} El ejército se pone en marcha</h2>${nuevos.map((l) => `<p>${l.texto}</p>`).join("")}<button data-accion="cerrar">Seguir</button>`);
}

// Ficha de un ejército tuyo con sus botones (en el mapa o en la pestaña Ejército)
function tarjetaEjercito(ej, enMapa) {
  const tropas = Object.keys(ej.tropas).filter((u) => ej.tropas[u] > 0).map((u) => `${UNIDADES[u].icono} ${ej.tropas[u]} ${UNIDADES[u].nombre.toLowerCase()}`).join(" · ");
  const pd = puedeDisolver(ej), pr = puedeReforzar(ej);
  const camino = ej.destino ? caminoEjercito(ej, ej.destino.x, ej.destino.y) : null;
  // Zonas que le faltan (en las zonas medianas y grandes, varios hexágonos cuentan como una)
  const faltan = camino ? Math.max(1, Math.round(largoViaje([0, ...camino.map((c) => c.y * MAPA_ANCHO + c.x)]))) : 0;
  const quedan = Math.round(ej.pasos * 10) / 10;
  const n = ej.num;
  return `<div class="alerta ejercito-mio"><h3>${EJERCITOS_ROMA.icono} ${nombreEjercito(ej)}${enMapa && misEjercitosEn(ej.x, ej.y).length > 1 ? ` <small>(tocá otra vez la zona para elegir otro)</small>` : ""}</h3>
    <p>${tropas}<br><small>Ataque ~${Math.round(ataqueEjercito(ej.tropas, ej.x, ej.y))} · Está en ${nombreZona(ej.x, ej.y)} (zona ${tamanoZona(ej.x, ej.y).nombre}) · Avanza ${pasosPorAnio(ej.tropas)} zonas por año (este año le ${quedan === 1 ? "queda 1" : `quedan ${String(quedan).replace(".", ",")}`})</small></p>
    ${ej.destino ? `<p>🎯 Va hacia <b>${nombreZona(ej.destino.x, ej.destino.y)}</b>${camino && camino.length ? ` (${plural(faltan, "falta 1 zona", `faltan ${faltan} zonas`)})` : ""}.</p>` : ""}
    <div class="fila">
      ${enMapa ? "" : `<button data-accion="ejercito-ver" data-num="${n}" class="claro">🗺️ Ver en el mapa</button>`}
      <button data-accion="ejercito-destino" data-num="${n}" ${estado.terminado ? "disabled" : ""}>🎯 ${ej.destino ? "Cambiar destino" : "Elegir destino"}</button>
      ${ej.destino ? `<button data-accion="ejercito-frenar" data-num="${n}" class="claro">✋ Frenar</button>` : ""}
      <button data-accion="ejercito-reforzar-ventana" data-num="${n}" ${pr.ok && !estado.terminado ? "" : "disabled"} title="${escaparAtributo(pr.ok ? "Sumarle soldados que están en casa" : pr.motivo)}">➕ Sumar soldados</button>
      <button data-accion="ejercito-disolver" data-num="${n}" class="claro" ${pd.ok && !estado.terminado ? "" : "disabled"} title="${escaparAtributo(pd.ok ? "Los soldados vuelven a Roma y otra vez la defienden" : pd.motivo)}">🏠 Volver a casa</button>
    </div></div>`;
}

// En la zona elegida: tus ejércitos que están ahí
function infoMisEjercitos() {
  if (!casillaElegida) return "";
  const ej = ejercitoNum(ejercitoElegido);
  if (ej && ej.x === casillaElegida.x && ej.y === casillaElegida.y) return tarjetaEjercito(ej, true);
  return "";
}

// En la zona elegida: botones para mandar ahí a tus ejércitos
function botonesMandar() {
  if (!casillaElegida || estado.terminado || !estado.ejercitosRoma.length) return "";
  const { x, y } = casillaElegida;
  const elegido = ejercitoNum(ejercitoElegido);
  const lista = elegido && !(elegido.x === x && elegido.y === y) ? [elegido] : estado.ejercitosRoma;
  const botones = lista.filter((ej) => puedeMandar(ej, x, y).ok)
    .map((ej) => `<button data-accion="ejercito-mandar" data-num="${ej.num}" data-x="${x}" data-y="${y}">${EJERCITOS_ROMA.icono} Mandar el ${nombreEjercito(ej)} acá</button>`);
  return botones.length ? `<div class="fila">${botones.join(" ")}</div>` : "";
}

// Si en la zona elegida hay un ejército enemigo en marcha: quién es, a dónde va y el botón para salir a pelearlo
function infoEjercitos() {
  if (!casillaElegida || !vista(casillaElegida.x, casillaElegida.y)) return "";
  return ejercitosEn(casillaElegida.x, casillaElegida.y).map((id) => {
    const m = estado.enemigos[id].marcha;
    const p = puedeCombatirMarcha(id);
    const n = m.llega - estado.turno;
    const enSuTierra = duenoDe(casillaElegida.x, casillaElegida.y) === id;
    const enLaMia = esMia(casillaElegida.x, casillaElegida.y);
    return `<div class="alerta"><h3>⚔️ Ejército ${dePueblo(id)}</h3>
      <p>Marcha hacia <b>${nombreObjetivo(m)}</b> con ~${estimar(m.fuerza)} de fuerza. Llega ${n <= 1 ? "<b>el próximo año</b>" : `en ${n} años`}.
      ${enSuTierra ? "<br><small>Está en su tierra: pelea un poco mejor.</small>" : enLaMia ? "<br><small>Está en tu tierra: tus soldados pelean un poco mejor.</small>" : ""}</p>
      ${p.ok ? "" : `<p class="motivo"><small>${p.motivo}</small></p>`}
      <button data-accion="preparar-combate" data-enemigo="${id}" ${p.ok ? "" : "disabled"}>⚔️ Salir a pelearlo</button></div>`;
  }).join("");
}

// Aviso para las zonas medianas y grandes (lejos de Roma): cuántos hexágonos junta la zona y qué pasa al tomarla
function notaTamanoZona(x, y, queHace) {
  const r = radioZona(x, y);
  if (!r) return "";
  return `<p class="ayuda">📏 <b>Zona ${tamanoZona(x, y).nombre}</b>: lejos de Roma las zonas juntan hasta ${hexagonosBloque(r)} hexágonos.
    Tus ejércitos y exploradores las cruzan más rápido. ${queHace}.</p>`;
}

function infoZona() {
  if (!casillaElegida) {
    return `<p class="ayuda">Tocá una zona del mapa para ver de quién es. En rojo, el territorio de Roma.
      Las zonas oscuras con borde dorado se pueden explorar: un habitante libre va y vuelve contando lo que vio.
      Las zonas que titilan son de pueblos en guerra con vos: mandá un ejército ⚔️ para atacarlas.
      Las rayadas en rojo ya las ocupan tus ejércitos hasta que termine la guerra.</p>`;
  }
  const { x, y } = casillaElegida;
  if (!vista(x, y)) {
    const viaje = estado.exploradores.find((ex) => ex.x === x && ex.y === y);
    if (viaje) return `<h3>🧭 Zona desconocida</h3><p>Tu explorador vuelve en ${viaje.vuelve - estado.turno} año(s).</p>`;
    const p = puedeExplorar(x, y);
    const t = turnosViaje(x, y);
    return `<h3>❓ Zona desconocida</h3>
      <p>Un habitante libre va a explorar y vuelve en <b>${t} año${t > 1 ? "s" : ""}</b>. Mientras viaja, no trabaja.</p>
      ${p.ok ? "" : `<p class="motivo">${p.motivo}</p>`}
      <button data-accion="explorar" ${p.ok && !estado.terminado ? "" : "disabled"}>🧭 Explorar</button>`;
  }
  if (!esTierra(x, y)) return `<h3>🌊 Mar</h3>`;
  const ter = MAPA.terrenos[terreno(x, y)];
  const dueno = duenoDe(x, y);
  const lugar = lugarEn(x, y);
  if (lugar === "roma") return `<h3>👑 ${nombreCapital()}</h3><p>Tu capital. Desde acá salen tus ejércitos.</p>`;
  const col = coloniaEn(x, y);
  if (col) {
    const conq = estado.colonias[col - 1].conquistada;
    const antes = estado.colonias[col - 1].ciudad === undefined ? "capital" : "ciudad";
    return `<h3>${iconoCiudad(col)} ${estado.colonias[col - 1].nombre}</h3><p>${conq ? `Antigua ${antes} ${dePueblo(conq)}, ahora es de Roma` : estado.colonias[col - 1].historica ? "Una ciudad romana desde hace mucho" : "Una ciudad fundada por Roma"}: puede tener todos los edificios que tiene Roma. Comparte con Roma los recursos y los habitantes.</p>
      ${esPuertaRuta(x, y) ? `<p>🐫 Acá empieza la ${RUTAS_COMERCIALES.nombre}: las caravanas te dejan <b>+${RUTAS_COMERCIALES.oro} 💰 por año</b>.</p>` : ""}
      <button data-accion="ver-ciudad" data-ciudad="${col}">🏛️ Ver la ciudad</button>`;
  }
  if (esRutaComercial(x, y)) {
    return `<h3>${ter.icono} ${ter.nombre} · ${RUTAS_COMERCIALES.nombre}</h3>
      <p>Estepas, desiertos y montañas entre el Imperio persa, la India y China. Acá no vive ningún pueblo: solo pasan las caravanas que llevan seda y especias.</p>
      <p class="ayuda">No se puede ocupar ni cruzar con un ejército. A la India y a China solo se llega por mar.
        Si conquistás ${RUTAS_COMERCIALES.puerta.nombre}, donde empieza la ruta, las caravanas te dejan +${RUTAS_COMERCIALES.oro} 💰 por año${tenesRuta() ? " (¡ya es tuya!)" : ""}.</p>`;
  }
  if (!dueno) {
    const p = puedeOcupar(x, y);
    return `<h3>${ter.icono} ${ter.nombre} · tierra de nadie</h3>
      <p>Acá no vive ningún pueblo: no hace falta pelear. Podés ocuparla y pasa a ser territorio romano.<br>
      <small>Cuesta: ${textoCosto(costoOcupar())}${porMar(x, y) ? ` y un ${BARCOS.icono} barco (llega por mar)` : ""}</small></p>
      ${notaTamanoZona(x, y, "Al ocuparla te quedás con todo el bloque de tierra de nadie que la rodea")}
      ${p.ok ? "" : `<p class="motivo"><small>${p.motivo}</small></p>`}
      <button data-accion="ocupar" ${p.ok && !estado.terminado ? "" : "disabled"}>🚩 Ocupar zona</button>`;
  }
  if (dueno === "roma") {
    const p = puedeFundar(x, y);
    const prohibido = FUNDACION.prohibidos.includes(terreno(x, y));
    return `<h3>${ter.icono} ${ter.nombre} · territorio romano</h3>
      ${prohibido ? `<p class="ayuda">No se puede fundar una ciudad en ${ter.nombre.toLowerCase()}.</p>` : `<p>🏘️ Podés fundar una ciudad nueva: ${FUNDACION.lotes} terrenos más para construir.<br>
      <small>Cuesta: ${textoCosto(costoFundar())} y necesita ${FUNDACION.colonos} 👥 habitantes libres.</small></p>
      <p><small>Cerca: ${textoEntorno(x, y)}<br>${Object.keys(ALREDEDORES.edificios).map((t) => `${EDIFICIOS[t].icono} ${EDIFICIOS[t].nombre}: ${textoExtraLugar(x, y, t)}`).join("<br>")}</small></p>
      ${p.ok ? "" : `<p class="motivo"><small>${p.motivo}</small></p>`}
      <button data-accion="fundar" ${p.ok && !estado.terminado ? "" : "disabled"}>🏘️ Fundar ${FUNDACION.nombres[fundadas()] || "ciudad"}</button>`}`;
  }
  // Zona de otro pueblo
  const d = ENEMIGOS[dueno];
  const p = puedeAtacarZona(x, y);
  const capital = lugar === dueno;
  const otra = !capital && ciudadEnemigaEn(x, y);
  const titulo = capital && d.independiente ? `${ICONOS_CIUDAD.independiente} ${d.ciudad}, ciudad independiente`
    : capital ? `${ICONOS_CIUDAD.enemiga} ${d.ciudad}, capital ${dePueblo(dueno)}`
    : otra ? `${ICONOS_CIUDAD.enemiga} ${otra.nombre}, ciudad ${dePueblo(dueno)}`
    : `${ter.icono} ${ter.nombre} ${dePueblo(dueno)}`;
  const bonus = MAPA.bonusTerreno[terreno(x, y)];
  const detalle = capital && d.independiente
    ? `${d.desc} No es de ningún pueblo. Si la tomás, es tuya con sus alrededores y ${verbo(dueno, "te pagan", "te paga")} tributo cada año.`
    : capital
    ? `Si la tomás, ${pueblo(dueno)} se ${verbo(dueno, "rinden", "rinde")} y <b>todo su territorio</b> pasa a ser tuyo, con todas sus ciudades.`
    : otra ? `La defiende la mitad de su ejército con parte de sus murallas. Si la tomás, pasa a ser tuya <b>con las zonas de alrededor</b>, te llevás botín y podés construir en ella.${esPuertaRuta(x, y) ? `<br>🐫 Acá empieza la ${RUTAS_COMERCIALES.nombre}: si es tuya, las caravanas te dejan <b>+${RUTAS_COMERCIALES.oro} 💰 por año</b>.` : ""}<br><small>Ya le tomaste ${ciudadesTomadas(dueno)} de sus ${totalCiudades(dueno)} ciudades. ${textoPaz(dueno)}</small>`
    : `La defiende parte de su ejército${bonus ? ` (${ter.nombre.toLowerCase()}: +${bonus * 100}% de defensa)` : ""}. Si la ganás, queda <b>ocupada</b> (rayada en rojo) hasta que termine la guerra y te llevás algo de botín.`;
  if (esVasallo(dueno)) {
    return `<h3>${titulo.replace(`capital ${dePueblo(dueno)}`, "reino vasallo de Roma")}</h3>
      <p>${textoVasallo(dueno)}</p>${botonVasallaje(dueno)}`;
  }
  const enGuerra = estado.enemigos[dueno].guerra;
  const pd = puedeDeclararGuerra(dueno);
  if (ocupada(x, y)) {
    return `<h3>${titulo}</h3>
      <p>🚩 <b>Ocupada por tus ejércitos.</b> Sigue siendo ${dePueblo(dueno)}, pero la controlás vos hasta que termine la guerra.</p>
      <p class="ayuda">Si ganás la guerra, pasa a ser de Roma. Si firmás la paz blanca o la perdés, vuelve a ser ${dePueblo(dueno)}.
        Tus ejércitos pasan por acá sin pelear. Ya tenés ${plural(ocupadasDe(dueno), "1 zona ocupada", `${ocupadasDe(dueno)} zonas ocupadas`)} ${dePueblo(dueno)}.</p>
      ${botonPaz(dueno)}`;
  }
  const marPosible = enGuerra && porMar(x, y) && costera(x, y);
  return `<h3>${titulo}</h3>
    <p>${detalle}<br><small>Defensa: ~${estimar(defensaZona(x, y))}${capital || otra ? ` · Para quedártela: ${textoCosto(costoZona(x, y))} de poder político (se paga solo si ganás)` : ""}</small></p>
    ${capital ? "" : notaTamanoZona(x, y, otra ? "Si la tomás, te quedás también con el bloque de alrededor" : "Si la ganás, ocupás todo el bloque de una vez")}
    ${enGuerra && !marPosible ? `<p class="ayuda">⚔️ Para atacarla, mandá un ejército: ${estado.ejercitosRoma.length ? "elegí uno en el mapa o tocá el botón de abajo" : "armalo en la pestaña ⚔️ Ejército"}.</p>` : ""}
    ${marPosible && !p.ok ? `<p class="motivo"><small>${p.motivo}</small></p>` : ""}
    ${enGuerra
      ? `${marPosible ? `<button data-accion="preparar" ${p.ok && !estado.terminado ? "" : "disabled"}>⛵ Atacar por mar desde ${nombreCapital()}</button>` : ""}
         ${botonPaz(dueno)}`
      : esAliado(dueno) ? `<p class="ayuda">🤝 Son tus aliados. Los regalos se hacen en la pestaña 🗺️ Vecinos.</p>`
      : `<p class="ayuda">Estás en paz con ellos. Para atacar, primero declarales la guerra.</p>
         ${pd.ok ? "" : `<p class="motivo"><small>${pd.motivo}</small></p>`}
         <button data-accion="guerra" data-enemigo="${dueno}" ${estado.terminado || !pd.ok ? "disabled" : ""}>⚔️ Declarar guerra: ${costoGuerra(dueno).poder} ⚖️</button>
         ${botonAlianza(dueno)}`}
    ${esAliado(dueno) ? "" : `<p class="ayuda"><small>${textoRelacion(dueno)}</small></p>`}
    
    ${d.independiente ? "" : botonVasallaje(dueno)}`;
}

// ---------- Árbol de tecnologías ----------

const ARBOL = { anchoCol: 200, anchoNodo: 168, altoNodo: 64, altoFila: 78, arriba: 34 };

// Período que se está mirando en el árbol (null = el período actual)
let periodoVisto = null;
const periodoEnArbol = () => (periodoVisto === null ? periodoActual() : Math.min(periodoVisto, periodoActual()));

// Tecnologías de un período
const tecsDe = (per) => Object.keys(TECNOLOGIAS).filter((id) => periodoTec(id) === per);

// Flechas dentro de un período: [de, a]
function flechasArbol(per) {
  const f = [];
  for (const id of tecsDe(per)) {
    for (const r of TECNOLOGIAS[id].requiere || []) if (periodoTec(r) === per) f.push([r, id]);
  }
  return f;
}

// Cuántas flechas se cruzan con este orden (fila de cada tecnología)
function crucesArbol(fila, f) {
  let n = 0;
  for (let i = 0; i < f.length; i++) {
    for (let j = i + 1; j < f.length; j++) {
      const [a, b] = f[i], [c, d] = f[j];
      if (columnaTec(a) !== columnaTec(c) || columnaTec(b) !== columnaTec(d)) continue;
      if ((fila[a] - fila[c]) * (fila[b] - fila[d]) < 0) n++;
    }
  }
  return n;
}

const disposicionesGuardadas = {};

// Calcula dónde va cada tecnología de un período: columna según lo que requiere
// y fila elegida para que las ramas no se crucen. Prueba varias veces acomodando
// cada tecnología a la altura promedio de sus vecinas y se queda con el mejor orden.
function disposicionArbol(per) {
  if (disposicionesGuardadas[per]) return disposicionesGuardadas[per];
  const flechas = flechasArbol(per);
  const columnas = [];
  for (const id of tecsDe(per)) {
    const c = columnaTec(id);
    (columnas[c] = columnas[c] || []).push(id);
  }
  const maxFilas = Math.max(...columnas.map((c) => c.length));
  const padres = {}, hijos = {};
  for (const [r, id] of flechas) {
    (padres[id] = padres[id] || []).push(r);
    (hijos[r] = hijos[r] || []).push(id);
  }

  const fila = {};
  const ubicar = (ids) => {
    const corrida = (maxFilas - ids.length) / 2;
    ids.forEach((id, i) => (fila[id] = corrida + i));
  };
  const promedio = (id, vecinas) =>
    vecinas && vecinas.length ? vecinas.reduce((s, x) => s + fila[x], 0) / vecinas.length : fila[id];
  const ordenar = (ids, vecinasDe) => {
    const valor = {};
    ids.forEach((id) => (valor[id] = promedio(id, vecinasDe[id])));
    ids.sort((a, b) => valor[a] - valor[b]);   // si empatan, queda el orden de los datos
    ubicar(ids);
  };

  columnas.forEach(ubicar);
  let mejor = { ...fila }, menosCruces = crucesArbol(fila, flechas);
  for (let vuelta = 0; vuelta < 8 && menosCruces > 0; vuelta++) {
    for (let c = 1; c < columnas.length; c++) ordenar(columnas[c], padres);
    const n = crucesArbol(fila, flechas);
    if (n < menosCruces) { menosCruces = n; mejor = { ...fila }; }
    for (let c = columnas.length - 2; c >= 0; c--) ordenar(columnas[c], hijos);
  }

  // Si el período tiene filas fijas en los datos, se usan esas
  let filas = maxFilas;
  if (tecsDe(per).every((id) => TECNOLOGIAS[id].fila !== undefined)) {
    mejor = {};
    for (const id of tecsDe(per)) mejor[id] = TECNOLOGIAS[id].fila;
    filas = 1 + Math.max(...Object.values(mejor));
    menosCruces = crucesArbol(mejor, flechas);
  }

  const pos = {};
  for (const id in mejor) {
    pos[id] = { x: columnaTec(id) * ARBOL.anchoCol + 16, y: ARBOL.arriba + mejor[id] * ARBOL.altoFila };
  }
  disposicionesGuardadas[per] = { pos, flechas, columnas: columnas.length, alto: ARBOL.arriba + filas * ARBOL.altoFila, cruces: menosCruces };
  return disposicionesGuardadas[per];
}

// Qué edificios y tropas destraba una tecnología
function destraba(id) {
  const cosas = [];
  for (const t in EDIFICIOS) if (EDIFICIOS[t].requiere === id) cosas.push(EDIFICIOS[t]);
  for (const t in UNIDADES) if (UNIDADES[t].requiere === id) cosas.push(UNIDADES[t]);
  return cosas;
}

function estadoTec(id) {
  if (tiene(id)) return "hecha";
  if (periodoTec(id) > periodoActual()) return "futuro";
  if ((TECNOLOGIAS[id].requiere || []).every(tiene)) return puedeInvestigar(id).ok ? "alcanzable" : "disponible";
  return "bloqueada";
}

function dibujarArbol() {
  const per = periodoEnArbol();
  const { pos, flechas, columnas, alto } = disposicionArbol(per);
  const camino = estado.meta ? faltanPara(estado.meta) : [];
  const ancho = columnas * ARBOL.anchoCol;
  const cierre = tecCierre(per);
  if (tecElegida && periodoTec(tecElegida) !== per) tecElegida = null;

  // Botones de los períodos: se pueden mirar los anteriores; los que vienen están cerrados
  let botones = "";
  PERIODOS.forEach((p, i) => {
    const futuro = i > periodoActual();
    botones += `<button data-accion="ver-periodo" data-periodo="${i}" class="${i === per ? "activa" : ""}" ${futuro ? "disabled" : ""}
      title="${futuro ? "Todavía no llegaste a este período" : ""}">${futuro ? "🔒" : p.icono} ${p.nombre}${i === periodoActual() ? " <small>(ahora)</small>" : ""}</button>`;
  });

  let eras = "";
  for (let c = 0; c < columnas; c++) {
    eras += `<div class="era" style="left:${c * ARBOL.anchoCol}px;width:${ARBOL.anchoCol}px">${PERIODOS[per].eras[c] || ""}</div>`;
  }

  let lineas = "";
  for (const [r, id] of flechas) {
    const a = pos[r], b = pos[id];
    const x1 = a.x + ARBOL.anchoNodo, y1 = a.y + ARBOL.altoNodo / 2;
    const x2 = b.x, y2 = b.y + ARBOL.altoNodo / 2;
    const medio = (x1 + x2) / 2;
    const clase = tiene(id) ? "hecha" : camino.includes(id) ? "camino" : tiene(r) ? "abierta" : "";
    lineas += `<path class="${clase}" d="M${x1},${y1} C${medio},${y1} ${medio},${y2} ${x2},${y2}" />`;
  }

  let nodos = "";
  for (const id of tecsDe(per)) {
    const t = TECNOLOGIAS[id];
    const est = estadoTec(id);
    const enCamino = camino.includes(id);
    const clases = ["nodo-tec", est, enCamino ? "en-camino" : "", id === estado.meta ? "meta" : "",
      id === tecElegida ? "elegida" : "", id === cierre ? "cierre" : ""].join(" ");
    const iconos = destraba(id).map((d) => d.icono).join("");
    const extra = id === cierre ? `<span class="nodo-destraba">➡ ${PERIODOS[per + 1].icono} ${PERIODOS[per + 1].nombre}</span>` : iconos ? `<span class="nodo-destraba">${iconos}</span>` : "";
    nodos += `
      <div class="${clases}" data-tech="${id}" style="left:${pos[id].x}px;top:${pos[id].y}px;width:${ARBOL.anchoNodo}px;height:${ARBOL.altoNodo}px">
        <div class="nodo-icono">${est === "hecha" ? "✅" : t.icono}</div>
        <div class="nodo-texto">
          <b>${t.nombre}</b>
          <small>${est === "hecha" ? "Investigada" : t.costo + " 💡"}${id === estado.meta ? " · 🎯 meta" : ""}</small>
          ${extra}
        </div>
      </div>`;
  }

  // Al redibujar, el árbol se queda donde lo habías dejado
  const viejo = document.querySelector(".arbol-scroll");
  const corrido = viejo && viejo.dataset.periodo === String(per) ? viejo.scrollLeft : 0;
  $("arbol").innerHTML = `
    <nav class="periodos">${botones}</nav>
    ${per < periodoActual() ? `<p class="ayuda centrado">Estás mirando un período que ya pasó.</p>` : ""}
    <div class="arbol-scroll" data-periodo="${per}">
      <div class="arbol-lienzo" style="width:${ancho}px;height:${alto}px">
        ${eras}
        <svg width="${ancho}" height="${alto}">${lineas}</svg>
        ${nodos}
      </div>
    </div>`;
  document.querySelector(".arbol-scroll").scrollLeft = corrido;
  $("arbol-info").innerHTML = infoTec();
}

function infoTec() {
  const ciencia = `<p class="ayuda">Tenés <b>${Math.floor(estado.rec.ciencia)} 💡</b> (${signo(balance().ciencia)} por año).
    ${estado.meta ? `🎯 Meta: <b>${TECNOLOGIAS[estado.meta].nombre}</b>.` : "Sin meta elegida."}</p>`;
  if (!tecElegida) {
    return `${tarjetaPeriodo()}<p class="ayuda">Tocá una tecnología para ver qué da. Podés investigarla ya o ponerla como <b>🎯 meta</b>:
      las del camino se investigan solas apenas te alcance el conocimiento.</p>${ciencia}`;
  }
  const t = TECNOLOGIAS[tecElegida];
  const est = estadoTec(tecElegida);
  const cosas = destraba(tecElegida);
  const per = PERIODOS[periodoTec(tecElegida)];
  let html = `<h3>${t.icono} ${t.nombre} <small>· ${per.icono} ${per.nombre}, ${per.eras[columnaTec(tecElegida)] || ""}</small></h3><p>${t.desc}</p>`;
  if (cosas.length) html += `<p>Destraba: ${cosas.map((c) => `${c.icono} ${c.nombre}`).join(", ")}</p>`;
  if (t.requiere) html += `<p><small>Requiere: ${t.requiere.map((r) => `${tiene(r) ? "✅" : "❌"} ${TECNOLOGIAS[r].nombre}`).join(" · ")}</small></p>`;
  if (est === "hecha") return html + `<p class="bien">✅ Ya la tenés.</p>` + ciencia;

  const camino = faltanPara(tecElegida);
  const total = camino.reduce((s, id) => s + TECNOLOGIAS[id].costo, 0);
  if (camino.length > 1) {
    html += `<p><small>Para llegar hay que investigar ${camino.length} tecnologías: ${camino.map((id) => TECNOLOGIAS[id].nombre).join(" → ")}. En total: <b>${total} 💡</b>.</small></p>`;
  }
  const p = puedeInvestigar(tecElegida);
  const esMeta = estado.meta === tecElegida;
  html += `<div class="fila">
    <button data-accion="investigar" data-tech="${tecElegida}" ${p.ok ? "" : "disabled"}>💡 Investigar ya (${t.costo} 💡)</button>
    ${esMeta ? `<button data-accion="meta" data-tech="" class="claro">Quitar meta</button>`
             : `<button data-accion="meta" data-tech="${tecElegida}">🎯 Poner como meta</button>`}
  </div>`;
  if (!p.ok) html += `<p class="motivo"><small>${p.motivo}</small></p>`;
  return html + ciencia;
}

// Período actual y qué falta para pasar al siguiente
function tarjetaPeriodo() {
  const act = PERIODOS[periodoActual()];
  const sig = PERIODOS[periodoActual() + 1];
  let html = `<div class="tarjeta-periodo"><b>${act.icono} ${act.nombre}</b> <small>· sos ${act.titulo}</small>`;
  if (!sig) return html + `<br><small>Llegaste al último período. ¡Roma es un imperio!</small></div>`;
  const reqs = requisitosPeriodo();
  html += `<p>Para pasar a ${articulo(periodoActual() + 1)} <b>${sig.icono} ${sig.nombre}</b> necesitás:</p><ul class="requisitos">`;
  html += reqs.map((r) => `<li>${r.ok ? "✅" : "⬜"} ${r.texto}</li>`).join("");
  html += `</ul>${sig.bonus ? `<p><small>Además te da: ${sig.bonus}</small></p>` : ""}
    <button data-accion="avanzar-periodo" class="ancho" ${puedeAvanzarPeriodo() && !estado.terminado ? "" : "disabled"}>${sig.icono} Proclamar ${articulo(periodoActual() + 1)} ${sig.nombre}</button></div>`;
  return html;
}

function cambiarVista(v) {
  vistaActual = v;
  document.querySelectorAll(".vistas button").forEach((b) => b.classList.toggle("activa", b.dataset.vista === v));
  $("vista-ciudad").classList.toggle("oculto", v !== "ciudad");
  $("vista-mapa").classList.toggle("oculto", v !== "mapa");
  $("vista-arbol").classList.toggle("oculto", v !== "arbol");
  if (v === "mapa") pintarMapa();
}

function dibujarLog() {
  $("log").innerHTML = estado.log.map((l) => `<li class="${l.clase}">${l.texto}</li>`).join("");
}

function dibujarTodo() {
  const per = PERIODOS[periodoActual()];
  $("titulo").textContent = `${per.icono} ${per.titulo}`;
  document.title = `Imperium – ${per.titulo}`;
  dibujarRecursos();
  dibujarCiudad();
  dibujarMapa();
  dibujarArbol();
  cambiarVista(vistaActual);
  dibujarPanel();
  dibujarLog();
  dibujarMarcador();
  $("btn-turno").disabled = estado.terminado;

  // Botón de inmigración: muestra el precio y, si no se puede, por qué
  const inm = puedeInmigracion();
  const boton = $("btn-inmigracion");
  boton.disabled = estado.terminado || !inm.ok;
  boton.innerHTML = `📣 Incitar inmigración <small>(${INMIGRACION.costo.oro} 💰 → +${INMIGRACION.habitantes} 👥)</small>` +
    (inm.ok ? "" : `<br><small>${inm.motivo}</small>`);
}

// Cuadro de cómo va cada guerra (de -100% a +100%). Empieza abajo a la derecha,
// pero se puede arrastrar desde su título a cualquier lugar (y se acuerda dónde lo dejaste).
const LUGAR_MARCADOR = "imperium-lugar-marcador";

// Lo pone en (x, y) sin que se salga de la pantalla
function ubicarMarcador(caja, x, y) {
  const maxX = Math.max(0, innerWidth - caja.offsetWidth), maxY = Math.max(0, innerHeight - caja.offsetHeight);
  caja.style.left = `${Math.max(0, Math.min(maxX, x))}px`;
  caja.style.top = `${Math.max(0, Math.min(maxY, y))}px`;
  caja.style.right = "auto";
  caja.style.bottom = "auto";
}

function prepararArrastreMarcador(caja) {
  if (caja.dataset.arrastrable) return;
  caja.dataset.arrastrable = "1";
  let arr = null;
  caja.addEventListener("pointerdown", (ev) => {
    if (!ev.target.closest("h4") || ev.button !== 0) return;
    const r = caja.getBoundingClientRect();
    arr = { dx: ev.clientX - r.left, dy: ev.clientY - r.top };
    caja.setPointerCapture(ev.pointerId);
    caja.classList.add("arrastrando");
    ev.preventDefault();
  });
  caja.addEventListener("pointermove", (ev) => {
    if (arr) ubicarMarcador(caja, ev.clientX - arr.dx, ev.clientY - arr.dy);
  });
  const soltar = () => {
    if (!arr) return;
    arr = null;
    caja.classList.remove("arrastrando");
    try { localStorage.setItem(LUGAR_MARCADOR, JSON.stringify({ x: parseFloat(caja.style.left), y: parseFloat(caja.style.top) })); } catch (e) { /* sin lugar para guardar: no pasa nada */ }
  };
  caja.addEventListener("pointerup", soltar);
  caja.addEventListener("pointercancel", soltar);
  // Si achicás la ventana, que no quede afuera
  addEventListener("resize", () => { if (caja.style.left) ubicarMarcador(caja, parseFloat(caja.style.left), parseFloat(caja.style.top)); });
}

// Vuelve a ponerlo donde lo dejaste la última vez
function lugarGuardadoMarcador(caja) {
  if (caja.style.left) return ubicarMarcador(caja, parseFloat(caja.style.left), parseFloat(caja.style.top));
  try {
    const l = JSON.parse(localStorage.getItem(LUGAR_MARCADOR));
    if (l && isFinite(l.x) && isFinite(l.y)) ubicarMarcador(caja, l.x, l.y);
  } catch (e) { /* lugar guardado roto: queda abajo a la derecha */ }
}

function dibujarMarcador() {
  let caja = $("marcador-guerra");
  if (!caja) {   // por si el navegador tenía guardada una página vieja sin el cuadro
    caja = document.createElement("div");
    caja.id = "marcador-guerra";
    document.body.appendChild(caja);
  }
  prepararArrastreMarcador(caja);
  const guerras = soloMapa || estado.terminado ? [] : guerrasActivas();
  caja.classList.toggle("oculto", !guerras.length);
  if (!guerras.length) return;
  caja.innerHTML = `<h4 title="Arrastrá desde acá para moverlo">⚔️ Cómo va la guerra <span class="agarre">✥</span></h4><small class="ayuda">Tocá una guerra para negociar.</small>` + guerras.map((id) => {
    const p = marcador(id);
    const clase = p > 0 ? "ganando" : p < 0 ? "perdiendo" : "empatando";
    // La barra sale del medio: a la derecha (verde) si vas ganando, a la izquierda (roja) si vas perdiendo
    let nota = "";
    if (estado.enemigos[id].propuesta) nota = "📜 ¡Te ofrecen la paz!";
    else if (p >= PAZ.exigir) nota = "🏆 ¡Ganaste! Podés exigir.";
    else if (p >= PAZ.pazBlanca) nota = "🕊️ Aceptan la paz blanca.";
    else if (p <= PAZ.aviso) nota = `⚠️ Si llega a -${PAZ.exigir}%, saquean la Regia y perdés.`;
    return `<button class="guerra" data-accion="ver-guerra" data-enemigo="${id}" title="Sube cuando ganás batallas, zonas y ciudades; baja cuando perdés. Tocá para negociar.">
      <div class="renglon"><span>${ENEMIGOS[id].icono} ${ENEMIGOS[id].nombre}</span>
        <b class="${clase}">${textoMarcador(p)}</b></div>
      ${barraMarcador(p)}${nota ? `<small class="nota ${p <= PAZ.aviso ? "perdiendo" : ""}">${nota}</small>` : ""}</button>`;
  }).join("");
  lugarGuardadoMarcador(caja);
}

$("btn-inmigracion").addEventListener("click", () => {
  incitarInmigracion();
  trasAccion();
});

// ---------- Ventanas (ataque y fin de partida) ----------

function abrirModal(html) {
  $("modal-caja").innerHTML = html;
  $("modal").classList.remove("oculto");
}
const cerrarModal = () => $("modal").classList.add("oculto");

function prepararAtaque(x, y) {
  const id = duenoDe(x, y);
  const d = ENEMIGOS[id];
  const otra = ciudadEnemigaEn(x, y);
  const nombre = esCapital(x, y) === id ? d.ciudad : otra ? otra.nombre : `una zona ${dePueblo(id)}`;
  let filas = "";
  for (const u in UNIDADES) {
    if (listos(u) === 0) continue;
    const descansan = estado.ejercito[u] - listos(u);
    filas += `<label class="fila-envio">${UNIDADES[u].icono} ${UNIDADES[u].nombre} (listos ${listos(u)}${descansan ? `, ${descansan} descansando` : ""})
      <input type="number" min="0" max="${listos(u)}" value="${listos(u)}" data-envio="${u}"></label>`;
  }
  abrirModal(`
    <h2>${d.icono} Atacar ${nombre}</h2>
    <p>¿Cuántos soldados mandás? Los que se quedan siguen defendiendo Roma y pueden atacar otra zona este mismo año. Los que pelean descansan hasta el año que viene.</p>
    <p><small>${esCapital(x, y) === id || otra ? `Si ganás, pagás ${textoCosto(costoZona(x, y))} de poder político para quedarte con ${otra ? "la ciudad y sus alrededores" : "todo su territorio"}.` : "Si ganás, la zona queda ocupada (rayada) hasta que termine la guerra."}</small></p>
    ${porMar(x, y) ? `<p>${BARCOS.icono} <b>Por mar:</b> tenés ${barcosListos()} barco${barcosListos() === 1 ? "" : "s"} listo${barcosListos() === 1 ? "" : "s"}, que llevan hasta <b>${barcosListos() * BARCOS.lleva}</b> soldados.</p>` : ""}
    ${costera(x, y) && flotaLista() ? `<p>${BARCOS_GUERRA.icono} <b>Desde el mar</b> te acompañan ${flotaLista()} ${(flotaLista() === 1 ? BARCOS_GUERRA.nombre : BARCOS_GUERRA.plural).toLowerCase()}: suman <b>${Math.round(ataqueNaval(x, y))}</b> de ataque.</p>` : ""}
    ${filas}
    ${listos("general") || listos("granGeneral") ? `<label class="fila-envio" title="Si ganan, no descansan y pueden seguir avanzando este año. Cuesta ${MARCHA_FORZADA.comida} 🌾 por soldado y pelean ${MARCHA_FORZADA.cansancio * 100}% peor por el cansancio.">
      <span>🥾 <b>Marcha forzada</b> <small>(${textoMarchas()})</small></span>
      <input type="checkbox" id="marcha-forzada"></label>
      <p class="ayuda"><small>Con un ⭐ General al frente, si ganan no descansan: pueden seguir avanzando hasta ${MARCHA_FORZADA.maximo} zonas más ese año. Después la tropa descansa ${MARCHA_FORZADA.descanso} años antes de volver a hacerlo (con un 🌟 Gran general, ${MARCHA_FORZADA.descansoGran === 1 ? "un año sí y otro no" : MARCHA_FORZADA.descansoGran + " años"}). Cuesta ${MARCHA_FORZADA.comida} 🌾 por soldado y pelean ${MARCHA_FORZADA.cansancio * 100}% peor por el cansancio.</small></p>` : ""}
    <p id="comparacion"></p>
    <div class="fila centrado">
      <button data-accion="atacar" data-x="${x}" data-y="${y}">⚔️ ¡A la carga!</button>
      <button data-accion="cerrar" class="claro">Cancelar</button>
    </div>`);
  actualizarComparacion(x, y);
  document.querySelectorAll("[data-envio], #marcha-forzada").forEach((inp) => inp.addEventListener("input", () => actualizarComparacion(x, y)));
}

// Ventana para formar un ejército nuevo (num = null) o sumarle soldados a uno (num = su número)
function ventanaTropas(num) {
  const ej = num === null ? null : ejercitoNum(num);
  if (num !== null && !ej) return;
  let filas = "";
  for (const u in UNIDADES) {
    if (listos(u) === 0) continue;
    const descansan = estado.ejercito[u] - listos(u);
    filas += `<label class="fila-envio">${UNIDADES[u].icono} ${UNIDADES[u].nombre} (listos ${listos(u)}${descansan ? `, ${descansan} descansando` : ""})
      <input type="number" min="0" max="${listos(u)}" value="${listos(u)}" data-envio="${u}"></label>`;
  }
  abrirModal(`
    <h2>${EJERCITOS_ROMA.icono} ${ej ? `Sumar soldados al ${nombreEjercito(ej)}` : "Formar un ejército"}</h2>
    <p>${ej ? "Los soldados que elijas dejan Roma y se suman a este ejército." : `¿Cuántos soldados salen? El ejército aparece en ${nombreCapital()} y avanza ${EJERCITOS_ROMA.pasos} zonas por año (una más si va un ⭐ General).`}
      Los que se quedan siguen defendiendo Roma.</p>
    ${filas}
    <p id="comparacion"></p>
    <div class="fila centrado">
      <button data-accion="${ej ? "ejercito-reforzar" : "ejercito-formar"}" ${ej ? `data-num="${ej.num}"` : ""}>${ej ? "➕ Sumar" : "⚔️ Formar ejército"}</button>
      <button data-accion="cerrar" class="claro">Cancelar</button>
    </div>`);
  const contar = () => {
    const envio = leerEnvio();
    const total = totalEnvio(envio);
    $("comparacion").innerHTML = `Salen <b>${total}</b> soldados · ataque <b>${Math.round(poderAtaque(envio))}</b>`;
    document.querySelector('#modal [data-accion^="ejercito-"]').disabled = total === 0;
  };
  contar();
  document.querySelectorAll("[data-envio]").forEach((inp) => inp.addEventListener("input", contar));
}

// Ventana para salir a pelear contra un ejército enemigo que marcha hacia vos
function prepararCombate(id) {
  const m = estado.enemigos[id].marcha;
  let filas = "";
  for (const u in UNIDADES) {
    if (listos(u) === 0) continue;
    const descansan = estado.ejercito[u] - listos(u);
    filas += `<label class="fila-envio">${UNIDADES[u].icono} ${UNIDADES[u].nombre} (listos ${listos(u)}${descansan ? `, ${descansan} descansando` : ""})
      <input type="number" min="0" max="${listos(u)}" value="${listos(u)}" data-envio="${u}"></label>`;
  }
  abrirModal(`
    <h2>${ENEMIGOS[id].icono} Salir al encuentro ${dePueblo(id)}</h2>
    <p>Su ejército marcha hacia ${nombreObjetivo(m)}. Si lo derrotás en el camino, no llega: los que sobreviven vuelven a su casa y tardan años en volver a atacar.
      Si perdés, siguen marchando (un poco más débiles).</p>
    <p><small>Los que se quedan siguen defendiendo. Los que pelean descansan hasta el año que viene.</small></p>
    ${filas}
    <p id="comparacion"></p>
    <div class="fila centrado">
      <button data-accion="combatir" data-enemigo="${id}">⚔️ ¡A la carga!</button>
      <button data-accion="cerrar" class="claro">Cancelar</button>
    </div>`);
  const comparar = () => {
    const envio = leerEnvio();
    const mio = ataqueContraMarcha(id, envio), suyo = fuerzaMarchaEn(id);
    let total = 0;
    for (const u in envio) total += envio[u];
    const consejo = mio > suyo * 1.3 ? `<span class="bien">Tenés clara ventaja.</span>`
      : mio > suyo * 0.9 ? `<span>Pelea pareja: puede salir para cualquier lado.</span>`
      : `<span class="mal">Muy arriesgado: ellos son más fuertes.</span>`;
    $("comparacion").innerHTML = `Tu ataque: <b>${Math.round(mio)}</b> contra su ejército: <b>~${estimar(suyo)}</b><br>${consejo}`;
    document.querySelector('#modal [data-accion="combatir"]').disabled = total === 0;
  };
  comparar();
  document.querySelectorAll("[data-envio]").forEach((inp) => inp.addEventListener("input", comparar));
}

// Texto corto de cuándo se puede hacer la marcha forzada
function textoMarchas() {
  if (marchoEsteAnio()) return marchasQuedan() ? `te quedan ${marchasQuedan()} este año` : "ya no te quedan este año";
  const comun = anioProximaMarcha(false), gran = anioProximaMarcha(true);
  if (estado.turno >= comun) return "lista para usar";
  if (listos("granGeneral") && estado.turno >= gran) return `lista solo si va el 🌟 Gran general; sin él, desde el año ${comun}`;
  return `la tropa descansa: lista en el año ${listos("granGeneral") ? gran : comun}`;
}

// ¿Está tildada la marcha forzada en la ventana de ataque?
const marchaTildada = () => !!($("marcha-forzada") && $("marcha-forzada").checked);

function leerEnvio() {
  const envio = {};
  document.querySelectorAll("[data-envio]").forEach((inp) => {
    envio[inp.dataset.envio] = Math.max(0, Math.min(+inp.max, Math.floor(+inp.value || 0)));
  });
  return envio;
}

function actualizarComparacion(x, y) {
  const envio = leerEnvio();
  const forzada = marchaTildada();
  const pm = forzada ? puedeMarchaForzada(envio) : { ok: true };
  const mio = poderAtaque(envio, x, y) * (forzada && pm.ok ? 1 - MARCHA_FORZADA.cansancio : 1);
  const suyo = defensaZona(x, y, envio.catapulta || 0);
  let consejo;
  if (mio > suyo * 1.3) consejo = `<span class="bien">Tenés clara ventaja.</span>`;
  else if (mio > suyo * 0.9) consejo = `<span>Pelea pareja: puede salir para cualquier lado.</span>`;
  else consejo = `<span class="mal">Muy arriesgado: ellos son más fuertes.</span>`;
  let total = 0;
  for (const u in envio) total += envio[u];
  const lugar = porMar(x, y) ? barcosListos() * BARCOS.lleva : Infinity;
  if (total > lugar) consejo = `<span class="mal">No entran en los barcos: podés mandar hasta ${lugar} soldados.</span>`;
  if (forzada) consejo += pm.ok ? `<br>🥾 La marcha forzada cuesta ${costoMarcha(envio).comida} 🌾.` : `<br><span class="mal">🥾 ${pm.motivo}</span>`;
  const boton = document.querySelector('#modal [data-accion="atacar"]');
  if (boton) boton.disabled = total === 0 || total > lugar || (forzada && !pm.ok);
  $("comparacion").innerHTML = `Tu ataque: <b>${Math.round(mio)}</b> contra su defensa: <b>~${estimar(suyo)}</b>${porMar(x, y) ? ` · ${BARCOS.icono} usás ${Math.ceil(total / BARCOS.lleva)}` : ""}<br>${consejo}`;
}

function mostrarFin() {
  if (estado.resultado === "conquista") {
    const d = ENEMIGOS[estado.conquistadoPor];
    if (estado.rendicion) {
      abrirModal(`<h2>¡Saquearon la Regia! 💀</h2><p>${d ? mayuscula(pueblo(estado.conquistadoPor)) : "Tus enemigos"} te ganaron la guerra que ellos empezaron (el marcador llegó a -${PAZ.exigir}%): entraron en Roma, saquearon la Regia y Roma cayó al instante, después de ${estado.turno} años.</p>
      <p><small>Para que no pase: mirá el cuadro de la guerra y, si vas perdiendo feo, pedí la paz blanca a tiempo (aunque tengas que pagar).</small></p>
      <div class="fila centrado"><button data-accion="nueva">Jugar de nuevo</button>${botonPartidas()}</div>`);
      return;
    }
    abrirModal(`<h2>¡Roma ha caído! 💀</h2><p>${d ? `${mayuscula(pueblo(estado.conquistadoPor))} ${verbo(estado.conquistadoPor, "llegaron", "llegó")} con un ejército mucho más grande que tus defensas, ${verbo(estado.conquistadoPor, "arrasaron", "arrasó")} con todo y ${verbo(estado.conquistadoPor, "tomaron", "tomó")}` : "Los enemigos llegaron con un ejército mucho más grande que tus defensas, arrasaron con todo y tomaron"} ${nombreCapital()} después de ${estado.turno} años.</p>
    <p><small>Para que no pase: entrená soldados, construí una muralla y mirá los avisos de ejércitos en camino.</small></p>
    <div class="fila centrado"><button data-accion="nueva">Jugar de nuevo</button>${botonPartidas()}</div>`);
    return;
  }
  if (estado.resultado === "descontento") {
    abrirModal(`<h2>¡Revuelta en Roma! 🔥</h2><p>El apoyo del pueblo se desplomó (llegó a ${APOYO.derrocado} o menos). Hartos de tu gobierno, asaltaron el palacio y te echaron del trono después de ${estado.turno} años.</p>
    <div class="fila centrado"><button data-accion="nueva">Jugar de nuevo</button>${botonPartidas()}</div>`);
    return;
  }
  const h = etapa();
  abrirModal(`<h2>¡Ave, ${PERIODOS[periodoActual()].titulo}! 🏆</h2><p>${h ? `${h.icono} <b>${h.nombre}</b>: ¡cumpliste el objetivo en ${estado.turno} año${estado.turno === 1 ? "" : "s"} (en el año ${textoAnio()})! ${h.victoria}`
    : `Sometiste a todos los pueblos del Mediterráneo en ${estado.turno} años. Roma domina el <i>Mare Nostrum</i>.`}</p>
    <p>Podés seguir jugando esta partida, o guardarla para volver a ella cuando quieras y empezar otra.</p>
    <div class="fila centrado"><button data-accion="seguir">🏛️ Seguir jugando</button>
    <button data-accion="guardar-y-nueva" class="claro">💾 Guardarla y empezar otra</button></div>`);
}

// ---------- Clics ----------

function tocarLote(i) {
  if (moviendo !== null) {
    // Segundo toque del botón "Mover": se lleva el edificio a este terreno
    if (moverLote(ciudadVista, moviendo, i)) loteElegido = i;
    moviendo = null;
    pestania = "construir";
    trasAccion();
    return;
  }
  loteElegido = loteElegido === i ? null : i;
  pestania = "construir";
  dibujarTodo();
}

function trasAccion() {
  revisarFin();   // por ejemplo, una acción o una derrota que deja el apoyo por el piso
  guardar();
  dibujarTodo();
  if (estado.terminado) mostrarFin();
}

// ---------- Arrastrar el árbol con el mouse ----------
// Apretás en cualquier parte del árbol y movés: se corre de costado (y la página para arriba o abajo).
// Si moviste el mouse, al soltar no cuenta como clic en una tecnología.
let arrastre = null;
$("arbol").addEventListener("pointerdown", (ev) => {
  const caja = ev.target.closest(".arbol-scroll");
  if (!caja || ev.button !== 0 || ev.pointerType === "touch") return;
  arrastre = { caja, x: ev.clientX, y: ev.clientY, movido: false };
  ev.preventDefault();   // que no se seleccione texto
});
window.addEventListener("pointermove", (ev) => {
  if (!arrastre) return;
  const dx = ev.clientX - arrastre.x, dy = ev.clientY - arrastre.y;
  if (!arrastre.movido && Math.abs(dx) + Math.abs(dy) < 5) return;
  arrastre.movido = true;
  arrastre.caja.classList.add("arrastrando");
  arrastre.caja.scrollLeft -= dx;
  window.scrollBy(0, -dy);
  arrastre.x = ev.clientX;
  arrastre.y = ev.clientY;
});
window.addEventListener("pointerup", () => {
  if (!arrastre) return;
  arrastre.caja.classList.remove("arrastrando");
  if (arrastre.movido) {
    // el clic que llega justo después de soltar se ignora
    const tragar = (e) => { e.stopPropagation(); e.preventDefault(); };
    window.addEventListener("click", tragar, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", tragar, { capture: true }), 100);
  }
  arrastre = null;
});

document.addEventListener("click", (ev) => {
  // Casilla del mapa
  const cas = ev.target.closest(".casilla");
  if (cas) {
    const x = +cas.dataset.x, y = +cas.dataset.y;
    const misma = casillaElegida && casillaElegida.x === x && casillaElegida.y === y;
    casillaElegida = misma ? null : { x, y };
    dibujarMapa();
    return;
  }
  // Tecnología del árbol
  const nodo = ev.target.closest(".nodo-tec");
  if (nodo) {
    tecElegida = tecElegida === nodo.dataset.tech ? null : nodo.dataset.tech;
    dibujarArbol();
    return;
  }
  const btn = ev.target.closest("button[data-accion], button[data-pestania], button[data-vista]");
  if (!btn) return;
  if (btn.dataset.pestania) { pestania = btn.dataset.pestania; dibujarPanel(); return; }
  if (btn.dataset.vista) { cambiarVista(btn.dataset.vista); return; }
  const d = btn.dataset;
  if (d.accion === "filtro") { filtros[pestania].ver = d.valor; dibujarPanel(); return; }
  switch (d.accion) {
    case "explorar": if (casillaElegida) explorar(casillaElegida.x, casillaElegida.y); break;
    case "explorar-varias": {
      if (!varias) return;
      explorarVarias([...varias].map((i) => ({ x: i % MAPA_ANCHO, y: Math.floor(i / MAPA_ANCHO) })));
      modoVarias(null);
      break;
    }
    case "ocupar-varias": {
      if (!varias) return;
      const r = ocuparVarias([...varias].map((i) => ({ x: i % MAPA_ANCHO, y: Math.floor(i / MAPA_ANCHO) })));
      modoVarias(null);
      if (r.fallan) {
        trasAccion();
        abrirModal(`<h2>🚩 Ocupaste ${r.ocupadas} ${r.ocupadas === 1 ? "zona" : "zonas"}</h2>
          <p>${r.fallan} no se ${r.fallan === 1 ? "pudo" : "pudieron"} ocupar: ${r.motivo}</p><button data-accion="cerrar">Seguir</button>`);
        return;
      }
      break;
    }
    case "explorar-todos": {
      const salen = mandarTodosExploradores();
      modoVarias(null);
      if (!salen) { abrirModal(`<h2>🧭 No salió ningún explorador</h2><p>No hay zonas para explorar o no tenés habitantes libres.</p><button data-accion="cerrar">Seguir</button>`); return; }
      break;
    }
    case "varias-mover": variasMover = !variasMover; $("mapa-info").innerHTML = infoCasilla(); return;
    case "marcar-todas": if (varias) marcarTodasVarias(); return;
    case "varias-cancelar": modoVarias(null); return;
    case "ocupar": if (casillaElegida) ocupar(casillaElegida.x, casillaElegida.y); break;
    // ----- Tus ejércitos -----
    case "ejercito-formar-ventana": ventanaTropas(null); return;
    case "ejercito-reforzar-ventana": ventanaTropas(+d.num); return;
    case "ejercito-formar": {
      const envio = leerEnvio();
      cerrarModal();
      const ej = formarEjercito(envio);
      if (!ej) return;
      // Se ve enseguida en el mapa, elegido y listo para recibir un destino
      ejercitoElegido = ej.num;
      casillaElegida = { x: ej.x, y: ej.y };
      trasAccion();
      cambiarVista("mapa");
      centrarMapa(ej.x, ej.y, Math.max(camara ? camara.escala : 0, 12));
      dibujarMapa();
      return;
    }
    case "ejercito-reforzar": cerrarModal(); reforzarEjercito(+d.num, leerEnvio()); break;
    case "ejercito-ver": {
      const ej = ejercitoNum(d.num);
      if (!ej) return;
      ejercitoElegido = ej.num;
      casillaElegida = { x: ej.x, y: ej.y };
      cambiarVista("mapa");
      centrarMapa(ej.x, ej.y, Math.max(camara ? camara.escala : 0, 12));
      dibujarMapa();
      return;
    }
    case "ejercito-destino": {
      if (!ejercitoNum(d.num)) return;
      ejercitoElegido = +d.num;
      eligiendoDestino = true;
      avisoDestino = "";
      if (vistaActual !== "mapa") cambiarVista("mapa");
      dibujarMapa();
      return;
    }
    case "ejercito-destino-cancelar": eligiendoDestino = false; avisoDestino = ""; dibujarMapa(); return;
    case "ejercito-mandar": ordenarEjercito(+d.num, +d.x, +d.y); return;
    case "ejercito-frenar": frenarEjercito(+d.num); break;
    case "ejercito-disolver": disolverEjercito(+d.num); ejercitoElegido = null; break;
    case "guerra": declararGuerra(d.enemigo); break;
    case "ver-guerra": ventanaGuerra(d.enemigo); return;
    case "ver-zonas-guerra": {
      guerraEnMapa = d.enemigo;
      cerrarModal();
      cambiarVista("mapa");
      const j = zonasEnJuego(d.enemigo);
      // si te pueden sacar todo, alcanza con encuadrar la frontera: tus zonas pegadas a ellos y las suyas
      encuadrarZonas(j.ganas.filter((i) => estado.visto[i]).concat(j.ofensiva ? j.perdes : []));
      dibujarMapa();
      return;
    }
    case "dejar-zonas-guerra": guerraEnMapa = null; dibujarMapa(); return;
    case "paz-blanca": case "exigir": case "aceptar-oferta": {
      const hecho = d.accion === "paz-blanca" ? pedirPazBlanca(d.enemigo)
        : d.accion === "exigir" ? exigir(d.enemigo, d.que) : aceptarPropuesta(d.enemigo);
      cerrarModal();
      trasAccion();
      if (hecho && !estado.terminado) abrirModal(`<h2>🕊️ Se terminó la guerra</h2><p>${estado.log[0].texto}</p><button data-accion="cerrar">Seguir</button>`);
      return;
    }
    case "rechazar-oferta": rechazarPropuesta(d.enemigo); trasAccion(); ventanaGuerra(d.enemigo); return;
    case "vasallo": hacerVasallo(d.enemigo); break;
    case "anexar": anexar(d.enemigo); break;
    case "alianza": aliarse(d.enemigo); break;
    case "regalo": regalar(d.enemigo, d.tipo); break;
    case "investigadores": mandarInvestigadores(d.enemigo); break;
    case "ver-ruta": ventanaRuta(d.enemigo); return;
    case "ruta": armarRuta(d.enemigo, d.carga); cerrarModal(); break;
    case "ayudar": ayudarAliado(d.enemigo, d.modo); break;
    case "romper": romperAlianza(d.enemigo); break;
    case "ver-mapa": {
      const e = ENEMIGOS[d.enemigo];
      casillaElegida = { x: e.x, y: e.y };
      cambiarVista("mapa");
      centrarMapa(e.x, e.y, Math.max(camara ? camara.escala : 0, 12));
      dibujarMapa();
      return;
    }
    case "construir": construir(ciudadVista, loteElegido, d.tipo); break;
    case "fundar": {
      if (!casillaElegida) break;
      const n = fundarCiudad(casillaElegida.x, casillaElegida.y);
      if (n) { ciudadVista = n; loteElegido = null; cambiarVista("ciudad"); }
      break;
    }
    case "subir-nivel": subirNivel(ciudadVista); break;
    case "ver-ciudad": ciudadVista = +d.ciudad; loteElegido = null; moviendo = null; cambiarVista("ciudad"); break;
    case "ver-grupo": {
      const g = d.grupo;
      const lista = g === "roma" ? [0] : ciudadesDelGrupo(g);
      if (!lista.length) return;
      ciudadVista = lista.includes(ultimaVista[g]) ? ultimaVista[g] : lista[0];
      loteElegido = null; moviendo = null;
      cambiarVista("ciudad");
      break;
    }
    case "renombrar": {
      if (!(ciudadVista > 0)) return;
      abrirModal(`<h2>✏️ Cambiarle el nombre a ${nombreCiudad(ciudadVista)}</h2>
        <p><input id="nuevo-nombre" type="text" maxlength="24" value="${escaparAtributo(nombreCiudad(ciudadVista))}" style="width:100%;font-size:1.1em;padding:6px"></p>
        <div class="fila centrado"><button data-accion="renombrar-si">✔️ Guardar</button><button data-accion="cerrar" class="claro">Cancelar</button></div>`);
      const inp = $("nuevo-nombre");
      inp.focus(); inp.select();
      inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") document.querySelector('[data-accion="renombrar-si"]').click(); });
      return;
    }
    case "renombrar-si": {
      const inp = $("nuevo-nombre");
      if (!inp || !renombrarCiudad(ciudadVista, inp.value)) { if (inp) inp.focus(); return; }
      cerrarModal();
      break;
    }
    case "demoler": {
      // Cartel propio del juego (las ventanitas del navegador pueden estar bloqueadas)
      const ed = EDIFICIOS[lotesDe(ciudadVista)[loteElegido].tipo];
      abrirModal(`<h2>🔨 ¿Demoler ${ed.icono} ${ed.nombre}?</h2><p>No se devuelve lo que costó. Los que trabajaban ahí quedan libres.</p>
        <div class="fila centrado"><button data-accion="demoler-si">🔨 Sí, demoler</button><button data-accion="cerrar" class="claro">Cancelar</button></div>`);
      return;
    }
    case "mover": moviendo = loteElegido; dibujarTodo(); return;
    case "mover-cancelar": moviendo = null; dibujarTodo(); return;
    case "demoler-si": demoler(ciudadVista, loteElegido); loteElegido = null; cerrarModal(); break;
    case "mejorar": mejorar(ciudadVista, loteElegido); break;
    case "investigar": investigar(d.tech); break;
    case "meta": elegirMeta(d.tech || null); break;
    case "ver-arbol": periodoVisto = null; cambiarVista("arbol"); return;
    case "ver-periodo": periodoVisto = +d.periodo === periodoActual() ? null : +d.periodo; tecElegida = null; dibujarArbol(); return;
    case "avanzar-periodo": {
      if (!avanzarPeriodo()) break;
      periodoVisto = null;
      tecElegida = null;
      const per = PERIODOS[periodoActual()];
      trasAccion();
      abrirModal(`<h2>${per.icono} ¡Comienza ${articulo(periodoActual())} ${per.nombre}!</h2><p>${per.desc}</p>
        <p>Ahora sos <b>${per.titulo}</b>. ${per.bonus || ""}</p><p>Ya podés investigar las tecnologías de este período.</p>
        <button data-accion="cerrar">¡Ave!</button>`);
      return;
    }
    case "entrenar": entrenar(d.unidad, +d.n); break;
    case "barco": construirBarco(+d.n); break;
    case "nave": construirNave(+d.n); break;
    case "gobierno": hacerAccion(d.id); break;
    case "preparar": if (casillaElegida) prepararAtaque(casillaElegida.x, casillaElegida.y); return;
    case "preparar-combate": prepararCombate(d.enemigo); return;
    case "combatir": {
      const r = combatirMarcha(d.enemigo, leerEnvio());
      revisarFin();
      cerrarModal();
      if (r && !estado.terminado) abrirModal(`<h2>${r.gano ? "🏆 ¡Victoria!" : "💀 Derrota"}</h2><p>${estado.log[0].texto}</p><button data-accion="cerrar">Seguir</button>`);
      break;
    }
    case "ver-ejercito": {
      const p = posMarcha(d.enemigo);
      if (!p) return;
      casillaElegida = p;
      cambiarVista("mapa");
      centrarMapa(p.x, p.y, Math.max(camara ? camara.escala : 0, 12));
      dibujarMapa();
      return;
    }
    case "atacar": {
      const r = atacarZona(+d.x, +d.y, leerEnvio(), marchaTildada());
      revisarFin();
      cerrarModal();
      if (r && !estado.terminado) {
        abrirModal(`<h2>${r.gano ? "🏆 ¡Victoria!" : "💀 Derrota"}</h2><p>${estado.log[0].texto}</p><button data-accion="cerrar">Seguir</button>`);
      }
      break;
    }
    case "cerrar": cerrarModal(); return;
    case "nueva": empezarDeNuevo(); return;
    case "reiniciar-etapa": empezarHistoria(estado.historia); return;
    case "tutorial": tutorialCiudad(); return;
    case "seguir": seguirJugando(); cerrarModal(); break;
    case "guardar-y-nueva":
      if (estado.resultado === "victoria") seguirJugando();
      if (!estado.terminado && !archivar(estado)) return;   // (una partida perdida no se guarda)
      empezarDeNuevo();
      return;
    case "partidas": mostrarPartidas(); return;
    case "copiar-partida": copiarPartida(); return;
    case "jugar-guardada": jugarGuardada(+d.i); return;
    case "borrar-guardada": preguntarBorrar(+d.i); return;
    case "borrar-guardada-si": borrarGuardada(+d.i); mostrarPartidas(); return;
  }
  trasAccion();
});

$("btn-turno").addEventListener("click", () => {
  terminarTurno();
  trasAccion();
});

$("btn-partidas").addEventListener("click", mostrarPartidas);
$("btn-nueva").addEventListener("click", () => {
  abrirModal(`<h2>¿Empezar una partida nueva?</h2><p>Podés guardar la actual para volver a ella después (desde el botón 📚 Partidas).</p>
    <div class="fila centrado"><button data-accion="guardar-y-nueva">💾 Guardar la actual y empezar otra</button>
    <button data-accion="nueva" class="claro">Empezar sin guardar</button><button data-accion="cerrar" class="claro">Cancelar</button></div>
    ${etapa() ? `<p><small>📜 Estás jugando la etapa <b>${etapa().nombre}</b> del Modo historia.</small></p>
    <div class="fila centrado"><button data-accion="reiniciar-etapa" class="claro">🔁 Empezar de nuevo esta etapa</button>
    <a href="historia.html" class="boton-link">📜 Elegir otra etapa</a></div>` : ""}`);
});

// ---------- Partidas guardadas ----------
// Además de la partida que estás jugando, se pueden guardar otras (por ejemplo, las que ganaste)
// para volver a jugarlas cuando quieras. Cada una tiene un resumen para mostrar en la lista.
const CLAVE_GUARDADAS = "imperium_ciudad_guardadas";
const MAX_GUARDADAS = 10;

function guardadas() {
  try { return JSON.parse(localStorage.getItem(CLAVE_GUARDADAS)) || []; } catch (e) { return []; }
}

function guardarLista(lista) {
  try {
    localStorage.setItem(CLAVE_GUARDADAS, JSON.stringify(lista));
  } catch (e) {
    abrirModal(`<h2>No hay más lugar 😕</h2><p>El navegador no tiene espacio para guardar otra partida. Borrá alguna de las 📚 Partidas y probá de nuevo.</p>
      <div class="fila centrado">${botonPartidas()}<button data-accion="cerrar" class="claro">Cerrar</button></div>`);
    return false;
  }
  return true;
}

// Guarda una partida en la lista (la más nueva primero). Si ya hay MAX_GUARDADAS, se va la más vieja.
function archivar(p) {
  const lista = guardadas();
  lista.unshift({
    turno: p.turno, gano: p.gano || null, periodo: p.periodo || 0, historia: p.historia || null, anio: textoAnio(p),
    conquistados: Object.values(p.enemigos).filter((e) => !e.vivo).length,
    fecha: new Date().toLocaleDateString("es-AR"),
    datos: empaquetar(p),
  });
  return guardarLista(lista.slice(0, MAX_GUARDADAS));
}

// Después de ganar, la partida sigue: queda anotado en qué año ganaste
function seguirJugando() {
  if (estado.resultado !== "victoria") return;
  estado.gano = estado.turno;
  estado.terminado = false;
  estado.resultado = null;
  anotar(etapa() ? `🏆 ¡Cumpliste el objetivo de ${etapa().nombre}! Seguís gobernando: el mundo todavía es grande.`
    : "🏆 ¡Roma domina el Mediterráneo! Seguís gobernando: todavía quedan pueblos lejanos por conquistar.", "bien");
}

const botonPartidas = () => (guardadas().length ? `<button data-accion="partidas" class="claro">📚 Partidas guardadas</button>` : "");

function mostrarPartidas() {
  const lista = guardadas();
  const filas = lista.map((g, i) => `
    <div class="item">
      <div class="item-icono">${g.gano ? "🏆" : g.historia && HISTORIA[g.historia] ? HISTORIA[g.historia].icono : PERIODOS[g.periodo].icono}</div>
      <div class="item-texto">
        <b>${g.gano ? `Ganada en el año ${g.gano}` : g.anio || `Año ${g.turno}`}</b> <small>· ${g.historia && HISTORIA[g.historia] ? `📜 ${HISTORIA[g.historia].nombre}` : PERIODOS[g.periodo].nombre}</small><br>
        <small>${g.gano ? `Jugada hasta el año ${g.turno} · ` : ""}${g.conquistados} pueblo${g.conquistados === 1 ? "" : "s"} conquistado${g.conquistados === 1 ? "" : "s"} · guardada el ${g.fecha}</small>
      </div>
      <button data-accion="jugar-guardada" data-i="${i}">▶️ Jugar</button>
      <button data-accion="borrar-guardada" data-i="${i}" class="claro" title="Borrar">🗑️</button>
    </div>`).join("");
  abrirModal(`<h2>📚 Partidas guardadas</h2>
    ${lista.length ? `<p><small>Al jugar una, la que tenés ahora se guarda en esta lista para que no la pierdas.</small></p><div class="lista">${filas}</div>`
                   : "<p>Todavía no guardaste ninguna partida.</p><p><small>Para guardar la que estás jugando, tocá <b>Nueva partida</b> y elegí <b>💾 Guardar la actual y empezar otra</b>.</small></p>"}
    <h3>📤 Copiar la partida actual</h3>
    <p><small>Copia tu partida como texto (año ${estado.turno}) para pegarla en otro lado, por ejemplo para mandarla si algo anda mal.</small></p>
    <div class="fila centrado"><button data-accion="copiar-partida">📤 Copiar partida</button>
      <button data-accion="cerrar" class="claro">Cerrar</button></div>
    <p id="copia-partida"></p>`);
}

// Copia la partida actual como texto. Si el navegador no deja copiar solo, muestra el texto seleccionado para copiarlo a mano.
function copiarPartida() {
  const texto = empaquetar(estado);
  const aviso = $("copia-partida");
  const kb = Math.round(texto.length / 1024);
  const aMano = () => {
    aviso.innerHTML = `<small>No se pudo copiar solo: apretá <b>Ctrl+C</b> (ya está todo seleccionado).</small><textarea id="texto-partida" rows="4" style="width:100%" readonly></textarea>`;
    const caja = $("texto-partida");
    caja.value = texto;
    caja.focus();
    caja.select();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto)
      .then(() => { aviso.innerHTML = `<span class="bien">✅ ¡Copiada! (${kb} KB). Ahora pegala donde quieras con <b>Ctrl+V</b>.</span>`; })
      .catch(aMano);
  } else aMano();
}

// Cambia la partida actual por una guardada (la actual pasa a la lista, salvo que la hayas perdido)
function jugarGuardada(i) {
  const lista = guardadas();
  const elegida = lista[i] && desempaquetar(lista[i].datos);
  if (!elegida) { abrirModal(`<h2>😕</h2><p>Esa partida no se pudo abrir.</p><button data-accion="cerrar">Cerrar</button>`); return; }
  lista.splice(i, 1);
  if (!guardarLista(lista)) return;
  if (!estado.terminado && !archivar(estado)) return;
  estado = elegida;
  ciudadVista = 0; loteElegido = null; casillaElegida = null; varias = null; $("btn-varias").classList.remove("activo"); $("btn-varias-ocupar").classList.remove("activo"); camara = null; pestania = "construir";
  cerrarModal();
  guardar();
  dibujarTodo();
  if (estado.terminado) mostrarFin();
}

function preguntarBorrar(i) {
  const g = guardadas()[i];
  if (!g) return;
  abrirModal(`<h2>🗑️ ¿Borrar esta partida?</h2><p>${g.gano ? `La que ganaste en el año ${g.gano}` : `La del año ${g.turno}`}. Se borra para siempre.</p>
    <div class="fila centrado"><button data-accion="borrar-guardada-si" data-i="${i}">🗑️ Sí, borrarla</button>
    <button data-accion="partidas" class="claro">No, volver</button></div>`);
}

function borrarGuardada(i) {
  const lista = guardadas();
  lista.splice(i, 1);
  guardarLista(lista);
}

// Tutorial (los textos están en data/tutorial-ciudad.js): cada paso puede cambiar la vista o la pestaña
function tutorialCiudad() {
  abrirTutorial(PASOS_TUTORIAL_CIUDAD, {
    alPaso: (paso) => {
      if (paso.vista) cambiarVista(paso.vista);
      if (paso.pestania) { pestania = paso.pestania; dibujarPanel(); }
    },
    // Al terminar queda todo como al empezar: la ciudad y la pestaña Construir
    alCerrar: () => { cambiarVista("ciudad"); pestania = "construir"; dibujarPanel(); },
  });
}

function empezarDeNuevo() {
  estado = partidaNueva();
  camara = null;
  ciudadVista = 0;
  loteElegido = null;
  pestania = "construir";
  anotar("Año 753 a.C. Rómulo te deja una colina y un puñado de gente. ¡Hacé grande a Roma!", "turno");
  cerrarModal();
  guardar();
  dibujarTodo();
  tutorialCiudad();   // cada partida nueva arranca con el tutorial (se puede saltear)
}

// Modo historia: empieza una etapa (ver data/historia.js). La partida que tenías se guarda en 📚 Partidas.
function empezarHistoria(id) {
  const h = HISTORIA[id];
  estado = partidaNueva(id);
  camara = null;
  ciudadVista = 0;
  loteElegido = null;
  pestania = "construir";
  anotar(h.intro, "turno");
  anotar(`🎯 Objetivo: ${h.objetivo.texto}.`, "bien");
  guardar();
  dibujarTodo();
  mostrarIntroHistoria();
}

function mostrarIntroHistoria() {
  const h = etapa();
  if (!h) return;
  abrirModal(`<h2>${h.icono} ${h.nombre} · ${h.fecha}</h2><p>${h.intro}</p>
    <p>🎯 <b>Objetivo:</b> ${h.objetivo.texto}.</p>
    <p><small>Se juega igual que Rey de Roma, pero Roma ya está crecida y el mapa es el de esa época. Si es tu primera vez, mirá el 🎓 tutorial desde el panel de ayuda.</small></p>
    <div class="fila centrado"><button data-accion="cerrar">⚔️ ¡A jugar!</button></div>`);
}

// ---------- Arranque ----------

// Desde el menú se puede abrir solo el mapa (ciudad.html?ver=mapa) para mirarlo antes de jugar:
// se arma una partida nueva con todo el mapa descubierto, que no se guarda ni pisa la que tenés.
// Con ?ver=mapa&historia=punicas se ve el mapa de esa etapa del Modo historia.
const soloMapa = new URLSearchParams(location.search).get("ver") === "mapa";
if (soloMapa) {
  document.body.classList.add("solo-mapa");
  guardar = () => {};
  estado = partidaNueva(new URLSearchParams(location.search).get("historia"));
  estado.visto.fill(1);
  vistaActual = "mapa";
  dibujarTodo();
  $("titulo").textContent = etapa() ? `🗺️ ${etapa().nombre} · ${etapa().fecha}` : "🗺️ Mapa del mundo";
  document.title = "Imperium – Mapa del mundo";
} else {
estado = cargar();
// Desde el menú del Modo historia (ciudad.html?historia=punicas): la partida que tenías se guarda en 📚 Partidas
const pedida = new URLSearchParams(location.search).get("historia");
history.replaceState(null, "", location.pathname);   // (así al recargar la página no se vuelve a empezar)
if (pedida && HISTORIA[pedida]) {
  const guardada = !estado || estado.terminado || archivar(estado);
  if (guardada) empezarHistoria(pedida);
  else if (estado) dibujarTodo();
} else if (estado) {
  dibujarTodo();
  if (estado.terminado) mostrarFin();
} else {
  empezarDeNuevo();
}
}
