import {
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileJson2,
  FileSpreadsheet,
  FileText,
  FileVideo,
  type LucideIcon,
} from "lucide-react";

const iconGroups: [LucideIcon, string[]][] = [
  [
    FileCode2,
    (
      "js jsx mjs cjs ts tsx mts cts py pyi pyw rb go rs c h cpp hpp cc cs java kt kts swift php " +
      "html htm xhtml css scss less vue svelte astro sh bash zsh fish ksh ps1 psm1 psd1 " +
      "sql xml plist yaml yml toml ini conf cfg env tf tfvars hcl properties " +
      "dockerfile cmake mk makefile gradle groovy ex exs hs jl nix dart scala sc proto tex bib ipynb"
    ).split(" "),
  ],
  [FileJson2, ["json", "jsonc", "json5", "jsonl", "webmanifest"]],
  [
    FileImage,
    ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "ico", "bmp", "tiff"],
  ],
  [FileAudio, ["mp3", "wav", "ogg", "flac", "m4a", "aac", "opus"]],
  [FileVideo, ["mp4", "webm", "mov", "mkv", "avi", "m4v"]],
  [FileArchive, ["zip", "tar", "gz", "bz2", "xz", "7z", "rar", "tgz"]],
  [FileSpreadsheet, ["csv", "tsv", "xls", "xlsx", "ods"]],
];

const iconsByExtension = new Map(
  iconGroups.flatMap(([Icon, extensions]) =>
    extensions.map((extension) => [extension, Icon] as const),
  ),
);

const specialCodeFiles = new Set([
  "makefile",
  "gnumakefile",
  "justfile",
  "dockerfile",
  "cmakelists.txt",
  "gemfile",
  "rakefile",
  "vagrantfile",
  "podfile",
  "nginx.conf",
  ".bashrc",
  ".zshrc",
  ".profile",
  ".bash_profile",
  ".zprofile",
  ".bash_logout",
  ".env",
  ".gitignore",
  ".dockerignore",
  ".npmrc",
  ".editorconfig",
  ".gitconfig",
]);

/** Keep file rows in the existing monochrome Lucide family. */
export function fileIconForPath(path: string): LucideIcon {
  const basename = path.split(/[\\/]/).at(-1)?.toLowerCase() ?? "";
  if (
    specialCodeFiles.has(basename) ||
    basename.startsWith("dockerfile.") ||
    basename.startsWith(".env.")
  )
    return FileCode2;
  const extension = /\.([a-z0-9]{1,12})$/.exec(basename)?.[1];
  return (extension && iconsByExtension.get(extension)) || FileText;
}
