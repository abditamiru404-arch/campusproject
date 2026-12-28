import React from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import ThemeButton from "../ui/Buttons/ThemeButton";
import { useTheme } from "../context/ThemeContext";

function KnowMore() {
  const { theme } = useTheme();

  return (
    <div className="min-h-screen w-full bg-[var(--aboutUs-bg)] dark:bg-[var(--aboutUs-bg)] p-6 md:p-10 transition-colors duration-200 font-sans">
      <div className="max-w-7xl mx-auto mb-10 flex justify-between items-center">
        <Link to="/AboutUs">
          <button className="flex items-center gap-2 px-5 py-2.5 bg-[var(--btn-aboutUs)] dark:bg-[var(--btn-aboutUs)] border border-gray-200 dark:border-[#333] rounded-lg hover:bg-gray-50 dark:hover:bg-[#222] transition-all shadow-sm">
            <ArrowLeft
              className={`w-4 h-4 stroke-[2.5] ${
                theme === "light" ? "text-gray-700" : "text-gray-200"
              }`}
            />
            <span className="text-[15px] font-medium text-gray-700 dark:text-gray-200">
              Back
            </span>
          </button>
        </Link>

        <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-full p-1 shadow-sm">
          <ThemeButton />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4">
        <h1 className="text-3xl font-semibold text-gray-900 dark:text-white text-center mb-4">
          Our Team
        </h1>

        <p className="text-[16px] leading-relaxed text-gray-600 dark:text-gray-400 text-center mb-12 max-w-3xl mx-auto">
          Meet the talented individuals who brought this Haramaya University SIS to
          life. Each team member contributed their unique skills and expertise
          to create a comprehensive solution.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Mammazeyin Tadesse */}
          <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Mammazeyin Tadesse
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Developer (0696/15)
              </p>
            </div>

            <div className="h-px bg-gray-100 dark:bg-[#222] w-full mb-4"></div>

            <div className="mb-4">
              <h3 className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-1.5">
                Contribution:
              </h3>
              <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                This member contributed to the                 development of the Haramaya University SIS,
                helping build core features and functionality.
              </p>
            </div>

            <div className="h-px bg-gray-100 dark:bg-[#222] w-full mb-4"></div>

            <div>
              <h3 className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-1.5">
                Expertise:
              </h3>
              <p className="text-sm text-gray-700 dark:text-gray-300 font-medium">
                Web Development, SIS
              </p>
            </div>
          </div>

          {/* Card 2: Abdi Tamiru */}
          <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Abdi Tamiru
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Developer (0012/15)
              </p>
            </div>

            <div className="h-px bg-gray-100 dark:bg-[#222] w-full mb-4"></div>

            <div className="mb-4">
              <h3 className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-1.5">
                Contribution:
              </h3>
              <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                This member contributed to the                 development of the Haramaya University SIS,
                helping build core features and functionality.
              </p>
            </div>

            <div className="h-px bg-gray-100 dark:bg-[#222] w-full mb-4"></div>

            <div>
              <h3 className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-1.5">
                Expertise:
              </h3>
              <p className="text-sm text-gray-700 dark:text-gray-300 font-medium">
                Web Development, SIS
              </p>
            </div>
          </div>

          {/* Card 3: Abel Asfawu */}
          <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Abel Asfawu
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Developer (0060/15)
              </p>
            </div>

            <div className="h-px bg-gray-100 dark:bg-[#222] w-full mb-4"></div>

            <div className="mb-4">
              <h3 className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-1.5">
                Contribution:
              </h3>
              <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                This member contributed to the                 development of the Haramaya University SIS,
                helping build core features and functionality.
              </p>
            </div>

            <div className="h-px bg-gray-100 dark:bg-[#222] w-full mb-4"></div>

            <div>
              <h3 className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-1.5">
                Expertise:
              </h3>
              <p className="text-sm text-gray-700 dark:text-gray-300 font-medium">
                Web Development, SIS
              </p>
            </div>
          </div>

          {/* Card 4: Leta shambe */}
          <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Leta shambe
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Developer (0667/15)
              </p>
            </div>

            <div className="h-px bg-gray-100 dark:bg-[#222] w-full mb-4"></div>

            <div className="mb-4">
              <h3 className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-1.5">
                Contribution:
              </h3>
              <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                This member contributed to the                 development of the Haramaya University SIS,
                helping build core features and functionality.
              </p>
            </div>

            <div className="h-px bg-gray-100 dark:bg-[#222] w-full mb-4"></div>

            <div>
              <h3 className="text-xs font-medium text-gray-400 dark:text-gray-500 mb-1.5">
                Expertise:
              </h3>
              <p className="text-sm text-gray-700 dark:text-gray-300 font-medium">
                Web Development, SIS
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default KnowMore;
