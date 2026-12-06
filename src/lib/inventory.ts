export type InventoryStatus =
  | "in_aufbereitung"
  | "verfuegbar"
  | "reserviert"
  | "verkauft";

export const INVENTORY_STATUS_LABELS: Record<InventoryStatus, string> = {
  in_aufbereitung: "In Aufbereitung",
  verfuegbar: "Verfügbar",
  reserviert: "Reserviert",
  verkauft: "Verkauft",
};

export const TAX_REGIME_LABELS: Record<string, string> = {
  normal: "Normale MWST",
  differenzbesteuerung: "Differenzbesteuerung (Gebrauchtwagen)",
  befreit: "MWST-befreit / Sonderfall",
};

export type InventoryVehicleRow = {
  id: string;
  plate: string | null;
  make: string;
  model: string;
  year: number | null;
  first_registration: string | null;
  mileage_km: number | null;
  purchase_price: string | null;
  prep_cost: string | null;
  asking_price: string | null;
  sale_price: string | null;
  status: string;
  photos: string[] | null;
  acquired_at: string | Date | null;
  color: string | null;
  vin: string | null;
  notes: string | null;
  sold_price: string | null;
};

export function standDays(
  acquiredAt: string | Date | null | undefined,
  end: Date = new Date(),
): number | null {
  if (!acquiredAt) return null;
  const start =
    acquiredAt instanceof Date ? acquiredAt : new Date(String(acquiredAt));
  if (Number.isNaN(start.getTime())) return null;
  const ms = end.getTime() - start.getTime();
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
}

export function calculatedMargin(v: {
  purchase_price?: string | number | null;
  prep_cost?: string | number | null;
  sale_price?: string | number | null;
  asking_price?: string | number | null;
  sold_price?: string | number | null;
}): number | null {
  const purchase = Number(v.purchase_price);
  const prep = Number(v.prep_cost ?? 0);
  const sale = Number(v.sold_price ?? v.sale_price ?? v.asking_price);
  if (!Number.isFinite(purchase) || !Number.isFinite(sale)) return null;
  return Math.round((sale - purchase - (Number.isFinite(prep) ? prep : 0)) * 100) / 100;
}

/** Verkaufs-Steuerregeln: Checkliste vor Rechnungsstellung */
export function salesTaxChecklist(regime: string) {
  const common = [
    "Fahrzeugdaten und Verkaufspreis stimmen mit Offerte überein",
    "Käufer-Identität und Adresse erfasst",
  ];
  if (regime === "differenzbesteuerung") {
    return [
      ...common,
      "Differenzbesteuerung anwendbar (Gebrauchtwagen, keine Vorsteuer geltend gemacht)",
      "MWST nur auf Differenz Einkauf→Verkauf ausweisen",
    ];
  }
  if (regime === "befreit") {
    return [
      ...common,
      "Befreiungsgrund dokumentiert (z. B. Export / Sonderregel)",
      "Keine MWST auf der Rechnung ausweisen",
    ];
  }
  return [
    ...common,
    "Normale MWST auf Verkaufspreis anwendbar",
    "MWST-Satz und Ausweis auf Rechnung geprüft",
  ];
}

export function money(n: number) {
  return Math.round(n * 100) / 100;
}

/** Nächster Schritt in der Bestandsliste / Akte (Verkaufsstatus ≠ Standzeit) */
export function inventoryNextStep(opts: {
  id: string;
  status: string;
  standDays: number | null;
  margin: number | null;
  hasOpenInternalWork?: boolean;
  hasProspect?: boolean;
  hasDossier?: boolean;
}): { label: string; href: string; checkHint?: string } {
  const base = `/bestand/${opts.id}`;
  if (opts.status === "in_aufbereitung" || opts.hasOpenInternalWork) {
    return { label: "Arbeit öffnen", href: base };
  }
  if (opts.status === "verkauft") {
    return { label: "Akte öffnen", href: base };
  }
  if (opts.status === "reserviert") {
    return {
      label: opts.hasProspect ? "Verkauf vorbereiten" : "Käufer zuordnen",
      href: `${base}?verkauf=1`,
    };
  }
  // Interner Prüfwert: lange Standzeit oder knappe/negative Marge → prüfen
  const longStand = (opts.standDays ?? 0) >= 40;
  const weakMargin = opts.margin != null && opts.margin < 1500;
  if (opts.status === "verfuegbar" && (longStand || weakMargin)) {
    return {
      label: "Verkauf prüfen",
      href: opts.hasDossier ? base : `${base}?verkauf=1`,
      checkHint: longStand
        ? "Standzeit über Prüfwert"
        : "Marge unter Prüfwert",
    };
  }
  if (opts.status === "verfuegbar") {
    return {
      label: opts.hasProspect ? "Verkauf vorbereiten" : "Käufer zuordnen",
      href: `${base}?verkauf=1`,
    };
  }
  return { label: "Öffnen", href: base };
}

export function computeSaleTotals(salePrice: number, vatRate: number, regime: string) {
  if (regime === "befreit") {
    return { vat_total: 0, total: money(salePrice) };
  }
  // Vereinfachte Demo-Logik: bei Differenzbesteuerung wird MWST-Hinweis gesetzt,
  // Betrag hier weiterhin als Orientierung auf Verkaufspreis (Prüfung vor Ausstellung).
  const vat_total = money(salePrice * (vatRate / 100));
  return { vat_total, total: money(salePrice + vat_total) };
}
