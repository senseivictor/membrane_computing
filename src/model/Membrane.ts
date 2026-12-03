import { SimObject } from './SimObject';
import { Token } from './Token';

/** A simulation container whose nested instances are keyed by their IDs. */
export class Membrane extends SimObject {
  objects: Record<string, any>;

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

  replaceObject(previous: Membrane, replacements: Membrane[]) {
    const entries = Object.entries(this.objects);
    const index = entries.findIndex(([, value]) => value === previous);
    if (index < 0) return false;
    entries.splice(index, 1, ...replacements.map(child => [child.id, child] as [string, any]));
    this.objects = Object.fromEntries(entries);
    return true;
  }
}

export function createInstance(id: string, attributes: Record<string, any> = {}) {
  const instance = id.startsWith('T_') ? new Token(id) : new SimObject(id);
  return Object.assign(instance, attributes);
}

export function isInstance(value: any): boolean {
  return Boolean(value && typeof value === 'object' && typeof value.id === 'string' &&
    typeof value.alive === 'boolean' &&
    (value.objects === undefined || (value.objects && typeof value.objects === 'object')));
}

function normalizeAttributes(value: any): Record<string, any> {
  if (value && typeof value === 'object') return value;
  return value === undefined ? {} : { value };
}
