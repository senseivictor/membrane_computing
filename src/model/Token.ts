import { BindingReference, BindingTarget, SimObject } from './SimObject';

/** A token can locate its requested object via Brownian motion and bind to one free receptor. */
export class Token extends SimObject {
  [hook: `hook_${number}`]: string | BindingReference;
  declare bind_to?: BindingTarget;
  declare quantity?: number;

  constructor(id: string) {
    super(id);
    this.hook_1 = 'unbound';
  }

  findAndBind(objects: SimObject[], random: () => number = Math.random): boolean {
    return this.findAndBindWithBrownian(objects, random);
  }
}
