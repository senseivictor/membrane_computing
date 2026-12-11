import { createInstance, isInstance } from '../model/Membrane';
import { BindingReference } from '../model/SimObject';

export function isMembraneObject(value: any): boolean {
  return isInstance(value) && value.id.startsWith('Cell_');
}

export function getContainedCells(membrane: any): any[] {
  return Object.values(membrane.objects || {}).filter(isMembraneObject);
}

export function getTokenObjects(membrane: any): Record<string, any> {
  return Object.fromEntries(Object.entries(membrane.objects || {}).filter(([, value]) => !isMembraneObject(value)));
}

export function getObjectQuantity(container: any, id: string): any {
  return container.objects[id]?.quantity;
}

export function setObjectQuantity(container: any, id: string, quantity: number) {
  if (!container.objects[id]) container.objects[id] = createInstance(id);
  container.objects[id].quantity = quantity;
  return container.objects[id];
}

export function snapshotTree(instance: any): any {
  return Object.fromEntries(Object.entries(instance).map(([key, value]) => [
    key,
    key === 'objects'
      ? Object.fromEntries(Object.entries(value as Record<string, any>).map(([id, object]) => [id, snapshotTree(object)]))
      : /^situs_\d+$/.test(key) && instance.getBindingSiteMetadata?.(key)
        ? {
            type: instance.getBindingSiteMetadata(key).type,
            name: instance.getBindingSiteMetadata(key).name,
            bound: value instanceof BindingReference ? value.toString() : value,
            ...(instance.getBindingSiteMetadata(key).onBind !== undefined
              ? { onBind: instance.getBindingSiteMetadata(key).onBind }
              : {}),
            ...(instance.id.startsWith('Cell_') ? { hidden: instance.isBindingSiteHidden(key) } : {})
          }
      : value instanceof BindingReference ? value.toString()
        : value && typeof value === 'object' ? { ...value } : value
  ]));
}

export function getLivingMembranes(membrane: any): any[] {
  if (!membrane.alive) return [];
  return [membrane, ...getContainedCells(membrane).flatMap(getLivingMembranes)];
}

export function findMembraneParent(root: any, target: any): any {
  for (const child of getContainedCells(root)) {
    if (child === target) return root;
    const parent = findMembraneParent(child, target);
    if (parent) return parent;
  }
  return null;
}

export function cloneTokens(objects: Record<string, any>) {
  return Object.fromEntries(Object.entries(objects).map(([id, value]) => [id, cloneInstance(value)]));
}

function cloneInstance(value: any): any {
  return Object.fromEntries(Object.entries(value).map(([key, property]) => [
    key,
    key === 'objects'
      ? cloneTokens(property as Record<string, any>)
      : property && typeof property === 'object' ? { ...property } : property
  ]));
}

export function cloneContainedCells(
  source: any,
  destination: any,
  decision: { objectId: string; selected: boolean }
) {
  getContainedCells(source).forEach(child => {
    if (child.id === decision.objectId && !decision.selected) return;
    const copy = cloneInstance(child);
    copy.objects = Object.fromEntries(Object.entries(copy.objects).filter(([id]) => !id.startsWith('Cell_')));
    if (child.id === decision.objectId && copy.objects.R_div_start) {
      copy.objects.R_div_start.hidden = true;
      copy.objects.R_div_start.bound = false;
    }
    destination.objects[copy.id] = copy;
    cloneContainedCells(child, copy, decision);
  });
}
