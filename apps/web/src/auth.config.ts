import type { NextAuthConfig } from "next-auth";

export type Role = "admin" | "sales" | "engineering" | "leadership" | "plant_viewer";

/** Edge-safe config (no DB imports) shared by middleware and the full Auth.js instance. */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  trustHost: true,
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const p = request.nextUrl.pathname;
      if (p.startsWith("/login") || p.startsWith("/api/auth") || p.startsWith("/api/ingest") || p.startsWith("/api/health") || p.startsWith("/api/cron")) return true;
      return !!auth?.user;
    },
    jwt({ token, user }) {
      if (user) {
        const u = user as { id?: string; role?: Role; name?: string | null; email?: string | null };
        token.uid = u.id;
        token.role = u.role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        (session.user as { id?: unknown }).id = token.uid;
        (session.user as { role?: unknown }).role = token.role;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
