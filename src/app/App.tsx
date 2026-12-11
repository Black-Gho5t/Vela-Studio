import { getCurrentWindow } from "@tauri-apps/api/window";
import { HubShell } from "@/features/hub/ui/hub-shell";
import { WorkspaceShell } from "@/features/workspace";

function isHubWindow(): boolean {
  try {
    return getCurrentWindow().label === "hub";
  } catch {
    return false;
  }
}

export default function App() {
  if (isHubWindow()) {
    document.documentElement.dataset.window = "hub";
    return <HubShell />;
  }

  return <WorkspaceShell />;
}
