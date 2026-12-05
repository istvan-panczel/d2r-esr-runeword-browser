import { toast } from 'sonner';
import type { PlannedItem } from '../model/plannedItem';
import { encodePlannedItem, plannedItemLink } from '../engine/plannerCode';

/** The item's absolute link (`…/item-planner?item=<code>`), under the app's base path (the site may live in a sub-folder). */
export function absoluteItemLink(item: PlannedItem): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${window.location.origin}${base}${plannedItemLink(item)}`;
}

function copy(text: string, done: string): void {
  navigator.clipboard.writeText(text).then(
    () => {
      toast.success(done);
    },
    (error: unknown) => {
      console.error('Failed to copy:', error);
      toast.error('Could not copy to the clipboard');
    }
  );
}

export function copyItemCode(item: PlannedItem): void {
  copy(encodePlannedItem(item), 'Item code copied');
}

export function copyItemLink(item: PlannedItem): void {
  copy(absoluteItemLink(item), 'Item link copied');
}
