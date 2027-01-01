import { useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/axios.js";
import ThemeButton from "../ui/Buttons/ThemeButton.jsx";
import { getUserRole, logout, saveUser } from "../utils/auth.js";
import { getDashboardPath } from "../utils/roles.js";
import { getApiErrorMessage } from "../utils/apiError.js";

const inputClass = "mt-1 w-full rounded-lg border border-gray-200 bg-[#f5f5f4] p-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-700 dark:text-white";
const labelClass = "mt-3 block text-sm font-semibold dark:text-gray-200";
const errorClass = "mt-1 text-xs text-red-500";

function RegisterPage() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    mode: "onSubmit",
    defaultValues: {
      role_name: "",
      admission_year: new Date().getFullYear(),
      year_of_study: "FY",
    },
  });
  const selectedRole = watch("role_name");
  const isFaculty = selectedRole === "Faculty" || selectedRole === "faculty";
  const isStudent = selectedRole === "Student" || selectedRole === "student";

  useEffect(() => {
    const role = getUserRole();
    if (role) navigate(getDashboardPath(role), { replace: true });
  }, [navigate]);

  const onSubmit = async (data) => {
    clearErrors();
    try {
      const res = await api.post("/api/auth/register", {
        ...data,
        username: data.username.trim(),
        full_name: data.full_name.trim(),
      });
      saveUser({
        role: res.data.role,
        name: res.data.name,
        course_id: res.data.course_id,
      });
      navigate(res.data.redirectTo || getDashboardPath(res.data.role), { replace: true });
    } catch (err) {
      logout();
      setError("general", {
        type: "manual",
        message: getApiErrorMessage(err, "Registration failed. Check your details and try again."),
      });
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--login-bg-color)] p-4 dark:bg-gray-900">
      <form onSubmit={handleSubmit(onSubmit)} className="w-full max-w-xl rounded-xl border border-gray-200 bg-white p-6 shadow-lg dark:border-gray-700 dark:bg-gray-800" noValidate>
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => navigate("/LoginPage")} className="rounded-full p-2 hover:bg-gray-100 dark:hover:bg-gray-700" aria-label="Back to login">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <ThemeButton />
        </div>
        <h1 className="mt-3 text-center text-2xl font-bold dark:text-white">Create an account</h1>
        <p className="mt-1 text-center text-sm text-gray-500 dark:text-gray-300">
          Student and faculty profiles are created together with your login.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="register-username" className={labelClass}>Username</label>
            <input
              id="register-username"
              className={inputClass}
              autoComplete="username"
              {...register("username", {
                required: "Please enter your username.",
                minLength: { value: 3, message: "Username must be at least 3 characters." },
              })}
            />
            {errors.username && <p className={errorClass}>{errors.username.message}</p>}
          </div>
          <div>
            <label htmlFor="register-role" className={labelClass}>Role</label>
            <select
              id="register-role"
              className={inputClass}
              {...register("role_name", { required: "Please select a role." })}
            >
              <option value="" disabled>Select your role</option>
              <option value="Student">Student</option>
              <option value="Faculty">Faculty</option>
            </select>
            {errors.role_name && <p className={errorClass}>{errors.role_name.message}</p>}
          </div>

          <div>
            <label htmlFor="register-password" className={labelClass}>Password</label>
            <div className="relative">
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                className={`${inputClass} pr-10`}
                autoComplete="new-password"
                {...register("password", {
                  required: "Please enter a password.",
                  minLength: { value: 6, message: "Password must be at least 6 characters." },
                })}
              />
              <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-3 text-gray-500" aria-label={showPassword ? "Hide password" : "Show password"}>
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && <p className={errorClass}>{errors.password.message}</p>}
          </div>
          <div>
            <label htmlFor="register-full-name" className={labelClass}>Full name</label>
            <input
              id="register-full-name"
              className={inputClass}
              autoComplete="name"
              {...register("full_name", { required: "Please enter your full name." })}
            />
            {errors.full_name && <p className={errorClass}>{errors.full_name.message}</p>}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="register-email" className={labelClass}>Email</label>
            <input
              id="register-email"
              type="email"
              className={inputClass}
              autoComplete="email"
              {...register("email", {
                required: "Please enter your email.",
                pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." },
              })}
            />
            {errors.email && <p className={errorClass}>{errors.email.message}</p>}
          </div>

          {isFaculty && (
            <div>
              <label htmlFor="register-phone" className={labelClass}>Phone</label>
              <input
                id="register-phone"
                type="tel"
                className={inputClass}
                autoComplete="tel"
                {...register("phone", { required: "Phone is required for faculty accounts." })}
              />
              {errors.phone && <p className={errorClass}>{errors.phone.message}</p>}
            </div>
          )}

          {(isFaculty || isStudent) && (
            <div>
              <label htmlFor="register-course" className={labelClass}>Course ID</label>
              <input
                id="register-course"
                className={inputClass}
                placeholder="e.g. ECEG"
                {...register("course_id", { required: "Course ID is required." })}
              />
              {errors.course_id && <p className={errorClass}>{errors.course_id.message}</p>}
            </div>
          )}

          {isStudent && (
            <>
              <div>
                <label htmlFor="register-dob" className={labelClass}>Date of birth</label>
                <input id="register-dob" type="date" className={inputClass} {...register("dob", { required: "Date of birth is required." })} />
                {errors.dob && <p className={errorClass}>{errors.dob.message}</p>}
              </div>
              <div>
                <label htmlFor="register-gender" className={labelClass}>Gender</label>
                <select id="register-gender" className={inputClass} {...register("gender", { required: "Gender is required." })}>
                  <option value="" disabled>Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
                {errors.gender && <p className={errorClass}>{errors.gender.message}</p>}
              </div>
              <div>
                <label htmlFor="register-admission" className={labelClass}>Admission year</label>
                <input id="register-admission" type="number" min="2000" max="2040" className={inputClass} {...register("admission_year", { required: "Admission year is required." })} />
                {errors.admission_year && <p className={errorClass}>{errors.admission_year.message}</p>}
              </div>
              <div>
                <label htmlFor="register-year" className={labelClass}>Year of study</label>
                <select id="register-year" className={inputClass} {...register("year_of_study", { required: "Year of study is required." })}>
                  <option value="FY">First year</option>
                  <option value="SY">Second year</option>
                  <option value="TY">Third year</option>
                  <option value="LY">Last year</option>
                </select>
                {errors.year_of_study && <p className={errorClass}>{errors.year_of_study.message}</p>}
              </div>
            </>
          )}
        </div>

        {errors.general && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">{errors.general.message}</p>}
        <button type="submit" disabled={isSubmitting} className="mt-6 w-full rounded-lg bg-blue-600 p-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          {isSubmitting ? "Creating profile…" : "Register"}
        </button>
        <p className="mt-4 text-center text-sm">
          Already have an account? <Link to="/LoginPage" className="text-blue-600 hover:underline">Login</Link>
        </p>
      </form>
    </div>
  );
}

export default RegisterPage;
