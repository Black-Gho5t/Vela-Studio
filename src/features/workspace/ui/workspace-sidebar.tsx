import { open as openDialog, confirm as confirmDialog } from "@tauri-apps/plugin-dialog";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon, Delete02Icon, FolderOpenIcon, Layout01Icon, RefreshCwIcon, SmartPhone01Icon, SourceCodeIcon } from "@hugeicons/core-free-icons";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { FileIcon, FolderMaterialIcon } from "./file-icon";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { WorkspaceGit } from "./workspace-git";
import { WorkspaceSearch } from "./workspace-search";
import { useWorkspaceStore } from "../model/workspace.store";

import { FileNode, DetectedScreen } from "../model/workspace.types";

// ── TreeNode ──────────────────────────────────────────────────────────────────

function TreeNode({
  node,
  depth = 0,
}: {
  node: FileNode;
  depth?: number;
}) {
  const { id, name, type } = node;
  const isFolder = type === "directory";
  const [open, setOpen] = React.useState(() => node.isExpanded ?? false);
  const [childrenList, setChildrenList] = React.useState<FileNode[] | null>(() => node.children || null);
  const [isLoading, setIsLoading] = React.useState(false);
  const { addTab, activeTabId, projectPath } = useWorkspaceStore();
  const treeRevision = useWorkspaceStore((state) => state.treeRevision);

  const loadFolderChildren = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const { workspaceApi } = await import("../api/workspace.api");
      const items = await workspaceApi.getDirectoryChildren(node.path);
      setChildrenList(items);
    } catch (err) {
      console.error("Failed to load folder children:", err);
    } finally {
      setIsLoading(false);
    }
  }, [node.path]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen && childrenList === null) {
      loadFolderChildren();
    }
  };

  React.useEffect(() => {
    if (isFolder && open) {
      loadFolderChildren();
    }
  }, [treeRevision, isFolder, open, loadFolderChildren]);

  const handleCopyPath = () => {
    navigator.clipboard.writeText(node.path);
  };

  const handleCopyRelativePath = () => {
    const rel = projectPath && node.path.startsWith(projectPath)
      ? node.path.slice(projectPath.length).replace(/^[/\\]+/, "")
      : node.path;
    navigator.clipboard.writeText(rel);
  };

  const handleRevealInFinder = async () => {
    try {
      const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
      await revealItemInDir(node.path);
    } catch (e) {
      console.error("Failed to reveal item in file manager:", e);
    }
  };

  const handleDelete = async () => {
    const isDir = isFolder;
    const itemType = isDir ? "la carpeta" : "el archivo";
    const title = isDir ? "Eliminar carpeta" : "Eliminar archivo";

    try {
      const confirmed = await confirmDialog(
        `¿Estás seguro de que deseas eliminar ${itemType} "${name}"? Esta acción no se puede deshacer.`,
        {
          title,
          kind: "warning",
          okLabel: "Eliminar",
          cancelLabel: "Cancelar",
        }
      );
      if (!confirmed) return;

      const { workspaceApi } = await import("../api/workspace.api");
      await workspaceApi.deleteFile(node.path);

      // Close open tabs belonging to this item
      const store = useWorkspaceStore.getState();
      const normalizedPath = node.path.replace(/\\/g, "/");
      const tabsToClose = store.tabs.filter((t) => {
        const p = t.path.replace(/\\/g, "/");
        return p === normalizedPath || p.startsWith(normalizedPath + "/");
      });
      tabsToClose.forEach((t) => store.closeTab(t.id));

      // Refresh file tree reactively
      store.refreshFileTree();
    } catch (err) {
      console.error("Failed to delete item:", err);
      const { message: messageDialog } = await import("@tauri-apps/plugin-dialog");
      await messageDialog(`No se pudo eliminar: ${String(err)}`, {
        title: "Error al eliminar",
        kind: "error",
      });
    }
  };

  const contextMenuItems = (
    <ContextMenuGroup>
      <ContextMenuItem onClick={handleRevealInFinder}>Reveal in Finder</ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onClick={handleCopyPath}>Copy Path</ContextMenuItem>
      <ContextMenuItem onClick={handleCopyRelativePath}>Copy Relative Path</ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        variant="destructive"
        onClick={handleDelete}
        className="cursor-pointer gap-2"
      >
        <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
        <span>{isFolder ? "Eliminar carpeta" : "Eliminar archivo"}</span>
      </ContextMenuItem>
    </ContextMenuGroup>
  );

  if (!isFolder) {
    return (
      <ContextMenu>
        <ContextMenuTrigger render={<SidebarMenuItem />}>
          <SidebarMenuButton
            onClick={async () => {
              const store = useWorkspaceStore.getState();
              const existingTab = store.tabs.find((t) => t.id === id);
              if (existingTab) {
                store.setActiveTab(id);
                return;
              }

              // Add tab immediately in a loading state
              addTab({
                id: id,
                name: name,
                path: node.path,
                isActive: true,
                isModified: false,
                isLoading: true,
                content: "",
              });

              try {
                const { workspaceApi } = await import("../api/workspace.api");
                const content = await workspaceApi.readFile(node.path);
                useWorkspaceStore.getState().setTabLoaded(id, content);
              } catch (err) {
                useWorkspaceStore.getState().updateTabContent(id, `// Error loading file:\n${err}`);
              }
            }}
            isActive={id === activeTabId}
            className="h-7 rounded-md border border-transparent px-2 text-xs tracking-normal transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[active=true]:font-medium text-sidebar-foreground"
            style={{ paddingLeft: `${0.625 + depth * 0.625}rem` }}
          >
            <FileIcon fileName={name} />
            <span>{name}</span>
          </SidebarMenuButton>
        </ContextMenuTrigger>
        <ContextMenuContent>{contextMenuItems}</ContextMenuContent>
      </ContextMenu>
    );
  }

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger render={<SidebarMenuItem />}>
          <SidebarMenuButton
            onClick={handleToggle}
            className="h-7 rounded-md border border-transparent px-2 text-xs tracking-normal transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground text-sidebar-foreground"
            style={{ paddingLeft: `${0.375 + depth * 0.625}rem` }}
            aria-expanded={open}
          >
            <HugeiconsIcon icon={ArrowRight01Icon}
              className={`transition-transform duration-200 ${open ? "rotate-90" : ""}`}
            />
            <FolderMaterialIcon folderName={name} isOpen={open} />
            <span>{name}</span>
          </SidebarMenuButton>
        </ContextMenuTrigger>
        <ContextMenuContent>{contextMenuItems}</ContextMenuContent>
      </ContextMenu>

      {open && (
        <SidebarMenuSub>
          {isLoading && (
            <div
              className="text-[11px] text-muted-foreground/60 py-1"
              style={{ paddingLeft: `${0.625 + (depth + 1) * 0.625}rem` }}
            >
              Cargando...
            </div>
          )}
          {childrenList && childrenList.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
            />
          ))}
        </SidebarMenuSub>
      )}
    </>
  );
}

// ── WorkspaceSidebar ──────────────────────────────────────────────────────────

interface WorkspaceSidebarProps {
  open?: boolean;
  activeView: "explorer" | "search" | "git";
}

export function WorkspaceSidebar({ activeView }: WorkspaceSidebarProps) {
  return (
    <div
      className={cn(
        "flex h-full w-full shrink-0 flex-col bg-sidebar overflow-hidden"
      )}
    >
      <div className="no-scrollbar flex h-full w-full flex-col gap-0 overflow-auto">
        {activeView === "explorer" && <ExplorerView />}
        {activeView === "search" && <WorkspaceSearch />}
        {activeView === "git" && <WorkspaceGit />}
      </div>
    </div>
  );
}

function ExplorerView() {
  const fileTree = useWorkspaceStore((state) => state.fileTree);
  const setFileTree = useWorkspaceStore((state) => state.setFileTree);
  const projectName = useWorkspaceStore((state) => state.projectName) || "No Project";
  const projectPath = useWorkspaceStore((state) => state.projectPath);
  const treeRevision = useWorkspaceStore((state) => state.treeRevision);
  const refreshFileTree = useWorkspaceStore((state) => state.refreshFileTree);
  const detectedScreens = useWorkspaceStore((state) => state.detectedScreens) || [];
  const isScanningScreens = useWorkspaceStore((state) => state.isScanningScreens) || false;
  const scanScreens = useWorkspaceStore((state) => state.scanScreens);
  const tabs = useWorkspaceStore((state) => state.tabs);
  const addTab = useWorkspaceStore((state) => state.addTab);
  const setActiveTab = useWorkspaceStore((state) => state.setActiveTab);
  const setWorkspaceMode = useWorkspaceStore((state) => state.setWorkspaceMode);

  const handleOpenScreenInEditor = (screen: DetectedScreen) => {
    const existing = tabs.find((t) => t.path === screen.filePath || t.id === screen.filePath);
    if (existing) {
      setActiveTab(existing.id);
    } else {
      addTab({
        id: screen.filePath,
        name: screen.fileName,
        path: screen.filePath,
        isActive: true,
        isModified: false,
      });
    }
    setWorkspaceMode("editor");
  };

  const handleOpenScreenInDesigner = (screen: DetectedScreen) => {
    handleOpenScreenInEditor(screen);
    setWorkspaceMode("designer");
  };

  const loadRootTree = React.useCallback(async () => {
    if (!projectPath) {
      setFileTree([]);
      return;
    }
    try {
      const { workspaceApi } = await import("../api/workspace.api");
      const rootItems = await workspaceApi.getDirectoryChildren(projectPath);
      setFileTree(rootItems);
    } catch (e) {
      console.error("Failed to load root directory children:", e);
    }
  }, [projectPath, setFileTree]);

  React.useEffect(() => {
    if (!projectPath) {
      setFileTree([]);
      return;
    }

    loadRootTree();

    let unlisten: (() => void) | null = null;
    let debounceTimer: any = null;

    import("../api/workspace.api").then(({ workspaceApi }) => {
      workspaceApi.startWatchingWorkspace(projectPath).catch(console.error);
    });

    import("@tauri-apps/api/event").then(({ listen }) => {
      listen<{ action: string; paths: string[] }>("workspace-fs-change", () => {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          refreshFileTree();
        }, 100);
      }).then((unsub) => {
        unlisten = unsub;
      });
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unlisten?.();
      import("../api/workspace.api").then(({ workspaceApi }) => {
        workspaceApi.stopWatchingWorkspace().catch(() => {});
      });
    };
  }, [projectPath, refreshFileTree, setFileTree]);

  React.useEffect(() => {
    if (projectPath) {
      loadRootTree();
    }
  }, [treeRevision, projectPath, loadRootTree]);


  const handleOpenFolder = async () => {
    try {
      const selected = await openDialog({
        directory: true,
        multiple: false,
      });
      if (selected && typeof selected === "string") {
        const name = selected.split(/[/\\]/).pop() || "unknown-project";
        useWorkspaceStore.getState().setProjectName(name);
        useWorkspaceStore.getState().setProjectPath(selected);
      }
    } catch (e) {
      console.error("Failed to open folder:", e);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-sidebar">
      {/* Header */}
      <div className="flex h-9 items-center justify-between px-3 shrink-0">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
          Files
        </h2>
        {projectName && (
          <span
            className="text-[10px] font-medium uppercase tracking-[0.15em] text-muted-foreground/60 truncate max-w-[120px]"
            title={projectName}
          >
            {projectName}
          </span>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {fileTree.length > 0 ? (
          <ScrollArea className="h-full w-full">
            {/* Detected Screens Section */}
            {detectedScreens.length > 0 && (
              <div className="px-2 pt-1 pb-2 border-b border-sidebar-border/40">
                <div className="flex items-center justify-between px-1.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
                  <div className="flex items-center gap-1.5">
                    <HugeiconsIcon icon={SmartPhone01Icon} className="size-3 text-sky-400" />
                    <span>Pantallas</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-sky-500/10 text-sky-400 font-normal">
                      {detectedScreens.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => scanScreens()}
                    title="Re-escanear pantallas"
                    className="p-1 hover:bg-sidebar-accent/60 rounded text-muted-foreground hover:text-sidebar-foreground transition-colors cursor-pointer"
                  >
                    <HugeiconsIcon icon={RefreshCwIcon} className={cn("size-2.5", isScanningScreens && "animate-spin")} />
                  </button>
                </div>
                <div className="space-y-0.5 mt-0.5">
                  {detectedScreens.map((s) => (
                    <div
                      key={s.id}
                      onClick={() => handleOpenScreenInEditor(s)}
                      className="group flex items-center justify-between gap-2 px-1.5 py-1 rounded-md hover:bg-sidebar-accent/60 text-sidebar-foreground text-xs cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <HugeiconsIcon icon={SmartPhone01Icon} className="size-3 text-sky-400 shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span className="truncate text-[11px] font-medium leading-tight">
                            {s.name}
                          </span>
                          <span className="text-[9px] text-muted-foreground/60 truncate font-mono">
                            {s.relativePath}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenScreenInDesigner(s);
                          }}
                          title="Abrir en Diseñador"
                          className="p-1 hover:bg-sidebar-accent rounded text-muted-foreground hover:text-sky-400 transition-colors"
                        >
                          <HugeiconsIcon icon={Layout01Icon} className="size-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenScreenInEditor(s);
                          }}
                          title="Abrir en Editor"
                          className="p-1 hover:bg-sidebar-accent rounded text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <HugeiconsIcon icon={SourceCodeIcon} className="size-2.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <SidebarMenu className="min-w-max space-y-0.5 whitespace-nowrap px-2 py-2">
              {fileTree.map((item) => (
                <TreeNode key={item.id} node={item} />
              ))}
            </SidebarMenu>
          </ScrollArea>
        ) : (
          <div className="flex flex-col items-center justify-center h-full p-4 text-center gap-2">
            <p className="text-xs text-muted-foreground mb-1">No hay carpeta abierta</p>
            <Button
              variant="default"
              size="sm"
              onClick={() => useWorkspaceStore.getState().setFlutterWizardOpen(true)}
              className="text-xs h-7 gap-1.5 w-full max-w-[180px] cursor-pointer"
            >
              <HugeiconsIcon icon={SmartPhone01Icon} className="size-3.5" />
              <span>Nuevo proyecto</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenFolder}
              className="text-xs h-7 gap-1.5 w-full max-w-[180px] cursor-pointer"
            >
              <HugeiconsIcon icon={FolderOpenIcon} className="size-3.5" />
              <span>Abrir carpeta</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

