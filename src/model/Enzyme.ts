import { BindingReference, BindingSiteSpec, BindingTarget, SimObject } from './SimObject';

/** An enzyme stores receptor bindings directly and may also carry a binding hook (e.g. E_val_factory). */
export class Enzyme extends SimObject {
  [site: `situs_${number}`]: string | BindingReference;
  [hook: `hook_${number}`]: string | BindingReference;
  declare situs?: BindingSiteSpec[];
  declare bind_to?: BindingTarget;

  constructor(id: string, situs?: BindingSiteSpec[], bind_to?: BindingTarget) {
    super(id);
    if (situs) this.configureBindingSites(situs);
    if (bind_to) {
      this.bind_to = bind_to;
      this.hook_1 = 'unbound';
    }
  }

  bindToken(token: SimObject, siteNumber: number, hookNumber = 1) {
    const site = `situs_${siteNumber}`;
    return this.bindToSite(token, site, hookNumber);
  }

  findAndBind(objects: SimObject[], random: () => number = Math.random): boolean {
    return this.findAndBindWithBrownian(objects, random);
  }
}
