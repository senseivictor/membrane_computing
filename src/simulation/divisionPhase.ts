import { Membrane, createInstance } from '../model/Membrane';
import { Token } from '../model/Token';
import { bindCounterToken, createEnzyme, getBoundEnzymeCount } from './counterEnzyme';
import {
  cloneContainedCells, cloneTokens, findMembraneParent, getContainedCells,
  getLivingMembranes, getObjectQuantity, getTokenObjects, setObjectQuantity, snapshotTree
} from './membraneTree';

/** Binds the start signal, transfers count tokens into the enzyme, then evaluates or divides. */
export function runDivisionPhase({ skin, nextId, random = Math.random }: any) {
  const history = [{ step: 0, title: 'Initial State', events: [], tree: snapshotTree(skin) }];
  let step = 0;
  let round = 0;

  while (true) {
    const activeCells = getLivingMembranes(skin).filter(cell =>
      cell.id.startsWith('Cell_gen') && getObjectQuantity(cell, 'T_div_start') &&
      getContainedCells(cell).some(child => child.objects.R_div_start && !child.objects.R_div_start.hidden)
    );
    if (!activeCells.length) break;
    round++;

    const bindings = activeCells.map(cell => {
      const available = getContainedCells(cell).filter(child =>
        child.objects.R_div_start && !child.objects.R_div_start.hidden
      );
      const objectCell = available[Math.floor(random() * available.length)];
      const number = getContainedCells(cell).indexOf(objectCell) + 1;
      const name = objectCell.id.replace(/^Cell_/, '');
      delete cell.objects.T_div_start;
      const previousCount = Number(getObjectQuantity(cell, 'T_div_count')) || 0;
      setObjectQuantity(cell, 'T_div_count', previousCount + 1);
      objectCell.objects.R_div_start.bound = true;
      objectCell.objects.R_div_start.hidden = true;
      objectCell.objects.T_div_start = createInstance('T_div_start', { quantity: 1 });
      return { cell, objectCell, number, name, previousCount };
    });
    step++;
    history.push({
      step,
      title: `Division Token Binding - Round ${round}`,
      events: bindings.map(binding => ({
        event: 'T_div_start_bound',
        message: `T_div_start s-a lipit de C_${binding.number}`,
        object: binding.name,
        membrane_id: binding.cell.id,
        counter_previous_bound_count: binding.previousCount,
        T_div_count_created: 1
      })),
      tree: snapshotTree(skin)
    });

    const counterEvents = bindings.flatMap(({ cell }) => {
      const result = bindCounterToken(cell);
      return result ? [{
        event: result.full ? 'E_div_count_full' : 'T_div_count_bound',
        message: `T_div_count s-a unit cu E_div_count in ${cell.id}`,
        membrane_id: cell.id,
        T_div_count_bound_count: result.total,
        T_div_count_capacity: result.capacity,
        T_eval: result.full
      }] : [];
    });
    step++;
    history.push({ step, title: `Counter Enzyme Binding - Round ${round}`, events: counterEvents, tree: snapshotTree(skin) });

    const genCells = getLivingMembranes(skin).filter(cell => cell.id.startsWith('Cell_gen'));
    const evaluationReady = genCells.every(cell => getObjectQuantity(cell, 'T_eval') === 1);
    if (evaluationReady) {
      step++;
      history.push({
        step,
        title: 'Evaluation Signal',
        events: genCells.filter(cell => getObjectQuantity(cell, 'T_eval') === 1)
          .map(cell => ({ event: 'T_eval', message: `T_eval a fost emis in ${cell.id}` })),
        tree: snapshotTree(skin)
      });
    }

    const divisions = [];
    bindings.forEach(({ cell: parent, objectCell, number, name }) => {
      const daughterObjects = () => {
        const objects = cloneTokens(getTokenObjects(parent));
        objects.T_div_start = createInstance('T_div_start', { quantity: 1 });
        objects.T_div_count = createInstance('T_div_count', { quantity: getBoundEnzymeCount(parent.objects.E_div_count) });
        Object.keys(objects).filter(id => /^T_div_count_\d+$/.test(id)).forEach(id => delete objects[id]);
        objects.E_div_count = createEnzyme([{
          type: Token,
          name: 'div_count',
          quantity: Object.keys(parent.objects.E_div_count)
            .filter(key => /^binding_site_\d+$/.test(key)).length
        }]);
        return objects;
      };
      const selectedDaughter = new Membrane(nextId(), daughterObjects());
      const skippedDaughter = new Membrane(nextId(), daughterObjects());
      selectedDaughter.objects[`Choice_${name}_IN`] = createInstance(`Choice_${name}_IN`);
      skippedDaughter.objects[`Choice_${name}_OUT`] = createInstance(`Choice_${name}_OUT`);
      cloneContainedCells(parent, selectedDaughter, { objectId: objectCell.id, selected: true });
      cloneContainedCells(parent, skippedDaughter, { objectId: objectCell.id, selected: false });

      const parentContainer = findMembraneParent(skin, parent);
      parentContainer?.replaceObject(parent, [selectedDaughter, skippedDaughter]);
      parent.alive = false;
      divisions.push({
        event: 'membrane_divided',
        parent_id: parent.id,
        object: name,
        object_cell_in: selectedDaughter.id,
        object_cell_out: skippedDaughter.id,
        object_number: number
      });
    });
    step++;
    history.push({ step, title: `Division Round ${round}`, events: divisions, tree: snapshotTree(skin) });
    if (evaluationReady) break;
  }
  return history;
}
