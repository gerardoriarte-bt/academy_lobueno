import { requireSuperadmin } from "@/lib/auth/dal";

/** Guard de /admin en el servidor (I2) para el layout. Cada página y cada /api/admin/* lo repite. */
export async function SoloSuperadmin({ children }: { children: React.ReactNode }) {
  await requireSuperadmin();
  return <>{children}</>;
}
