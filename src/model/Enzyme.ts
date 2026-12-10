import { BindingReference, BindingSiteSpec, SimObject } from './SimObject';

/** An enzyme stores receptor bindings directly and has no nested objects. */
export class Enzyme extends SimObject {
  [site: `binding_site_${number}`]: string | BindingReference;
  declare binding_site?: BindingSiteSpec[];

  constructor(id: string, binding_site?: BindingSiteSpec[]) {
    super(id);
    if (binding_site) this.configureBindingSites(binding_site);
  }

  bindToken(token: SimObject, siteNumber: number, hookNumber = 1) {
    const site = `binding_site_${siteNumber}`;
    const hook = `binding_hook_${hookNumber}`;
    const enzymeFields = this as unknown as Record<string, any>;
    if (this.findAvailableBindingSite(token) !== site || enzymeFields[site] !== 'unbound') return false;
    const tokenFields = token as unknown as Record<string, any>;
    if (!(hook in tokenFields)) tokenFields[hook] = 'unbound';
    if (tokenFields[hook] !== 'unbound') return false;

    enzymeFields[site] = new BindingReference(token, hook);
    tokenFields[hook] = new BindingReference(this, site);
    return true;
  }
}
