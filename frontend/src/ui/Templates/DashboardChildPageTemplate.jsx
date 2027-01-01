import PageHeader from "../common/PageHeader";

/** Shared shell for dashboard forms, reports, and detail views. */
const DashboardChildPageTemplate = ({
  title,
  desc,
  children,
  width = "max-w-4xl",
  actions = null,
  showBackButton = true,
}) => {
  return (
    <div className="min-h-full bg-[var(--bg-secondary)]">
      <div className="ui-page">
        <div className={`${width} mx-auto`}>
          <PageHeader
            title={title}
            description={desc}
            actions={actions}
            showBackButton={showBackButton}
          />
          {children}
        </div>
      </div>
    </div>
  );
};

export default DashboardChildPageTemplate;
