import { Link } from "react-router-dom";

/**
 * CostSharingSummaryCards — the KPI row used by the dashboard, the clearance
 * page and the student summary.
 *
 * Deliberately plain: label, value, one line of context. No gradients, no
 * sparklines, no invented trends. `hint` should explain where the number came
 * from when that is not obvious (e.g. "derived from 12 agreement records").
 */
const CostSharingSummaryCards = ({ items = [], columns = 3 }) => {
  const gridClass =
    columns >= 4
      ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      : columns === 3
        ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        : "grid grid-cols-1 gap-3 sm:grid-cols-2";

  return (
    <dl className={`${gridClass} mb-6`}>
      {items.map((card) => {
        const content = (
          <>
            <div className="min-w-0">
              <dt className="ui-kpi-label">{card.label}</dt>
              <dd className="ui-kpi-value">{card.value}</dd>
              {card.hint && (
                <p className="mt-1 text-xs leading-snug text-[var(--text-muted)]">{card.hint}</p>
              )}
            </div>
            {card.icon && (
              <card.icon size={18} aria-hidden="true" className="shrink-0 text-[var(--text-light)]" />
            )}
          </>
        );

        return (
          <div key={card.label} className="ui-kpi">
            {card.to ? (
              <Link to={card.to} className="flex w-full items-start justify-between gap-3">
                {content}
              </Link>
            ) : (
              <div className="flex w-full items-start justify-between gap-3">{content}</div>
            )}
          </div>
        );
      })}
    </dl>
  );
};

export default CostSharingSummaryCards;
