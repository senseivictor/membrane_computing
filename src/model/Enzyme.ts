import { BindingReference, SimObject } from './SimObject';

/** An enzyme stores receptor bindings directly and has no nested objects. */
export class Enzyme extends SimObject {
  constructor(id: string, receptorCount: number) {
    super(id);
    this.bind_to = { type: 'T', name: id.replace(/^E_/, '') };
    for (let index = 1; index <= receptorCount; index++) {
      this[`binding_site_${index}`] = 'unbound';
    }
  }

  bindToken(token: SimObject, siteNumber: number, hookNumber = 1) {
    const enzymeType = this.id.replace(/^E_/, '');
    const tokenType = token.id.match(/^T_(.+)_\d+$/)?.[1];
    const site = `binding_site_${siteNumber}`;
    const hook = `binding_hook_${hookNumber}`;
    if (tokenType !== enzymeType || token.bind_to?.type !== 'E' || token.bind_to.name !== enzymeType ||
      this.bind_to?.type !== 'T' || this.bind_to.name !== enzymeType || this[site] !== 'unbound') return false;
    if (!(hook in token)) token[hook] = 'unbound';
    if (token[hook] !== 'unbound') return false;

    this[site] = new BindingReference(token, hook);
    token[hook] = new BindingReference(this, site);
    return true;
  }
}
