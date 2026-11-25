import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ITEM_SORT_LABELS, ITEM_SORT_ORDERS, isItemSortOrder, type ItemSortOrder } from '@/core/utils/itemSort';

interface ItemSortSelectProps {
  /** Unique per page, ties the label to the select */
  readonly id: string;
  readonly value: ItemSortOrder;
  readonly onChange: (order: ItemSortOrder) => void;
}

/** "Sort [Level (low to high)]": the list order of the item pages (see itemSort.ts), placed in the ResultsBar actions. */
export function ItemSortSelect({ id, value, onChange }: ItemSortSelectProps) {
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
        Sort
      </Label>
      <Select
        value={value}
        onValueChange={(next) => {
          if (isItemSortOrder(next)) onChange(next);
        }}
      >
        <SelectTrigger id={id} size="sm" className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ITEM_SORT_ORDERS.map((order) => (
            <SelectItem key={order} value={order}>
              {ITEM_SORT_LABELS[order]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
