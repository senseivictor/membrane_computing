import type { Token } from './Token';

/** Common identity and lifecycle fields for every simulation object. */
export type BindingTarget = { type: 'T' | 'E' | 'C'; name: string };
export type BindingSiteSpec = { type: typeof Token; name: string; quantity: number };

const bindingSiteTokenTypes = new WeakMap<SimObject, Record<string, string>>();

export class SimObject {
  alive = true;
  declare bind_to?: BindingTarget;
  declare quantity?: number;
  declare binding_site?: BindingSiteSpec[];

  constructor(id: string) {
    this.id = id;
  }

  id: string;

  configureBindingSites(binding_site: BindingSiteSpec[]) {
    this.binding_site = binding_site;
    const fields = this as unknown as Record<string, any>;
    const siteTokenTypes: Record<string, string> = {};
    let siteNumber = 1;
    for (const receptor of binding_site) {
      if (!Number.isInteger(receptor.quantity) || receptor.quantity < 0) {
        throw new RangeError('Binding site quantity must be a non-negative integer.');
      }
      for (let index = 0; index < receptor.quantity; index++) {
        const site = `binding_site_${siteNumber++}`;
        fields[site] = 'unbound';
        siteTokenTypes[site] = receptor.name;
      }
    }
    bindingSiteTokenTypes.set(this, siteTokenTypes);
  }

  findAvailableBindingSite(token: SimObject) {
    const targetType = this.id.startsWith('Cell_') ? 'C' : this.id.startsWith('E_') ? 'E' : 'T';
    const targetName = this.id.replace(/^(?:Cell|E|T)_/, '');
    if (token.bind_to?.type !== targetType || token.bind_to.name !== targetName) return undefined;
    const tokenName = token.id.replace(/^T_/, '').replace(/_\d+$/, '');
    const fields = this as unknown as Record<string, any>;
    return Object.keys(this)
      .filter(key => /^binding_site_\d+$/.test(key))
      .sort((a, b) => Number(a.slice('binding_site_'.length)) - Number(b.slice('binding_site_'.length)))
      .find(site => bindingSiteTokenTypes.get(this)?.[site] === tokenName && fields[site] === 'unbound');
  }
}

/** A live, bidirectional reference between an object's hook and an enzyme site. */
export class BindingReference {
  constructor(public target: SimObject, public field: string) {}

  toString() {
    return `${this.target.id}.${this.field}`;
  }
}
