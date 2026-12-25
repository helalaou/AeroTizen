/// <reference types="vitest/config" />

import preact from "@preact/preset-vite";
import { Features } from "lightningcss";
import { cp, mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseCss } from "postcss";
import ts from "typescript";
import type { Plugin } from "vite";
import { build, defineConfig } from "vite";

import launcherBrowser from "./launcher-browser.json" with { type: "json" };

const root = fileURLToPath(new URL("./", import.meta.url));
const source = path.join(root, "launcher");
const outputNames: Readonly<Record<string, string>> = { demo: "demo", "tv-dev": "launcher-dev" };
const TV_CHROMIUM_MAJOR = launcherBrowser.chromiumMajor;
const TV_BROWSER_TARGET = "chrome" + TV_CHROMIUM_MAJOR;
const TV_LOGICAL_MARGIN = /^-webkit-margin-(start|end)$/;

const SERVICE_ENTRIES = {
  diagnostics: "diagnostics/service.ts",
  "diagnostics-context": "diagnostics/context.ts",
  "diagnostics-store": "diagnostics/storage.ts",
  "home-mode": "service/createHomeMode.ts",
  "home-store": "service/openHomeStore.ts",
  "ip-control": "service/createIpControl.ts",
  artmode: "service/createArtMode.ts",
  index: "service/index.ts",
} as const;
const EARLY_DIAGNOSTICS_ENTRY = "diagnostics/early.ts";
const HANDOVER_ENTRY = "handover/index.ts";
const BUILD_INFO_ENTRY = "buildInfo.ts";
const DEVELOPMENT_SCRIPTS: Readonly<Record<string, { entry: string; globalName?: string }>> = {
  "/js/build-info.js": { entry: BUILD_INFO_ENTRY, globalName: "AeroBuildInfo" },
  "/js/launcher-diagnostics.js": { entry: EARLY_DIAGNOSTICS_ENTRY },
  "/js/launcher-handover.js": { entry: HANDOVER_ENTRY },
};

const compileRuntimeScript = async ({
  entry,
  service = false,
  globalName = "AeroTizenDiagnostics",
}: {
  entry: string;
  globalName?: string;
  service?: boolean;
}) => {
  const result = await build({
    configFile: false,
    root,
    publicDir: false,
    logLevel: "silent",
    build: {
      write: false,
      target: [TV_BROWSER_TARGET, "es2018"],
      rolldownOptions: {
        external: [
          "fs",
          "http",
          "https",
          "os",
          "crypto",
          "url",
          ...Object.keys(SERVICE_ENTRIES).map((name) => "./" + name),
          "../js/build-info",
        ],
        output: { generatedCode: { preset: "es5", symbols: false } },
      },
      minify: !service,
      lib: {
        entry: path.join(source, "src", entry),
        formats: [service ? "cjs" : "iife"],
        name: globalName,
      },
    },
  });
  const builds = Array.isArray(result) ? result : [result];
  const chunk = builds.flatMap((item) => ("output" in item ? item.output : [])).find((item) => item.type === "chunk");
  if (!chunk) {
    throw new Error("Runtime build produced no script: " + entry);
  }
  if (!service) {
    return chunk.code;
  }
  // HomeWatcher runs in an older CommonJS service runtime. Keep its syntax at ES5.
  return ts.transpileModule(chunk.code, {
    compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.CommonJS, removeComments: true },
  }).outputText;
};

// Copy the explicit production page and runtime assets; source views are bundled separately.
const widgetAssets = ({ output, demo }: { output: string; demo: boolean }): Plugin => ({
  name: "aerotizen-widget-assets",
  apply: "build",
  async buildStart() {
    await rm(output, { recursive: true, force: true });
    await cp(source, output, {
      recursive: true,
      filter: (file) => file !== path.join(source, "src"),
    });
    if (demo) {
      await rename(path.join(output, "index.html"), path.join(output, "launcher.html"));
      await cp(path.join(source, "src/dev/demo.html"), path.join(output, "index.html"));
    }
    await mkdir(path.join(output, "js"), { recursive: true });
    await writeFile(
      path.join(output, "js/launcher-diagnostics.js"),
      await compileRuntimeScript({ entry: EARLY_DIAGNOSTICS_ENTRY }),
    );
    await writeFile(
      path.join(output, "js/launcher-handover.js"),
      await compileRuntimeScript({ entry: HANDOVER_ENTRY }),
    );
    await mkdir(path.join(output, "service"), { recursive: true });
    for (const [filename, entry] of Object.entries(SERVICE_ENTRIES)) {
      await writeFile(
        path.join(output, "service", filename + ".js"),
        await compileRuntimeScript({ entry, service: true }),
      );
    }
    await mkdir(path.join(output, "licenses"), { recursive: true });
    await cp(path.join(root, "node_modules/preact/LICENSE"), path.join(output, "licenses/preact.txt"));
    await cp(path.join(root, "node_modules/i18next/LICENSE"), path.join(output, "licenses/i18next.txt"));
    // Includes Lucide's ISC terms and the inherited Feather MIT notice.
    await cp(path.join(root, "node_modules/lucide-preact/LICENSE"), path.join(output, "licenses/lucide-preact.txt"));
  },
});

const developmentEntry: Plugin = {
  name: "aerotizen-development-entry",
  apply: "serve",
  configureServer(server) {
    const scripts = new Map<string, Promise<string>>();
    const onChange = (file: string) => {
      if (
        file.startsWith(path.join(source, "src/diagnostics")) ||
        file.startsWith(path.join(source, "src/handover")) ||
        file === path.join(source, "src/contracts/diagnostics.ts") ||
        file === path.join(source, "src", BUILD_INFO_ENTRY)
      ) {
        scripts.clear();
        server.ws.send({ type: "full-reload" });
      }
    };
    server.watcher.on("change", onChange);
    server.httpServer?.once("close", () => server.watcher.off("change", onChange));
    server.middlewares.use((request, response, next) => {
      const pathname = request.url?.split("?")[0] ?? "";
      const entry = DEVELOPMENT_SCRIPTS[pathname];
      if (!entry) {
        next();
        return;
      }
      const script = scripts.get(pathname) ?? compileRuntimeScript(entry);
      scripts.set(pathname, script);
      void script
        .then((code) => {
          response.setHeader("Content-Type", "text/javascript");
          response.setHeader("Cache-Control", "no-cache");
          response.end(code);
        })
        .catch((error: unknown) => {
          if (scripts.get(pathname) === script) {
            scripts.delete(pathname);
          }
          next(error);
        });
    });
  },
  transformIndexHtml: {
    order: "pre",
    handler(html) {
      return html
        .replace('    <link rel="stylesheet" href="js/launcher-ui.css" />\n', "")
        .replace('<script src="js/launcher-ui.js"></script>', '<script type="module" src="/src/dev.ts"></script>');
    },
  },
};

const previewStyles: Plugin = {
  name: "aerotizen-preview-styles",
  enforce: "pre",
  transform(code, id) {
    if (!id.endsWith(".module.css") || !code.includes("-webkit-margin-")) {
      return;
    }
    const stylesheet = parseCss(code, { from: id });
    stylesheet.walkDecls(TV_LOGICAL_MARGIN, (declaration) => {
      declaration.replaceWith(
        declaration.clone({ prop: declaration.prop.replace(TV_LOGICAL_MARGIN, "margin-inline-$1") }),
      );
    });
    return stylesheet.toString();
  },
};

const previewEntries: Readonly<Record<string, string>> = {
  [path.join(source, "src/services/createSettingsService")]: path.join(
    source,
    "src/dev/createPreviewSettingsService.ts",
  ),
  [path.join(source, "src/shared/apps/appPresentation")]: path.join(source, "src/dev/previewAppPresentation.ts"),
};

const previewModules: Plugin = {
  name: "aerotizen-preview-modules",
  enforce: "pre",
  resolveId(id, importer) {
    if (!importer || !id.startsWith(".")) {
      return;
    }
    const entry = previewEntries[path.resolve(path.dirname(importer), id)];
    // Vite passes importers with forward slashes on Windows.
    if (entry && entry !== path.resolve(importer)) {
      return entry;
    }
  },
};

export default defineConfig(({ command, mode }) => {
  const output = path.join(root, "dist", outputNames[mode] ?? "launcher");
  const preview = command === "serve" || mode === "demo";
  return {
    root: source,
    base: "./",
    publicDir: false,
    css: {
      transformer: "lightningcss",
      // Lightning CSS encodes major.minor.patch in three bytes, including in development.
      lightningcss: {
        targets: { chrome: TV_CHROMIUM_MAJOR << 16 },
        // Keep the standard logical margins in the browser preview.
        ...(preview ? { exclude: Features.LogicalProperties } : {}),
      },
    },
    plugins: [
      preview && previewStyles,
      preview && previewModules,
      preact({
        devToolsEnabled: false,
        // The legacy runtime loads as classic scripts and cannot accept Prefresh imports.
        exclude: [/node_modules/, /\/launcher\/js\//],
      }),
      widgetAssets({ output, demo: mode === "demo" }),
      developmentEntry,
    ],
    server: { host: "0.0.0.0", port: 8019, strictPort: true },
    test: {
      include: ["src/**/*.test.{ts,tsx}"],
      environment: "jsdom",
      setupFiles: ["src/test/setup.ts"],
    },
    build: {
      target: [TV_BROWSER_TARGET, "es2018"],
      cssTarget: TV_BROWSER_TARGET,
      outDir: path.join(output, "js"),
      emptyOutDir: false,
      minify: true,
      lib: {
        entry: path.join(source, mode === "demo" ? "src/dev.ts" : "src/index.ts"),
        name: "AeroTizenLauncher",
        formats: ["iife"],
        fileName: () => "launcher-ui.js",
        cssFileName: "launcher-ui",
      },
    },
  };
});
