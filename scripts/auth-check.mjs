import { loadLocalEnvFile } from "./lib/env-loader.mjs";
import { evaluateAuthEnvironment } from "../src/modules/account/auth-env.mjs";

loadLocalEnvFile();

const reportOnly = process.argv.includes("--report-only");
const status = evaluateAuthEnvironment(process.env);

console.log(
  JSON.stringify(
    {
      status: status.ready ? "ready" : "incomplete",
      authEnabled: status.enabledFlag,
      databaseConfigured: status.databaseConfigured,
      secretLengthOk: status.secretValid,
      baseUrlValid: status.baseUrlValid,
      baseUrlLoopback: status.baseUrlLoopback,
    },
    null,
    2
  )
);

process.exit(reportOnly || status.ready ? 0 : 1);

