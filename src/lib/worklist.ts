import { WORK_ORDER_STATUS_LABELS, type WorkOrderStatus } from "./types";

export type WorkListItem = {
  id: string;
  kind: "auftrag" | "termin" | "akquise";
  title: string;
  forWhom: string;
  statusLabel: string;
  actionLabel: string;
  href: string;
  priority: number;
};

export function workOrderAction(opts: {
  id: string;
  status: WorkOrderStatus;
  invoice_status: string;
  title: string;
  plate?: string | null;
  customerName: string;
  is_internal?: boolean | null;
}): WorkListItem | null {
  const who = [opts.customerName, opts.plate].filter(Boolean).join(" · ");
  const base = {
    id: opts.id,
    kind: "auftrag" as const,
    title: opts.title,
    forWhom: who || "–",
    href: `/auftraege/${opts.id}`,
    statusLabel: WORK_ORDER_STATUS_LABELS[opts.status] || opts.status,
  };

  if (opts.status === "abholbereit") {
    return {
      ...base,
      actionLabel: "SMS vorbereiten",
      priority: 10,
    };
  }
  if (opts.status === "wartet_freigabe") {
    return {
      ...base,
      actionLabel: "Freigabe öffnen",
      priority: 20,
    };
  }
  if (
    opts.status === "abgeholt" &&
    ["keine", "offen"].includes(opts.invoice_status) &&
    !opts.is_internal
  ) {
    return {
      ...base,
      statusLabel: "Noch abzurechnen",
      actionLabel: "Rechnung vorbereiten",
      priority: 5,
    };
  }
  if (opts.status === "geplant" || opts.status === "fahrzeug_da") {
    return {
      ...base,
      actionLabel: "Auftrag öffnen",
      priority: 40,
    };
  }
  if (opts.status === "in_arbeit") {
    return {
      ...base,
      actionLabel: "Fortschritt prüfen",
      priority: 30,
    };
  }
  return null;
}
