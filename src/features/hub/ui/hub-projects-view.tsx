import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { HardDriveIcon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import {
  FluentFolder,
  FluentGithub,
  FluentScm,
  FluentSearch,
  FluentTrash,
} from "@react-symbols/icons/fluent";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  HubNewProjectWizard,
  type FlutterSdkInfo,
} from "./hub-new-project-wizard";

const PLATFORMS = [
  { id: "web", label: "Web" },
  { id: "ios", label: "iOS" },
  { id: "android", label: "Android" },
  { id: "macos", label: "macOS" },
  { id: "windows", label: "Windows" },
  { id: "linux", label: "Linux" },
] as const;

export type PlatformId = (typeof PLATFORMS)[number]["id"];

const PLATFORM_LABELS: Record<PlatformId, string> = {
  web: "Web",
  ios: "iOS",
  android: "Android",
  macos: "macOS",
  windows: "Windows",
  linux: "Linux",
};

export interface HubProject {
  id: string;
  name: string;
  path: string;
  hasGit: boolean;
  platforms: PlatformId[];
  flutterVersion: string;
  modifiedAt: string;
}

// shortcut: mock projects for UI development, replace with persisted projects store/Tauri backend
const MOCK_PROJECTS: HubProject[] = [
  {
    id: "1",
    name: "vela_shop_mobile",
    path: "~/Projects/vela_shop_mobile",
    hasGit: true,
    platforms: ["ios", "android"],
    flutterVersion: "3.29.2",
    modifiedAt: "Hace 12 min",
  },
  {
    id: "2",
    name: "pulse_dashboard",
    path: "~/Projects/pulse_dashboard",
    hasGit: true,
    platforms: ["web", "macos", "windows"],
    flutterVersion: "3.29.2",
    modifiedAt: "Hace 2 h",
  },
  {
    id: "3",
    name: "offline_notes_proto",
    path: "~/Desktop/offline_notes_proto",
    hasGit: false,
    platforms: ["macos", "linux"],
    flutterVersion: "3.27.4",
    modifiedAt: "Ayer",
  },
  {
    id: "4",
    name: "fittrack_wear",
    path: "~/Projects/fittrack_wear",
    hasGit: true,
    platforms: ["ios", "android", "web"],
    flutterVersion: "3.27.4",
    modifiedAt: "Hace 3 días",
  },
  {
    id: "5",
    name: "ui_sandbox_local",
    path: "~/Documents/ui_sandbox_local",
    hasGit: false,
    platforms: ["web"],
    flutterVersion: "3.24.5",
    modifiedAt: "14 nov 2026",
  },
  {
    id: "6",
    name: "desktop_pos_client",
    path: "~/Work/desktop_pos_client",
    hasGit: true,
    platforms: ["windows", "macos", "linux"],
    flutterVersion: "3.29.0",
    modifiedAt: "2 nov 2026",
  },
];

export type ProjectsViewMode = "list" | "grid";

interface HubProjectsViewProps {
  isCreatingProject: boolean;
  onCreatingProjectChange: (creating: boolean) => void;
  viewMode: ProjectsViewMode;
  flutterSdks: FlutterSdkInfo[];
  isDetectingSdks: boolean;
}

function ProjectActionsMenu({ projectName }: { projectName: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Opciones de ${projectName}`}
            className="cursor-pointer text-muted-foreground opacity-70 hover:text-foreground hover:opacity-100"
          />
        }
      >
        <HugeiconsIcon
          icon={MoreHorizontalIcon}
          strokeWidth={2}
          className="size-4"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={4} className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuItem className="cursor-pointer text-xs">
            <FluentFolder />
            <span>Mostrar en el disco</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            className="cursor-pointer text-xs"
          >
            <FluentTrash />
            <span>Quitar de la lista</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function HubProjectsView({
  isCreatingProject,
  onCreatingProjectChange,
  viewMode,
  flutterSdks,
  isDetectingSdks,
}: HubProjectsViewProps) {
  const [projects, setProjects] = React.useState<HubProject[]>(MOCK_PROJECTS);
  const [searchQuery, setSearchQuery] = React.useState("");

  const filteredProjects = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return projects;
    return projects.filter(
      (project) =>
        project.name.toLowerCase().includes(query) ||
        project.path.toLowerCase().includes(query),
    );
  }, [projects, searchQuery]);

  if (isCreatingProject) {
    return (
      <HubNewProjectWizard
        sdks={flutterSdks}
        isDetectingSdks={isDetectingSdks}
        onBack={() => onCreatingProjectChange(false)}
        onCreated={(project) => {
          setProjects((prev) => [project, ...prev]);
          onCreatingProjectChange(false);
        }}
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="px-5 pt-3 pb-3">
        <div className="relative w-full">
          <FluentSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar proyectos..."
            aria-label="Buscar proyectos"
            className="h-8 pl-8 text-xs md:text-xs"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        {viewMode === "grid" ? (
          filteredProjects.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">
              No se encontraron proyectos con los filtros actuales.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 select-none sm:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((project) => (
                <div
                  key={project.id}
                  className="group flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/20 p-3.5 transition-colors hover:border-border hover:bg-muted/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {project.hasGit ? (
                        <span
                          title="Repositorio Git"
                          aria-label="Repositorio Git"
                          className="inline-flex shrink-0 text-foreground/80"
                        >
                          <FluentGithub className="size-4" />
                        </span>
                      ) : (
                        <span
                          title="Solo en disco local"
                          aria-label="Solo en disco local"
                          className="inline-flex shrink-0 text-muted-foreground"
                        >
                          <HugeiconsIcon
                            icon={HardDriveIcon}
                            strokeWidth={1.8}
                            className="size-4"
                          />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-foreground">
                          {project.name}
                        </div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {project.path}
                        </div>
                      </div>
                    </div>
                    <ProjectActionsMenu projectName={project.name} />
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {project.platforms.map((platform) => (
                      <span
                        key={platform}
                        className="rounded-md bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground"
                      >
                        {PLATFORM_LABELS[platform]}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto flex items-center justify-between border-t border-border/40 pt-2 text-[11px] text-muted-foreground">
                    <span className="font-mono">
                      Flutter {project.flutterVersion}
                    </span>
                    <span>{project.modifiedAt}</span>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <table className="w-full border-collapse text-left select-none">
            <thead className="sticky top-0 z-10 bg-background">
              <tr className="border-b border-border/60 text-xs font-medium text-muted-foreground">
                <th
                  scope="col"
                  aria-label="Gestor de versiones"
                  title="Gestor de versiones"
                  className="w-10 py-2.5 pl-2 pr-2 font-medium"
                >
                  <FluentScm className="size-4" />
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Nombre
                </th>
                <th scope="col" className="w-48 px-3 py-2.5 font-medium">
                  Plataforma(s)
                </th>
                <th scope="col" className="w-36 px-3 py-2.5 font-medium">
                  Versión de Flutter
                </th>
                <th
                  scope="col"
                  className="w-28 py-2.5 pl-3 pr-2 text-right font-medium"
                >
                  Modificado
                </th>
                <th
                  scope="col"
                  aria-label="Acciones"
                  className="w-10 py-2.5 pl-1 pr-2 font-medium"
                />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {filteredProjects.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    No se encontraron proyectos con los filtros actuales.
                  </td>
                </tr>
              ) : (
                filteredProjects.map((project) => (
                  <tr
                    key={project.id}
                    className="group transition-colors hover:bg-muted/40"
                  >
                    <td className="py-2.5 pl-2 pr-2">
                      {project.hasGit ? (
                        <span
                          title="Repositorio Git"
                          aria-label="Repositorio Git"
                          className="inline-flex text-foreground/80"
                        >
                          <FluentGithub className="size-4" />
                        </span>
                      ) : (
                        <span
                          title="Solo en disco local"
                          aria-label="Solo en disco local"
                          className="inline-flex text-muted-foreground"
                        >
                          <HugeiconsIcon
                            icon={HardDriveIcon}
                            strokeWidth={1.8}
                            className="size-4"
                          />
                        </span>
                      )}
                    </td>
                    <td className="max-w-0 px-3 py-2.5">
                      <div className="truncate text-xs font-medium text-foreground">
                        {project.name}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {project.path}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {project.platforms.map((platform) => (
                          <span
                            key={platform}
                            className="rounded-md bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground"
                          >
                            {PLATFORM_LABELS[platform]}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground">
                      {project.flutterVersion}
                    </td>
                    <td className="py-2.5 pl-3 pr-2 text-right text-xs whitespace-nowrap text-muted-foreground">
                      {project.modifiedAt}
                    </td>
                    <td className="py-2.5 pl-1 pr-2 text-right">
                      <ProjectActionsMenu projectName={project.name} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
