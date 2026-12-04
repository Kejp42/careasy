import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { upsertPurchaseCandidateAction } from "@/lib/actions/purchase";
import { requireSession } from "@/lib/auth";

export default async function AnkaufNeuPage() {
  await requireSession();
  return (
    <div>
      <PageHeader
        title="Ankaufskandidat"
        subtitle="Beispiel: Erlös 13000 − Transport/Teile/Arbeit/… → max. Einkauf"
        actions={<Link className="btn-secondary" href="/ankauf">Zurück</Link>}
      />
      <form action={upsertPurchaseCandidateAction} className="panel grid gap-3 md:grid-cols-3">
        <input className="input" name="make" placeholder="Marke *" required />
        <input className="input" name="model" placeholder="Modell *" required />
        <input className="input" name="year" type="number" placeholder="Jahr" />
        <input className="input" name="asking_price" type="number" step="0.01" placeholder="Verlangter Preis" />
        <input className="input" name="mileage_km" type="number" placeholder="km" />
        <input className="input" name="plate" placeholder="Kennzeichen" />
        <input className="input" name="seller_name" placeholder="Verkäufer" />
        <input className="input" name="seller_phone" placeholder="Tel Verkäufer" />
        <input className="input" name="vin" placeholder="VIN" />
        <input className="input" name="expected_sale_low" type="number" step="0.01" placeholder="Verkauf tief" defaultValue={11000} />
        <input className="input" name="expected_sale_mid" type="number" step="0.01" placeholder="Verkauf mittel" defaultValue={13000} />
        <input className="input" name="expected_sale_high" type="number" step="0.01" placeholder="Verkauf hoch" defaultValue={14500} />
        <input className="input" name="transport_cost" type="number" step="0.01" placeholder="Transport" defaultValue={500} />
        <input className="input" name="parts_cost" type="number" step="0.01" placeholder="Teile" defaultValue={2500} />
        <input className="input" name="labor_cost" type="number" step="0.01" placeholder="Interne Arbeit" defaultValue={1000} />
        <input className="input" name="external_cost" type="number" step="0.01" placeholder="Fremd" defaultValue={0} />
        <input className="input" name="prep_cost" type="number" step="0.01" placeholder="Aufbereitung" defaultValue={2000} />
        <input className="input" name="other_cost" type="number" step="0.01" placeholder="Weitere" defaultValue={0} />
        <input className="input" name="reserve" type="number" step="0.01" placeholder="Reserve" defaultValue={500} />
        <input className="input" name="target_margin" type="number" step="0.01" placeholder="Zielmarge" defaultValue={1000} />
        <textarea className="input md:col-span-3" name="damage_notes" rows={2} placeholder="Schäden / offene Prüfpunkte" />
        <select className="input" name="decision" defaultValue="offen">
          <option value="offen">Offen</option>
          <option value="pruefen">Prüfen</option>
          <option value="nachverhandeln">Nachverhandeln</option>
          <option value="kaufen">Kaufen</option>
          <option value="ablehnen">Ablehnen</option>
        </select>
        <input className="input md:col-span-2" name="decision_note" placeholder="Begründung" />
        <button className="btn-primary md:col-span-3" type="submit">Berechnen & speichern</button>
      </form>
    </div>
  );
}
