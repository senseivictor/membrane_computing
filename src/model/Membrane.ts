import { BindingSiteSpec, BindingTarget, SimObject } from './SimObject';
import { Token } from './Token';
import { Enzyme } from './Enzyme';

export type MembraneObjectSpec =
  | { type: typeof Membrane; name: string; objects?: MembraneObjectSpec[]; binding_site?: MembraneBindingSiteSpec[] }
  | { type: typeof Enzyme; name: string; binding_site?: BindingSiteSpec[] }
  | { type: typeof Token; name: string; quantity?: number; bind_to?: BindingTarget };

export type MembraneBindingSiteSpec = BindingSiteSpec & { hidden?: boolean };
const membraneParents = new WeakMap<Membrane, Membrane>();

/** A simulation container whose nested instances are keyed by their IDs. */
export class Membrane extends SimObject {
  objects: Record<string, any>;
  declare binding_site?: MembraneBindingSiteSpec[];

  constructor(id: string, objects: Record<string, any> = {}, attributes: Record<string, any> = {}) {
    super(id);
    this.objects = {};
    for (const [key, value] of Object.entries(objects)) {
      this.objects[key] = isInstance(value) ? value : createInstance(key, normalizeAttributes(value));
      if (this.objects[key] instanceof Membrane) membraneParents.set(this.objects[key], this);
    }
    Object.assign(this, attributes);
  }

  addObject(instance: SimObject) {
    this.objects[instance.id] = instance;
    if (instance instanceof Membrane) membraneParents.set(instance, this);
    return instance;
  }

  add(spec: { type: typeof Membrane; name: string; objects?: MembraneObjectSpec[]; binding_site?: MembraneBindingSiteSpec[] }): Membrane;
  add(spec: { type: typeof Enzyme; name: string; binding_site?: BindingSiteSpec[] }): Enzyme;
  add(spec: { type: typeof Token; name: string; quantity: 1; bind_to?: BindingTarget }): Token;
  add(spec: { type: typeof Token; name: string; quantity: number; bind_to?: BindingTarget }): Token[];
  add(spec: { type: typeof Token; name: string; quantity?: undefined; bind_to?: BindingTarget }): Token;
  add(spec: MembraneObjectSpec): Membrane | Enzyme | Token | Token[];
  add(spec: MembraneObjectSpec): Membrane | Enzyme | Token | Token[] {
    const prefix = spec.type === Membrane ? 'Cell' : spec.type === Enzyme ? 'E' : 'T';
    const id = `${prefix}_${spec.name}`;
    if (spec.type === Membrane) {
      const membraneSpec = spec as Extract<MembraneObjectSpec, { type: typeof Membrane }>;
      const instance = new Membrane(id);
      if (membraneSpec.binding_site) instance.configureBindingSites(membraneSpec.binding_site);
      for (const child of membraneSpec.objects ?? []) instance.add(child);
      this.objects[id] = instance;
      membraneParents.set(instance, this);
      return instance;
    }
    if (spec.type === Enzyme) {
      const enzymeSpec = spec as Extract<MembraneObjectSpec, { type: typeof Enzyme }>;
      const instance = new Enzyme(id, enzymeSpec.binding_site);
      this.objects[id] = instance;
      return instance;
    }

    const tokenSpec = spec as Extract<MembraneObjectSpec, { type: typeof Token }>;
    const quantity = tokenSpec.quantity ?? 1;
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('Token quantity must be a non-negative integer.');
    }
    const tokens: Token[] = [];
    let nextNumber = 1;
    for (let index = 0; index < quantity; index++) {
      let tokenId = id;
      if (quantity > 1 || tokenId in this.objects) {
        while (`${id}_${nextNumber}` in this.objects) nextNumber++;
        tokenId = `${id}_${nextNumber++}`;
      }
      const token = new Token(tokenId);
      if (tokenSpec.bind_to) token.bind_to = tokenSpec.bind_to;
      this.objects[tokenId] = token;
      tokens.push(token);
    }
    return quantity === 1 ? tokens[0] : tokens;
  }

  replaceObject(previous: Membrane, replacements: Membrane[]) {
    const entries = Object.entries(this.objects);
    const index = entries.findIndex(([, value]) => value === previous);
    if (index < 0) return false;
    entries.splice(index, 1, ...replacements.map(child => [child.id, child] as [string, any]));
    this.objects = Object.fromEntries(entries);
    for (const child of replacements) membraneParents.set(child, this);
    return true;
  }

  divideCell() {
    const parent = membraneParents.get(this);
    if (!parent) return [];
    const baseId = this.id.replace(/_daughter_\d+$/, '');
    let suffix = 1;
    while (`${baseId}_daughter_${suffix}` in parent.objects || `${baseId}_daughter_${suffix + 1}` in parent.objects) suffix += 2;
    const daughters = [
      cloneMembrane(this, `${baseId}_daughter_${suffix}`),
      cloneMembrane(this, `${baseId}_daughter_${suffix + 1}`)
    ];
    if (!parent.replaceObject(this, daughters)) return [];
    this.alive = false;
    return daughters;
  }
}

function cloneMembrane(source: Membrane, id: string): Membrane {
  const clone = new Membrane(id);
  if (source.binding_site) clone.configureBindingSites(source.binding_site);
  for (const [key, value] of Object.entries(source)) {
    if (key === 'id' || key === 'alive' || key === 'objects' || key === 'binding_site' || /^binding_site_\d+$/.test(key)) continue;
    clone[key] = value;
  }
  for (const [key, value] of Object.entries(source.objects)) {
    clone.objects[key] = cloneContainedObject(value);
    if (clone.objects[key] instanceof Membrane) membraneParents.set(clone.objects[key], clone);
  }
  return clone;
}

function cloneContainedObject(source: any): any {
  let clone: any;
  if (source instanceof Membrane) return cloneMembrane(source, source.id);
  if (source instanceof Enzyme) clone = new Enzyme(source.id, source.binding_site);
  else if (source instanceof Token) clone = new Token(source.id);
  else clone = new SimObject(source.id);

  for (const [key, value] of Object.entries(source)) {
    if (key === 'id' || key === 'alive' || key === 'objects' || key === 'binding_site' ||
      /^binding_(site|hook)_\d+$/.test(key)) continue;
    clone[key] = value;
  }
  clone.alive = source.alive;
  for (const key of Object.keys(source)) {
    if (/^binding_site_\d+$/.test(key)) clone[key] = 'unbound';
    if (/^binding_hook_\d+$/.test(key)) clone[key] = 'unbound';
  }
  return clone;
}

export type InstanceAttributes = { alive?: boolean; bind_to?: BindingTarget; quantity?: number };

export function createInstance(id: string, attributes: InstanceAttributes = {}) {
  const instance = id.startsWith('T_') ? new Token(id) : new SimObject(id);
  return Object.assign(instance, attributes);
}

export function isInstance(value: any): boolean {
  return Boolean(value && typeof value === 'object' && typeof value.id === 'string' &&
    typeof value.alive === 'boolean' &&
    (value.objects === undefined || (value.objects && typeof value.objects === 'object')));
}

function normalizeAttributes(value: any): InstanceAttributes {
  if (value && typeof value === 'object') return value;
  return value === undefined ? {} : { quantity: value };
}
