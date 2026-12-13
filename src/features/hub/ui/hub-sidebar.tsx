import * as React from "react";
import { ArrowRight01Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  FluentDebug,
  FluentFiles,
  FluentLayout,
  FluentScm,
  FluentSearch,
  FluentTerminal,
} from "@react-symbols/icons/fluent";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Kbd } from "@/components/ui/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  FileIcon,
  FolderMaterialIcon,
} from "@/features/workspace/ui/file-icon";
import { usePlatform } from "@/hooks/use-platform";
import { cn } from "@/lib/utils";
import type { WorkspaceMode } from "./hub-titlebar";

export type HubRoute = "recent" | "all-projects" | "templates" | "sdk";

const navItems = [
  { id: "recent", label: "Recientes", hugeIcon: Clock01Icon },
  { id: "all-projects", label: "Todos los proyectos", Icon: FluentFiles },
  { id: "templates", label: "Plantillas", Icon: FluentLayout },
  { id: "sdk", label: "Entorno / SDK", Icon: FluentTerminal },
] as const;

type EditorRailView = "files" | "git" | "debug";

const editorRailItems = [
  { id: "files", label: "Archivos", Icon: FluentFiles },
  { id: "git", label: "Git", Icon: FluentScm },
  { id: "debug", label: "Depurar", Icon: FluentDebug },
] as const;

interface SampleFileNode {
  path: string;
  name: string;
  type: "folder" | "file";
  children?: SampleFileNode[];
}

// shortcut: sample Flutter tree until connected to workspaceApi.getDirectoryChildren
const SAMPLE_FILE_TREE: SampleFileNode[] = [
  {
    path: "lib",
    name: "lib",
    type: "folder",
    children: [
      { path: "lib/main.dart", name: "main.dart", type: "file" },
      {
        path: "lib/screens",
        name: "screens",
        type: "folder",
        children: [
          {
            path: "lib/screens/home_screen.dart",
            name: "home_screen.dart",
            type: "file",
          },
        ],
      },
      {
        path: "lib/widgets",
        name: "widgets",
        type: "folder",
        children: [
          {
            path: "lib/widgets/app_card.dart",
            name: "app_card.dart",
            type: "file",
          },
        ],
      },
    ],
  },
  {
    path: "test",
    name: "test",
    type: "folder",
    children: [
      { path: "test/widget_test.dart", name: "widget_test.dart", type: "file" },
    ],
  },
  { path: "pubspec.yaml", name: "pubspec.yaml", type: "file" },
];

const menuButtonClass =
  "cursor-pointer text-foreground/85 hover:bg-foreground/10 hover:text-foreground data-active:bg-foreground/12";

function EditorFileTreeNode({
  node,
  depth = 0,
  selectedPath,
  onSelect,
}: {
  node: SampleFileNode;
  depth?: number;
  selectedPath: string;
  onSelect: (path: string) => void;
}) {
  const [open, setOpen] = React.useState(depth === 0 && node.name === "lib");
  const isFolder = node.type === "folder";
  const isSelected = !isFolder && selectedPath === node.path;

  return (
    <div>
      <button
        type="button"
        onClick={() => (isFolder ? setOpen((v) => !v) : onSelect(node.path))}
        style={{ paddingLeft: `${depth * 12 + 6}px` }}
        className={cn(
          "flex h-6.5 w-full cursor-pointer items-center gap-1.5 rounded-md pr-2 text-left text-xs transition-colors",
          isSelected
            ? "bg-foreground/12 font-medium text-foreground"
            : "text-foreground/80 hover:bg-foreground/10 hover:text-foreground",
        )}
      >
        {isFolder ? (
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            strokeWidth={2}
            className={cn(
              "size-3 shrink-0 text-muted-foreground transition-transform duration-150",
              open && "rotate-90",
            )}
          />
        ) : (
          <span className="size-3 shrink-0" />
        )}
        {isFolder ? (
          <FolderMaterialIcon folderName={node.name} isOpen={open} size={14} />
        ) : (
          <FileIcon fileName={node.name} size={14} />
        )}
        <span className="truncate">{node.name}</span>
      </button>

      {isFolder && open && node.children && (
        <div>
          {node.children.map((child) => (
            <EditorFileTreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function EditorSidebarContent() {
  const [activeRail, setActiveRail] = React.useState<EditorRailView>("files");
  const [selectedPath, setSelectedPath] = React.useState("lib/main.dart");

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <nav
        aria-label="Barra primaria"
        className="flex w-10 shrink-0 flex-col items-center gap-1 border-r border-foreground/10 py-2"
      >
        {editorRailItems.map(({ id, label, Icon }) => {
          const isActive = activeRail === id;
          return (
            <div
              key={id}
              className="relative flex w-full items-center justify-center"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-1/2 left-0 w-[2px] -translate-y-1/2 rounded-full transition-all duration-150",
                  isActive ? "h-4 bg-primary" : "h-0 bg-transparent",
                )}
              />
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      aria-label={label}
                      aria-pressed={isActive}
                      onClick={() => setActiveRail(id)}
                      className={cn(
                        "flex size-7 cursor-pointer items-center justify-center rounded-md transition-colors",
                        isActive
                          ? "bg-foreground/12 text-foreground"
                          : "text-muted-foreground hover:bg-foreground/10 hover:text-foreground",
                      )}
                    />
                  }
                >
                  <Icon className="size-4" />
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {label}
                </TooltipContent>
              </Tooltip>
            </div>
          );
        })}
      </nav>

      <div className="min-w-0 flex-1 overflow-y-auto px-1.5 py-2">
        {activeRail === "files" && (
          <>
            <p className="px-2 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Archivos
            </p>
            <div className="space-y-0.5">
              {SAMPLE_FILE_TREE.map((node) => (
                <EditorFileTreeNode
                  key={node.path}
                  node={node}
                  selectedPath={selectedPath}
                  onSelect={setSelectedPath}
                />
              ))}
            </div>
          </>
        )}

        {activeRail === "git" && (
          <>
            <p className="px-2 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Git
            </p>
            <p className="px-2 py-1 text-xs text-muted-foreground/60">
              Sin cambios pendientes
            </p>
          </>
        )}

        {activeRail === "debug" && (
          <>
            <p className="px-2 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Depurar
            </p>
            <p className="px-2 py-1 text-xs text-muted-foreground/60">
              Sin sesiones activas
            </p>
          </>
        )}
      </div>
    </div>
  );
}

interface HubSidebarProps {
  mode: WorkspaceMode;
  activeRoute: HubRoute;
  flutterVersion: string | null;
  onSelectRoute: (route: HubRoute) => void;
}

export function HubSidebar({
  mode,
  activeRoute,
  flutterVersion,
  onSelectRoute,
}: HubSidebarProps) {
  const { isMac } = usePlatform();

  return (
    <Sidebar
      collapsible="offcanvas"
      className="border-r-0! [&_[data-slot=sidebar-inner]]:bg-transparent! select-none"
    >
      <SidebarHeader
        data-tauri-drag-region
        className="h-[36px] shrink-0 p-0"
      />
      <div className="flex shrink-0 items-center justify-between gap-2 py-1.5 pr-2 pl-3">
        <span className="truncate text-sm font-semibold tracking-tight text-foreground">
          Vela Studio
        </span>
        {/* shortcut: search UI not wired yet; connect onClick and keydown listener when command palette exists */}
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-label="Buscar"
          className="h-6 shrink-0 cursor-pointer gap-1 rounded-md px-1.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
        >
          <FluentSearch className="size-3.5" />
          <Kbd className="h-4 min-w-0 rounded bg-foreground/10 px-1 text-[10px] text-muted-foreground">
            {isMac ? "⌘K" : "Ctrl+K"}
          </Kbd>
        </Button>
      </div>
      {mode === "editor" ? (
        <EditorSidebarContent />
      ) : (
        <SidebarContent className="gap-0">
          <SidebarGroup className="py-1.5">
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {navItems.map((item) => {
                  const isActive = activeRoute === item.id;
                  return (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        size="sm"
                        isActive={isActive}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => onSelectRoute(item.id)}
                        className={menuButtonClass}
                      >
                        {"Icon" in item ? (
                          <item.Icon />
                        ) : (
                          <HugeiconsIcon icon={item.hugeIcon} strokeWidth={2} />
                        )}
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <Collapsible defaultOpen>
            <SidebarGroup className="py-1">
              <CollapsibleTrigger className="group/trigger flex w-full cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground">
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  strokeWidth={2}
                  className="size-3 transition-transform duration-150 group-data-[panel-open]/trigger:rotate-90"
                />
                <span>Fijados</span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <SidebarGroupContent>
                  <p className="px-2 py-1.5 text-xs text-muted-foreground/60">
                    Sin proyectos fijados
                  </p>
                </SidebarGroupContent>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>
        </SidebarContent>
      )}

      <SidebarFooter className="p-2">
        <div className="flex items-center gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground">
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              flutterVersion ? "bg-emerald-500" : "bg-muted-foreground/40",
            )}
          />
          <span>Flutter</span>
          <span className="ml-auto font-mono text-[11px] text-muted-foreground/80">
            {flutterVersion ?? "—"}
          </span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
