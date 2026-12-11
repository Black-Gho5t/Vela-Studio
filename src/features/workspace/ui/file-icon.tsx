import { Dart } from "@react-symbols/icons/files";
import {
  DefaultFolderOpenedIcon,
  FileIcon as SymbolFileIcon,
  FolderIcon as SymbolFolderIcon,
} from "@react-symbols/icons/utils";
import { cn } from "@/lib/utils";

const FLUTTER_FILE_ICONS = {
  "pubspec.yaml": Dart,
  "pubspec.lock": Dart,
};

interface FileIconProps {
  fileName: string;
  size?: number;
  className?: string;
}

export function FileIcon({ fileName, size = 16, className }: FileIconProps) {
  return (
    <SymbolFileIcon
      fileName={fileName}
      autoAssign
      editFileNameData={FLUTTER_FILE_ICONS}
      width={size}
      height={size}
      aria-label={fileName}
      className={cn("shrink-0", className)}
    />
  );
}

interface FolderIconProps {
  folderName: string;
  isOpen?: boolean;
  size?: number;
  className?: string;
}

export function FolderMaterialIcon({
  folderName,
  isOpen = false,
  size = 16,
  className,
}: FolderIconProps) {
  const sharedClassName = cn("shrink-0", className);

  if (isOpen) {
    return (
      <DefaultFolderOpenedIcon
        width={size}
        height={size}
        aria-label={folderName}
        className={sharedClassName}
      />
    );
  }

  return (
    <SymbolFolderIcon
      folderName={folderName.toLowerCase()}
      width={size}
      height={size}
      aria-label={folderName}
      className={sharedClassName}
    />
  );
}
