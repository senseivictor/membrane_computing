import { getObjectQuantity, setObjectQuantity } from './membraneTree';
import { Enzyme } from '../model/Enzyme';
import { Token } from '../model/Token';
import type { BindingSiteSpec } from '../model/SimObject';
import { createInstance } from '../model/Membrane';

export const UNBOUND_RECEPTOR = 'unbound';

/** Creates an enzyme with numbered, initially empty receptor slots. */
export function createEnzyme(
  situs: BindingSiteSpec[] = [{ type: Token, name: 'div_count', quantity: 1 }],
  id = 'E_div_count'
) {
  return new Enzyme(id, situs);
}

export function getBoundEnzymeCount(enzyme: Record<string, any>) {
  return Object.entries(enzyme).filter(([name, value]) =>
    name.startsWith('situs_') && value !== UNBOUND_RECEPTOR
  ).length;
}

/** Binds count tokens to available enzyme receptors and signals when they are full. */
export function bindCounterToken(cell: any) {
  const enzyme = cell.objects.E_div_count;
  const counterCount = Number(getObjectQuantity(cell, 'T_div_count')) || 0;
  if (counterCount === 0 || !enzyme) return null;

  const sites = Object.keys(enzyme).filter(name => name.startsWith('situs_')).sort((a, b) =>
    Number(a.slice('situs_'.length)) - Number(b.slice('situs_'.length))
  );
  const capacity = sites.length;
  const previousBound = getBoundEnzymeCount(enzyme);
  if (previousBound >= capacity) return null;
  delete cell.objects.T_div_count;
  let nextTokenNumber = previousBound + 1;
  for (const site of sites) {
    if (enzyme[site] === UNBOUND_RECEPTOR && nextTokenNumber <= previousBound + counterCount) {
      const tokenId = `T_div_count_${nextTokenNumber}`;
      cell.objects[tokenId] ||= createInstance(tokenId, { bind_to: { type: 'E', name: 'div_count' } });
      if (!enzyme.bindToken(cell.objects[tokenId], Number(site.slice('situs_'.length)))) break;
      nextTokenNumber++;
    }
  }
  const total = getBoundEnzymeCount(enzyme);
  const full = total >= capacity;
  if (full) {
    setObjectQuantity(cell, 'T_eval', 1);
    delete cell.objects.T_div_start;
  }
  return { bound: total - previousBound, total, capacity, full };
}
