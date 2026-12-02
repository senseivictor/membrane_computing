import { Membrane } from '../model/Membrane';
import { runDivisionPhase } from './divisionPhase';
import { snapshotTree } from './membraneTree';
import { createEnzyme } from './counterEnzyme';

/** Builds the initial cell, puts every item cell inside it, and runs division to evaluation. */
export function runSimulationFromConfig(items, itemNames = [], random = Math.random) {
  const names = items.map((_, index) => itemNames[index] || `Item ${index + 1}`);
  const skin = new Membrane('Cell_skin');
  const firstCell = new Membrane('Cell_gen_0', {
    T_div_start: 1,
    E_div_count: createEnzyme(items.length + 1),
    T_div_count: 0,
    ...(items.length === 0 ? { T_eval: 1 } : {})
  });

  items.forEach((tokens, index) => {
    firstCell.addObject(new Membrane(
      `Cell_${names[index]}`,
      { ...tokens, R_div_start: { bound: false, hidden: false } }
    ));
  });
  skin.addObject(firstCell);

  let cellCounter = 0;
  const nextId = () => `Cell_gen_${++cellCounter}`;
  const history = runDivisionPhase({ skin, nextId, random });
  const rules = [
    { name: 'Bind_T_div_start_To_R_div_start_And_Increment_External_T_div_count', type: 'binding' },
    { name: 'Bind_All_T_div_count_To_E_div_count', type: 'binding' },
    { name: 'Emit_T_eval_When_E_div_count_Is_Full', type: 'signal' },
    { name: 'Divide_Object_If_E_div_count_Is_Not_Full', type: 'division' }
  ];

  return {
    title: `Knapsack - ${items.length} objects`,
    rules,
    steps: history,
    metadata: { items: items.map((tokens, index) => ({ name: names[index], tokens })) }
  };
}
