import { Membrane } from "../model/Membrane";
import { createKnapsackItem } from "../model/Object";
import { createEnzyme } from "../simulation/counterEnzyme";

/** A small, hand-written knapsack example with explicit division rules. */
export function createKnapsackExample() {
  const items = [
    createKnapsackItem("Tent", { weight: 2, value: 3 }),
    createKnapsackItem("Stove", { weight: 3, value: 4 }),
    createKnapsackItem("Rope", { weight: 1, value: 2 }),
  ];
  const skin = new Membrane("Cell_skin");
  const initialMembrane = skin.addObject(
    new Membrane("Cell_gen_0", {
      T_div_start: 1,
      E_div_count: createEnzyme(items.length + 1),
      T_div_count: 0,
    }),
  );
  items.forEach(item => {
    initialMembrane.addObject(new Membrane(`Cell_${item.name}`, {
      ...item.tokens,
      R_div_start: { bound: false, hidden: false },
    }));
  });
  const divisionRules = [
    { name: "Bind_T_div_start_To_R_div_start_And_Increment_External_T_div_count", type: "binding" },
    { name: "Bind_All_T_div_count_To_E_div_count", type: "binding" },
    { name: "Signal_Evaluation_When_E_div_count_Is_Full", type: "signal" },
    { name: "Divide_Object_If_E_div_count_Is_Not_Full", type: "division" },
  ];
  return {
    problem: "knapsack" as const,
    items,
    skin,
    initialMembrane,
    divisionRules,
  };
}
