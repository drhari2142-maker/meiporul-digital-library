
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

type Subject = {
  name: string;
  slug: string;
  sort_order: number | null;
  category_id: string;
};

type Category = {
  id: string;
  name: string;
  slug: string;
};

const categoryDetails: Record<string, string> = {
  "integrated-medicine":
    "Connected concepts across medical specialties.",
  "clinical-discussion":
    "Subject-wise clinical learning resources.",
};

async function getLibraryData() {
  const supabase = await createClient();

  const { data: categories, error: categoryError } = await supabase
    .from("categories")
    .select("id, name, slug")
    .eq("is_active", true)
    .order("name");

  if (categoryError) {
    throw new Error(`Could not load categories: ${categoryError.message}`);
  }

  const { data: subjects, error: subjectError } = await supabase
    .from("subjects")
    .select("category_id, name, slug, sort_order")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (subjectError) {
    throw new Error(`Could not load subjects: ${subjectError.message}`);
  }

  return {
    categories: (categories ?? []) as Category[],
    subjects: (subjects ?? []) as Subject[],
  };
}

function SectionCard({
  title,
  subtitle,
  number,
  items,
  category,
}: {
  title: string;
  subtitle: string;
  number: string;
  items: Subject[];
  category: string;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#DCE9E7] bg-white shadow-[0_8px_30px_rgba(15,55,55,0.05)]">
      <div className="border-b border-[#E7EFEE] px-7 py-7">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-[#087F83]">
              {number} / COLLECTION
            </p>

            <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#173B3D]">
              {title}
            </h2>

            <p className="mt-2 text-sm leading-6 text-[#718184]">
              {subtitle}
            </p>
          </div>

          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E8F5F2] text-xl font-bold text-[#087F83]">
            {number}
          </div>
        </div>
      </div>

      <div className="grid gap-2 p-5 sm:grid-cols-2">
        {items.map((item, index) => (
          <Link
            key={item.slug}
            href={`/library/${category}/${item.slug}`}
            className="group flex min-h-[58px] items-center gap-3 rounded-xl border border-transparent px-3 py-3 transition duration-200 hover:border-[#C7E6DF] hover:bg-[#F0F8F6]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F0F5F4] text-xs font-semibold text-[#087F83] transition group-hover:bg-[#087F83] group-hover:text-white">
              {String(index + 1).padStart(2, "0")}
            </span>

            <span className="flex-1 text-sm font-semibold text-[#344B4E]">
              {item.name}
            </span>

            <span className="text-lg text-[#087F83] transition-transform group-hover:translate-x-1">
              →
            </span>
          </Link>
        ))}

        {items.length === 0 && (
          <p className="col-span-full rounded-xl bg-[#F4F8F7] p-5 text-sm text-[#718184]">
            No subjects available in this collection yet.
          </p>
        )}
      </div>
    </section>
  );
}

export default async function LibraryPage() {
  const supabase = await createClient();

  // Check whether the visitor has an active login session.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLoggedIn = !!user;

  const { categories, subjects } = await getLibraryData();

  return (
    <main className="min-h-screen bg-[#F4F8F7] text-[#263C40]">
      <header className="sticky top-0 z-20 border-b border-[#E4ECEA] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 lg:px-10">
          <Link
            href={isLoggedIn ? "/dashboard" : "/"}
            className="group"
          >
            <span className="text-2xl font-black tracking-tight text-[#087F83]">
              MEIPORUL<span className="text-[#75D7C8]">.</span>
            </span>

            <span className="block text-[9px] font-semibold tracking-[0.28em] text-[#718184]">
              DIGITAL LIBRARY
            </span>
          </Link>

          <nav className="hidden items-center gap-9 text-sm font-medium text-[#526568] md:flex">
            <Link href="/library" className="text-[#087F83]">
              Library
            </Link>

            <a href="#collections" className="transition hover:text-[#087F83]">
              Collections
            </a>
          </nav>

          <Link
            href={isLoggedIn ? "/dashboard" : "/login"}
            className="rounded-full bg-[#087F83] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#06696D] hover:shadow-md"
          >
            {isLoggedIn ? "Dashboard" : "Student Login"}
            <span className="ml-1">→</span>
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden bg-[#073F43]">
        <div className="pointer-events-none absolute -right-20 -top-32 h-96 w-96 rounded-full border border-[#75D7C8]/15" />
        <div className="pointer-events-none absolute -right-8 -top-20 h-72 w-72 rounded-full border border-[#75D7C8]/15" />

        <div className="relative mx-auto grid max-w-7xl gap-12 px-6 py-16 md:grid-cols-[1.15fr_0.85fr] md:items-center md:py-24 lg:px-10">
          <div>
            <p className="mb-5 text-xs font-bold tracking-[0.28em] text-[#75D7C8]">
              MEIPORUL BY DR. HARIPRASAD
            </p>

            <h1 className="max-w-2xl text-4xl font-extrabold leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-6xl">
              Medical learning,
              <span className="block text-[#75D7C8]">
                organised better.
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-8 text-[#C3DAD7]">
              Explore integrated medical concepts and clinical discussions
              through carefully organised, topic-wise study resources.
            </p>

            <a
              href="#collections"
              className="mt-9 inline-flex items-center gap-3 rounded-xl bg-[#75D7C8] px-6 py-4 text-sm font-bold text-[#073F43] shadow-lg transition hover:-translate-y-0.5 hover:bg-white"
            >
              Explore the Library <span>→</span>
            </a>
          </div>

          <div className="relative">
            <div className="rounded-3xl border border-white/15 bg-white/[0.07] p-6 shadow-2xl backdrop-blur-sm sm:p-8">
              <p className="text-xs font-bold tracking-[0.2em] text-[#75D7C8]">
                YOUR LEARNING SPACE
              </p>

              <div className="mt-7 space-y-4">
                {categories.map((category, index) => {
                  const count = subjects.filter(
                    (subject) => subject.category_id === category.id
                  ).length;

                  return (
                    <div
                      key={category.id}
                      className="flex items-center gap-4 rounded-2xl bg-white/10 p-5"
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#75D7C8]/15 text-xl text-[#75D7C8]">
                        {String(index + 1).padStart(2, "0")}
                      </div>

                      <div>
                        <p className="font-bold text-white">
                          {category.name}
                        </p>

                        <p className="mt-1 text-xs text-[#C3DAD7]">
                          {count} subject collections
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-7 border-t border-white/15 pt-5">
                <p className="text-sm text-[#C3DAD7]">
                  Learn systematically. Understand deeply.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="collections"
        className="mx-auto max-w-7xl px-6 py-16 lg:px-10 lg:py-20"
      >
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold tracking-[0.22em] text-[#087F83]">
              EXPLORE RESOURCES
            </p>

            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#173B3D] sm:text-4xl">
              Browse the Library
            </h2>

            <p className="mt-3 text-sm leading-6 text-[#718184]">
              Choose a collection to explore its study materials.
            </p>
          </div>

          <p className="text-sm font-semibold text-[#087F83]">
            {subjects.length} subject collections available
          </p>
        </div>

        <div className="grid items-start gap-7 lg:grid-cols-2">
          {categories.map((category, index) => {
            const categorySubjects = subjects
              .filter((subject) => subject.category_id === category.id)
              .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

            return (
              <SectionCard
                key={category.id}
                number={String(index + 1).padStart(2, "0")}
                title={category.name}
                subtitle={
                  categoryDetails[category.slug] ??
                  "Explore study materials in this collection."
                }
                items={categorySubjects}
                category={category.slug}
              />
            );
          })}
        </div>
      </section>

      <footer className="border-t border-[#DCE9E7] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-8 sm:flex-row sm:items-center sm:justify-between lg:px-10">
          <div>
            <p className="font-extrabold tracking-tight text-[#087F83]">
              MEIPORUL.
            </p>

            <p className="mt-1 text-xs text-[#718184]">
              Digital Library
            </p>
          </div>

          <p className="text-xs text-[#718184]">
            © {new Date().getFullYear()} Meiporul. All rights reserved.
          </p>
        </div>
      </footer>
    </main>
  );
}
