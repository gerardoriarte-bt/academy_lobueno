import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { crearAdapter } from "./adapter.ts";
import { signInCallback } from "./callbacks.ts";
import { cookiesSeguras, enProduccion } from "./cookies.ts";

export { cookiesSeguras, enProduccion };

/**
 * Configuración ÚNICA de next-auth v4. La usan el route handler y `getServerSession`.
 * Sesiones en base de datos (D5): la cookie solo lleva el token; el rol sale de `allowlist`.
 */
export const authOptions: NextAuthOptions = {
  adapter: crearAdapter(),
  session: { strategy: "database" },
  providers: [
    GoogleProvider({
      clientId: process.env.AUTH_GOOGLE_ID ?? "",
      clientSecret: process.env.AUTH_GOOGLE_SECRET ?? "",
      // Sin enlace automático de cuentas por email (I22).
      allowDangerousEmailAccountLinking: false,
    }),
  ],
  cookies: cookiesSeguras(enProduccion()),
  pages: { signIn: "/ingresar", error: "/ingresar" },
  callbacks: {
    signIn: signInCallback,
    session({ session, user }) {
      const u = user as typeof user & { rol?: "participante" | "superadmin" };
      return {
        ...session,
        user: { ...session.user, id: user.id, rol: u.rol ?? "participante" },
      };
    },
  },
};
