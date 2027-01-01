import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: "static-route-entries",
    enforce: "post",
    generateBundle(_, bundle) {
      const home = bundle["index.html"];
      if (home?.type !== "asset") return;
      for (const path of ["providers", "search", "saved-sources", "backend-status", "evidence"]) {
        this.emitFile({ type: "asset", fileName: path + "/index.html", source: home.source });
      }
    }
  }],
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        search: "search.html",
        savedSources: "saved-sources.html",
        backendStatus: "backend-status.html"
      }
    }
  }
});
