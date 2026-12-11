import * as React from "react";
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { usePlatform } from "@/hooks/use-platform";
import { cn } from "@/lib/utils";
import { HubSidebar } from "./hub-sidebar";
import { HubTitlebar } from "./hub-titlebar";

const navButtonClass =
  "pointer-events-auto size-7 cursor-pointer rounded-md text-foreground/90 transition-colors duration-150 hover:bg-foreground/15 hover:text-foreground";

function HubSidebarControls() {
  const { open, isMobile } = useSidebar();
  const { hasMacTitleBarOffset } = usePlatform();
  const isExpanded = open && !isMobile;

  return (
    <div
      className={cn(
        "pointer-events-none fixed top-0 left-0 z-30 flex h-[36px] items-center",
        hasMacTitleBarOffset ? "pl-[78px]" : "pl-3",
        isExpanded ? "w-[var(--sidebar-width)] justify-between pr-2" : "gap-1",
      )}
    >
      <SidebarTrigger className={navButtonClass} />
      {/* shortcut: no screen history yet; wire onClick/disabled once navigation stack exists */}
      <div className="flex items-center gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled
          aria-label="Atrás"
          className={navButtonClass}
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled
          aria-label="Adelante"
          className={navButtonClass}
        >
          <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
        </Button>
      </div>
    </div>
  );
}

export function HubShell() {
  return (
    <SidebarProvider
      className="h-screen min-h-0 w-screen overflow-hidden bg-sidebar/55 text-foreground"
      style={{ "--sidebar-width": "13rem" } as React.CSSProperties}
    >
      <HubSidebarControls />
      <HubSidebar />
      <SidebarInset className="min-h-0 overflow-hidden bg-background peer-data-[state=expanded]:rounded-l-xl peer-data-[state=expanded]:border-l peer-data-[state=expanded]:border-border">
        <HubTitlebar />
        <div className="min-h-0 flex-1 overflow-hidden" />
      </SidebarInset>
    </SidebarProvider>
  );
}
