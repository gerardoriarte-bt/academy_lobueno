import { cerrarDb } from "../db/index.ts";
import { sembrarSuperadmin } from "../lib/auth/seed.ts";

try {
  const { email } = await sembrarSuperadmin(process.env.SUPERADMIN_EMAIL);
  console.log(`Superadmin listo en la allowlist: ${email}`);
} finally {
  await cerrarDb();
}
