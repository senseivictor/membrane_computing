import { Membrane } from '../model/Membrane';
import { Token } from '../model/Token';
import { Enzyme } from '../model/Enzyme';
import { BindingReference, SimObject } from '../model/SimObject';
import { getContainedCells, snapshotTree } from './membraneTree';

export interface KnapsackItem {
  name: string;
  label: string;
  weight: number;
  value: number;
}

export interface KnapsackConfig {
  items: KnapsackItem[];
  maxWeight: number;
  maxSteps: number;
  seed: number;
  pH0: number;
  kappa: number;
  pKa: number;
}

export const DEFAULT_KNAPSACK_CONFIG: KnapsackConfig = {
  items: [
    { name: 'tent', label: 'Tent', weight: 2, value: 3 },
    { name: 'stove', label: 'Stove', weight: 3, value: 2 },
    { name: 'rope', label: 'Rope', weight: 1, value: 2 }
  ],
  maxWeight: 5,
  maxSteps: 42,
  seed: 2026,
  pH0: 7.0,
  kappa: 0.1,
  pKa: 6.5
};

export const ARTICLE_KNAPSACK_CONFIG: KnapsackConfig = {
  items: [
    { name: 'tent', label: 'Tent', weight: 4, value: 6 },
    { name: 'stove', label: 'Stove', weight: 3, value: 5 },
    { name: 'rope', label: 'Rope', weight: 2, value: 3 }
  ],
  maxWeight: 5,
  maxSteps: 42,
  seed: 2026,
  pH0: 7.0,
  kappa: 0.1,
  pKa: 6.5
};

export type CellPhase =
  | 'initial'
  | 'dividing_diffusing'
  | 'dividing_bound'
  | 'counting_saturation'
  | 'dissolving_objects'
  | 'weight_filtering'
  | 'apoptosis'
  | 'value_binding'
  | 'value_producing';

export interface EnzymeVisualSnapshot {
  id: string;
  name: string;
  capacity: number;
  boundCount: number;
  sites: Array<{
    siteKey: string;
    name: string;
    boundTarget: string | null;
  }>;
  boundToDNA?: boolean;
}

export interface ObjectCellVisualSnapshot {
  id: string;
  name: string;
  label: string;
  weightCount: number;
  valueIonCount: number;
  hasDnaToken: boolean;
  divSelectHidden: boolean;
  divSelectBound: boolean;
  evalBound: boolean;
}

export interface TokenVisualSnapshot {
  id: string;
  kind: 'div_select' | 'div_count' | 'eval' | 'weight' | 'ion' | 'dna';
  label: string;
  boundTo: string | null;
}

export interface GenCellVisualSnapshot {
  id: string;
  parentId: string | null;
  divisionPath: string;
  x: number;
  y: number;
  radius: number;
  phase: CellPhase;
  phaseLabel: string;
  description: string;
  divisionRound: number;
  totalRounds: number;
  selectedObjectName: string | null;
  comboNames: string[];
  dnaMask: string;
  totalWeight: number;
  totalValue: number;
  pH: number;
  activity: number;
  producedCompounds: number;
  objectCells: ObjectCellVisualSnapshot[];
  enzymes: EnzymeVisualSnapshot[];
  freeTokens: TokenVisualSnapshot[];
}

export interface ProteinCompoundSnapshot {
  id: string;
  sourceCellId: string;
  comboNames: string[];
  comboLabel: string;
  dnaMask: string;
  weight: number;
  value: number;
  pH: number;
  activity: number;
  status: 'active' | 'destabilized';
  x: number;
  y: number;
  age: number;
}

export interface SimulationStepSnapshot {
  step: number;
  skinRadius: number;
  skinDescription: string;
  cells: GenCellVisualSnapshot[];
  compounds: ProteinCompoundSnapshot[];
  stats: {
    activeCells: number;
    dividingCells: number;
    evaluatingCells: number;
    apoptosisEvents: number;
    activeCompounds: number;
    destabilizedCompounds: number;
    winningCombos: Array<{ comboLabel: string; dnaMask: string; weight: number; value: number; activity: number; count: number }>;
  };
  tree: any;
}

export interface SimulationTimeline {
  config: KnapsackConfig;
  steps: SimulationStepSnapshot[];
}

/** Protein compound exported from surviving GEN cells into Cell_skin. */
export class ProteinCompound extends SimObject {
  sourceCellId: string;
  comboNames: string[];
  dnaMask: string;
  weight: number;
  value: number;
  pH: number;
  activity: number;
  status: 'active' | 'destabilized' = 'active';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age = 0;

  constructor(params: {
    id: string;
    sourceCellId: string;
    comboNames: string[];
    dnaMask: string;
    weight: number;
    value: number;
    pH: number;
    activity: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
  }) {
    super(params.id);
    this.sourceCellId = params.sourceCellId;
    this.comboNames = params.comboNames;
    this.dnaMask = params.dnaMask;
    this.weight = params.weight;
    this.value = params.value;
    this.pH = params.pH;
    this.activity = params.activity;
    this.x = params.x;
    this.y = params.y;
    this.vx = params.vx;
    this.vy = params.vy;
  }
}

interface InternalCellState {
  phase: CellPhase;
  brownianCooldown: number;
  divisionRound: number;
  divisionPath: string;
  parentId: string | null;
  selectedObjectId: string | null;
  selectedObjectName: string | null;
  x: number;
  y: number;
  radius: number;
  producedCompounds: number;
  totalWeight: number;
  totalValue: number;
  pH: number;
  activity: number;
}

export const SKIN_RADIUS = 420;

/** Mulberry32 deterministic PRNG so scrubbing forward/backward is 100% consistent. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeAcidityAndActivity(value: number, config: KnapsackConfig) {
  const pH = config.pH0 - config.kappa * value;
  const activity = 1 / (1 + Math.pow(10, pH - config.pKa));
  return { pH, activity };
}

/** Creates the exact initial Cell_skin -> Cell_gen_0 configuration from algorithm.txt. */
export function buildInitialSkin(config: KnapsackConfig): Membrane {
  const skin = new Membrane('Cell_skin');
  const n = config.items.length;
  const weightCapacity = config.maxWeight + 1; // m = W + 1 receptors so w(x) > W fills the enzyme

  const gen = skin.add({ type: Membrane, name: 'gen_0' });

  for (const item of config.items) {
    gen.add({
      type: Membrane,
      name: item.name,
      situs: [
        { type: Token, name: 'div_select', quantity: 1 },
        { type: Token, name: 'eval', quantity: 1 }
      ],
      objects: [
        { type: Token, name: 'weight', quantity: item.weight, bind_to: { type: 'E', name: 'weight_count' } },
        { type: Token, name: 'ion', quantity: item.value },
        { type: Token, name: `DNA_${item.name}`, quantity: 1, bind_to: { type: 'E', name: 'DNA' } }
      ]
    });
  }

  gen.add({
    type: Token,
    name: 'div_select',
    quantity: 1,
    bind_to: { type: 'C' }
  });

  gen.add({
    type: Enzyme,
    name: 'div_count',
    situs: [{ type: Token, name: 'div_count', quantity: n }]
  });

  gen.add({
    type: Enzyme,
    name: 'weight_count',
    situs: [{ type: Token, name: 'weight', quantity: weightCapacity }]
  });

  gen.add({
    type: Enzyme,
    name: 'DNA',
    situs: [
      ...config.items.map(item => ({ type: Token, name: `DNA_${item.name}`, quantity: 1 })),
      { type: Enzyme, name: 'val_factory', quantity: 1 }
    ]
  });

  gen.add({
    type: Enzyme,
    name: 'val_factory',
    bind_to: { type: 'E', name: 'DNA' }
  });

  return skin;
}

function getSiteEntries(obj: SimObject): Array<{ siteKey: string; value: any; meta: any }> {
  const fields = obj as unknown as Record<string, any>;
  return Object.keys(fields)
    .filter(k => /^situs_\d+$/.test(k))
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)))
    .map(siteKey => ({
      siteKey,
      value: fields[siteKey],
      meta: obj.getBindingSiteMetadata(siteKey)
    }));
}

function getBoundCount(enzyme: Enzyme | undefined): number {
  if (!enzyme) return 0;
  return getSiteEntries(enzyme).filter(entry => entry.value instanceof BindingReference).length;
}

function getEnzymeCapacity(enzyme: Enzyme | undefined): number {
  if (!enzyme) return 0;
  return getSiteEntries(enzyme).length;
}

function getAllTokensAndEnzymes(gen: Membrane): SimObject[] {
  return Object.values(gen.objects).filter(
    (obj): obj is SimObject => obj instanceof SimObject && obj.alive
  );
}

function bindEligibleTokens(gen: Membrane, names: string[], rng: () => number) {
  const pool = getAllTokensAndEnzymes(gen);
  for (const obj of pool) {
    if (obj instanceof Token || obj instanceof Enzyme) {
      const baseName = obj.id.replace(/^(?:T|E)_/, '').replace(/_\d+$/, '');
      if (names.some(prefix => baseName === prefix || baseName.startsWith(prefix))) {
        obj.findAndBind(pool, rng);
      }
    }
  }
}

function emitToken(gen: Membrane, name: string, bind_to?: { type: 'T' | 'E' | 'C'; name?: string }) {
  return gen.add({
    type: Token,
    name,
    quantity: 1,
    ...(bind_to ? { bind_to } : {})
  });
}

function countFreeOrBoundTokens(gen: Membrane, prefix: string): number {
  return Object.values(gen.objects).filter(
    obj => obj instanceof Token && obj.alive && obj.id.startsWith(`T_${prefix}`)
  ).length;
}

function getUndecidedObjectCells(gen: Membrane): Membrane[] {
  return getContainedCells(gen).filter(cell =>
    getSiteEntries(cell).some(
      entry => entry.meta?.name === 'div_select' && !cell.isBindingSiteHidden(entry.siteKey) && entry.value === 'unbound'
    )
  );
}

function getComboFromCell(gen: Membrane, config: KnapsackConfig): { comboNames: string[]; dnaMask: string } {
  const dnaEnzyme = gen.objects.E_DNA as Enzyme | undefined;
  const boundDnaNames = new Set<string>();
  if (dnaEnzyme) {
    for (const entry of getSiteEntries(dnaEnzyme)) {
      if (entry.meta?.name?.startsWith('DNA_') && entry.value instanceof BindingReference) {
        boundDnaNames.add(entry.meta.name.slice('DNA_'.length));
      }
    }
  }

  // Fallback to contained object cells if DNA hasn't bound yet in this tick.
  for (const child of getContainedCells(gen)) {
    boundDnaNames.add(child.id.replace(/^Cell_/, ''));
  }

  const comboNames: string[] = [];
  const maskBits: string[] = [];
  for (const item of config.items) {
    if (boundDnaNames.has(item.name)) {
      comboNames.push(item.name);
      maskBits.push('1');
    } else {
      maskBits.push('0');
    }
  }
  return { comboNames, dnaMask: maskBits.join('') };
}

function formatComboLabel(comboNames: string[], config: KnapsackConfig): string {
  if (comboNames.length === 0) return '∅ (nimic)';
  return comboNames
    .map(name => config.items.find(i => i.name === name)?.label ?? name)
    .join(' + ');
}

function resolveCellLayout(states: Map<string, InternalCellState>, livingGens: Membrane[]) {
  const count = livingGens.length;
  if (count === 0) return;

  const targetRadius =
    count === 1 ? 165 :
    count === 2 ? 122 :
    count <= 4 ? 94 :
    72;

  for (const gen of livingGens) {
    const st = states.get(gen.id)!;
    st.radius = targetRadius;
    if (count === 1) {
      st.x = 0;
      st.y = 0;
    }
  }
  if (count === 1) return;

  const maxOrbit = SKIN_RADIUS - targetRadius - 62;
  for (let iter = 0; iter < 18; iter++) {
    for (let i = 0; i < count; i++) {
      const a = states.get(livingGens[i].id)!;
      for (let j = i + 1; j < count; j++) {
        const b = states.get(livingGens[j].id)!;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        if (dist < 0.01) {
          dx = (i % 2 === 0 ? 1 : -1) * 1.5;
          dy = 1;
          dist = Math.hypot(dx, dy);
        }
        const minDist = a.radius + b.radius + 26;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.52;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
    // Keep all GEN cells inside an inner orbit so Cell_skin periphery stays clear for PC_val_DNA.
    for (const gen of livingGens) {
      const st = states.get(gen.id)!;
      const dist = Math.hypot(st.x, st.y);
      if (dist > maxOrbit) {
        const scale = maxOrbit / dist;
        st.x *= scale;
        st.y *= scale;
      }
    }
  }
}

function buildPhaseText(
  gen: Membrane,
  st: InternalCellState,
  config: KnapsackConfig
): { phaseLabel: string; description: string; comboNames: string[]; dnaMask: string } {
  const { comboNames, dnaMask } = getComboFromCell(gen, config);
  const comboLabel = formatComboLabel(comboNames, config);
  const divCountEnzyme = gen.objects.E_div_count as Enzyme | undefined;
  const divBound = getBoundCount(divCountEnzyme);
  const divCap = getEnzymeCapacity(divCountEnzyme);
  const weightEnzyme = gen.objects.E_weight_count as Enzyme | undefined;
  const weightBound = getBoundCount(weightEnzyme);
  const weightCap = getEnzymeCapacity(weightEnzyme);
  const selectedLabel = st.selectedObjectName
    ? config.items.find(i => i.name === st.selectedObjectName)?.label ?? st.selectedObjectName
    : '';

  switch (st.phase) {
    case 'initial':
      return {
        phaseLabel: 'Configurație inițială',
        description: `Celula inițială GEN conține cele ${config.items.length} celule-obiect, tokenul T_div_select cu hook și enzimele E_div_count, E_weight_count, E_DNA și E_val_factory. Simularea este gata de start.`,
        comboNames,
        dnaMask
      };
    case 'dividing_diffusing':
      return {
        phaseLabel: `Diviziune (${st.divisionRound}/${config.items.length})`,
        description: `Tokenul T_div_select difuzează prin mișcare browniană căutând un situs liber pe o celulă-obiect aleatorie. Enzima E_div_count are ${divBound}/${divCap} receptori ocupați, iar E_DNA înregistrează obiectele prezente (${comboLabel}).`,
        comboNames,
        dnaMask
      };
    case 'dividing_bound':
      return {
        phaseLabel: `Diviziune declanșată (${selectedLabel})`,
        description: `T_div_select s-a unit prin mișcare browniană cu receptorul celulei ${selectedLabel}. Membrana GEN se divide în două celule fiice: una cu ${selectedLabel} (receptor ascuns) și una fără acesta.`,
        comboNames,
        dnaMask
      };
    case 'counting_saturation':
      return {
        phaseLabel: 'Saturare E_div_count → T_eval',
        description: `Toate obiectele și-au ascuns receptorii și E_div_count s-a umplut complet (${divBound}/${divCap}). Enzima eliberează ${config.items.length} tokeni T_eval pentru a dizolva celulele-obiect rămase.`,
        comboNames,
        dnaMask
      };
    case 'dissolving_objects':
      return {
        phaseLabel: 'Dizolvare celule-obiect',
        description: `Tokenii T_eval se leagă de situsurile celulelor-obiect și le dizolvă membranele. Tokenii de greutate (T_weight) și ionii acizi de valoare (T_ion) sunt eliberați în citoplasma GEN.`,
        comboNames,
        dnaMask
      };
    case 'weight_filtering':
      return {
        phaseLabel: 'Filtrare greutate (E_weight_count)',
        description: `Tokenii T_weight se leagă de enzima E_weight_count (${weightBound}/${weightCap} receptori ocupați, prag admis ≤ ${config.maxWeight}). Celula este verificată înainte de evaluarea valorii.`,
        comboNames,
        dnaMask
      };
    case 'apoptosis':
      return {
        phaseLabel: 'Apoptoză (greutate depășită)',
        description: `Enzima E_weight_count s-a umplut complet (${weightBound}/${weightCap}, greutate ${st.totalWeight} > ${config.maxWeight}). S-a emis semnalul de distrugere, iar această celulă încetează să mai existe.`,
        comboNames,
        dnaMask
      };
    case 'value_binding':
      return {
        phaseLabel: 'Cuplare E_DNA · E_val_factory',
        description: `Celula validă (greutate ${st.totalWeight} ≤ ${config.maxWeight}) unește E_DNA (${comboLabel}) cu E_val_factory. Cei ${st.totalValue} ioni acizi duc pH-ul la ${st.pH.toFixed(2)} (activitate A = ${st.activity.toFixed(3)}).`,
        comboNames,
        dnaMask
      };
    case 'value_producing':
      return {
        phaseLabel: 'Sinteză & export PC_val_DNA',
        description: `Complexul E_DNA·E_val_factory (${comboLabel}, V = ${st.totalValue}, pH = ${st.pH.toFixed(2)}, A = ${st.activity.toFixed(3)}) produce continuu compuși PC_val_DNA și îi exportă în membrana skin pentru competiție.`,
        comboNames,
        dnaMask
      };
  }
}

function captureStepSnapshot(
  step: number,
  skin: Membrane,
  states: Map<string, InternalCellState>,
  compounds: ProteinCompound[],
  apoptosisTotal: number,
  config: KnapsackConfig
): SimulationStepSnapshot {
  const livingGens = getContainedCells(skin).filter(c => c.id.startsWith('Cell_gen_') && c.alive);
  resolveCellLayout(states, livingGens);

  const cellSnapshots: GenCellVisualSnapshot[] = livingGens.map(gen => {
    const st = states.get(gen.id)!;
    const { phaseLabel, description, comboNames, dnaMask } = buildPhaseText(gen, st, config);

    const objectCells: ObjectCellVisualSnapshot[] = getContainedCells(gen).map(objCell => {
      const name = objCell.id.replace(/^Cell_/, '');
      const itemMeta = config.items.find(i => i.name === name);
      const sites = getSiteEntries(objCell);
      const divSite = sites.find(s => s.meta?.name === 'div_select');
      const evalSite = sites.find(s => s.meta?.name === 'eval');
      const children = Object.values(objCell.objects);
      const weightCount = children.filter(o => o instanceof Token && o.id.startsWith('T_weight')).length;
      const valueIonCount = children.filter(o => o instanceof Token && o.id.startsWith('T_ion')).length;
      const hasDnaToken = children.some(o => o instanceof Token && o.id.startsWith('T_DNA_'));
      return {
        id: objCell.id,
        name,
        label: itemMeta?.label ?? name,
        weightCount,
        valueIonCount,
        hasDnaToken,
        divSelectHidden: divSite ? objCell.isBindingSiteHidden(divSite.siteKey) : false,
        divSelectBound: divSite ? divSite.value instanceof BindingReference : false,
        evalBound: evalSite ? evalSite.value instanceof BindingReference : false
      };
    });

    const enzymes: EnzymeVisualSnapshot[] = Object.values(gen.objects)
      .filter((o): o is Enzyme => o instanceof Enzyme && o.alive)
      .map(enz => {
        const sites = getSiteEntries(enz).map(s => ({
          siteKey: s.siteKey,
          name: s.meta?.name ?? s.siteKey,
          boundTarget: s.value instanceof BindingReference ? s.value.target.id : null
        }));
        const hookRef = (enz as any).hook_1;
        return {
          id: enz.id,
          name: enz.id.replace(/^E_/, ''),
          capacity: sites.length,
          boundCount: sites.filter(s => s.boundTarget !== null).length,
          sites,
          boundToDNA: hookRef instanceof BindingReference && hookRef.target.id === 'E_DNA'
        };
      });

    const freeTokens: TokenVisualSnapshot[] = Object.values(gen.objects)
      .filter((o): o is Token => o instanceof Token && o.alive)
      .map(tok => {
        const hookRef = (tok as any).hook_1;
        let kind: TokenVisualSnapshot['kind'] = 'div_select';
        if (tok.id.startsWith('T_div_count')) kind = 'div_count';
        else if (tok.id.startsWith('T_eval')) kind = 'eval';
        else if (tok.id.startsWith('T_weight')) kind = 'weight';
        else if (tok.id.startsWith('T_ion')) kind = 'ion';
        else if (tok.id.startsWith('T_DNA_')) kind = 'dna';
        return {
          id: tok.id,
          kind,
          label: tok.id.replace(/^T_/, ''),
          boundTo: hookRef instanceof BindingReference ? hookRef.target.id : null
        };
      });

    return {
      id: gen.id,
      parentId: st.parentId,
      divisionPath: st.divisionPath,
      x: st.x,
      y: st.y,
      radius: st.radius,
      phase: st.phase,
      phaseLabel,
      description,
      divisionRound: st.divisionRound,
      totalRounds: config.items.length,
      selectedObjectName: st.selectedObjectName,
      comboNames,
      dnaMask,
      totalWeight: st.totalWeight,
      totalValue: st.totalValue,
      pH: st.pH,
      activity: st.activity,
      producedCompounds: st.producedCompounds,
      objectCells,
      enzymes,
      freeTokens
    };
  });

  const compoundSnapshots: ProteinCompoundSnapshot[] = compounds
    .filter(c => c.alive)
    .map(c => ({
      id: c.id,
      sourceCellId: c.sourceCellId,
      comboNames: c.comboNames,
      comboLabel: formatComboLabel(c.comboNames, config),
      dnaMask: c.dnaMask,
      weight: c.weight,
      value: c.value,
      pH: c.pH,
      activity: c.activity,
      status: c.status,
      x: c.x,
      y: c.y,
      age: c.age
    }));

  const activeCompounds = compoundSnapshots.filter(c => c.status === 'active');
  const destabilizedCompounds = compoundSnapshots.filter(c => c.status === 'destabilized').length;

  const comboMap = new Map<string, { comboLabel: string; dnaMask: string; weight: number; value: number; activity: number; count: number }>();
  for (const c of activeCompounds) {
    const existing = comboMap.get(c.dnaMask);
    if (existing) existing.count++;
    else {
      comboMap.set(c.dnaMask, {
        comboLabel: c.comboLabel,
        dnaMask: c.dnaMask,
        weight: c.weight,
        value: c.value,
        activity: c.activity,
        count: 1
      });
    }
  }
  const winningCombos = Array.from(comboMap.values()).sort((a, b) => b.activity - a.activity || b.count - a.count);

  const dividingCells = cellSnapshots.filter(
    c => c.phase === 'initial' || c.phase === 'dividing_diffusing' || c.phase === 'dividing_bound' || c.phase === 'counting_saturation' || c.phase === 'dissolving_objects'
  ).length;
  const evaluatingCells = cellSnapshots.filter(
    c => c.phase === 'value_binding' || c.phase === 'value_producing'
  ).length;

  let skinDescription = '';
  if (step === 0) {
    skinDescription = `Membrana skin găzduiește celula inițială GEN cu ${config.items.length} obiecte (capacitate maximă ghiozdan: ${config.maxWeight}). Apasă Play sau folosește controlul de pași pentru a porni computația paralelă.`;
  } else if (activeCompounds.length === 0) {
    skinDescription = `Pasul ${step}: Celulele GEN se divid și își procesează stările în paralel prin mișcare browniană (${cellSnapshots.length} celule vii în membrana skin).`;
  } else {
    const top = winningCombos[0];
    skinDescription = `Competiție în membrana skin (${activeCompounds.length} compuși activi, ${destabilizedCompounds} în dizolvare): compușii cu activitate maximă (${top.comboLabel}, V = ${top.value}, A = ${top.activity.toFixed(3)}) îi destabilizează și dizolvă pe cei mai slabi.`;
  }

  return {
    step,
    skinRadius: SKIN_RADIUS,
    skinDescription,
    cells: cellSnapshots,
    compounds: compoundSnapshots,
    stats: {
      activeCells: cellSnapshots.length,
      dividingCells,
      evaluatingCells,
      apoptosisEvents: apoptosisTotal,
      activeCompounds: activeCompounds.length,
      destabilizedCompounds,
      winningCombos
    },
    tree: snapshotTree(skin)
  };
}

/**
 * Runs the entire biological P-system simulation deterministically up to config.maxSteps
 * so the user can scrub backward/forward smoothly at any time.
 */
export function generateSimulationTimeline(config: KnapsackConfig = DEFAULT_KNAPSACK_CONFIG): SimulationTimeline {
  const rng = createSeededRng(config.seed);
  const skin = buildInitialSkin(config);
  const states = new Map<string, InternalCellState>();
  const initialGen = getContainedCells(skin)[0];

  const baseAcidity = computeAcidityAndActivity(0, config);
  states.set(initialGen.id, {
    phase: 'initial',
    brownianCooldown: 0,
    divisionRound: 0,
    divisionPath: '',
    parentId: null,
    selectedObjectId: null,
    selectedObjectName: null,
    x: 0,
    y: 0,
    radius: 165,
    producedCompounds: 0,
    totalWeight: 0,
    totalValue: 0,
    pH: baseAcidity.pH,
    activity: baseAcidity.activity
  });

  let nextGenNumber = 1;
  let nextCompoundNumber = 1;
  let apoptosisTotal = 0;
  const compounds: ProteinCompound[] = [];

  const steps: SimulationStepSnapshot[] = [
    captureStepSnapshot(0, skin, states, compounds, apoptosisTotal, config)
  ];

  for (let step = 1; step <= config.maxSteps; step++) {
    // 1. Dissolve compounds destabilized on the previous tick, then simulate Brownian collisions in Cell_skin.
    for (let i = compounds.length - 1; i >= 0; i--) {
      if (compounds[i].status === 'destabilized') {
        compounds[i].alive = false;
        delete skin.objects[compounds[i].id];
        compounds.splice(i, 1);
      }
    }

    const livingGensSnapshot = getContainedCells(skin).filter(c => c.id.startsWith('Cell_gen_') && c.alive);
    for (const c of compounds) {
      c.age++;
      // Brownian jitter step inside Cell_skin.
      c.vx = c.vx * 0.65 + (rng() - 0.5) * 26;
      c.vy = c.vy * 0.65 + (rng() - 0.5) * 26;
      c.x += c.vx;
      c.y += c.vy;

      // Keep outside GEN cell interiors so compounds remain visible in Cell_skin cytoplasm.
      for (const gen of livingGensSnapshot) {
        const st = states.get(gen.id);
        if (!st) continue;
        const dx = c.x - st.x;
        const dy = c.y - st.y;
        const d = Math.hypot(dx, dy) || 1;
        const minR = st.radius + 16;
        if (d < minR) {
          c.x = st.x + (dx / d) * minR;
          c.y = st.y + (dy / d) * minR;
        }
      }
      // Keep inside Cell_skin boundary.
      const rDist = Math.hypot(c.x, c.y);
      const maxR = SKIN_RADIUS - 20;
      if (rDist > maxR) {
        c.x = (c.x / rDist) * maxR;
        c.y = (c.y / rDist) * maxR;
      }
    }

    // Competitive interaction: higher-activity PC_val_DNA destabilizes weaker ones on contact/encounter.
    for (let i = 0; i < compounds.length; i++) {
      const a = compounds[i];
      if (!a.alive || a.status !== 'active') continue;
      for (let j = 0; j < compounds.length; j++) {
        if (i === j) continue;
        const b = compounds[j];
        if (!b.alive || b.status !== 'active' || a.sourceCellId === b.sourceCellId) continue;
        if (a.activity > b.activity + 1e-9) {
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          // Encounter via spatial proximity or Brownian mixing within skin membrane.
          if (dist < 140 || rng() < 0.55) {
            b.status = 'destabilized';
          }
        }
      }
    }

    // Natural steady-state turnover (delta * [PC]) so Cell_skin never overflows visually at high step counts.
    const maxVisibleCompounds = 34;
    if (compounds.length > maxVisibleCompounds) {
      const excess = compounds.length - maxVisibleCompounds;
      for (let i = 0; i < excess; i++) {
        const removed = compounds.shift();
        if (removed) {
          removed.alive = false;
          delete skin.objects[removed.id];
        }
      }
    }

    // 2. Advance every living GEN cell independently in parallel.
    const currentLivingGens = getContainedCells(skin).filter(c => c.id.startsWith('Cell_gen_') && c.alive);
    for (const gen of currentLivingGens) {
      const st = states.get(gen.id)!;

      // Always allow newly emitted T_div_count and T_DNA_* tokens to bind to their receptors.
      bindEligibleTokens(gen, ['div_count', 'DNA_'], rng);

      if (st.phase === 'initial') {
        st.phase = 'dividing_diffusing';
      }

      switch (st.phase) {
        case 'dividing_diffusing': {
          if (st.brownianCooldown > 0) {
            st.brownianCooldown--;
            break;
          }
          const undecided = getUndecidedObjectCells(gen);
          if (undecided.length === 0) {
            st.phase = 'counting_saturation';
            break;
          }
          const divSelect = gen.objects.T_div_select as Token | undefined;
          if (divSelect && divSelect.findAndBind(getAllTokensAndEnzymes(gen), rng)) {
            const hookRef = divSelect.hook_1;
            const boundCell = hookRef instanceof BindingReference ? hookRef.target : null;
            st.selectedObjectId = boundCell?.id ?? null;
            st.selectedObjectName = boundCell ? boundCell.id.replace(/^Cell_/, '') : null;
            st.phase = 'dividing_bound';
          }
          break;
        }

        case 'dividing_bound': {
          const selectedObjId = st.selectedObjectId;
          const divCountEnzyme = gen.objects.E_div_count as Enzyme | undefined;
          const previousDivBound = getBoundCount(divCountEnzyme);

          // Division creates two daughters: '+' (with selected object, div_select hidden) & '-' (without selected object).
          const daughterPlus = buildDaughterCell(
            `Cell_gen_${nextGenNumber++}`,
            gen,
            selectedObjId,
            true,
            previousDivBound,
            config
          );
          const daughterMinus = buildDaughterCell(
            `Cell_gen_${nextGenNumber++}`,
            gen,
            selectedObjId,
            false,
            previousDivBound,
            config
          );

          skin.replaceObject(gen, [daughterPlus, daughterMinus]);
          gen.alive = false;

          const angle = (st.divisionRound * 1.15) + (rng() - 0.5) * 0.4;
          const offset = Math.max(42, st.radius * 0.58);
          const ox = Math.cos(angle) * offset;
          const oy = Math.sin(angle) * offset;

          const nextRound = st.divisionRound + 1;
          const plusDone = getUndecidedObjectCells(daughterPlus).length === 0;
          const minusDone = getUndecidedObjectCells(daughterMinus).length === 0;

          // Independent Brownian delays cause sibling branches to naturally progress at different speeds!
          const plusDelay = rng() < 0.65 ? 0 : 1;
          const minusDelay = plusDelay === 0 ? 1 : 0;

          states.set(daughterPlus.id, {
            phase: plusDone ? 'counting_saturation' : 'dividing_diffusing',
            brownianCooldown: plusDelay,
            divisionRound: nextRound,
            divisionPath: `${st.divisionPath}+`,
            parentId: gen.id,
            selectedObjectId: null,
            selectedObjectName: null,
            x: st.x + ox,
            y: st.y + oy,
            radius: st.radius * 0.85,
            producedCompounds: 0,
            totalWeight: 0,
            totalValue: 0,
            pH: baseAcidity.pH,
            activity: baseAcidity.activity
          });

          states.set(daughterMinus.id, {
            phase: minusDone ? 'counting_saturation' : 'dividing_diffusing',
            brownianCooldown: minusDelay,
            divisionRound: nextRound,
            divisionPath: `${st.divisionPath}-`,
            parentId: gen.id,
            selectedObjectId: null,
            selectedObjectName: null,
            x: st.x - ox,
            y: st.y - oy,
            radius: st.radius * 0.85,
            producedCompounds: 0,
            totalWeight: 0,
            totalValue: 0,
            pH: baseAcidity.pH,
            activity: baseAcidity.activity
          });
          break;
        }

        case 'counting_saturation': {
          bindEligibleTokens(gen, ['div_count', 'DNA_'], rng);
          const divCountEnzyme = gen.objects.E_div_count as Enzyme | undefined;
          const bound = getBoundCount(divCountEnzyme);
          const cap = getEnzymeCapacity(divCountEnzyme);
          if (bound >= cap) {
            // E_div_count is full -> emits n T_eval tokens!
            for (let i = 0; i < config.items.length; i++) {
              emitToken(gen, 'eval', { type: 'C' });
            }
            st.phase = 'dissolving_objects';
          }
          break;
        }

        case 'dissolving_objects': {
          // Each T_eval binds to an object cell's eval site and dissolves its membrane, exposing inner objects!
          const evalTokens = Object.values(gen.objects).filter(
            (o): o is Token => o instanceof Token && o.alive && o.id.startsWith('T_eval')
          );
          for (const evalTok of evalTokens) {
            const pool = getAllTokensAndEnzymes(gen);
            if (evalTok.findAndBind(pool, rng)) {
              const boundTarget = evalTok.hook_1 instanceof BindingReference ? evalTok.hook_1.target : null;
              if (boundTarget instanceof Membrane && boundTarget.alive) {
                boundTarget.dissolveCell();
              }
            }
          }
          bindEligibleTokens(gen, ['DNA_'], rng);
          st.phase = 'weight_filtering';
          break;
        }

        case 'weight_filtering': {
          bindEligibleTokens(gen, ['weight', 'DNA_'], rng);
          const weightEnzyme = gen.objects.E_weight_count as Enzyme | undefined;
          const boundWeight = getBoundCount(weightEnzyme);
          const weightCap = getEnzymeCapacity(weightEnzyme);
          st.totalWeight = countFreeOrBoundTokens(gen, 'weight');
          st.totalValue = countFreeOrBoundTokens(gen, 'ion');
          const { pH, activity } = computeAcidityAndActivity(st.totalValue, config);
          st.pH = pH;
          st.activity = activity;

          if (boundWeight >= weightCap) {
            st.phase = 'apoptosis';
            apoptosisTotal++;
          } else {
            st.phase = 'value_binding';
          }
          break;
        }

        case 'apoptosis': {
          // Cell ceases to exist in Cell_skin.
          gen.alive = false;
          delete skin.objects[gen.id];
          break;
        }

        case 'value_binding': {
          const valFactory = gen.objects.E_val_factory as Enzyme | undefined;
          if (valFactory) {
            valFactory.findAndBind(getAllTokensAndEnzymes(gen), rng);
          }
          st.phase = 'value_producing';
          break;
        }

        case 'value_producing': {
          const { comboNames, dnaMask } = getComboFromCell(gen, config);
          const angle = rng() * Math.PI * 2;
          const spawnR = st.radius + 20;
          const pc = new ProteinCompound({
            id: `PC_val_DNA_${nextCompoundNumber++}`,
            sourceCellId: gen.id,
            comboNames,
            dnaMask,
            weight: st.totalWeight,
            value: st.totalValue,
            pH: st.pH,
            activity: st.activity,
            x: st.x + Math.cos(angle) * spawnR,
            y: st.y + Math.sin(angle) * spawnR,
            vx: Math.cos(angle) * 18,
            vy: Math.sin(angle) * 18
          });
          skin.addObject(pc);
          compounds.push(pc);
          st.producedCompounds++;
          break;
        }
      }
    }

    steps.push(captureStepSnapshot(step, skin, states, compounds, apoptosisTotal, config));
  }

  return { config, steps };
}

function buildDaughterCell(
  id: string,
  parent: Membrane,
  selectedObjId: string | null,
  includeSelected: boolean,
  previousDivBound: number,
  config: KnapsackConfig
): Membrane {
  const n = config.items.length;
  const weightCap = config.maxWeight + 1;
  const daughter = new Membrane(id);

  // Copy remaining object cells cleanly (preserving previously hidden div_select sites).
  for (const objCell of getContainedCells(parent)) {
    if (objCell.id === selectedObjId && !includeSelected) continue;

    const itemName = objCell.id.replace(/^Cell_/, '');
    const item = config.items.find(i => i.name === itemName);
    const weightQty = item?.weight ?? Object.values(objCell.objects).filter(o => o instanceof Token && o.id.startsWith('T_weight')).length;
    const valueQty = item?.value ?? Object.values(objCell.objects).filter(o => o instanceof Token && o.id.startsWith('T_ion')).length;

    const copy = daughter.add({
      type: Membrane,
      name: itemName,
      situs: [
        { type: Token, name: 'div_select', quantity: 1 },
        { type: Token, name: 'eval', quantity: 1 }
      ],
      objects: [
        { type: Token, name: 'weight', quantity: weightQty, bind_to: { type: 'E', name: 'weight_count' } },
        { type: Token, name: 'ion', quantity: valueQty },
        { type: Token, name: `DNA_${itemName}`, quantity: 1, bind_to: { type: 'E', name: 'DNA' } }
      ]
    });

    // Preserve hidden state from earlier rounds, and hide div_select on the newly selected '+' object cell.
    const parentSites = getSiteEntries(objCell);
    const copySites = getSiteEntries(copy);
    for (let i = 0; i < parentSites.length; i++) {
      if (objCell.isBindingSiteHidden(parentSites[i].siteKey)) {
        copy.setBindingSiteHidden(copySites[i].siteKey, true);
      }
    }
    if (objCell.id === selectedObjId && includeSelected) {
      const divSite = copySites.find(s => s.meta?.name === 'div_select');
      if (divSite) copy.setBindingSiteHidden(divSite.siteKey, true);
    }
  }

  // Fresh T_div_select token with hook_1.
  daughter.add({
    type: Token,
    name: 'div_select',
    quantity: 1,
    bind_to: { type: 'C' }
  });

  // E_div_count preserves previous round bindings + receives 1 newly emitted T_div_count.
  const divCountEnzyme = daughter.add({
    type: Enzyme,
    name: 'div_count',
    situs: [{ type: Token, name: 'div_count', quantity: n }]
  });
  for (let i = 1; i <= previousDivBound; i++) {
    const oldToken = daughter.add({
      type: Token,
      name: 'div_count',
      quantity: 1,
      bind_to: { type: 'E', name: 'div_count' }
    });
    divCountEnzyme.bindToken(oldToken, i);
  }
  daughter.add({
    type: Token,
    name: 'div_count',
    quantity: 1,
    bind_to: { type: 'E', name: 'div_count' }
  });

  // Fresh E_weight_count, E_DNA, E_val_factory as in initial GEN configuration.
  daughter.add({
    type: Enzyme,
    name: 'weight_count',
    situs: [{ type: Token, name: 'weight', quantity: weightCap }]
  });

  daughter.add({
    type: Enzyme,
    name: 'DNA',
    situs: [
      ...config.items.map(item => ({ type: Token, name: `DNA_${item.name}`, quantity: 1 })),
      { type: Enzyme, name: 'val_factory', quantity: 1 }
    ]
  });

  daughter.add({
    type: Enzyme,
    name: 'val_factory',
    bind_to: { type: 'E', name: 'DNA' }
  });

  // End of division step 5: every remaining object cell emits T_DNA_<name> to GEN membrane for E_DNA.
  for (const objCell of getContainedCells(daughter)) {
    const itemName = objCell.id.replace(/^Cell_/, '');
    daughter.add({
      type: Token,
      name: `DNA_${itemName}`,
      quantity: 1,
      bind_to: { type: 'E', name: 'DNA' }
    });
  }

  return daughter;
}
