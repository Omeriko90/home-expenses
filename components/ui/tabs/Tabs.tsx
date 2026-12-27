"use client";

import * as React from "react";
import {
  Tabs as TabsRoot,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "./baseTabsComponents";

export type TabItemDef = {
  value: string;
  label: React.ReactNode;
  content?: React.ReactNode;
  triggerClassName?: string;
  contentClassName?: string;
};

export function Tabs({
  items,
  value,
  defaultValue,
  onValueChange,
  className,
  listClassName,
  actions,
}: {
  items: TabItemDef[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  listClassName?: string;
  actions?: React.ReactNode;
}) {
  const list = (
    <TabsList className={listClassName}>
      {items.map((item) => (
        <TabsTrigger
          key={item.value}
          value={item.value}
          className={item.triggerClassName}
        >
          {item.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );

  return (
    <TabsRoot
      value={value}
      defaultValue={defaultValue ?? items[0]?.value}
      onValueChange={onValueChange}
      className={className}
    >
      {actions ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {list}
          {actions}
        </div>
      ) : (
        list
      )}
      {items.map((item) =>
        item.content == null ? null : (
          <TabsContent
            key={item.value}
            value={item.value}
            className={item.contentClassName}
          >
            {item.content}
          </TabsContent>
        ),
      )}
    </TabsRoot>
  );
}
