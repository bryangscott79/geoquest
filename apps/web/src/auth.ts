import { createHash, timingSafeEqual } from "node:crypto";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import { getDb, users, eq, sql } from "@gw/db";
import { authConfig } from "./auth.config";

/**
 * Dev login: pick a seeded user. Local dev: AUTH_DEV_LOGIN=true. Hosted demo (e.g. Vercel): AUTH_DEV_LOGIN=demo
 * plus DEMO_ACCESS_CODE — the shared code is required, so a public URL alone doesn't get anyone in.
 * Never enable on the production tenant; use Entra ID there.
 */
export const devLoginEnabled = () =>
  (process.env.AUTH_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production") || (process.env.AUTH_DEV_LOGIN === "demo" && !!demoCode());
export const demoCode = () => process.env.DEMO_ACCESS_CODE?.trim() || null;
export const entraEnabled = () => !!process.env.AUTH_MICROSOFT_ENTRA_ID_ID;

class NotProvisioned extends CredentialsSignin {
  code = "not_provisioned";
}
class BadCode extends CredentialsSignin {
  code = "bad_code";
}
function timingSafeEqualStr(a: string, b: string) {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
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
      credentials: { email: { label: "Email", type: "email" }, code: { label: "Access code", type: "password" } },
      async authorize(creds) {
        const email = String(creds?.email ?? "");
        const code = demoCode();
        if (code && !timingSafeEqualStr(String(creds?.code ?? ""), code)) throw new BadCode();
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
