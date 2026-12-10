import { BindingSiteSpec, BindingTarget, SimObject } from './SimObject';
import { Token } from './Token';
import { Enzyme } from './Enzyme';

export type MembraneObjectSpec =
  | { type: typeof Membrane; name: string; objects?: MembraneObjectSpec[]; binding_site?: BindingSiteSpec[] }
  | { type: typeof Enzyme; name: string; binding_site?: BindingSiteSpec[] }
  | { type: typeof Token; name: string; quantity?: number; bind_to?: BindingTarget };

/** A simulation container whose nested instances are keyed by their IDs. */
export class Membrane extends SimObject {
  objects: Record<string, any>;
  declare binding_site?: BindingSiteSpec[];

  constructor(id: string, objects: Record<string, any> = {}, attributes: Record<string, any> = {}) {
    super(id);
    this.objects = {};
    for (const [key, value] of Object.entries(objects)) {
      this.objects[key] = isInstance(value) ? value : createInstance(key, normalizeAttributes(value));
    }
    Object.assign(this, attributes);
  }

  addObject(instance: SimObject) {
    this.objects[instance.id] = instance;
    return instance;
  }

  add(spec: { type: typeof Membrane; name: string; objects?: MembraneObjectSpec[]; binding_site?: BindingSiteSpec[] }): Membrane;
  add(spec: { type: typeof Enzyme; name: string; binding_site?: BindingSiteSpec[] }): Enzyme;
  add(spec: { type: typeof Token; name: string; quantity: 1; bind_to?: BindingTarget }): Token;
  add(spec: { type: typeof Token; name: string; quantity: number; bind_to?: BindingTarget }): Token[];
  add(spec: { type: typeof Token; name: string; quantity?: undefined; bind_to?: BindingTarget }): Token;
  add(spec: MembraneObjectSpec): Membrane | Enzyme | Token | Token[] {
    const prefix = spec.type === Membrane ? 'Cell' : spec.type === Enzyme ? 'E' : 'T';
    const id = `${prefix}_${spec.name}`;
    if (spec.type === Membrane) {
      const instance = new Membrane(id);
      if (spec.binding_site) instance.configureBindingSites(spec.binding_site);
      for (const child of spec.objects ?? []) instance.add(child);
      this.objects[id] = instance;
      return instance;
    }
    if (spec.type === Enzyme) {
      const instance = new Enzyme(id, spec.binding_site);
      this.objects[id] = instance;
      return instance;
    }

    const quantity = spec.quantity ?? 1;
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
      if (spec.bind_to) token.bind_to = spec.bind_to;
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
    return true;
  }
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
