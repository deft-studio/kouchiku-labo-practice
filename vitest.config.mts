import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // tsconfig.jsonの「@/」を、テストの中でも使えるようにする
    tsconfigPaths: true,
  },
});
