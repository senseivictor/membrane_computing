import { BindingReference, BindingTarget, SimObject } from './SimObject';

/** A token can locate its requested object and bind to one free receptor. */
export class Token extends SimObject {
  [hook: `binding_hook_${number}`]: string | BindingReference;
  declare bind_to?: BindingTarget;
  declare quantity?: number;

  constructor(id: string) {
    super(id);
    this.binding_hook_1 = 'unbound';
  }

  findAndBind(objects: SimObject[]): boolean {
    if (!this.bind_to) return false;

    const targetId = `${this.bind_to.type}_${this.bind_to.name}`;
    const target = objects.find(object => object.id === targetId);
    if (!target) return false;

    const targetFields = target as unknown as Record<string, any>;
    const site = target.binding_site
      ? target.findAvailableBindingSite(this)
      : Object.keys(target)
        .filter(key => key.startsWith('binding_site_'))
        .sort((a, b) => Number(a.slice('binding_site_'.length)) - Number(b.slice('binding_site_'.length)))
        .find(key => targetFields[key] === 'unbound');
    if (!site) return false;

    const tokenFields = this as unknown as Record<string, any>;
    const hookNames = Object.keys(this)
      .filter(key => key.startsWith('binding_hook_'))
      .sort((a, b) => Number(a.slice('binding_hook_'.length)) - Number(b.slice('binding_hook_'.length)));
    let hook = hookNames.find(key => tokenFields[key] === 'unbound');
    if (!hook) {
      let next = 1;
      while (`binding_hook_${next}` in tokenFields) next++;
      hook = `binding_hook_${next}`;
      tokenFields[hook] = 'unbound';
    }

    targetFields[site] = new BindingReference(this, hook);
    tokenFields[hook] = new BindingReference(target, site);
    return true;
  }
}
