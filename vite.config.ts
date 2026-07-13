import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Under Vitest we skip the TanStack Start plugin so route files are not
// code-split into virtual modules. That keeps route components directly
// importable/renderable in component tests (e.g. src/routes/register.test.ts).
const isVitest = !!process.env.VITEST;

export default defineConfig(() => ({
  plugins: [...(isVitest ? [] : [tanstackStart()]), react(), tailwindcss(), tsConfigPaths()],
  server: {
    host: "0.0.0.0",
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    passWithNoTests: true,
  },
}));
