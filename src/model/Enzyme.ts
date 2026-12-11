import { BindingReference, BindingSiteSpec, SimObject } from './SimObject';

/** An enzyme stores receptor bindings directly and has no nested objects. */
export class Enzyme extends SimObject {
  [site: `situs_${number}`]: string | BindingReference;
  declare situs?: BindingSiteSpec[];

  constructor(id: string, situs?: BindingSiteSpec[]) {
    super(id);
    if (situs) this.configureBindingSites(situs);
  }

  bindToken(token: SimObject, siteNumber: number, hookNumber = 1) {
    const site = `situs_${siteNumber}`;
    return this.bindToSite(token, site, hookNumber);
  }
}
