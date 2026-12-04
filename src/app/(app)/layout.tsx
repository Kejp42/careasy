import { AppShell } from "@/components/AppShell";
import { requireSession } from "@/lib/auth";
import { sqlOne } from "@/lib/db";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  const garage = await sqlOne<{
    modules_inventory: boolean;
    modules_crm: boolean;
  }>(`select modules_inventory, modules_crm from garages where id = $1`, [
    session.garageId,
  ]);
  return (
    <AppShell
      session={session}
      modules={{
        inventory: !!garage?.modules_inventory,
        crm: !!garage?.modules_crm,
      }}
    >
      {children}
    </AppShell>
  );
}
