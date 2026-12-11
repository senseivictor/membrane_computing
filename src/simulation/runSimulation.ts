import { snapshotTree } from './membraneTree';
import { buildInitialSkin, DEFAULT_KNAPSACK_CONFIG } from './knapsackSimulation';

/** Builds the initial Cell_skin -> Cell_gen_0 configuration from algorithm.txt. */
export function createInitialSimulation() {
  const skin = buildInitialSkin(DEFAULT_KNAPSACK_CONFIG);

  return {
    skin,
    tree: snapshotTree(skin)
  };
}
