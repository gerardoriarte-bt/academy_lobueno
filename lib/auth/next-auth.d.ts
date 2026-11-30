import "next-auth";

declare module "next-auth" {
  interface Session {
    user: { id: string; rol: "participante" | "superadmin"; name?: string | null; email?: string | null; image?: string | null };
  }
}
