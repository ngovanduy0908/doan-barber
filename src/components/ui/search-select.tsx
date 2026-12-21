"use client";

// Ô chọn có tìm kiếm, gõ không dấu vẫn ra ("long bien" -> "Phường Long Biên")
import { useMemo } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SearchOption = { value: number; label: string; keywords?: string };

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

export function SearchSelect({
  id,
  value,
  onValueChange,
  options,
  placeholder,
  invalid,
  disabled,
}: {
  id?: string;
  value: number | null;
  onValueChange: (value: number | null) => void;
  options: SearchOption[];
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const index = useMemo(() => new Map(options.map((o) => [o.value, plain(`${o.label} ${o.keywords ?? ""}`)])), [options]);
  const selected = options.find((o) => o.value === value) ?? null;

  return (
    <Combobox.Root
      items={options}
      value={selected}
      onValueChange={(o: SearchOption | null) => onValueChange(o?.value ?? null)}
      isItemEqualToValue={(a: SearchOption, b: SearchOption) => a.value === b.value}
      filter={(o: SearchOption, query) => (index.get(o.value) ?? "").includes(plain(query))}
      autoHighlight
      disabled={disabled}
    >
      <Combobox.InputGroup
        className={cn(
          "flex h-9 w-full items-center rounded-lg border border-input transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
          invalid && "border-destructive ring-3 ring-destructive/20",
          disabled && "cursor-not-allowed bg-input/50 opacity-50",
        )}
      >
        <Combobox.Input
          id={id}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-base outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed md:text-sm"
        />
        <Combobox.Trigger aria-label="Mở danh sách" className="grid h-full w-8 place-items-center text-muted-foreground">
          <ChevronDownIcon className="size-4" />
        </Combobox.Trigger>
      </Combobox.InputGroup>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} className="isolate z-50">
          <Combobox.Popup className="w-(--anchor-width) rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10">
            <Combobox.Empty className="text-sm text-muted-foreground not-empty:p-3">Không tìm thấy</Combobox.Empty>
            <Combobox.List className="max-h-[min(18rem,var(--available-height))] overflow-y-auto overscroll-contain not-empty:p-1">
              {(o: SearchOption) => (
                <Combobox.Item
                  key={o.value}
                  value={o}
                  className="flex cursor-default items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  {o.label}
                  <Combobox.ItemIndicator>
                    <CheckIcon className="size-4" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
