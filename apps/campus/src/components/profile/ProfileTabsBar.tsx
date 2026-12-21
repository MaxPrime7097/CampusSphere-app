import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ProfileTabItem<T extends string = string> {
  id: T;
  label: string;
}

interface ProfileTabsBarProps<T extends string = string> {
  tabs: ReadonlyArray<ProfileTabItem<T>>;
  activeTab: T;
  onTabChange: (tab: T) => void;
  children?: ReactNode;
}

/**
 * Shared profile tabs bar used by both classic student profiles and Impact Partner
 * pages so navigation rhythm and active-tab styling stay visually identical.
 */
export function ProfileTabsBar<T extends string = string>({
  tabs,
  activeTab,
  onTabChange,
  children,
}: ProfileTabsBarProps<T>) {
  return (
    <div className="mt-4 campus-animate-slide-up w-full overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ul
        role="tablist"
        className="inline-grid grid-flow-col text-center border-b border-border/40 text-muted-foreground min-w-full"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <li key={tab.id} role="presentation">
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={cn(
                  "w-full flex justify-center px-4 whitespace-nowrap border-b-4 py-4 transition-all duration-200 text-sm font-medium",
                  isActive
                    ? "border-primary text-primary"
                    : "border-transparent hover:text-primary hover:border-primary"
                )}
              >
                {tab.label}
              </button>
            </li>
          );
        })}
      </ul>

      {children}
    </div>
  );
}
