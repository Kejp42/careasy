import { sql, sqlOne } from "./db";
import { customerDisplayName } from "./format";

export async function previewPickupSms(
  garageId: string,
  workOrderId: string,
): Promise<{
  toPhone: string;
  body: string;
  mode: string;
  customerName: string;
}> {
  const wo = await sqlOne<{
    id: string;
    garage_id: string;
    customer_id: string;
    vehicle_id: string;
  }>(`select * from work_orders where id = $1 and garage_id = $2`, [
    workOrderId,
    garageId,
  ]);
  if (!wo) throw new Error("Auftrag nicht gefunden.");

  const customer = await sqlOne<{
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string | null;
  }>(`select * from customers where id = $1 and garage_id = $2`, [
    wo.customer_id,
    garageId,
  ]);
  const vehicle = await sqlOne<{ plate: string }>(
    `select plate from vehicles where id = $1 and garage_id = $2`,
    [wo.vehicle_id, garageId],
  );
  const template = await sqlOne<{ body: string }>(
    `select body from sms_templates where garage_id = $1 and code = 'abholbereit'`,
    [garageId],
  );
  const garage = await sqlOne<{ sms_mode: string }>(
    `select sms_mode from garages where id = $1`,
    [garageId],
  );

  const kunde = customerDisplayName(customer ?? {});
  const body = (template?.body ??
    "Guten Tag {{kunde}}, Ihr Fahrzeug {{kennzeichen}} ist abholbereit.")
    .replaceAll("{{kunde}}", kunde)
    .replaceAll("{{kennzeichen}}", vehicle?.plate ?? "");

  return {
    toPhone: customer?.phone || "+41 00 000 00 00",
    body,
    mode: garage?.sms_mode ?? "test",
    customerName: kunde,
  };
}

export async function logTestSms(input: {
  garageId: string;
  workOrderId: string;
  toPhone: string;
  body: string;
}) {
  const rows = await sql<{ id: string }>(
    `insert into sms_log (garage_id, work_order_id, to_phone, body, mode, status)
     values ($1, $2, $3, $4, 'test', 'preview')
     returning id`,
    [input.garageId, input.workOrderId, input.toPhone, input.body],
  );
  return rows[0];
}
