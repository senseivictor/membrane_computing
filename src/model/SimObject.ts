/** Common identity and lifecycle fields for every simulation object. */
export type BindingTarget = { type: 'T' | 'E'; name: string };

export class SimObject {
  alive = true;
  declare bind_to?: BindingTarget;
  [attribute: string]: any;

  constructor(id: string) {
    this.id = id;
  }

  id: string;
}

/** A live, bidirectional reference between an object's hook and an enzyme site. */
export class BindingReference {
  constructor(public target: SimObject, public field: string) {}

  toString() {
    return `${this.target.id}.${this.field}`;
  }
}
