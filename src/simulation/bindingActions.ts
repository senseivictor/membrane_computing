import type { BindingSiteAction, SimObject } from '../model/SimObject';

type BindingActionContext = { target: SimObject; site: string; token: SimObject };

function hideThisSite({ target, site }: BindingActionContext) {
  target.setBindingSiteHidden(site, true);
}

function divideCell({ target }: BindingActionContext) {
  (target as any).divideCell?.();
}

const bindingActionHandlers: Record<BindingSiteAction, (context: BindingActionContext) => void> = {
  hide_this_site: hideThisSite,
  divide_cell: divideCell
};

export function runBindingAction(action: BindingSiteAction, context: BindingActionContext) {
  bindingActionHandlers[action](context);
}
