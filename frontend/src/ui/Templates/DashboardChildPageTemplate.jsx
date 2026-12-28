import PageHeader from "../common/PageHeader";

/**
 * Standard page shell for dashboard child pages (forms, reports, detail views).
 *
 * Same API (`title`, `desc`, `children`, `width`) so no page had to change, but:
 *   · padding/vertical rhythm now comes from the design tokens
 *   · `width="max-w-full"` pages no longer overflow on mobile
 *   · the back button is optional (`showBackButton={false}`) for dashboard roots
 */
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
