import { BindingReference, SimObject } from './SimObject';

/** An enzyme stores receptor bindings directly and has no nested objects. */
export class Enzyme extends SimObject {
  [site: `binding_site_${number}`]: string | BindingReference;

  constructor(id: string, receptorCount: number) {
    super(id);
    this.bind_to = { type: 'T', name: id.replace(/^E_/, '') };
    const fields = this as unknown as Record<string, any>;
    for (let index = 1; index <= receptorCount; index++) {
      fields[`binding_site_${index}`] = 'unbound';
    }
  }

  bindToken(token: SimObject, siteNumber: number, hookNumber = 1) {
    const enzymeType = this.id.replace(/^E_/, '');
    const tokenType = token.id.match(/^T_(.+)_\d+$/)?.[1];
    const site = `binding_site_${siteNumber}`;
    const hook = `binding_hook_${hookNumber}`;
    const enzymeFields = this as unknown as Record<string, any>;
    if (tokenType !== enzymeType || token.bind_to?.type !== 'E' || token.bind_to.name !== enzymeType ||
      this.bind_to?.type !== 'T' || this.bind_to.name !== enzymeType || enzymeFields[site] !== 'unbound') return false;
    const tokenFields = token as unknown as Record<string, any>;
    if (!(hook in tokenFields)) tokenFields[hook] = 'unbound';
    if (tokenFields[hook] !== 'unbound') return false;

    enzymeFields[site] = new BindingReference(token, hook);
    tokenFields[hook] = new BindingReference(this, site);
    return true;
  }
}
