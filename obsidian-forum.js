import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDocFromServer,
  query,
  where,
  limit,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

// ---------------------------------------------------------------------------
// Canonical Open Research Questions (P01–P09) & Foundational Reference Nodes
// ---------------------------------------------------------------------------
const QUESTIONS = [
  {
    id: 'P01',
    slug: 'p01-modos-produccion',
    title: 'Modos de producción y daño ecológico',
    short: 'Modos de producción',
    scale: 'multiescalar',
    summary: '¿Qué criterios permiten distinguir con rigor un cambio de cobertura satelital de una reestructuración productiva y de un daño ecológico acumulativo?',
    body: `## Pregunta abierta P01\n\n¿Qué criterios permiten distinguir con rigor un cambio de cobertura satelital de una reestructuración productiva y de un daño ecológico acumulativo?\n\n### Pistas iniciales del marco\n- Contrastar mapas de cobertura ([[ref-mapbiomas-c2-c3]]) con series hidrológicas de estaciones aguas arriba ([[ref-cuencas-dga]]).\n- Reconstruir cambios de propiedad, infraestructura y trabajo mediante archivos históricos ([[ref-archivo-categorias]]).\n- Separar siempre indicadores biofísicos de su valoración distributiva y humana ([[P09]]).`,
    tags: ['produccion', 'cobertura', 'ecologia'],
    linkedIds: ['ref-mapbiomas-c2-c3', 'ref-cuencas-dga', 'ref-archivo-categorias', 'P09'],
  },
  {
    id: 'P02',
    slug: 'p02-comuna-cuenca',
    title: 'Comuna, cuenca y regla de cruce',
    short: 'Comuna y cuenca',
    scale: 'cuenca',
    summary: '¿Cómo enlazar series hidrológicas de estaciones DGA con indicadores socioeconómicos comunales sin incurrir en repartos proporcionales inválidos?',
    body: `## Pregunta abierta P02\n\n¿Cómo enlazar series hidrológicas de estaciones DGA con indicadores socioeconómicos comunales sin incurrir en repartos proporcionales inválidos?\n\n### Restricción metodológica\n> Si el 40 % de una comuna cae en una cuenca, ese porcentaje no permite asignarle el 40 % de los hogares, los votos ni el empleo.\n\n- Revisar el modelo de intersección en [[ref-cuencas-dga]].\n- Evaluar emparejamientos espaciales en [[ref-pares-espaciales]] y [[P07]].`,
    tags: ['cuencas', 'comunas', 'dga'],
    linkedIds: ['ref-cuencas-dga', 'ref-pares-espaciales', 'P07'],
  },
  {
    id: 'P03',
    slug: 'p03-territorios-insulares',
    title: 'Territorios insulares y cobertura faltante',
    short: 'Territorios insulares',
    scale: 'comuna',
    summary: '¿Qué fuentes locales deben integrarse para que Rapa Nui, Juan Fernández y zonas extremas no desaparezcan cuando faltan capas satelitales continentales?',
    body: `## Pregunta abierta P03\n\n¿Qué fuentes locales deben integrarse para que Rapa Nui, Juan Fernández y zonas extremas no desaparezcan cuando faltan capas satelitales continentales?\n\n### Criterio de inventario\n- Mantener los territorios insulares y Antártica visibles aunque falten capas satelitales ([[ref-mapbiomas-c2-c3]]).\n- Señalar por separado **falta de cobertura** y **vulnerabilidad** ([[P09]]).`,
    tags: ['insulares', 'cobertura', 'lagunas'],
    linkedIds: ['ref-mapbiomas-c2-c3', 'P09'],
  },
  {
    id: 'P04',
    slug: 'p04-series-pobreza',
    title: 'Series temporales de pobreza comunal',
    short: 'Series de pobreza',
    scale: 'region',
    summary: '¿Qué combinaciones de series regionales CASEN y registros administrativos permiten reconstruir tendencias locales sin violar el límite de comparabilidad 2024?',
    body: `## Pregunta abierta P04\n\n¿Qué combinaciones de series regionales CASEN y registros administrativos permiten reconstruir tendencias locales sin violar el límite de comparabilidad 2024?\n\n### Límite documentado\n- El informe metodológico CASEN 2024 (p. 11) advierte que los cambios de modelo impiden comparar estimaciones comunales entre años distintos ([[ref-casen-2024]]).\n- Cruzar con registros de identidad y percepción longitudinales en [[P08]].`,
    tags: ['casen', 'pobreza', 'comparabilidad'],
    linkedIds: ['ref-casen-2024', 'P08'],
  },
  {
    id: 'P05',
    slug: 'p05-poder-categorias',
    title: 'Poder y definición de categorías',
    short: 'Poder y categorías',
    scale: 'pais',
    summary: '¿Qué voces y formas de tenencia quedaron invisibilizadas cuando el Estado definió las categorías censales y agropecuarias de cada siglo?',
    body: `## Pregunta abierta P05\n\n¿Qué voces y formas de tenencia quedaron invisibilizadas cuando el Estado definió las categorías censales y agropecuarias de cada siglo?\n\n### Eje epistémico\n- En cada época investigar quién definía las categorías, qué saberes se reconocían como prueba y qué se conservaba ([[ref-archivo-categorias]]).\n- Conectar con cambios censales de identidad en [[P08]] y cobertura de prensa en [[P06]].`,
    tags: ['poder', 'historia', 'censos'],
    linkedIds: ['ref-archivo-categorias', 'P08', 'P06'],
  },
  {
    id: 'P06',
    slug: 'p06-prensa-conflicto',
    title: 'Prensa, conflictos y catastros comunitarios',
    short: 'Prensa y conflicto',
    scale: 'nacional',
    summary: '¿Cuánto subestima la prensa nacional los conflictos socioambientales fuera de la Región Metropolitana frente a los catastros comunitarios independientes?',
    body: `## Pregunta abierta P06\n\n¿Cuánto subestima la prensa nacional los conflictos socioambientales fuera de la Región Metropolitana frente a los catastros comunitarios independientes?\n\n### Separación analítica\n- Distinguir organizaciones, acontecimientos y publicaciones ([[ref-coes-prensa]]).\n- Contraste con archivos comunitarios independientes y disputas de poder en [[P05]].`,
    tags: ['prensa', 'coes', 'conflictos'],
    linkedIds: ['ref-coes-prensa', 'P05'],
  },
  {
    id: 'P07',
    slug: 'p07-potencia-pares',
    title: 'Potencia espacial y 155 pares comunales',
    short: 'Potencia y pares',
    scale: 'comuna',
    summary: '¿Qué variables de clima, ruralidad y tenencia del suelo deben sumarse a los 155 pares comunales antes de contrastar hipótesis sobre agua y agricultura?',
    body: `## Pregunta abierta P07\n\n¿Qué variables de clima, ruralidad y tenencia del suelo deben sumarse a los 155 pares comunales antes de contrastar hipótesis sobre agua y agricultura?\n\n### Base empírica actual\n- Ver resultados de simulación espacial y dependencia en [[ref-pares-espaciales]].\n- Integrar delimitación de cuencas aguas arriba desde [[P02]].`,
    tags: ['pares', 'simulacion', 'agua'],
    linkedIds: ['ref-pares-espaciales', 'P02'],
  },
  {
    id: 'P08',
    slug: 'p08-identidad-encuesta',
    title: 'Identidad social y cambios de cuestionario',
    short: 'Identidad y encuesta',
    scale: 'pais',
    summary: '¿Cómo documentar los cambios de pregunta entre censos (1992/2002), ELSOC y Encuesta Bicentenario sin confundir redefinición categorial con cambio social?',
    body: `## Pregunta abierta P08\n\n¿Cómo documentar los cambios de pregunta entre censos (1992/2002), ELSOC y Encuesta Bicentenario sin confundir redefinición categorial con cambio social?\n\n### Vínculos de validación\n- Relación con la arquitectura histórica de categorías estatales en [[P05]] y [[ref-archivo-categorias]].\n- Comparabilidad intertemporal en encuestas sociales ([[P04]]).`,
    tags: ['identidad', 'elsoc', 'censos'],
    linkedIds: ['P05', 'ref-archivo-categorias', 'P04'],
  },
  {
    id: 'P09',
    slug: 'p09-cuidado-valoracion',
    title: 'Métricas de cuidado para personas y ecosistemas',
    short: 'Cuidado y valoración',
    scale: 'multiescalar',
    summary: '¿Con qué métricas separadas y transparentes evaluar simultáneamente el cuidado de las personas, el equilibrio de las cuencas y la distribución de costos?',
    body: `## Pregunta abierta P09\n\n¿Con qué métricas separadas y transparentes evaluar simultáneamente el cuidado de las personas, el equilibrio de las cuencas y la distribución de costos?\n\n### Criterio de evaluación\n- Mostrar por separado impactos humanos y ecológicos, su distribución y los criterios empleados para valorarlos.\n- Articula los hallazgos de [[P01]], [[P02]], [[P03]] y [[P04]].`,
    tags: ['bienestar', 'cuidado', 'valoracion'],
    linkedIds: ['P01', 'P02', 'P03', 'P04'],
  },
];

const SEED_NOTEBOOKS = [
  {
    id: 'ref-cuencas-dga',
    slug: 'ref-cuencas-dga',
    questionId: 'P02',
    title: 'Intersección comuna–cuenca y estaciones DGA aguas arriba',
    summary: 'Protocolo para atribuir superficie agrícola dentro de la cuenca aportante sin repartir hogares ni empleo por área.',
    body: `## Regla de intersección hidrológica\n\nUna estación fluviométrica o meteorológica de la DGA integra procesos físicos que ocurren **aguas arriba** de su punto de aforo.\n\n- La superficie agrícola ([[ref-mapbiomas-c2-c3]]) sí puede medirse en la intersección geométrica comuna × subcuenca.\n- Los indicadores de hogares, votos o empleo deben permanecer en su unidad censal o electoral válida ([[P02]]).\n- Para estudios pareados, conviene verificar si ambos miembros de un par comparten cuenca o régimen nival ([[ref-pares-espaciales]]).`,
    scale: 'cuenca',
    tags: ['dga', 'cuencas', 'geometria'],
    linkedIds: ['P02', 'ref-mapbiomas-c2-c3', 'ref-pares-espaciales'],
    authorName: 'Equipo Observatorio',
    authorRole: 'Nota metodológica base',
    isSeed: true,
  },
  {
    id: 'ref-casen-2024',
    slug: 'ref-casen-2024',
    questionId: 'P04',
    title: 'Límite de comparabilidad intertemporal CASEN 2024 (p. 11)',
    summary: 'Por qué las estimaciones comunales SAE permiten comparar comunas en un corte, pero no construir series históricas comunales.',
    body: `## Advertencia del informe metodológico\n\nLas estimaciones comunales de pobreza por ingresos y multidimensional sirven para comparar comunas dentro de un mismo corte transversal.\n\n- El cambio de especificación y auxiliares del modelo impide restar directamente tasas comunales de distintos años ([[P04]]).\n- Para analizar trayectorias, revisar series regionales comparables o cruzar con registros administrativos y censales ([[P09]]).`,
    scale: 'region',
    tags: ['casen', 'sae', 'pobreza'],
    linkedIds: ['P04', 'P09'],
    authorName: 'Equipo Observatorio',
    authorRole: 'Nota metodológica base',
    isSeed: true,
  },
  {
    id: 'ref-mapbiomas-c2-c3',
    slug: 'ref-mapbiomas-c2-c3',
    questionId: 'P01',
    title: 'Separación de colecciones MapBiomas Chile (C2 1999–2024 vs C3 1996–2025)',
    summary: 'Regla para no concatenar colecciones con leyendas o calibraciones distintas y preservar territorios insulares.',
    body: `## Control de versiones satelitales\n\n- **Colección 2**: tabulados territoriales 1999–2024 usados en el contador del Pulso territorial.\n- **Colección 3**: mapas continentales 1996–2025 usados en resúmenes regionales de paisaje.\n- Nunca concatenar C2 y C3 como una sola curva continua ([[P01]]).\n- Documentar explícitamente la ausencia satelital en territorios insulares ([[P03]]).`,
    scale: 'pixel',
    tags: ['mapbiomas', 'satelite', 'cobertura'],
    linkedIds: ['P01', 'P03'],
    authorName: 'Equipo Observatorio',
    authorRole: 'Nota metodológica base',
    isSeed: true,
  },
  {
    id: 'ref-archivo-categorias',
    slug: 'ref-archivo-categorias',
    questionId: 'P05',
    title: 'Lectura crítica de categorías censales y archivos comunitarios',
    summary: 'Cruzar Archivo Nacional, Comunidad de Historia Mapuche y Archivo Sonoro Mapuche frente a las clasificaciones oficiales.',
    body: `## Doble lectura del registro\n\nTodo dato histórico es a la vez un indicador imperfecto de condiciones materiales y una huella de quién tenía autoridad para clasificar ([[P05]]).\n\n- Contrastar censos de 1992 y 2002 con encuestas longitudinales como ELSOC y Encuesta Bicentenario UC ([[P08]]).\n- Integrar acervos independientes para documentar omisiones sistemáticas ([[P06]]).`,
    scale: 'pais',
    tags: ['archivo', 'historia', 'mapuche'],
    linkedIds: ['P05', 'P08', 'P06'],
    authorName: 'Equipo Observatorio',
    authorRole: 'Nota metodológica base',
    isSeed: true,
  },
  {
    id: 'ref-coes-prensa',
    slug: 'ref-coes-prensa',
    questionId: 'P06',
    title: 'Sesgo de cobertura en prensa y registro de conflictos (COES 2015–2016)',
    summary: 'Separar organizaciones, eventos y volumen de noticias para medir omisiones territoriales.',
    body: `## Un conflicto ≠ cien noticias\n\nLos informes de COES (2015 y 2016) muestran cuánto dependen las bases de protesta de la agenda de medios de circulación nacional ([[P06]]).\n\n- Registrar por separado la pieza periodística, el actor citado y el acontecimiento territorial.\n- Verificar versiones históricas con BCN, Presidencia y Wayback Machine, explicitando las lagunas de YouTube y X.`,
    scale: 'pais',
    tags: ['coes', 'prensa', 'conflictos'],
    linkedIds: ['P06', 'P05'],
    authorName: 'Equipo Observatorio',
    authorRole: 'Nota metodológica base',
    isSeed: true,
  },
  {
    id: 'ref-pares-espaciales',
    slug: 'ref-pares-espaciales',
    questionId: 'P07',
    title: 'Simulación de 155 pares y sensibilidad a dependencia espacial',
    summary: 'Escenarios Monte Carlo (50k–100k réplicas) con ajuste de Holm y cotas de Wilson al 95 %.',
    body: `## Factibilidad y potencia antes de inferir causalidad\n\nDe 343 comunas candidatas se formaron 155 pares sin repetición intrarregional (mediana 23,54 km).\n\n- La dependencia espacial puede inflar el tamaño muestral aparente y la tasa de falsos positivos ([[P07]]).\n- El siguiente paso exige sumar covariables de clima, ruralidad y cuenca aportante ([[ref-cuencas-dga]]).`,
    scale: 'comuna',
    tags: ['montecarlo', 'pares', 'espacial'],
    linkedIds: ['P07', 'ref-cuencas-dga', 'P02'],
    authorName: 'Equipo Observatorio',
    authorRole: 'Nota metodológica base',
    isSeed: true,
  },
];

const RELATION_LABELS = {
  extiende: 'Extiende',
  contrasta: 'Contrasta',
  evidencia: 'Evidencia',
  conecta_escala: 'Conecta escala',
  pregunta: 'Abre pregunta',
};

const RELATION_COLORS = {
  extiende: '#68cf9e',
  contrasta: '#f6d876',
  evidencia: '#7bd6e2',
  conecta_escala: '#93c5fd',
  pregunta: '#d8b4fe',
};

// ---------------------------------------------------------------------------
// Firebase Error Handling (Canonical pattern per error-handling-and-sdk.md)
// ---------------------------------------------------------------------------
const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

let auth = null;
let db = null;
let googleProvider = null;

function handleFirestoreError(error, operationType, path) {
  const user = auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid || null,
      email: user?.email || null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId || null,
      providerInfo:
        user?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// ---------------------------------------------------------------------------
// App State
// ---------------------------------------------------------------------------
const state = {
  user: null,
  authReady: false,
  forumNotebooks: [],
  connections: [],
  activeId: new URLSearchParams(location.search).get('node') || 'P01',
  mode: 'read', // 'read' | 'compose'
  editingId: null,
  previewMode: false,
  filterSearch: '',
  filterQuestion: '',
  filterScale: '',
  localGraphOnly: false,
  showLabels: true,
  viewMode: 'split', // 'split' | 'graph' | 'note'
};

// DOM References
const $ = (id) => document.getElementById(id);
const elShell = $('shell');
const elDocCard = $('docCard');
const elListQ = $('listQuestions');
const elListForum = $('listForum');
const elListSeeds = $('listSeeds');
const elCountQ = $('countQuestions');
const elCountForum = $('countForum');
const elCountSeeds = $('countSeeds');
const elFilterQ = $('filterQuestion');
const elFilterScale = $('filterScale');
const elSearch = $('vaultSearch');
const elAuthStatus = $('authStatus');
const elBtnSignIn = $('btnSignIn');
const elBtnSignOut = $('btnSignOut');
const elBtnNewTop = $('btnNewTop');
const elConnDialog = $('connDialog');
const elConnForm = $('connForm');
const elConnSourceLabel = $('connSourceLabel');
const elConnSourceId = $('connSourceId');
const elConnTargetId = $('connTargetId');
const elConnRelation = $('connRelation');
const elConnNote = $('connNote');
const elConnMsg = $('connMsg');
const elGraphCanvas = $('graphCanvas');
const elGraphTooltip = $('graphTooltip');
const elGraphStats = $('graphStats');

// Populate Question Filter
for (const q of QUESTIONS) {
  elFilterQ.add(new Option(`${q.id} · ${q.short}`, q.id));
}

// ---------------------------------------------------------------------------
// Helpers: Sanitization, Slug, Wikilink Extraction & Safe Markdown
// ---------------------------------------------------------------------------
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugify(text) {
  const base = String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base.length >= 3 ? base : `nota-${Math.random().toString(36).slice(2, 7)}`;
}

function generateId(prefix = 'nb') {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rnd}`;
}

function allNodesList() {
  const qNodes = QUESTIONS.map((q) => ({ ...q, kind: 'question' }));
  const sNodes = SEED_NOTEBOOKS.map((s) => ({ ...s, kind: 'seed' }));
  const fNodes = state.forumNotebooks.map((n) => ({ ...n, kind: 'forum' }));
  return [...qNodes, ...fNodes, ...sNodes];
}

function resolveNodeRef(rawRef, nodes) {
  const clean = String(rawRef || '').trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  return (
    nodes.find((n) => n.id === clean || n.id.toLowerCase() === lower) ||
    nodes.find((n) => n.slug && n.slug.toLowerCase() === lower) ||
    nodes.find((n) => n.title && n.title.toLowerCase() === lower) ||
    null
  );
}

function extractLinkedIds(body, questionId, nodes) {
  const set = new Set();
  if (questionId) set.add(questionId);
  const re = /\[\[([^\]]+)\]\]/g;
  let m;
  while ((m = re.exec(String(body || ''))) !== null) {
    const raw = m[1].split('|')[0].trim();
    const target = resolveNodeRef(raw, nodes);
    if (target && target.id) {
      set.add(target.id);
    } else if (/^[a-zA-Z0-9_\-]{2,128}$/.test(raw)) {
      set.add(raw);
    }
    if (set.size >= 25) break;
  }
  return Array.from(set).slice(0, 25);
}

function renderMarkdown(md, nodes) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  let html = '';
  let inList = false;

  const formatInline = (text) => {
    let s = escapeHtml(text);
    // [[wikilinks]]
    s = s.replace(/\[\[([^\]]+)\]\]/g, (_match, inner) => {
      const [rawTarget, rawAlias] = inner.split('|');
      const target = resolveNodeRef(rawTarget, nodes);
      const label = rawAlias ? rawAlias.trim() : target ? target.title : rawTarget.trim();
      if (target) {
        return `<button type="button" class="wikilink" data-open-node="${escapeHtml(target.id)}">[[${escapeHtml(label)}]]</button>`;
      }
      return `<span class="wikilink unresolved" title="Cuaderno aún no creado">[[${escapeHtml(label)}]]</span>`;
    });
    // Inline code
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Bold
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Italic
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    // Hashtags
    s = s.replace(/(^|\s)(#[a-zA-Z0-9_\-áéíóúñÁÉÍÓÚÑ]+)/g, '$1<span class="mono" style="color:var(--rust)">$2</span>');
    return s;
  };

  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      continue;
    }
    if (t.startsWith('### ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h3>${formatInline(t.slice(4))}</h3>`;
    } else if (t.startsWith('## ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h2>${formatInline(t.slice(3))}</h2>`;
    } else if (t.startsWith('# ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h2>${formatInline(t.slice(2))}</h2>`;
    } else if (t.startsWith('> ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<blockquote>${formatInline(t.slice(2))}</blockquote>`;
    } else if (/^[-*]\s+/.test(t)) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${formatInline(t.replace(/^[-*]\s+/, ''))}</li>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p>${formatInline(t)}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function formatDate(ts) {
  if (!ts) return 'Reciente';
  const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return 'Reciente';
  return d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ---------------------------------------------------------------------------
// Build Unified Graph Topology (Nodes + Edges from Questions, Wikilinks, Connections)
// ---------------------------------------------------------------------------
function buildGraphData() {
  const all = allNodesList();
  const byId = new Map(all.map((n) => [n.id, n]));

  const edges = [];
  const edgeKeys = new Set();

  const pushEdge = (source, target, kind, relation, note = '', connId = null, authorId = null, authorName = '') => {
    if (!source || !target || source === target) return;
    if (!byId.has(source) || !byId.has(target)) return;
    const key = `${source}->${target}:${kind}:${relation}:${connId || ''}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ source, target, kind, relation, note, connId, authorId, authorName });
  };

  // 1. Implicit wikilinks & primary question anchor
  for (const node of all) {
    if (node.questionId && node.id !== node.questionId) {
      pushEdge(node.id, node.questionId, 'answer', 'evidencia', 'Responde pregunta abierta');
    }
    const links = Array.isArray(node.linkedIds) ? node.linkedIds : [];
    for (const targetId of links) {
      if (targetId !== node.questionId) {
        pushEdge(node.id, targetId, 'wikilink', 'conecta_escala', 'Enlace [[...]] en cuaderno');
      }
    }
  }

  // 2. Explicit collaborative forum connections from Firestore
  for (const c of state.connections) {
    pushEdge(
      c.sourceId,
      c.targetId,
      'synapse',
      c.relation || 'extiende',
      c.note || '',
      c.id,
      c.authorId,
      c.authorName || ''
    );
  }

  // Filter visibility according to search/question/scale
  const search = state.filterSearch.trim().toLowerCase();
  const qFilter = state.filterQuestion;
  const sFilter = state.filterScale;

  const matchesFilter = (n) => {
    if (qFilter) {
      if (n.kind === 'question' && n.id !== qFilter) return false;
      if (n.kind !== 'question' && n.questionId !== qFilter && !(n.linkedIds || []).includes(qFilter)) return false;
    }
    if (sFilter && n.scale && n.scale !== sFilter) return false;
    if (search) {
      const hay = [
        n.id,
        n.title,
        n.summary,
        n.body,
        n.authorName,
        ...(n.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  };

  let visibleNodes = all.filter(matchesFilter);

  // If localGraphOnly, restrict to activeId + 1-hop neighbors
  if (state.localGraphOnly && byId.has(state.activeId)) {
    const keep = new Set([state.activeId]);
    for (const e of edges) {
      if (e.source === state.activeId) keep.add(e.target);
      if (e.target === state.activeId) keep.add(e.source);
    }
    visibleNodes = all.filter((n) => keep.has(n.id));
  }

  const visibleIds = new Set(visibleNodes.map((n) => n.id));
  const visibleEdges = edges.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target));

  return { all, byId, edges, visibleNodes, visibleEdges };
}

// ---------------------------------------------------------------------------
// Force-Directed Scientific Graph Engine (HiDPI 2D Canvas, 60fps)
// ---------------------------------------------------------------------------
const graph = {
  nodes: [], // { id, x, y, vx, vy, r, kind, title, sub, degree, pinned }
  edges: [],
  camX: 0,
  camY: 0,
  zoom: 1,
  hoverNodeId: null,
  hoverEdge: null,
  dragNode: null,
  panning: false,
  lastX: 0,
  lastY: 0,
  alpha: 1,
};

function syncGraphSimulation(visibleNodes, visibleEdges) {
  const prevPos = new Map(graph.nodes.map((n) => [n.id, n]));
  const deg = new Map();
  for (const e of visibleEdges) {
    deg.set(e.source, (deg.get(e.source) || 0) + 1);
    deg.set(e.target, (deg.get(e.target) || 0) + 1);
  }

  const qCount = QUESTIONS.length;
  graph.nodes = visibleNodes.map((n, idx) => {
    const old = prevPos.get(n.id);
    const d = deg.get(n.id) || 0;
    const baseR = n.kind === 'question' ? 14 : n.kind === 'forum' ? 10 : 8.5;
    const r = Math.min(22, baseR + Math.sqrt(d) * 2.2);

    if (old) {
      old.r = r;
      old.degree = d;
      old.title = n.kind === 'question' ? `${n.id} · ${n.short}` : n.title;
      old.sub = n.kind === 'question' ? 'Pregunta abierta' : `${n.authorName || 'Seguidor'} · ${n.questionId || ''}`;
      old.kind = n.kind;
      return old;
    }

    // Deterministic radial initialization around question ring
    let x = 0;
    let y = 0;
    if (n.kind === 'question') {
      const qi = QUESTIONS.findIndex((q) => q.id === n.id);
      const ang = (qi / qCount) * Math.PI * 2 - Math.PI / 2;
      x = Math.cos(ang) * 190;
      y = Math.sin(ang) * 190;
    } else {
      const qi = Math.max(0, QUESTIONS.findIndex((q) => q.id === n.questionId));
      const ang = (qi / qCount) * Math.PI * 2 - Math.PI / 2 + ((idx % 7) - 3) * 0.22;
      const dist = n.kind === 'forum' ? 290 + (idx % 3) * 38 : 110 + (idx % 3) * 28;
      x = Math.cos(ang) * dist;
      y = Math.sin(ang) * dist;
    }
    return {
      id: n.id,
      x,
      y,
      vx: 0,
      vy: 0,
      r,
      degree: d,
      kind: n.kind,
      title: n.kind === 'question' ? `${n.id} · ${n.short}` : n.title,
      sub: n.kind === 'question' ? 'Pregunta abierta' : `${n.authorName || 'Seguidor'} · ${n.questionId || ''}`,
      pinned: false,
    };
  });

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  graph.edges = visibleEdges
    .map((e) => ({
      ...e,
      sNode: nodeMap.get(e.source),
      tNode: nodeMap.get(e.target),
    }))
    .filter((e) => e.sNode && e.tNode);

  graph.alpha = Math.max(graph.alpha, 0.75);
  elGraphStats.textContent = `${graph.nodes.length} nodos · ${graph.edges.length} conexiones`;
}

function fitGraphToView() {
  if (!graph.nodes.length) return;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const n of graph.nodes) {
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
  }
  const w = elGraphCanvas.clientWidth || 500;
  const h = elGraphCanvas.clientHeight || 500;
  const spanX = Math.max(220, maxX - minX + 160);
  const spanY = Math.max(220, maxY - minY + 160);
  graph.camX = (minX + maxX) / 2;
  graph.camY = (minY + maxY) / 2;
  graph.zoom = Math.max(0.35, Math.min(1.6, Math.min(w / spanX, h / spanY)));
}

function focusNodeInGraph(nodeId) {
  const n = graph.nodes.find((x) => x.id === nodeId);
  if (!n) return;
  graph.camX = n.x;
  graph.camY = n.y;
  if (graph.zoom < 0.95) graph.zoom = 1.08;
}

function screenToWorld(sx, sy) {
  const w = elGraphCanvas.clientWidth;
  const h = elGraphCanvas.clientHeight;
  return {
    x: (sx - w / 2) / graph.zoom + graph.camX,
    y: (sy - h / 2) / graph.zoom + graph.camY,
  };
}

function stepPhysics() {
  const nodes = graph.nodes;
  const edges = graph.edges;
  const N = nodes.length;
  if (!N) return;

  const cooling = graph.dragNode ? 0.35 : graph.alpha;
  if (cooling < 0.008) return;

  // Coulomb repulsion
  for (let i = 0; i < N; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < N; j++) {
      const b = nodes[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let distSq = dx * dx + dy * dy;
      if (distSq < 1) {
        dx = 0.5;
        dy = 0.5;
        distSq = 1;
      }
      const dist = Math.sqrt(distSq);
      const force = (3600 / distSq) * cooling;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      if (!a.pinned) { a.vx -= fx; a.vy -= fy; }
      if (!b.pinned) { b.vx += fx; b.vy += fy; }
    }
  }

  // Spring attraction along edges
  for (const e of edges) {
    const a = e.sNode;
    const b = e.tNode;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const ideal = e.kind === 'answer' ? 98 : 138;
    const k = e.kind === 'synapse' ? 0.032 : 0.024;
    const f = (dist - ideal) * k * cooling;
    const fx = (dx / dist) * f;
    const fy = (dy / dist) * f;
    if (!a.pinned) { a.vx += fx; a.vy += fy; }
    if (!b.pinned) { b.vx -= fx; b.vy -= fy; }
  }

  // Gentle centering gravity + damping
  for (const n of nodes) {
    if (n.pinned) {
      n.vx = 0;
      n.vy = 0;
      continue;
    }
    n.vx += -n.x * 0.004 * cooling;
    n.vy += -n.y * 0.004 * cooling;
    n.vx *= 0.82;
    n.vy *= 0.82;
    n.x += Math.max(-18, Math.min(18, n.vx));
    n.y += Math.max(-18, Math.min(18, n.vy));
  }

  if (!graph.dragNode) {
    graph.alpha *= 0.985;
  }
}

function drawGraph() {
  const canvas = elGraphCanvas;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w < 10 || h < 10) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Deep encyclopedia navy backdrop
  ctx.fillStyle = '#142438';
  ctx.fillRect(0, 0, w, h);

  // Subtle calibrated scientific coordinate grid
  const gridStep = Math.max(28, 60 * graph.zoom);
  const ox = ((w / 2 - graph.camX * graph.zoom) % gridStep + gridStep) % gridStep;
  const oy = ((h / 2 - graph.camY * graph.zoom) % gridStep + gridStep) % gridStep;
  ctx.strokeStyle = 'rgba(123, 214, 226, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = ox; x < w; x += gridStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = oy; y < h; y += gridStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Compute highlighted neighborhood
  const focusId = graph.hoverNodeId || state.activeId;
  const neighbors = new Set();
  if (focusId) {
    neighbors.add(focusId);
    for (const e of graph.edges) {
      if (e.source === focusId) neighbors.add(e.target);
      if (e.target === focusId) neighbors.add(e.source);
    }
  }

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(graph.zoom, graph.zoom);
  ctx.translate(-graph.camX, -graph.camY);

  // Draw edges
  for (const e of graph.edges) {
    const isConnected = focusId && (e.source === focusId || e.target === focusId);
    const isHoveredEdge = graph.hoverEdge === e;
    const baseCol =
      e.kind === 'synapse'
        ? RELATION_COLORS[e.relation] || '#68cf9e'
        : e.kind === 'wikilink'
          ? '#7bd6e2'
          : '#7b94b0';

    ctx.strokeStyle = baseCol;
    ctx.globalAlpha = isHoveredEdge ? 1 : isConnected ? 0.82 : focusId ? 0.14 : 0.38;
    ctx.lineWidth = (isHoveredEdge ? 2.8 : e.kind === 'synapse' ? 1.9 : 1.15) / Math.sqrt(graph.zoom);

    ctx.beginPath();
    ctx.moveTo(e.sNode.x, e.sNode.y);
    ctx.lineTo(e.tNode.x, e.tNode.y);
    ctx.stroke();

    // Directional tick for synapses & wikilinks
    if (isConnected || e.kind === 'synapse') {
      const dx = e.tNode.x - e.sNode.x;
      const dy = e.tNode.y - e.sNode.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const ax = e.tNode.x - ux * (e.tNode.r + 5);
      const ay = e.tNode.y - uy * (e.tNode.r + 5);
      ctx.fillStyle = baseCol;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - ux * 7 - uy * 3.5, ay - uy * 7 + ux * 3.5);
      ctx.lineTo(ax - ux * 7 + uy * 3.5, ay - uy * 7 - ux * 3.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Draw nodes
  for (const n of graph.nodes) {
    const isSelected = n.id === state.activeId;
    const isHovered = n.id === graph.hoverNodeId;
    const isNear = !focusId || neighbors.has(n.id);

    const fillCol =
      n.kind === 'question' ? '#7bd6e2' : n.kind === 'forum' ? '#68cf9e' : '#f6d876';

    ctx.globalAlpha = isNear ? 1 : 0.22;

    // Luminous optical halo for selected or hovered node
    if (isSelected || isHovered) {
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 7, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? 'rgba(246, 216, 118, 0.26)' : 'rgba(123, 214, 226, 0.22)';
      ctx.fill();
    }

    // Node geometry: hexagon ring for Open Questions, crystalline circle for Notebooks
    ctx.beginPath();
    if (n.kind === 'question') {
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 6;
        const px = n.x + Math.cos(ang) * n.r;
        const py = n.y + Math.sin(ang) * n.r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#1c314b';
      ctx.fill();
      ctx.lineWidth = (isSelected ? 2.6 : 1.8) / Math.sqrt(graph.zoom);
      ctx.strokeStyle = fillCol;
      ctx.stroke();

      // Inner core dot
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = fillCol;
      ctx.fill();
    } else {
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = fillCol;
      ctx.fill();
      if (isSelected || isHovered) {
        ctx.lineWidth = 2 / Math.sqrt(graph.zoom);
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    }

    // Labels
    if (state.showLabels && (isNear || graph.zoom > 0.92)) {
      const fontSize = Math.max(9.5, Math.min(13, 11.5 / Math.sqrt(graph.zoom)));
      ctx.font = `${isSelected || n.kind === 'question' ? '600' : '500'} ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isSelected || isHovered ? '#ffffff' : isNear ? '#f6f2e9' : '#7b94b0';
      const label = n.title.length > 30 ? `${n.title.slice(0, 28)}…` : n.title;
      ctx.fillText(label, n.x, n.y + n.r + 5);
    }
  }

  ctx.restore();
}

function animateGraph() {
  stepPhysics();
  drawGraph();
  requestAnimationFrame(animateGraph);
}

// Graph Pointer Interactions
function hitTestNode(wx, wy) {
  for (let i = graph.nodes.length - 1; i >= 0; i--) {
    const n = graph.nodes[i];
    const dx = wx - n.x;
    const dy = wy - n.y;
    const pad = Math.max(5, 6 / graph.zoom);
    if (dx * dx + dy * dy <= (n.r + pad) * (n.r + pad)) {
      return n;
    }
  }
  return null;
}

function hitTestEdge(wx, wy) {
  const thresh = 7 / graph.zoom;
  for (const e of graph.edges) {
    if (e.kind !== 'synapse' && !e.note) continue;
    const ax = e.sNode.x, ay = e.sNode.y;
    const bx = e.tNode.x, by = e.tNode.y;
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy || 1;
    let t = ((wx - ax) * dx + (wy - ay) * dy) / lenSq;
    t = Math.max(0.08, Math.min(0.92, t));
    const px = ax + t * dx, py = ay + t * dy;
    const dist = Math.hypot(wx - px, wy - py);
    if (dist <= thresh) return e;
  }
  return null;
}

let pointerDownPos = null;

elGraphCanvas.addEventListener('pointerdown', (ev) => {
  const rect = elGraphCanvas.getBoundingClientRect();
  const sx = ev.clientX - rect.left;
  const sy = ev.clientY - rect.top;
  const world = screenToWorld(sx, sy);
  pointerDownPos = { x: sx, y: sy };

  const hit = hitTestNode(world.x, world.y);
  if (hit) {
    graph.dragNode = hit;
    hit.pinned = true;
    elGraphCanvas.setPointerCapture(ev.pointerId);
  } else {
    graph.panning = true;
    graph.lastX = sx;
    graph.lastY = sy;
    elGraphCanvas.setPointerCapture(ev.pointerId);
  }
});

elGraphCanvas.addEventListener('pointermove', (ev) => {
  const rect = elGraphCanvas.getBoundingClientRect();
  const sx = ev.clientX - rect.left;
  const sy = ev.clientY - rect.top;
  const world = screenToWorld(sx, sy);

  if (graph.dragNode) {
    graph.dragNode.x = world.x;
    graph.dragNode.y = world.y;
    graph.alpha = Math.max(graph.alpha, 0.35);
    return;
  }

  if (graph.panning) {
    const dx = sx - graph.lastX;
    const dy = sy - graph.lastY;
    graph.camX -= dx / graph.zoom;
    graph.camY -= dy / graph.zoom;
    graph.lastX = sx;
    graph.lastY = sy;
    return;
  }

  const hit = hitTestNode(world.x, world.y);
  graph.hoverNodeId = hit ? hit.id : null;
  graph.hoverEdge = hit ? null : hitTestEdge(world.x, world.y);

  if (hit) {
    elGraphCanvas.style.cursor = 'pointer';
    elGraphTooltip.innerHTML = `<strong>${escapeHtml(hit.title)}</strong><span>${escapeHtml(hit.sub)} · ${hit.degree} enlaces</span>`;
    elGraphTooltip.style.left = `${Math.min(rect.width - 220, sx + 14)}px`;
    elGraphTooltip.style.top = `${Math.max(54, Math.min(rect.height - 64, sy - 14))}px`;
    elGraphTooltip.hidden = false;
  } else if (graph.hoverEdge) {
    const e = graph.hoverEdge;
    elGraphCanvas.style.cursor = 'help';
    elGraphTooltip.innerHTML = `<strong>${escapeHtml(RELATION_LABELS[e.relation] || e.relation)}</strong><span>${escapeHtml(e.sNode.title)} → ${escapeHtml(e.tNode.title)}</span>${e.note ? `<small>${escapeHtml(e.note)}</small>` : ''}`;
    elGraphTooltip.style.left = `${Math.min(rect.width - 250, sx + 14)}px`;
    elGraphTooltip.style.top = `${Math.max(54, Math.min(rect.height - 80, sy - 14))}px`;
    elGraphTooltip.hidden = false;
  } else {
    elGraphCanvas.style.cursor = 'crosshair';
    elGraphTooltip.hidden = true;
  }
});

elGraphCanvas.addEventListener('pointerup', (ev) => {
  const rect = elGraphCanvas.getBoundingClientRect();
  const sx = ev.clientX - rect.left;
  const sy = ev.clientY - rect.top;
  const moved = pointerDownPos ? Math.hypot(sx - pointerDownPos.x, sy - pointerDownPos.y) : 99;

  if (graph.dragNode) {
    const clicked = graph.dragNode;
    clicked.pinned = false;
    graph.dragNode = null;
    if (moved < 6) {
      openNode(clicked.id);
    }
  }
  graph.panning = false;
});

elGraphCanvas.addEventListener('pointerleave', () => {
  graph.hoverNodeId = null;
  graph.hoverEdge = null;
  elGraphTooltip.hidden = true;
});

elGraphCanvas.addEventListener(
  'wheel',
  (ev) => {
    ev.preventDefault();
    const factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
    graph.zoom = Math.max(0.28, Math.min(2.8, graph.zoom * factor));
  },
  { passive: false }
);

// ---------------------------------------------------------------------------
// Render Vault Sidebar, Document Reader & Markdown Composer
// ---------------------------------------------------------------------------
function openNode(nodeId, { center = false } = {}) {
  state.activeId = nodeId;
  state.mode = 'read';
  state.editingId = null;
  const url = new URL(location.href);
  url.searchParams.set('node', nodeId);
  history.replaceState(null, '', url);
  renderAll();
  if (center) focusNodeInGraph(nodeId);
}

function renderSidebar(all, edges) {
  const deg = new Map();
  for (const e of edges) {
    deg.set(e.source, (deg.get(e.source) || 0) + 1);
    deg.set(e.target, (deg.get(e.target) || 0) + 1);
  }

  const search = state.filterSearch.trim().toLowerCase();
  const qFilter = state.filterQuestion;
  const sFilter = state.filterScale;

  const filterItem = (n) => {
    if (qFilter && n.kind !== 'question' && n.questionId !== qFilter) return false;
    if (sFilter && n.scale !== sFilter) return false;
    if (search) {
      const hay = `${n.id} ${n.title} ${n.summary} ${n.authorName || ''} ${(n.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  };

  // Questions list
  const qItems = all.filter((n) => n.kind === 'question');
  elCountQ.textContent = String(qItems.length);
  elListQ.innerHTML = qItems
    .map((q) => {
      const replies = state.forumNotebooks.filter((n) => n.questionId === q.id).length;
      const active = state.activeId === q.id && state.mode === 'read' ? ' active' : '';
      return `<button type="button" class="vault-item${active}" data-open-node="${q.id}">
        <span class="vault-item-top">
          <span class="vault-item-title">${escapeHtml(q.short)}</span>
          <span class="vault-item-code">${q.id}</span>
        </span>
        <span class="vault-item-meta">${replies} resp. foro · ${deg.get(q.id) || 0} enlaces</span>
      </button>`;
    })
    .join('');

  // Forum notebooks list
  const forumItems = all.filter((n) => n.kind === 'forum' && filterItem(n));
  elCountForum.textContent = String(forumItems.length);
  if (!forumItems.length) {
    elListForum.innerHTML = `<p class="muted" style="font-size:12.5px;padding:6px 4px">Aún no hay cuadernos de seguidores en este filtro. Inicia sesión con Google para publicar el primero.</p>`;
  } else {
    elListForum.innerHTML = forumItems
      .map((n) => {
        const active = state.activeId === n.id && state.mode === 'read' ? ' active' : '';
        return `<button type="button" class="vault-item${active}" data-open-node="${escapeHtml(n.id)}">
          <span class="vault-item-top">
            <span class="vault-item-title">${escapeHtml(n.title)}</span>
            <span class="vault-item-code follower">${escapeHtml(n.questionId)}</span>
          </span>
          <span class="vault-item-meta">${escapeHtml(n.authorName)} · ${escapeHtml(n.scale)} · ${deg.get(n.id) || 0} enlaces</span>
        </button>`;
      })
      .join('');
  }

  // Reference seed notebooks list
  const seedItems = all.filter((n) => n.kind === 'seed' && filterItem(n));
  elCountSeeds.textContent = String(seedItems.length);
  elListSeeds.innerHTML = seedItems
    .map((n) => {
      const active = state.activeId === n.id && state.mode === 'read' ? ' active' : '';
      return `<button type="button" class="vault-item${active}" data-open-node="${escapeHtml(n.id)}">
        <span class="vault-item-top">
          <span class="vault-item-title">${escapeHtml(n.title)}</span>
          <span class="vault-item-code">${escapeHtml(n.questionId)}</span>
        </span>
        <span class="vault-item-meta">Base · ${escapeHtml(n.scale)} · ${deg.get(n.id) || 0} enlaces</span>
      </button>`;
    })
    .join('');
}

function renderReader(all, byId, edges) {
  if (state.mode === 'compose') {
    renderComposer(all);
    return;
  }

  const node = byId.get(state.activeId) || all[0];
  if (!node) return;
  state.activeId = node.id;

  const canEdit =
    node.kind === 'forum' &&
    state.user &&
    (node.authorId === state.user.uid || state.user.email === 'joaco.morib@gmail.com');

  const outgoing = edges.filter((e) => e.source === node.id);
  const incoming = edges.filter((e) => e.target === node.id);

  const renderEdgeItem = (e, dir) => {
    const otherId = dir === 'out' ? e.target : e.source;
    const other = byId.get(otherId);
    if (!other) return '';
    const canDel =
      e.connId &&
      state.user &&
      (e.authorId === state.user.uid || state.user.email === 'joaco.morib@gmail.com');
    const relLabel = e.kind === 'answer' ? 'Responde' : e.kind === 'wikilink' ? 'Enlace [[ ]]' : RELATION_LABELS[e.relation] || e.relation;
    return `<div class="synapse-item">
      <div class="synapse-item-head">
        <button type="button" class="synapse-link" data-open-node="${escapeHtml(other.id)}">${escapeHtml(other.kind === 'question' ? `${other.id} · ${other.short}` : other.title)}</button>
        <span class="synapse-rel ${escapeHtml(e.relation)}">${escapeHtml(relLabel)}</span>
      </div>
      ${e.note ? `<div class="synapse-note">${escapeHtml(e.note)}${e.authorName ? ` — ${escapeHtml(e.authorName)}` : ''}</div>` : ''}
      ${canDel ? `<button type="button" class="synapse-del" data-del-conn="${escapeHtml(e.connId)}">Eliminar conexión</button>` : ''}
    </div>`;
  };

  const questionParent = node.questionId ? byId.get(node.questionId) : null;
  const kindLabel =
    node.kind === 'question'
      ? `Pregunta abierta · ${node.id}`
      : node.kind === 'forum'
        ? `Cuaderno de foro · ${node.authorName}${node.authorRole ? ` (${node.authorRole})` : ''}`
        : `Nota base del Observatorio`;

  elDocCard.innerHTML = `
    <div class="doc-meta-bar">
      <div class="doc-meta-line">
        <strong>${escapeHtml(kindLabel)}</strong>
        <span aria-hidden="true">·</span>
        <span>Escala: ${escapeHtml(node.scale || 'multiescalar')}</span>
        ${node.updatedAt ? `<span aria-hidden="true">·</span><span>${formatDate(node.updatedAt)}</span>` : ''}
        ${questionParent ? `<span aria-hidden="true">·</span><button type="button" class="wikilink" data-open-node="${questionParent.id}">[[${questionParent.id}]]</button>` : ''}
      </div>
      <div class="doc-actions">
        ${node.kind === 'question' ? `<button type="button" class="btn btn-rust" id="btnReplyQuestion">+ Responder con cuaderno</button>` : ''}
        <button type="button" class="btn" id="btnWeaveConn">+ Conectar idea</button>
        ${canEdit ? `<button type="button" class="btn" id="btnEditNode">Editar</button><button type="button" class="btn" id="btnDeleteNode">Eliminar</button>` : ''}
      </div>
    </div>

    <h1 class="doc-title">${escapeHtml(node.title)}</h1>
    ${node.summary ? `<p class="doc-summary">${escapeHtml(node.summary)}</p>` : ''}
    ${node.tags?.length ? `<div class="doc-tags">${node.tags.map((t) => `<span>#${escapeHtml(t)}</span>`).join('')}</div>` : ''}

    <div class="md-body">${renderMarkdown(node.body, all)}</div>

    <div class="synapse-section">
      <div class="synapse-head">
        <h3>Red de conexiones (${outgoing.length + incoming.length})</h3>
        <span class="kicker">Usa [[slug]] en tu cuaderno o teje una conexión explícita</span>
      </div>
      <div class="synapse-grid">
        <div class="synapse-col">
          <h4>Conexiones salientes (${outgoing.length})</h4>
          <div class="synapse-list">
            ${outgoing.length ? outgoing.map((e) => renderEdgeItem(e, 'out')).join('') : '<p class="muted" style="font-size:13px">Sin conexiones salientes aún.</p>'}
          </div>
        </div>
        <div class="synapse-col">
          <h4>Mencionado en / Backlinks (${incoming.length})</h4>
          <div class="synapse-list">
            ${incoming.length ? incoming.map((e) => renderEdgeItem(e, 'in')).join('') : '<p class="muted" style="font-size:13px">Ningún otro cuaderno apunta todavía a esta idea.</p>'}
          </div>
        </div>
      </div>
    </div>
  `;

  $('btnReplyQuestion')?.addEventListener('click', () => startCompose({ questionId: node.id }));
  $('btnWeaveConn')?.addEventListener('click', () => openConnectionModal(node, all));
  $('btnEditNode')?.addEventListener('click', () => startCompose({ editNode: node }));
  $('btnDeleteNode')?.addEventListener('click', () => handleDeleteNotebook(node));
}

function startCompose({ questionId = null, editNode = null } = {}) {
  if (!state.user) {
    handleSignIn().then((ok) => {
      if (ok) startCompose({ questionId, editNode });
    });
    return;
  }
  state.mode = 'compose';
  state.previewMode = false;
  state.editingId = editNode ? editNode.id : null;
  state.composeDraft = editNode
    ? {
        title: editNode.title,
        questionId: editNode.questionId,
        scale: editNode.scale,
        authorName: editNode.authorName,
        authorRole: editNode.authorRole || '',
        summary: editNode.summary || '',
        tags: (editNode.tags || []).join(', '),
        body: editNode.body,
      }
    : {
        title: '',
        questionId: questionId || (state.activeId.startsWith('P0') ? state.activeId : 'P01'),
        scale: 'cuenca',
        authorName: state.user.displayName || 'Investigador/a',
        authorRole: '',
        summary: '',
        tags: '',
        body: `## Hipótesis o observación\n\nEscribe aquí tu respuesta como cuaderno de investigación. Puedes enlazar otras ideas escribiendo [[${questionId || 'P01'}]] o usando el selector superior.\n\n### Evidencia o fuente\n- `,
      };
  renderAll();
}

function renderComposer(all) {
  const d = state.composeDraft;
  const isEdit = Boolean(state.editingId);

  const linkOptions = all
    .map((n) => `<option value="${escapeHtml(n.slug || n.id)}">${escapeHtml(n.kind === 'question' ? `${n.id} · ${n.short}` : n.title)}</option>`)
    .join('');

  elDocCard.innerHTML = `
    <div class="doc-meta-bar">
      <div class="doc-meta-line">
        <strong>${isEdit ? 'Editando cuaderno' : 'Nuevo cuaderno en el foro'}</strong>
        <span aria-hidden="true">·</span>
        <span>Soporta Markdown y enlaces [[wikilink]]</span>
      </div>
      <div class="doc-actions">
        <button type="button" class="btn" id="btnCancelCompose">Cancelar</button>
      </div>
    </div>

    <form id="notebookForm" class="composer-grid">
      <label class="field">
        <span>Título de la idea o cuaderno (3–140 caracteres)</span>
        <input type="text" id="nbTitle" required minlength="3" maxlength="140" value="${escapeHtml(d.title)}" placeholder="Ej. Comparación de caudales DGA en la cuenca del Petorca frente a cobertura agrícola">
      </label>

      <div class="composer-row-2">
        <label class="field">
          <span>Pregunta abierta que responde</span>
          <select id="nbQuestion" required>
            ${QUESTIONS.map((q) => `<option value="${q.id}" ${d.questionId === q.id ? 'selected' : ''}>${q.id} · ${escapeHtml(q.short)}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span>Escala territorial</span>
          <select id="nbScale" required>
            ${['pixel', 'parcela', 'localidad', 'comuna', 'cuenca', 'region', 'pais', 'multiescalar']
              .map((sc) => `<option value="${sc}" ${d.scale === sc ? 'selected' : ''}>${sc}</option>`)
              .join('')}
          </select>
        </label>
      </div>

      <div class="composer-row-2">
        <label class="field">
          <span>Nombre visible del autor</span>
          <input type="text" id="nbAuthorName" required minlength="1" maxlength="80" value="${escapeHtml(d.authorName)}">
        </label>
        <label class="field">
          <span>Disciplina, territorio o rol (opcional)</span>
          <input type="text" id="nbAuthorRole" maxlength="60" value="${escapeHtml(d.authorRole)}" placeholder="Ej. Hidrología · Valparaíso">
        </label>
      </div>

      <label class="field">
        <span>Síntesis breve (máx. 280 caracteres)</span>
        <input type="text" id="nbSummary" maxlength="280" value="${escapeHtml(d.summary)}" placeholder="Idea central que aparecerá al inspeccionar este nodo en el mapa de redes">
      </label>

      <label class="field">
        <span>Etiquetas (separadas por coma, máx. 8)</span>
        <input type="text" id="nbTags" maxlength="160" value="${escapeHtml(d.tags)}" placeholder="cuencas, dga, agua, territorio">
      </label>

      <div>
        <div class="composer-toolbar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <select id="insertLinkSelect" aria-label="Insertar enlace a otro cuaderno">
              <option value="">Insertar enlace [[...]]</option>
              ${linkOptions}
            </select>
            <button type="button" class="btn" id="btnInsertLink" style="min-height:32px;padding:4px 10px;font-size:12px">+ Enlazar</button>
          </div>
          <div class="segmented" role="group" aria-label="Modo de edición">
            <button type="button" id="btnTabWrite" aria-pressed="${!state.previewMode}">Escribir</button>
            <button type="button" id="btnTabPreview" aria-pressed="${state.previewMode}">Vista previa</button>
          </div>
        </div>
        <textarea id="nbBody" class="composer-textarea" required minlength="10" maxlength="12000" ${state.previewMode ? 'hidden' : ''}>${escapeHtml(d.body)}</textarea>
        <div id="nbPreview" class="composer-preview md-body" ${state.previewMode ? '' : 'hidden'}>${renderMarkdown(d.body, all)}</div>
      </div>

      <p class="form-msg" id="nbMsg"></p>

      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn" id="btnCancelCompose2">Cancelar</button>
        <button type="submit" class="btn btn-rust" id="nbSubmit">${isEdit ? 'Guardar cambios' : 'Publicar cuaderno en la red'}</button>
      </div>
    </form>
  `;

  const syncDraftFromInputs = () => {
    state.composeDraft = {
      title: $('nbTitle').value,
      questionId: $('nbQuestion').value,
      scale: $('nbScale').value,
      authorName: $('nbAuthorName').value,
      authorRole: $('nbAuthorRole').value,
      summary: $('nbSummary').value,
      tags: $('nbTags').value,
      body: $('nbBody').value,
    };
  };

  $('btnCancelCompose').onclick = $('btnCancelCompose2').onclick = () => {
    state.mode = 'read';
    state.editingId = null;
    renderAll();
  };

  $('btnInsertLink').onclick = () => {
    const val = $('insertLinkSelect').value;
    if (!val) return;
    const ta = $('nbBody');
    const token = `[[${val}]]`;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + token + ta.value.slice(end);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + token.length;
    syncDraftFromInputs();
    if (state.previewMode) $('nbPreview').innerHTML = renderMarkdown(ta.value, all);
  };

  $('btnTabWrite').onclick = () => {
    syncDraftFromInputs();
    state.previewMode = false;
    renderComposer(all);
  };

  $('btnTabPreview').onclick = () => {
    syncDraftFromInputs();
    state.previewMode = true;
    renderComposer(all);
  };

  $('notebookForm').onsubmit = async (ev) => {
    ev.preventDefault();
    syncDraftFromInputs();
    await saveNotebookFromDraft(all);
  };
}

// ---------------------------------------------------------------------------
// Firestore Mutations (Strict Blueprint Validation + Structured Error Handler)
// ---------------------------------------------------------------------------
async function saveNotebookFromDraft(all) {
  const msg = $('nbMsg');
  const submitBtn = $('nbSubmit');
  if (!state.user || !db) {
    msg.textContent = 'Debes iniciar sesión con Google para publicar.';
    msg.className = 'form-msg error';
    return;
  }

  const d = state.composeDraft;
  const title = d.title.trim().slice(0, 140);
  const summary = d.summary.trim().slice(0, 280);
  const body = d.body.trim().slice(0, 12000);
  const authorName = d.authorName.trim().slice(0, 80) || state.user.displayName || 'Participante';
  const authorRole = d.authorRole.trim().slice(0, 60);
  const questionId = QUESTIONS.some((q) => q.id === d.questionId) ? d.questionId : 'P01';
  const scale = ['pixel', 'parcela', 'localidad', 'comuna', 'cuenca', 'region', 'pais', 'multiescalar'].includes(d.scale)
    ? d.scale
    : 'multiescalar';

  if (title.length < 3) {
    msg.textContent = 'El título necesita al menos 3 caracteres.';
    msg.className = 'form-msg error';
    return;
  }
  if (body.length < 10) {
    msg.textContent = 'El cuerpo del cuaderno necesita al menos 10 caracteres.';
    msg.className = 'form-msg error';
    return;
  }

  const tags = d.tags
    .split(',')
    .map((t) => t.trim().replace(/^#/, '').slice(0, 40))
    .filter(Boolean)
    .slice(0, 8);

  const linkedIds = extractLinkedIds(body, questionId, all);
  const slug = slugify(title);
  const docId = state.editingId || generateId('nb');
  const path = `notebooks/${docId}`;

  submitBtn.disabled = true;
  msg.textContent = 'Guardando cuaderno en Firestore…';
  msg.className = 'form-msg';

  try {
    if (state.editingId) {
      await updateDoc(doc(db, 'notebooks', docId), {
        title,
        slug,
        questionId,
        summary,
        body,
        scale,
        tags,
        linkedIds,
        authorName,
        authorRole,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'notebooks', docId), {
        title,
        slug,
        questionId,
        summary,
        body,
        scale,
        tags,
        linkedIds,
        authorId: state.user.uid,
        authorName,
        authorRole,
        visibility: 'public',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    state.mode = 'read';
    state.editingId = null;
    state.activeId = docId;
    renderAll();
    focusNodeInGraph(docId);
  } catch (error) {
    msg.textContent = 'No se pudo guardar el cuaderno. Revisa tu sesión o los límites de texto.';
    msg.className = 'form-msg error';
    submitBtn.disabled = false;
    handleFirestoreError(error, state.editingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

async function handleDeleteNotebook(node) {
  if (!state.user || !db) return;
  const path = `notebooks/${node.id}`;
  try {
    await deleteDoc(doc(db, 'notebooks', node.id));
    state.activeId = node.questionId || 'P01';
    renderAll();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function openConnectionModal(sourceNode, all) {
  if (!state.user) {
    handleSignIn().then((ok) => {
      if (ok) openConnectionModal(sourceNode, all);
    });
    return;
  }
  elConnSourceId.value = sourceNode.id;
  elConnSourceLabel.value = sourceNode.kind === 'question' ? `${sourceNode.id} · ${sourceNode.title}` : sourceNode.title;
  elConnTargetId.innerHTML = all
    .filter((n) => n.id !== sourceNode.id)
    .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.kind === 'question' ? `${n.id} · ${n.short}` : `${n.title} (${n.questionId || 'Base'})`)}</option>`)
    .join('');
  elConnNote.value = '';
  elConnMsg.textContent = '';
  elConnDialog.showModal();
}

elConnForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!state.user || !db) return;
  const sourceId = elConnSourceId.value;
  const targetId = elConnTargetId.value;
  const relation = elConnRelation.value;
  const note = elConnNote.value.trim().slice(0, 240);
  if (!sourceId || !targetId || sourceId === targetId) return;

  const connId = generateId('cx');
  const path = `connections/${connId}`;
  const btn = $('connSubmit');
  btn.disabled = true;
  elConnMsg.textContent = 'Tejiendo conexión en la red…';
  elConnMsg.className = 'form-msg';

  try {
    await setDoc(doc(db, 'connections', connId), {
      sourceId,
      targetId,
      relation,
      note,
      authorId: state.user.uid,
      authorName: (state.user.displayName || 'Participante').slice(0, 80),
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
    elConnDialog.close();
    btn.disabled = false;
  } catch (error) {
    elConnMsg.textContent = 'No se pudo guardar la conexión.';
    elConnMsg.className = 'form-msg error';
    btn.disabled = false;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
});

async function handleDeleteConnection(connId) {
  if (!state.user || !db) return;
  const path = `connections/${connId}`;
  try {
    await deleteDoc(doc(db, 'connections', connId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Global UI Wiring & Rendering
// ---------------------------------------------------------------------------
function renderAll() {
  const { all, byId, edges, visibleNodes, visibleEdges } = buildGraphData();
  renderSidebar(all, edges);
  renderReader(all, byId, edges);
  syncGraphSimulation(visibleNodes, visibleEdges);
}

// Delegated clicks for vault items, wikilinks, backlinks, and delete connection
document.addEventListener('click', (ev) => {
  const openBtn = ev.target.closest('[data-open-node]');
  if (openBtn) {
    openNode(openBtn.dataset.openNode, { center: true });
    return;
  }
  const delConn = ev.target.closest('[data-del-conn]');
  if (delConn) {
    handleDeleteConnection(delConn.dataset.delConn);
  }
});

// Toolbar Filters & Modes
elSearch.addEventListener('input', () => {
  state.filterSearch = elSearch.value;
  renderAll();
});
elFilterQ.addEventListener('change', () => {
  state.filterQuestion = elFilterQ.value;
  renderAll();
});
elFilterScale.addEventListener('change', () => {
  state.filterScale = elFilterScale.value;
  renderAll();
});

document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.viewMode = btn.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.mode === state.viewMode));
    });
    elShell.classList.remove('mode-graph', 'mode-note');
    if (state.viewMode === 'graph') elShell.classList.add('mode-graph');
    if (state.viewMode === 'note') elShell.classList.add('mode-note');
    setTimeout(fitGraphToView, 60);
  });
});

$('btnLocalGraph').addEventListener('click', (ev) => {
  state.localGraphOnly = !state.localGraphOnly;
  ev.currentTarget.setAttribute('aria-pressed', String(state.localGraphOnly));
  renderAll();
  setTimeout(fitGraphToView, 60);
});

$('btnLabels').addEventListener('click', (ev) => {
  state.showLabels = !state.showLabels;
  ev.currentTarget.setAttribute('aria-pressed', String(state.showLabels));
});

$('btnFitGraph').addEventListener('click', fitGraphToView);
$('btnZoomIn').addEventListener('click', () => { graph.zoom = Math.min(2.8, graph.zoom * 1.25); });
$('btnZoomOut').addEventListener('click', () => { graph.zoom = Math.max(0.28, graph.zoom / 1.25); });
$('connClose').addEventListener('click', () => elConnDialog.close());
$('connCancel').addEventListener('click', () => elConnDialog.close());
elBtnNewTop.addEventListener('click', () => startCompose());

// Auth Buttons
async function handleSignIn() {
  if (!auth || !googleProvider) return false;
  try {
    await signInWithPopup(auth, googleProvider);
    return true;
  } catch (err) {
    console.error('Auth error:', err);
    return false;
  }
}

elBtnSignIn.addEventListener('click', handleSignIn);
elBtnSignOut.addEventListener('click', async () => {
  if (auth) await signOut(auth);
});

// ---------------------------------------------------------------------------
// Firebase Boot, Startup testConnection(), Auth Gate & Live Listeners
// ---------------------------------------------------------------------------
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

async function boot() {
  // Initial render with canonical questions + reference notes immediately (zero latency)
  renderAll();
  setTimeout(fitGraphToView, 80);
  requestAnimationFrame(animateGraph);

  try {
    const cfg = await fetch('/firebase-applet-config.json').then((r) => {
      if (!r.ok) throw new Error('No se pudo cargar firebase-applet-config.json');
      return r.json();
    });
    const app = getApps().length ? getApp() : initializeApp(cfg);
    // CRITICAL: Explicitly pass cfg.firestoreDatabaseId
    db = getFirestore(app, cfg.firestoreDatabaseId);
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();

    testConnection();

    onAuthStateChanged(auth, (user) => {
      state.user = user;
      state.authReady = true;
      if (user) {
        elAuthStatus.textContent = user.displayName || user.email || 'Sesión activa';
        elBtnSignIn.hidden = true;
        elBtnSignOut.hidden = false;
      } else {
        elAuthStatus.textContent = 'Modo lectura';
        elBtnSignIn.hidden = false;
        elBtnSignOut.hidden = true;
      }
      renderAll();
    });

    // Live public forum notebooks (strictly scoped with visibility == 'public' and limit)
    const nbQuery = query(
      collection(db, 'notebooks'),
      where('visibility', '==', 'public'),
      limit(120)
    );
    onSnapshot(
      nbQuery,
      (snap) => {
        state.forumNotebooks = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
        renderAll();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'notebooks');
      }
    );

    // Live public semantic connections
    const cxQuery = query(
      collection(db, 'connections'),
      where('visibility', '==', 'public'),
      limit(200)
    );
    onSnapshot(
      cxQuery,
      (snap) => {
        state.connections = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        renderAll();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'connections');
      }
    );
  } catch (err) {
    console.error('Error al iniciar Firebase:', err);
    elAuthStatus.textContent = 'Conexión diferida';
  }
}

boot();
