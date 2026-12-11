import type { Token } from './Token';
import type { Enzyme } from './Enzyme';
import { runBindingAction } from '../simulation/bindingActions';

/** Common identity and lifecycle fields for every simulation object. */
export type BindingTarget = { type: 'T' | 'E' | 'C'; name?: string };
export type BindingSiteAction = 'hide_this_site' | 'divide_cell' | 'dissolve_cell';
export type BindingSiteSpec = { type: typeof Token | typeof Enzyme; name: string; quantity: number; onBind?: BindingSiteAction[] };
export type BindingSiteConfig = BindingSiteSpec & { hidden?: boolean };

type BindingSiteMetadata = { name: string; type: typeof Token | typeof Enzyme; onBind?: BindingSiteAction[]; initiallyHidden: boolean };
const bindingSiteMetadata = new WeakMap<SimObject, Record<string, BindingSiteMetadata>>();
const hiddenBindingSites = new WeakMap<SimObject, Set<string>>();

export class SimObject {
  alive = true;
  declare bind_to?: BindingTarget;
  declare quantity?: number;
  declare situs?: BindingSiteSpec[];

  constructor(id: string) {
    this.id = id;
  }

  id: string;

  configureBindingSites(situs: BindingSiteConfig[]) {
    this.situs = situs;
    const fields = this as unknown as Record<string, any>;
    const metadata: Record<string, BindingSiteMetadata> = {};
    const hiddenSites = new Set<string>();
    let siteNumber = 1;
    for (const receptor of situs) {
      if (!Number.isInteger(receptor.quantity) || receptor.quantity < 0) {
        throw new RangeError('Binding site quantity must be a non-negative integer.');
      }
      for (let index = 0; index < receptor.quantity; index++) {
        const site = `situs_${siteNumber++}`;
        fields[site] = 'unbound';
        metadata[site] = {
          name: receptor.name,
          type: receptor.type,
          ...(receptor.onBind !== undefined ? { onBind: receptor.onBind } : {}),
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
    const tokenName = token.id.replace(/^(?:T|E)_/, '').replace(/_\d+$/, '');
    const fields = this as unknown as Record<string, any>;
    return Object.keys(this)
      .filter(key => /^situs_\d+$/.test(key))
      .sort((a, b) => Number(a.slice('situs_'.length)) - Number(b.slice('situs_'.length)))
      .find(site => {
        const metadata = bindingSiteMetadata.get(this)?.[site];
        return !this.isBindingSiteHidden(site) && (!metadata || metadata.name === tokenName) && fields[site] === 'unbound';
      });
  }

  bindToSite(token: SimObject, site: string, hookNumber = 1) {
    const fields = this as unknown as Record<string, any>;
    if (this.findAvailableBindingSite(token) !== site || fields[site] !== 'unbound') return false;
    const tokenFields = token as unknown as Record<string, any>;
    const hook = `hook_${hookNumber}`;
    if (!(hook in tokenFields)) tokenFields[hook] = 'unbound';
    if (tokenFields[hook] !== 'unbound') return false;
    fields[site] = new BindingReference(token, hook);
    tokenFields[hook] = new BindingReference(this, site);
    this.runBindingActions(site, token);
    return true;
  }

  /** Searches compatible targets via Brownian random choice and binds the first free hook. */
  findAndBindWithBrownian(objects: SimObject[], random: () => number = Math.random): boolean {
    if (!this.bind_to) return false;
    const fields = this as unknown as Record<string, any>;
    const hookNames = Object.keys(fields)
      .filter(key => /^hook_\d+$/.test(key))
      .sort((a, b) => Number(a.slice('hook_'.length)) - Number(b.slice('hook_'.length)));
    const availableHook = hookNames.find(key => fields[key] === 'unbound');
    if (!availableHook) return false;
    const hookNumber = Number(availableHook.slice('hook_'.length));

    const candidates = objects.filter(object => {
      if (!object.alive) return false;
      if (this.bind_to!.name !== undefined) return object.id === `${this.bind_to!.type}_${this.bind_to!.name}`;
      return this.bind_to!.type === 'C'
        ? object.id.startsWith('Cell_')
        : object.id.startsWith(`${this.bind_to!.type}_`);
    });

    const matches: Array<{ target: SimObject; site: string }> = [];
    for (const target of candidates) {
      const site = target.findAvailableBindingSite(this);
      if (site) matches.push({ target, site });
    }
    if (!matches.length) return false;

    const chosen = matches[Math.floor(random() * matches.length)];
    return chosen.target.bindToSite(this, chosen.site, hookNumber);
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
