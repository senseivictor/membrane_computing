import { Membrane } from "../model/Membrane";
import { Token } from "../model/Token";
import { Enzyme } from "../model/Enzyme";
import { snapshotTree } from "./membraneTree";

/** Defines the explicit initial configuration. */
export function createInitialSimulation() {
  const skin = new Membrane("Cell_skin");
  const firstCell = skin.add({ type: Membrane, name: "gen_0" });

  firstCell.add({
    type: Membrane,
    name: "tent",
    situs: [{ type: Token, name: "div_select", quantity: 1 }],
    objects: [
      { type: Token, name: "weight", quantity: 2 },
      { type: Token, name: "quantity", quantity: 3 },
    ],
  });
  firstCell.add({
    type: Membrane,
    name: "stove",
    situs: [{ type: Token, name: "div_select", quantity: 1 }],
    objects: [
      { type: Token, name: "weight", quantity: 3 },
      { type: Token, name: "quantity", quantity: 2 },
    ],
  });

  firstCell.add({
    type: Membrane,
    name: "rope",
    situs: [{ type: Token, name: "div_select", quantity: 1 }],
    objects: [
      { type: Token, name: "weight", quantity: 1 },
      { type: Token, name: "quantity", quantity: 2 },
    ],
  });

  firstCell.add({
    type: Token,
    name: "div_select",
    quantity: 1,
    bind_to: { type: "C" },
  });
  firstCell.add({
    type: Enzyme,
    name: "div_count",
    situs: [{ type: Token, name: "div_count", quantity: 3 }],
  });

  return {
    skin,
    tree: snapshotTree(skin),
  };
}
