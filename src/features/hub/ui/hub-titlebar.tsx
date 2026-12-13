import * as React from "react";
import {
  ArrowDown01Icon,
  FlashIcon,
  SmartPhone01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  FluentPlay,
  FluentRefresh,
  FluentScm,
  FluentSidebarRight,
  FluentTerminal,
} from "@react-symbols/icons/fluent";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { usePlatform } from "@/hooks/use-platform";
import { cn } from "@/lib/utils";

export type WorkspaceMode = "designer" | "editor";

const modes: { id: WorkspaceMode; label: string }[] = [
  { id: "designer", label: "Diseñador" },
  { id: "editor", label: "Editor" },
];

const pillButtonClass =
  "h-6.5 cursor-pointer gap-1.5 rounded-md border border-border/60 bg-muted/40 px-2 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted/80 hover:text-foreground";

interface HubTitlebarProps {
  mode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  viewTitle?: string;
  viewActions?: React.ReactNode;
}

export function HubTitlebar({
  mode,
  onModeChange,
  viewTitle,
  viewActions,
}: HubTitlebarProps) {
  const { open, isMobile } = useSidebar();
  const { hasMacTitleBarOffset } = usePlatform();
  const isSidebarExpanded = open && !isMobile;

  // shortcut: local UI state until project/git/device and panel stores are wired
  const [bottomPanelOpen, setBottomPanelOpen] = React.useState(false);
  const [rightPanelOpen, setRightPanelOpen] = React.useState(true);

  const handleModeChange = (next: WorkspaceMode) => {
    onModeChange(next);
    setBottomPanelOpen(next === "editor");
    setRightPanelOpen(next === "designer");
  };

  return (
    <header
      data-tauri-drag-region
      className={cn(
        "relative z-20 flex h-[36px] w-full shrink-0 items-center justify-between gap-2 bg-background pr-2.5 select-none transition-[padding] duration-200 ease-linear",
        isSidebarExpanded
          ? "pl-3"
          : hasMacTitleBarOffset
            ? "pl-[176px]"
            : "pl-[110px]",
      )}
    >
      <div
        data-tauri-drag-region
        className="pointer-events-auto absolute inset-0 z-0"
      />

      {/* Proyecto y rama (o título de vista cuando no hay proyecto abierto) */}
      <div className="relative z-10 flex min-w-0 items-center gap-1.5">
        {viewTitle ? (
          <span
            data-tauri-drag-region
            className="truncate px-1 text-xs font-semibold text-foreground"
          >
            {viewTitle}
          </span>
        ) : (
          <>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label="Cambiar proyecto"
              className="h-6.5 cursor-pointer gap-1 rounded-md px-2 text-xs font-semibold text-foreground hover:bg-muted/60"
            >
              <span className="truncate">Vela App</span>
              <HugeiconsIcon
                icon={ArrowDown01Icon}
                strokeWidth={2}
                className="size-3.5 text-muted-foreground"
              />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label="Rama actual"
              className="h-6 cursor-pointer gap-1 rounded-md border border-border/60 bg-muted/40 px-2 text-[11px] font-medium text-muted-foreground hover:bg-muted/80 hover:text-foreground"
            >
              <FluentScm className="size-3.5 shrink-0" />
              <span className="truncate">main</span>
            </Button>
          </>
        )}
      </div>

      {viewTitle && viewActions && (
        <div className="relative z-10 flex shrink-0 items-center gap-1.5">
          {viewActions}
        </div>
      )}

      {!viewTitle && (
        <>
          {/* Switch Principal (Diseñador / Editor) */}
          <div
            role="tablist"
            aria-label="Modo de trabajo"
            className="absolute top-1/2 left-1/2 z-10 grid shrink-0 -translate-x-1/2 -translate-y-1/2 grid-cols-2 items-center rounded-lg border border-border/60 bg-muted/50 p-0.5"
          >
        {modes.map(({ id, label }) => {
          const isActive = mode === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleModeChange(id)}
              className={cn(
                "flex h-5.5 cursor-pointer items-center justify-center rounded-md px-3 text-xs font-medium transition-colors",
                isActive
                  ? "bg-primary/20 text-foreground ring-1 ring-primary/40"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Dispositivo, Ejecución y Toggles de Paneles */}
      <div className="relative z-10 flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-label="Seleccionar dispositivo"
          className={pillButtonClass}
        >
          <HugeiconsIcon
            icon={SmartPhone01Icon}
            strokeWidth={2}
            className="size-3.5 text-muted-foreground"
          />
          <span>iPhone 15 Pro</span>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            strokeWidth={2}
            className="size-3 text-muted-foreground"
          />
        </Button>

        <div className="flex items-center overflow-hidden rounded-md bg-primary text-primary-foreground shadow-xs">
          <button
            type="button"
            aria-label="Ejecutar"
            className="flex h-6.5 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-medium transition-colors hover:bg-primary/85"
          >
            <FluentPlay className="size-3.5" />
            <span>Run</span>
          </button>
          <button
            type="button"
            aria-label="Opciones de ejecución"
            className="flex h-6.5 cursor-pointer items-center border-l border-primary-foreground/20 px-1.5 transition-colors hover:bg-primary/85"
          >
            <HugeiconsIcon
              icon={ArrowDown01Icon}
              strokeWidth={2}
              className="size-3"
            />
          </button>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-label="Hot Reload"
          className={pillButtonClass}
        >
          <HugeiconsIcon
            icon={FlashIcon}
            strokeWidth={2}
            className="size-3.5 text-muted-foreground"
          />
          <span>Hot Reload</span>
        </Button>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Hot Restart"
                className="size-6.5 cursor-pointer rounded-md border border-border/60 bg-muted/40 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
              />
            }
          >
            <FluentRefresh className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Hot Restart
          </TooltipContent>
        </Tooltip>

        <div className="ml-0.5 flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Panel inferior"
                  aria-pressed={bottomPanelOpen}
                  onClick={() => setBottomPanelOpen((v) => !v)}
                  className={cn(
                    "size-6.5 cursor-pointer rounded-md transition-colors",
                    bottomPanelOpen
                      ? "bg-primary/20 text-foreground ring-1 ring-primary/40 hover:bg-primary/25"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  )}
                />
              }
            >
              <FluentTerminal className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              Panel inferior
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Panel derecho"
                  aria-pressed={rightPanelOpen}
                  onClick={() => setRightPanelOpen((v) => !v)}
                  className={cn(
                    "size-6.5 cursor-pointer rounded-md transition-colors",
                    rightPanelOpen
                      ? "bg-primary/20 text-foreground ring-1 ring-primary/40 hover:bg-primary/25"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  )}
                />
              }
            >
              <FluentSidebarRight className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              Panel derecho
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
        </>
      )}
    </header>
  );
}
