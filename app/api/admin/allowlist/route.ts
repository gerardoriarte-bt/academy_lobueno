import { exigirSuperadminEnApi } from "@/lib/auth/guard";
import { listarAllowlist } from "@/lib/auth/allowlist-admin";

export async function GET(request: Request) {
  const acceso = await exigirSuperadminEnApi(request);
  if (acceso instanceof Response) return acceso;
  const filas = await listarAllowlist();
  return Response.json({ allowlist: filas });
}
