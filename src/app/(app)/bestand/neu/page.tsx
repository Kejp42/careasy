import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { createInventoryVehicleAction } from "@/lib/actions/inventory";
import { requireSession } from "@/lib/auth";
import { sqlOne } from "@/lib/db";

export default async function BestandNeuPage() {
  const session = await requireSession();
  const garage = await sqlOne<{ modules_inventory: boolean }>(
    `select modules_inventory from garages where id = $1`,
    [session.garageId],
  );
  if (!garage?.modules_inventory) notFound();

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        title="Bestandsfahrzeug erfassen"
        subtitle="Fotos, Marke, Modell, Erstzulassung, km, Einkauf, Aufbereitung, Verkauf"
        actions={
          <Link className="btn-secondary" href="/bestand">
            Abbrechen
          </Link>
        }
      />
      <form action={createInventoryVehicleAction} className="panel grid gap-3 md:grid-cols-2">
        <label className="text-sm">
          Marke *
          <input className="input mt-1" name="make" required />
        </label>
        <label className="text-sm">
          Modell *
          <input className="input mt-1" name="model" required />
        </label>
        <label className="text-sm">
          Kennzeichen
          <input className="input mt-1" name="plate" />
        </label>
        <label className="text-sm">
          Baujahr
          <input className="input mt-1" name="year" type="number" />
        </label>
        <label className="text-sm">
          Erstzulassung
          <input className="input mt-1" name="first_registration" type="date" />
        </label>
        <label className="text-sm">
          km
          <input className="input mt-1" name="mileage_km" type="number" />
        </label>
        <label className="text-sm">
          Einkaufspreis (CHF)
          <input className="input mt-1" name="purchase_price" type="number" step="0.01" />
        </label>
        <label className="text-sm">
          Aufbereitungskosten (CHF)
          <input className="input mt-1" name="prep_cost" type="number" step="0.01" defaultValue={0} />
        </label>
        <label className="text-sm">
          Verkaufspreis (CHF)
          <input className="input mt-1" name="sale_price" type="number" step="0.01" />
        </label>
        <label className="text-sm">
          Status
          <select className="input mt-1" name="status" defaultValue="in_aufbereitung">
            <option value="in_aufbereitung">In Aufbereitung</option>
            <option value="verfuegbar">Verfügbar</option>
            <option value="reserviert">Reserviert</option>
            <option value="verkauft">Verkauft</option>
          </select>
        </label>
        <label className="text-sm">
          VIN
          <input className="input mt-1" name="vin" />
        </label>
        <label className="text-sm">
          Farbe
          <input className="input mt-1" name="color" />
        </label>
        <label className="text-sm">
          Einkaufsdatum
          <input className="input mt-1" name="acquired_at" type="date" defaultValue={today} />
        </label>
        <label className="text-sm">
          Foto-URL
          <input
            className="input mt-1"
            name="photo_url"
            placeholder="/demo/inventory/…"
          />
        </label>
        <label className="text-sm md:col-span-2">
          Notizen
          <textarea className="input mt-1" name="notes" rows={3} />
        </label>
        <div className="md:col-span-2">
          <button className="btn-primary" type="submit">
            Speichern
          </button>
        </div>
      </form>
    </div>
  );
}
