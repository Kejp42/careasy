import { StatusBadge } from "@/components/ui";
import { formatChf, formatDate } from "@/lib/format";
import type { PriceSuggestion } from "@/lib/pricing";

export function PriceSuggestionPanel({
  suggestion,
}: {
  suggestion: PriceSuggestion;
}) {
  return (
    <section className="panel space-y-3 border-sky-200">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
          Preisvorschlag
        </h3>
        <StatusBadge tone={suggestion.kiConnected ? "ok" : "warn"}>
          {suggestion.kiConnected ? "KI verbunden" : "KI nicht verbunden"}
        </StatusBadge>
        <StatusBadge
          tone={
            suggestion.mode === "comparable"
              ? "ok"
              : suggestion.mode === "guideline"
                ? "warn"
                : "neutral"
          }
        >
          {suggestion.mode === "comparable"
            ? "Vergleichsfälle"
            : suggestion.mode === "guideline"
              ? "Richtpreis"
              : "Manuell"}
        </StatusBadge>
        {suggestion.thinData ? (
          <StatusBadge tone="warn">dünne Datenlage</StatusBadge>
        ) : null}
      </div>
      <p className="text-xs text-[var(--muted)]">{suggestion.kiNote}</p>
      {suggestion.suggested != null ? (
        <p className="text-lg font-semibold">
          {suggestion.min != null &&
          suggestion.max != null &&
          suggestion.min !== suggestion.max
            ? `${formatChf(suggestion.min)}–${formatChf(suggestion.max)}`
            : formatChf(suggestion.suggested)}
          <span className="ml-2 text-sm font-normal text-[var(--muted)]">
            Orientierung (noch nicht final)
          </span>
        </p>
      ) : (
        <p className="text-sm text-[var(--muted)]">Kein Vorschlag – Preis frei eingeben.</p>
      )}
      <p className="text-sm whitespace-pre-wrap">{suggestion.rationale}</p>
      {suggestion.cases.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Fall</th>
                <th>Fahrzeug</th>
                <th>Umfang</th>
                <th>Kosten</th>
                <th>Preis</th>
                <th>Datum</th>
              </tr>
            </thead>
            <tbody>
              {suggestion.cases.map((c) => (
                <tr key={c.id}>
                  <td>{c.description}</td>
                  <td>
                    {[c.make, c.model, c.year].filter(Boolean).join(" ") || "–"}
                  </td>
                  <td>{c.scope_note || "–"}</td>
                  <td className="text-xs">
                    {Number(c.labor_cost) > 0 ? `A ${formatChf(c.labor_cost)} ` : ""}
                    {Number(c.parts_cost) > 0 ? `T ${formatChf(c.parts_cost)} ` : ""}
                    {Number(c.purchase_cost) > 0 ? `E ${formatChf(c.purchase_cost)}` : ""}
                    {!Number(c.labor_cost) &&
                    !Number(c.parts_cost) &&
                    !Number(c.purchase_cost)
                      ? "–"
                      : ""}
                  </td>
                  <td className="font-medium">{formatChf(c.price)}</td>
                  <td>{formatDate(c.performed_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
