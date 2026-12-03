import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import { getDb, users, eq, sql } from "@gw/db";
import { authConfig } from "./auth.config";

export const devLoginEnabled = () => process.env.AUTH_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production" || process.env.AUTH_DEV_LOGIN === "force";
export const entraEnabled = () => !!process.env.AUTH_MICROSOFT_ENTRA_ID_ID;

class NotProvisioned extends CredentialsSignin {
  code = "not_provisioned";
}

async function findUser(email: string) {
  const db = getDb();
  const u = await db.query.users.findFirst({ where: eq(sql`lower(${users.email})`, email.toLowerCase()) });
  return u && u.active ? u : null;
}

const providers = [];
if (entraEnabled()) {
  providers.push(
    MicrosoftEntraID({
      clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
      clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
      issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
    }),
  );
}
if (devLoginEnabled()) {
  providers.push(
    Credentials({
      id: "dev",
      name: "Dev login",
      credentials: { email: { label: "Email", type: "email" } },
      async authorize(creds) {
        const email = String(creds?.email ?? "");
        const u = await findUser(email);
        if (!u) throw new NotProvisioned();
        return { id: u.id, name: u.name, email: u.email, role: u.role };
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers,
  callbacks: {
    ...authConfig.callbacks,
    /** SSO users must already exist in Groundwork (provisioned by an admin); role comes from our DB, not the IdP. */
    async signIn({ user, account }) {
      if (account?.provider === "dev") return true;
      if (!user.email) return false;
      return !!(await findUser(user.email));
    },
    async jwt({ token, user, account }) {
      if (user && account?.provider !== "dev" && user.email) {
        const u = await findUser(user.email);
        if (u) {
          token.uid = u.id;
          token.role = u.role;
          token.name = u.name;
        }
        return token;
      }
      return authConfig.callbacks.jwt({ token, user });
    },
  },
});
