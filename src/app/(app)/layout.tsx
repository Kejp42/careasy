import { AppShell } from "@/components/AppShell";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";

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
  const followUps = await sql<{ c: number }>(
    `select count(*)::int as c from crm_leads
     where garage_id = $1
       and follow_up_at is not null
       and follow_up_at <= current_date
       and conversation_status in ('antwort_offen','rueckfrage','gesendet','interesse')`,
    [session.garageId],
  ).catch(() => [{ c: 0 }]);

  return (
    <AppShell
      session={session}
      modules={{
        inventory: !!garage?.modules_inventory,
        crm: garage?.modules_crm !== false,
      }}
      akquiseBadge={Number(followUps[0]?.c || 0)}
    >
      {children}
    </AppShell>
  );
}
