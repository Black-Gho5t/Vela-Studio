import { HugeiconsIcon } from "@hugeicons/react";
import { ComputerSettingsIcon, Moon02Icon, Sun03Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { useTheme } from "@/shared/providers/theme";

const themeOptions = [
  { value: "light" as const, label: "Light", icon: Sun03Icon },
  { value: "system" as const, label: "System", icon: ComputerSettingsIcon },
  { value: "dark" as const, label: "Dark", icon: Moon02Icon },
];

export function ThemeSelector() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Theme</span>
        <span className="capitalize">{theme}</span>
      </div>

      <div className="flex gap-0">
        {themeOptions.map(({ value, label, icon }) => (
          <Button
            key={value}
            type="button"
            variant={theme === value ? "secondary" : "ghost"}
            size="icon"
            className="size-8 !p-0 group-data-[collapsible=icon]:!p-0 group-data-[collapsible=icon]:bg-transparent"
            aria-pressed={theme === value}
            title={label}
            onClick={() => setTheme(value)}
          >
            <HugeiconsIcon icon={icon} strokeWidth={2} className="size-4 text-sidebar-foreground" />
          </Button>
        ))}
      </div>
    </div>
  );
}
