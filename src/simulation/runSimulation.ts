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
    binding_site: [{ type: Token, name: "div_select", quantity: 1 }],
    objects: [
      { type: Token, name: "weight", quantity: 2 },
      { type: Token, name: "quantity", quantity: 3 },
    ],
  });
  firstCell.add({
    type: Membrane,
    name: "stove",
    binding_site: [{ type: Token, name: "div_select", quantity: 1 }],
    objects: [
      { type: Token, name: "weight", quantity: 3 },
      { type: Token, name: "quantity", quantity: 2 },
    ],
  });

  firstCell.add({
    type: Membrane,
    name: "rope",
    binding_site: [{ type: Token, name: "div_select", quantity: 1 }],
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
    binding_site: [{ type: Token, name: "div_count", quantity: 4 }],
  });

  return {
    title: "Knapsack - 3 objects",
    skin,
    tree: snapshotTree(skin),
    metadata: {
      items: [
        { name: "tent", tokens: { weight: 2, quantity: 3 } },
        { name: "stove", tokens: { weight: 3, quantity: 4 } },
        { name: "rope", tokens: { weight: 1, quantity: 2 } },
      ],
    },
  };
}
