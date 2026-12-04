export type SessionUser = {
  userId: string;
  email: string;
  fullName: string;
  garageId: string;
  garageName: string;
  role: string;
};

export type Customer = {
  id: string;
  garage_id: string;
  customer_type: "privat" | "firma";
  company_name: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  street: string | null;
  zip: string | null;
  city: string | null;
  country: string;
  notes: string | null;
};

export type Vehicle = {
  id: string;
  garage_id: string;
  customer_id: string;
  plate: string;
  make: string;
  model: string;
  year: number | null;
  vin: string | null;
  color: string | null;
  mileage_km: number | null;
};

export type WorkOrderStatus =
  | "geplant"
  | "fahrzeug_da"
  | "in_arbeit"
  | "wartet_freigabe"
  | "abholbereit"
  | "abgeholt";

export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  geplant: "Geplant",
  fahrzeug_da: "Fahrzeug da",
  in_arbeit: "In Arbeit",
  wartet_freigabe: "Wartet auf Freigabe",
  abholbereit: "Abholbereit",
  abgeholt: "Abgeholt",
};

export const APPOINTMENT_KIND_LABELS: Record<string, string> = {
  annahme: "Annahme",
  arbeit: "Arbeit",
  abholung: "Abholung",
  probefahrt: "Probefahrt",
  aufbereitung: "Aufbereitung",
};
