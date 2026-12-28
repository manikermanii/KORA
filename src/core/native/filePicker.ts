import { invoke } from "@tauri-apps/api/core";

export interface PickPathOptions {
  mode: "directory" | "file";
  title?: string;
  /** Comma-separated file extensions for browser fallback, e.g. ".gguf,.safetensors,.bin" */
  acceptExtensions?: string[];
}

export interface PickPathResult {
  canceled: boolean;
  path?: string;
  /** True when the picker returned only a name (sandboxed browser API) rather than a full absolute path. */
  isRelativeNameOnly?: boolean;
  source?: "tauri-dialog" | "web-fs-api" | "file-input";
  note?: string;
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (opts?: { mode?: "read" | "readwrite" }) => Promise<{
    name: string;
  }>;
}

/**
 * Opens a native OS file or folder picker.
 * - Inside Tauri 2 with tauri-plugin-dialog registered, returns the full absolute OS path.
 * - In WebView2/browser environments without the plugin, opens the native OS chooser via
 *   showDirectoryPicker / <input type="file"> and clearly notes if only the file/folder name
 *   is accessible due to browser sandboxing.
 */
export async function pickLocalPath(
  options: PickPathOptions,
): Promise<PickPathResult> {
  // 1. Try Tauri 2 native dialog plugin when running in the desktop shell.
  if (isTauriRuntime()) {
    try {
      const dialogOptions: Record<string, unknown> = {
        directory: options.mode === "directory",
        multiple: false,
        title: options.title,
      };
      if (options.mode === "file" && options.acceptExtensions?.length) {
        dialogOptions.filters = [
          {
            name: "Model files",
            extensions: options.acceptExtensions.map((ext) =>
              ext.replace(/^\./, ""),
            ),
          },
        ];
      }
      const selected = await invoke<string | null>("plugin:dialog|open", {
        options: dialogOptions,
      });
      if (!selected) return { canceled: true };
      return {
        canceled: false,
        path: selected,
        isRelativeNameOnly: false,
        source: "tauri-dialog",
      };
    } catch {
      // Dialog plugin is not yet registered in src-tauri; fall through to WebView picker.
    }
  }

  // 2. Native OS folder picker via File System Access API (WebView2 / Chromium).
  if (options.mode === "directory") {
    const win = window as DirectoryPickerWindow;
    if (typeof win.showDirectoryPicker === "function") {
      try {
        const handle = await win.showDirectoryPicker({ mode: "read" });
        return {
          canceled: false,
          path: handle.name,
          isRelativeNameOnly: true,
          source: "web-fs-api",
          note: "Folder selected. Browser sandboxing hides the full drive path — paste the full path if needed, or enable tauri-plugin-dialog in the desktop backend.",
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return { canceled: true };
        }
      }
    }

    // Fallback to webkitdirectory file input
    return pickViaInput({
      directory: true,
    });
  }

  // 3. Native OS file picker for model files.
  return pickViaInput({
    directory: false,
    accept: options.acceptExtensions?.join(","),
  });
}

function pickViaInput(opts: {
  directory: boolean;
  accept?: string;
}): Promise<PickPathResult> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.style.position = "fixed";
    input.style.left = "-9999px";
    input.style.opacity = "0";

    if (opts.directory) {
      input.setAttribute("webkitdirectory", "");
      input.setAttribute("directory", "");
    } else if (opts.accept) {
      input.accept = opts.accept;
    }

    let settled = false;
    const finish = (result: PickPathResult) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("focus", handleFocusBack);
      input.remove();
      resolve(result);
    };

    const handleFocusBack = () => {
      window.setTimeout(() => {
        if (!input.files || input.files.length === 0) {
          finish({ canceled: true });
        }
      }, 300);
    };

    input.addEventListener("change", () => {
      const files = input.files;
      if (!files || files.length === 0) {
        finish({ canceled: true });
        return;
      }

      if (opts.directory) {
        const first = files[0] as File & { webkitRelativePath?: string };
        const folderName =
          first.webkitRelativePath?.split("/")[0] || first.name;
        finish({
          canceled: false,
          path: folderName,
          isRelativeNameOnly: true,
          source: "file-input",
          note: "Folder selected. Browser sandboxing hides the full drive path — paste the full path if needed, or enable tauri-plugin-dialog in the desktop backend.",
        });
        return;
      }

      const file = files[0];
      finish({
        canceled: false,
        path: file.name,
        isRelativeNameOnly: true,
        source: "file-input",
        note: "File selected. Browser sandboxing hides the full drive path — paste the full path if needed, or enable tauri-plugin-dialog in the desktop backend.",
      });
    });

    input.addEventListener("cancel", () => {
      finish({ canceled: true });
    });

    document.body.appendChild(input);
    window.addEventListener("focus", handleFocusBack, { once: true });
    input.click();
  });
}
