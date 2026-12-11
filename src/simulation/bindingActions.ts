import type { BindingSiteAction, SimObject } from '../model/SimObject';

type BindingActionContext = { target: SimObject; site: string; token: SimObject };

function hideThisSite({ target, site }: BindingActionContext) {
  target.setBindingSiteHidden(site, true);
}

function divideCell({ target }: BindingActionContext) {
  (target as any).divideCell?.();
}

function dissolveCell({ target }: BindingActionContext) {
  (target as any).dissolveCell?.();
}

const bindingActionHandlers: Record<BindingSiteAction, (context: BindingActionContext) => void> = {
  hide_this_site: hideThisSite,
  divide_cell: divideCell,
  dissolve_cell: dissolveCell
};

export function runBindingAction(action: BindingSiteAction, context: BindingActionContext) {
  bindingActionHandlers[action](context);
}
