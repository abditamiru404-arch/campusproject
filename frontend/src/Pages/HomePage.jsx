import { Link } from "react-router-dom";
import {
  BookOpen,
  CalendarCheck,
  ClipboardList,
  ShieldCheck,
} from "lucide-react";
import ThemeButton from "../ui/Buttons/ThemeButton";
import { BRANDING } from "../config/branding";

/**
 * Public landing page.
 *
 * Previously used `w-screen` (100vw), which produces horizontal overflow
 * whenever a vertical scrollbar is present, plus a chain of scale/opacity
 * entrance animations. This version keeps a single, calm layout with:
 *   • a real institutional header and role-based entry points
 *   • no viewport-unit sizing, so 320px–1440px all lay out correctly
 *   • decorative motion removed (respects prefers-reduced-motion by default)
 *   • the academic-integrity note replaces the personal credits block as the
 *     primary content; project attribution stays available but secondary.
 */
const HomePage = () => {
  const capabilities = [
    {
      icon: ClipboardList,
      title: "Academic records",
      description:
        "Enrollment, sections, attendance and results maintained in one auditable system.",
    },
    {
      icon: CalendarCheck,
      title: "Teaching workflow",
      description:
        "Attendance, assessment marks and session planning for every assigned section.",
    },
    {
      icon: BookOpen,
      title: "Student self-service",
      description:
        "Timetable, attendance, results, transcripts and learning materials.",
    },
    {
      icon: ShieldCheck,
      title: "Role-based access",
      description:
        "Administrators, registrars, department heads, faculty and students each see only their scope.",
    },
  ];

  return (
    <div className="flex min-h-screen w-full flex-col bg-[var(--bg-secondary)]">
      <header className="border-b border-[var(--border-color)] bg-[var(--surface-raised)]">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--brand-600)] text-xs font-bold text-white"
            >
              {BRANDING.abbreviation}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {BRANDING.institution}
              </p>
              <p className="truncate text-xs text-[var(--text-muted)]">{BRANDING.system}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeButton />
            <Link to="/LoginPage" className="ui-btn ui-btn-primary ui-btn-sm">
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <div className="max-w-3xl">
          <p className="ui-badge ui-badge-info mb-4">Official academic information system</p>
          <h1 className="text-2xl font-bold leading-tight text-[var(--text-primary)] sm:text-4xl">
            {BRANDING.institution} {BRANDING.system}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            {BRANDING.motto}. One portal for enrollment, attendance, assessment and
            results — with every action scoped to the role and academic term of the
            signed-in user.
          </p>

          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/LoginPage" className="ui-btn ui-btn-primary">
              Sign in to your portal
            </Link>
            <Link to="/KnowMore" className="ui-btn ui-btn-secondary">
              Learn more
            </Link>
          </div>
        </div>

        <section aria-label="System capabilities" className="mt-10">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {capabilities.map((capability) => {
              const Icon = capability.icon;
              return (
                <div key={capability.title} className="ui-card ui-card-pad">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--brand-600)]"
                    >
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                        {capability.title}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                        {capability.description}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="mt-8 rounded-lg border border-[var(--border-color)] bg-[var(--surface-raised)] p-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
            About this system
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
            Developed as an academic project at {BRANDING.institution} by Mammazeyin Tadesse
            (0696/15), Abdi Tamiru (0012/15), Abel Asfawu (0060/15) and Leta Shambe (0667/15).
            Access is restricted to authorized institutional users; all academic records are
            retained under the university&apos;s academic-integrity rules.
          </p>
        </aside>
      </main>

      <footer className="border-t border-[var(--border-color)] bg-[var(--surface-raised)]">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © {new Date().getFullYear()} {BRANDING.institution} · {BRANDING.system}
          </p>
          <p>
            Support:{" "}
            <a className="ui-link" href={`mailto:${BRANDING.supportEmail}`}>
              {BRANDING.supportEmail}
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
