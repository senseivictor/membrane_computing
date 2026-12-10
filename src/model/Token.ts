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

    const hookNames = Object.keys(this)
      .filter(key => key.startsWith('binding_hook_'))
      .sort((a, b) => Number(a.slice('binding_hook_'.length)) - Number(b.slice('binding_hook_'.length)));
    const availableHook = hookNames.find(key => (this as any)[key] === 'unbound');
    if (!availableHook) return false;
    const hookNumber = Number(availableHook.slice('binding_hook_'.length));

    const candidates = objects.filter(object => {
      if (this.bind_to!.name !== undefined) return object.id === `${this.bind_to!.type}_${this.bind_to!.name}`;
      return this.bind_to!.type === 'C'
        ? object.id.startsWith('Cell_')
        : object.id.startsWith(`${this.bind_to!.type}_`);
    });
    for (const target of candidates) {
      const site = target.findAvailableBindingSite(this);
      if (site && target.bindToSite(this, site, hookNumber)) return true;
    }
    return false;
  }
}
