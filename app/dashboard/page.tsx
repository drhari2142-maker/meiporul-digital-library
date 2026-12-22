
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LogoutButton from "./logout-button";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "full_name, student_code, email, phone, college_name, mbbs_batch, role"
    )
    .eq("id", user.id)
    .single();

  if (profileError) {
    console.error("PROFILE FETCH ERROR:", profileError);
  }

  const name =
    profile?.full_name ||
    user.user_metadata?.full_name ||
    "Student";

  const studentCode = profile?.student_code || "Not available";
  const isAdmin = profile?.role === "admin";

  const profileDetails = [
    ["Full Name", name],
    ["Meiporul ID", studentCode],
    ["Email", profile?.email || user.email || "Not available"],
    ["Mobile", profile?.phone || "Not available"],
    ["Medical College", profile?.college_name || "Not available"],
    ["MBBS Batch", profile?.mbbs_batch || "Not available"],
  ];

  return (
    <main className="min-h-screen bg-[#F4F8F7]">
      <header className="border-b border-[#DCE9E7] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <Link href="/library">
            <div className="text-2xl font-black text-[#087F83]">
              MEIPORUL<span className="text-[#75D7C8]">.</span>
            </div>
            <div className="text-[9px] font-semibold tracking-[0.28em] text-[#718184]">
              DIGITAL LIBRARY
            </div>
          </Link>

          <LogoutButton />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-10">
        <section className="rounded-3xl bg-[#073F43] p-8 text-white sm:p-10">
          <p className="text-sm font-semibold tracking-widest text-[#75D7C8]">
            STUDENT DASHBOARD
          </p>

          <h1 className="mt-4 text-3xl font-extrabold sm:text-4xl">
            Welcome, {name}!
          </h1>

          <p className="mt-3 text-sm leading-6 text-[#D1E8E4]">
            Your learning resources, notes and discussions — all in one place.
          </p>

          <div className="mt-6 inline-block rounded-lg bg-white/10 px-4 py-2 text-sm">
            Meiporul ID: {studentCode}
          </div>
        </section>

        {isAdmin && (
          <section className="mt-8">
            <Link
              href="/admin"
              className="flex flex-col gap-4 rounded-2xl border border-[#75D7C8] bg-white p-7 transition hover:-translate-y-1 hover:shadow-md sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-xs font-bold tracking-widest text-[#087F83]">
                  ADMINISTRATION
                </p>

                <h2 className="mt-2 text-xl font-extrabold text-[#173B3D]">
                  Admin Dashboard
                </h2>

                <p className="mt-2 text-sm text-[#718184]">
                  Upload PDF resources, manage content and publish materials
                  for students.
                </p>
              </div>

              <span className="text-sm font-bold text-[#087F83]">
                Open Admin Dashboard →
              </span>
            </Link>
          </section>
        )}

        <section className="mt-10">
          <h2 className="text-xl font-bold text-[#173B3D]">
            Your Learning Space
          </h2>

          <p className="mt-1 text-sm text-[#718184]">
            Access your study materials and purchased resources.
          </p>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <Link
              href="/library"
              className="rounded-2xl border border-[#DCE9E7] bg-white p-7 transition hover:-translate-y-1 hover:shadow-md"
            >
              <div className="text-3xl">📚</div>

              <h3 className="mt-4 text-lg font-bold text-[#173B3D]">
                Browse Resources
              </h3>

              <p className="mt-2 text-sm leading-6 text-[#718184]">
                Explore Integrated Medicine and Clinical Discussion PDFs.
              </p>

              <p className="mt-5 text-sm font-bold text-[#087F83]">
                Explore Library →
              </p>
            </Link>

            <Link
              href="/my-library"
              className="rounded-2xl border border-[#DCE9E7] bg-white p-7 transition hover:-translate-y-1 hover:shadow-md"
            >
              <div className="text-3xl">📖</div>

              <h3 className="mt-4 text-lg font-bold text-[#173B3D]">
                My Library
              </h3>

              <p className="mt-2 text-sm leading-6 text-[#718184]">
                Access your purchased and personalized study materials.
              </p>

              <p className="mt-5 text-sm font-bold text-[#087F83]">
                View My Library →
              </p>
            </Link>
          </div>
        </section>

        <section className="mt-10 rounded-2xl border border-[#DCE9E7] bg-white p-7">
          <h2 className="text-xl font-bold text-[#173B3D]">
            Student Profile
          </h2>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {profileDetails.map(([label, value]) => (
              <div key={label}>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#718184]">
                  {label}
                </p>

                <p className="mt-1 break-words text-sm font-semibold text-[#173B3D]">
                  {value}
                </p>
              </div>
            ))}
          </div>
        </section>

        <footer className="py-10 text-center text-xs text-[#718184]">
          © {new Date().getFullYear()} Meiporul Digital Library
        </footer>
      </div>
    </main>
  );
}
