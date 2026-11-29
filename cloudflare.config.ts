import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "ointxe-agenda",
    compatibilityDate: "2026-11-29",
    assets: {
      htmlHandling: "force-trailing-slash",
    },
  },
});
