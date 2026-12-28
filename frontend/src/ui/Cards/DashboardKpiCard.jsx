import React from "react";
import { Link } from "react-router-dom";

const DashboardKpiCard = ({ title, value, icon: Icon, desc, color = "blue", to }) => {
  const colorMap = {
    blue: "bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800",
    green: "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
    purple: "bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400 border-purple-200 dark:border-purple-800",
    amber: "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800",
  };

  const badgeClass = colorMap[color] || colorMap.blue;

  const cardContent = (
    <div className="bg-[var(--card-bg)] border border-[var(--border-light)] rounded-xl p-5 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
          {title}
        </span>
        <div className={`p-2 rounded-lg border ${badgeClass}`}>
          {Icon && <Icon size={20} />}
        </div>
      </div>

      <div className="space-y-1">
        <h3 className="text-2xl font-bold text-[var(--text-primary)]">
          {value}
        </h3>
        {desc && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {desc}
          </p>
        )}
      </div>
    </div>
  );

  if (to) {
    return <Link to={to} className="block transition-transform hover:-translate-y-0.5">{cardContent}</Link>;
  }

  return cardContent;
};

export default DashboardKpiCard;
