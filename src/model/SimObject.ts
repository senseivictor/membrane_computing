import type { Token } from './Token';
import { runBindingAction } from '../simulation/bindingActions';

/** Common identity and lifecycle fields for every simulation object. */
export type BindingTarget = { type: 'T' | 'E' | 'C'; name?: string };
export type BindingSiteAction = 'hide_this_site' | 'divide_cell';
export type BindingSiteSpec = { type: typeof Token; name: string; quantity: number; onBind?: BindingSiteAction[] };
export type BindingSiteConfig = BindingSiteSpec & { hidden?: boolean };

type BindingSiteMetadata = { name: string; type: typeof Token; onBind: BindingSiteAction[]; initiallyHidden: boolean };
const bindingSiteMetadata = new WeakMap<SimObject, Record<string, BindingSiteMetadata>>();
const hiddenBindingSites = new WeakMap<SimObject, Set<string>>();

export class SimObject {
  alive = true;
  declare bind_to?: BindingTarget;
  declare quantity?: number;
  declare binding_site?: BindingSiteSpec[];

  constructor(id: string) {
    this.id = id;
  }

  id: string;

  configureBindingSites(binding_site: BindingSiteConfig[]) {
    this.binding_site = binding_site;
    const fields = this as unknown as Record<string, any>;
    const metadata: Record<string, BindingSiteMetadata> = {};
    const hiddenSites = new Set<string>();
    let siteNumber = 1;
    for (const receptor of binding_site) {
      if (!Number.isInteger(receptor.quantity) || receptor.quantity < 0) {
        throw new RangeError('Binding site quantity must be a non-negative integer.');
      }
      for (let index = 0; index < receptor.quantity; index++) {
        const site = `binding_site_${siteNumber++}`;
        fields[site] = 'unbound';
        metadata[site] = {
          name: receptor.name,
          type: receptor.type,
          onBind: receptor.onBind ?? [],
          initiallyHidden: receptor.hidden === true
        };
        if (receptor.hidden) hiddenSites.add(site);
      }
    }
    bindingSiteMetadata.set(this, metadata);
    hiddenBindingSites.set(this, hiddenSites);
  }

  getBindingSiteMetadata(site: string) {
    return bindingSiteMetadata.get(this)?.[site];
  }

  isBindingSiteHidden(site: string) {
    return hiddenBindingSites.get(this)?.has(site) ?? false;
  }

  setBindingSiteHidden(site: string, hidden: boolean) {
    const hiddenSites = hiddenBindingSites.get(this);
    if (!hiddenSites || !bindingSiteMetadata.get(this)?.[site]) return;
    if (hidden) hiddenSites.add(site);
    else hiddenSites.delete(site);
  }

  resetBindingSiteVisibility() {
    const hiddenSites = hiddenBindingSites.get(this);
    if (!hiddenSites) return;
    hiddenSites.clear();
    for (const [site, metadata] of Object.entries(bindingSiteMetadata.get(this) ?? {})) {
      if (metadata.initiallyHidden) hiddenSites.add(site);
    }
  }

  findAvailableBindingSite(token: SimObject) {
    const targetType = this.id.startsWith('Cell_') ? 'C' : this.id.startsWith('E_') ? 'E' : 'T';
    const targetName = this.id.replace(/^(?:Cell|E|T)_/, '');
    if (token.bind_to?.type !== targetType || (token.bind_to.name !== undefined && token.bind_to.name !== targetName)) return undefined;
    const tokenName = token.id.replace(/^T_/, '').replace(/_\d+$/, '');
    const fields = this as unknown as Record<string, any>;
    return Object.keys(this)
      .filter(key => /^binding_site_\d+$/.test(key))
      .sort((a, b) => Number(a.slice('binding_site_'.length)) - Number(b.slice('binding_site_'.length)))
      .find(site => {
        const metadata = bindingSiteMetadata.get(this)?.[site];
        return !this.isBindingSiteHidden(site) && (!metadata || metadata.name === tokenName) && fields[site] === 'unbound';
      });
  }

  bindToSite(token: SimObject, site: string, hookNumber = 1) {
    const fields = this as unknown as Record<string, any>;
    if (this.findAvailableBindingSite(token) !== site || fields[site] !== 'unbound') return false;
    const tokenFields = token as unknown as Record<string, any>;
    const hook = `binding_hook_${hookNumber}`;
    if (!(hook in tokenFields)) tokenFields[hook] = 'unbound';
    if (tokenFields[hook] !== 'unbound') return false;
    fields[site] = new BindingReference(token, hook);
    tokenFields[hook] = new BindingReference(this, site);
    this.runBindingActions(site, token);
    return true;
  }

  private runBindingActions(site: string, token: SimObject) {
    const metadata = bindingSiteMetadata.get(this)?.[site];
    for (const action of metadata?.onBind ?? []) {
      runBindingAction(action, { target: this, site, token });
    }
  }
}

/** A live, bidirectional reference between an object's hook and an enzyme site. */
export class BindingReference {
  constructor(public target: SimObject, public field: string) {}

  toString() {
    return `${this.target.id}.${this.field}`;
  }
}
