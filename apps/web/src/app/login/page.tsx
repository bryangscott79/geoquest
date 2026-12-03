import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { getDb, users, asc, eq } from "@gw/db";
import { Button, Card } from "@gw/ui";
import { auth, signIn, devLoginEnabled, entraEnabled, demoCode } from "@/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

const ROLE_LABEL: Record<string, string> = { admin: "Admin", sales: "Sales", engineering: "Engineering", leadership: "Leadership", plant_viewer: "Plant" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; code?: string; callbackUrl?: string }> }) {
  const sp = await searchParams;
  const needCode = !!demoCode();
  if ((await auth())?.user) redirect(sp.callbackUrl || "/radar");
  const dev = devLoginEnabled();
  const people = dev ? await getDb().select().from(users).where(eq(users.active, true)).orderBy(asc(users.role), asc(users.name)) : [];
  const to = sp.callbackUrl && sp.callbackUrl.startsWith("/") ? sp.callbackUrl : "/radar";

  async function devSignIn(formData: FormData) {
    "use server";
    try {
      await signIn("dev", { email: String(formData.get("email")), code: String(formData.get("code") ?? ""), redirectTo: String(formData.get("to") || "/radar") });
    } catch (e) {
      if (e instanceof AuthError) redirect(`/login?error=${e.type}${"code" in e && e.code ? `&code=${e.code}` : ""}`);
      throw e;
    }
  }
  async function entraSignIn() {
    "use server";
    await signIn("microsoft-entra-id", { redirectTo: to });
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="rounded-md bg-white px-3 py-2">
            <img src="/brand/geoquest-logo.png" alt="GeoQuest" width={190} height={30} />
          </span>
          <div>
            <h1 className="text-xl font-semibold">Groundwork</h1>
            <p className="text-sm text-muted">Opportunity radar · lifecycle · follow-ups</p>
          </div>
        </div>
        <Card className="p-5">
          {sp.error && (
            <p role="alert" className="mb-4 rounded-md bg-negative px-3 py-2 text-sm text-negative-fg">
              {sp.code === "bad_code" ? "That access code isn't right." : sp.error === "CredentialsSignin" ? "That account isn't provisioned in Groundwork." : sp.error === "AccessDenied" ? "Your Microsoft account isn't provisioned in Groundwork. Ask an admin." : "Sign-in failed."}
            </p>
          )}
          {entraEnabled() && (
            <form action={entraSignIn}>
              <Button type="submit" variant="primary" className="w-full">
                Sign in with Microsoft
              </Button>
            </form>
          )}
          {!entraEnabled() && !dev && <p className="text-sm text-muted">No sign-in method is configured. Set the Entra ID variables, or AUTH_DEV_LOGIN=true for local development.</p>}
          {dev && (
            <div className={entraEnabled() ? "mt-5 border-t border-border pt-4" : ""}>
              <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted">Dev login · seeded users</p>
              <form action={devSignIn}>
              <input type="hidden" name="to" value={to} />
              {needCode && (
                <label className="mb-3 flex flex-col gap-1.5 text-sm font-medium">
                  Demo access code
                  <input name="code" type="password" required autoComplete="off" className="h-9 rounded-md border border-border-strong bg-surface px-3 text-base font-normal" data-testid="access-code" />
                </label>
              )}
              <ul className="flex flex-col gap-1.5">
                {people.map((u) => (
                  <li key={u.id}>
                      <button type="submit" name="email" value={u.email} className="flex w-full items-center justify-between rounded-md border border-border px-3 py-2 text-left hover:border-primary hover:bg-primary-soft" data-testid={`login-${u.email}`}>
                        <span>
                          <span className="block font-medium">{u.name}</span>
                          <span className="block text-xs text-muted">{u.title ?? u.email}</span>
                        </span>
                        <span className="text-xs text-muted">{ROLE_LABEL[u.role]}</span>
                      </button>
                  </li>
                ))}
              </ul>
              </form>
            </div>
          )}
        </Card>
        <p className="mt-4 text-center text-xs text-muted">GeoQuest Geosynthetics · internal tool</p>
      </div>
    </main>
  );
}
