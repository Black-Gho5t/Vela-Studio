import * as React from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  LayoutGridIcon,
  ListViewIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  FluentAdd,
  FluentCancel,
  FluentFolder,
  FluentScm,
} from "@react-symbols/icons/fluent";
import { Button } from "@/components/ui/button";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { usePlatform } from "@/hooks/use-platform";
import { cn } from "@/lib/utils";
import type { FlutterSdkInfo } from "./hub-new-project-wizard";
import { HubProjectsView, type ProjectsViewMode } from "./hub-projects-view";
import { HubSidebar, type HubRoute } from "./hub-sidebar";
import { HubTitlebar, type WorkspaceMode } from "./hub-titlebar";

const routeTitles: Record<HubRoute, string> = {
  recent: "Proyectos Recientes",
  "all-projects": "Todos los proyectos",
  templates: "Plantillas",
  sdk: "Entorno / SDK",
};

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
  const [mode, setMode] = React.useState<WorkspaceMode>("designer");
  const [activeRoute, setActiveRoute] = React.useState<HubRoute>("recent");
  const [isCreatingProject, setIsCreatingProject] = React.useState(false);
  const [projectsViewMode, setProjectsViewMode] =
    React.useState<ProjectsViewMode>("list");
  const [flutterSdks, setFlutterSdks] = React.useState<FlutterSdkInfo[]>([]);
  const [isDetectingSdks, setIsDetectingSdks] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    invoke<FlutterSdkInfo[]>("get_flutter_sdks")
      .then((detected) => {
        if (active) setFlutterSdks(detected);
      })
      .catch(() => {
        if (active) setFlutterSdks([]);
      })
      .finally(() => {
        if (active) setIsDetectingSdks(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const headerActions = isCreatingProject ? (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Cerrar y volver al Hub"
            onClick={() => setIsCreatingProject(false)}
            className="size-6.5 cursor-pointer rounded-md text-muted-foreground hover:bg-muted/70 hover:text-foreground"
          />
        }
      >
        <FluentCancel className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        Cerrar
      </TooltipContent>
    </Tooltip>
  ) : activeRoute === "recent" ? (
      <>
        {/* shortcut: Abrir carpeta and Clonar are UI-only until folder picker / clone dialog are wired */}
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="h-6.5 cursor-pointer gap-1.5 rounded-md text-xs font-medium"
        >
          <FluentFolder className="size-3.5" />
          <span>Abrir carpeta</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="h-6.5 cursor-pointer gap-1.5 rounded-md text-xs font-medium"
        >
          <FluentScm className="size-3.5" />
          <span>Clonar</span>
        </Button>
        <Button
          type="button"
          size="xs"
          onClick={() => setIsCreatingProject(true)}
          className="h-6.5 cursor-pointer gap-1.5 rounded-md text-xs font-medium"
        >
          <FluentAdd className="size-3.5" />
          <span>Nuevo proyecto</span>
        </Button>
        <div
          role="group"
          aria-label="Tipo de vista"
          className="ml-1 flex items-center rounded-md border border-border/60 bg-muted/50 p-0.5"
        >
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label="Vista de lista"
                  aria-pressed={projectsViewMode === "list"}
                  onClick={() => setProjectsViewMode("list")}
                  className={cn(
                    "flex size-5.5 cursor-pointer items-center justify-center rounded-sm transition-colors",
                    projectsViewMode === "list"
                      ? "bg-foreground/12 text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                />
              }
            >
              <HugeiconsIcon
                icon={ListViewIcon}
                strokeWidth={2}
                className="size-3.5"
              />
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              Lista
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label="Vista de cuadrícula"
                  aria-pressed={projectsViewMode === "grid"}
                  onClick={() => setProjectsViewMode("grid")}
                  className={cn(
                    "flex size-5.5 cursor-pointer items-center justify-center rounded-sm transition-colors",
                    projectsViewMode === "grid"
                      ? "bg-foreground/12 text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                />
              }
            >
              <HugeiconsIcon
                icon={LayoutGridIcon}
                strokeWidth={2}
                className="size-3.5"
              />
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              Cuadrícula
            </TooltipContent>
          </Tooltip>
        </div>
      </>
    ) : undefined;

  return (
    <SidebarProvider
      className="h-screen min-h-0 w-screen overflow-hidden bg-sidebar/55 text-foreground"
      style={
        {
          "--sidebar-width": mode === "editor" ? "15rem" : "13rem",
        } as React.CSSProperties
      }
    >
      <HubSidebarControls />
      <HubSidebar
        mode={mode}
        activeRoute={activeRoute}
        flutterVersion={flutterSdks[0]?.version ?? null}
        onSelectRoute={(route) => {
          setActiveRoute(route);
          setIsCreatingProject(false);
        }}
      />
      <SidebarInset className="min-h-0 overflow-hidden bg-background peer-data-[state=expanded]:rounded-l-xl peer-data-[state=expanded]:border-l peer-data-[state=expanded]:border-border">
        <HubTitlebar
          mode={mode}
          onModeChange={setMode}
          viewTitle={
            isCreatingProject
              ? "Crear nuevo proyecto"
              : routeTitles[activeRoute]
          }
          viewActions={headerActions}
        />
        <div className="min-h-0 flex-1 overflow-hidden">
          {activeRoute === "recent" && (
            <HubProjectsView
              isCreatingProject={isCreatingProject}
              onCreatingProjectChange={setIsCreatingProject}
              viewMode={projectsViewMode}
              flutterSdks={flutterSdks}
              isDetectingSdks={isDetectingSdks}
            />
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
