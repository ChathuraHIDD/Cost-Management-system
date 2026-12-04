import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/server/auth";
import { SessionProvider } from "@/components/providers/session";
import { CurrencyProvider } from "@/components/providers/currency";
import { DirtyProvider } from "@/components/providers/dirty";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <SessionProvider user={{ id: user.id, username: user.username, fullName: user.fullName, email: user.email, role: user.role }}>
      <CurrencyProvider>
        <DirtyProvider>
          <AppShell>{children}</AppShell>
        </DirtyProvider>
      </CurrencyProvider>
    </SessionProvider>
  );
}
