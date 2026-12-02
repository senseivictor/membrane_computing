/** Input definition for a knapsack item before it is added to a simulation membrane. */
export function createKnapsackItem(name: string, tokens: Record<string, number>) {
  return {
    name,
    tokens,
    tokenCount: (property: string) => Number(tokens[property]) || 0
  };
}
