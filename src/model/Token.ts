import { BindingReference, BindingTarget, SimObject } from './SimObject';

/** A token can locate its requested object and bind to one free receptor. */
export class Token extends SimObject {
  declare bind_to?: BindingTarget;

  constructor(id: string) {
    super(id);
    this.binding_hook_1 = 'unbound';
  }

  findAndBind(objects: SimObject[]): boolean {
    if (!this.bind_to) return false;

    const targetId = `${this.bind_to.type}_${this.bind_to.name}`;
    const target = objects.find(object => object.id === targetId);
    if (!target) return false;

    const site = Object.keys(target)
      .filter(key => key.startsWith('binding_site_'))
      .sort((a, b) => Number(a.slice('binding_site_'.length)) - Number(b.slice('binding_site_'.length)))
      .find(key => target[key] === 'unbound');
    if (!site) return false;

    const hookNames = Object.keys(this)
      .filter(key => key.startsWith('binding_hook_'))
      .sort((a, b) => Number(a.slice('binding_hook_'.length)) - Number(b.slice('binding_hook_'.length)));
    let hook = hookNames.find(key => this[key] === 'unbound');
    if (!hook) {
      let next = 1;
      while (`binding_hook_${next}` in this) next++;
      hook = `binding_hook_${next}`;
      this[hook] = 'unbound';
    }

    target[site] = new BindingReference(this, hook);
    this[hook] = new BindingReference(target, site);
    return true;
  }
}
