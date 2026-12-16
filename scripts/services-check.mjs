import { loadLocalEnvFile } from "./lib/env-loader.mjs";

loadLocalEnvFile();

console.log(
  JSON.stringify(
    {
      databaseUrlPresent: Boolean(process.env.DATABASE_URL),
      betterAuthUrlPresent: Boolean(process.env.BETTER_AUTH_URL),
      betterAuthSecretPresent: Boolean(process.env.BETTER_AUTH_SECRET),
      authEnabledFlag: process.env.AUTH_ENABLED === "true",
      connectionChecked: false,
    },
    null,
    2
  )
);
