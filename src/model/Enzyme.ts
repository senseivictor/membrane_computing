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
    return this.bindToSite(token, site, hookNumber);
  }
}
