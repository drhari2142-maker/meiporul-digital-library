
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import PdfAccessButton from "../../../../components/pdf-access-button";
type Topic = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number | null;
};

type PdfProduct = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  price_inr: number;
  sort_order: number | null;
};

export default async function TopicPage({
  params,
  searchParams,
}: {
  params: Promise<{ category: string; topic: string }>;
  searchParams: Promise<{ subtopic?: string }>;
}) {
  const supabase = await createClient();
  const { category, topic: subjectSlug } = await params;
  const { subtopic: selectedSlug } = await searchParams;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: categoryData, error: categoryError } = await supabase
    .from("categories")
    .select("id, name, slug")
    .eq("slug", category)
    .eq("is_active", true)
    .maybeSingle();

  if (categoryError) throw new Error(categoryError.message);
  if (!categoryData) return <ErrorPage message="Collection not found." />;

  const { data: subject, error: subjectError } = await supabase
    .from("subjects")
    .select("id, name, slug")
    .eq("category_id", categoryData.id)
    .eq("slug", subjectSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (subjectError) throw new Error(subjectError.message);
  if (!subject) return <ErrorPage message="Subject not found." />;

  const { data: topics, error: topicsError } = await supabase
    .from("topics")
    .select("id, name, slug, description, sort_order")
    .eq("subject_id", subject.id)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (topicsError) throw new Error(topicsError.message);

  const topicList = (topics ?? []) as Topic[];
  const directTopic = topicList.find((item) => item.slug === "direct");
  const isDirectSubject = topicList.length === 1 && Boolean(directTopic);

  const selectedTopic = selectedSlug
    ? topicList.find((item) => item.slug === selectedSlug)
    : isDirectSubject
      ? directTopic
      : null;

  if (selectedSlug && !selectedTopic) {
    return <ErrorPage message="This topic could not be found." />;
  }

  let products: PdfProduct[] = [];

  if (selectedTopic) {
    const { data, error } = await supabase
      .from("pdf_products")
      .select("id, title, slug, description, price_inr, sort_order")
      .eq("topic_id", selectedTopic.id)
      .eq("is_published", true)
      .order("sort_order", { ascending: true });

    if (error) throw new Error(error.message);
    products = (data ?? []) as PdfProduct[];
  }

  const showSubtopics = !selectedTopic;
  const subjectUrl = `/library/${category}/${subjectSlug}`;
  const backUrl =
    showSubtopics || isDirectSubject ? "/library" : subjectUrl;

  return (
    <main className="min-h-screen bg-[#F4F8F7] text-[#263C40]">
      <header className="sticky top-0 z-20 border-b border-[#E4ECEA] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 lg:px-10">
          <Link href="/library" className="block">
            <span className="text-2xl font-black tracking-tight text-[#087F83]">
              MEIPORUL<span className="text-[#75D7C8]">.</span>
            </span>
            <span className="block text-[9px] font-semibold tracking-[0.28em] text-[#718184]">
              DIGITAL LIBRARY
            </span>
          </Link>

          <Link
            href={user ? "/dashboard" : "/login"}
            className="rounded-full bg-[#087F83] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#06696D]"
          >
            {user ? "Student Dashboard →" : "Student Login →"}
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden bg-[#073F43]">
        <div className="pointer-events-none absolute -right-20 -top-32 h-80 w-80 rounded-full border border-[#75D7C8]/15" />

        <div className="relative mx-auto max-w-7xl px-6 py-12 lg:px-10 lg:py-16">
          <nav className="mb-8 text-sm text-[#B9D5D3]">
            <Link href="/library" className="hover:text-[#75D7C8]">
              Library
            </Link>
            <span className="mx-2">/</span>
            <span>{categoryData.name}</span>
            <span className="mx-2">/</span>
            <span className="text-[#75D7C8]">{subject.name}</span>
          </nav>

          <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#75D7C8]">
            {categoryData.name}
          </p>

          <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            {subject.name}
          </h1>

          <p className="mt-4 max-w-2xl text-base leading-7 text-[#C3DAD7]">
            {selectedTopic
              ? `Study materials in ${selectedTopic.name}.`
              : "Explore the different areas of this subject."}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-12 lg:px-10 lg:py-16">
        <div className="mb-8">
          <Link
            href={backUrl}
            className="inline-flex items-center gap-2 rounded-xl border border-[#DCE9E7] bg-white px-5 py-3 text-sm font-semibold text-[#087F83] shadow-sm transition hover:border-[#087F83] hover:bg-[#E9F5F2]"
          >
            ←{" "}
            {showSubtopics || isDirectSubject
              ? "Back to Library"
              : `Back to ${subject.name}`}
          </Link>
        </div>

        {showSubtopics ? (
          <>
            <div className="mb-8">
              <p className="text-xs font-bold tracking-[0.2em] text-[#087F83]">
                EXPLORE SUBJECT
              </p>
              <h2 className="mt-2 text-2xl font-extrabold text-[#173B3D] sm:text-3xl">
                Choose a topic
              </h2>
              <p className="mt-2 text-sm text-[#718184]">
                Select an area to view its PDF resources.
              </p>
            </div>

            {topicList.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {topicList.map((item, index) => (
                  <Link
                    key={item.id}
                    href={`${subjectUrl}?subtopic=${encodeURIComponent(item.slug)}`}
                    className="group rounded-2xl border border-[#DFEAE8] bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-[#A8D8D0] hover:shadow-lg"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E9F5F2] text-sm font-bold text-[#087F83] transition group-hover:bg-[#087F83] group-hover:text-white">
                      {String(index + 1).padStart(2, "0")}
                    </div>
                    <h3 className="mt-5 text-lg font-bold text-[#173B3D]">
                      {item.name}
                    </h3>
                    <p className="mt-2 text-sm text-[#718184]">
                      {item.description || "View available study materials."}
                    </p>
                    <div className="mt-5 flex items-center justify-between text-sm font-bold text-[#087F83]">
                      <span>Explore resources</span>
                      <span className="text-lg transition-transform group-hover:translate-x-1">
                        →
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState message="Topics have not been added yet." />
            )}
          </>
        ) : (
          <>
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-bold tracking-[0.2em] text-[#087F83]">
                  STUDY MATERIALS
                </p>
                <h2 className="mt-2 text-2xl font-extrabold text-[#173B3D] sm:text-3xl">
                  PDF Resources
                </h2>
                <p className="mt-2 text-sm text-[#718184]">
                  Available study materials for {subject.name}
                  {!isDirectSubject && ` – ${selectedTopic?.name}`}.
                </p>
              </div>
              <span className="text-sm font-medium text-[#718184]">
                {selectedTopic?.name}
              </span>
            </div>

            {products.length > 0 ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product) => (
                  <article
                    key={product.id}
                    className="rounded-2xl border border-[#DFEAE8] bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E9F5F2] text-sm font-bold text-[#087F83]">
                      PDF
                    </div>

                    <h3 className="mt-5 text-lg font-bold text-[#173B3D]">
                      {product.title}
                    </h3>

                    <p className="mt-2 min-h-10 text-sm leading-6 text-[#718184]">
                      {product.description || "Meiporul study material."}
                    </p>

                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#E7EFEE] pt-4">
                      <span className="text-xl font-extrabold text-[#087F83]">
                        {product.price_inr === 0
                          ? "FREE"
                          : `₹${product.price_inr}`}
                      </span>

                      <PdfAccessButton
                        productId={product.id}
                        isLoggedIn={Boolean(user)}
                        price={product.price_inr}
                      />
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState message="Study materials for this topic will appear here once published." />
            )}
          </>
        )}
      </section>

      <footer className="mt-8 border-t border-[#DCE9E7] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-7 sm:flex-row sm:items-center sm:justify-between lg:px-10">
          <div>
            <p className="font-extrabold text-[#087F83]">MEIPORUL.</p>
            <p className="mt-1 text-xs text-[#718184]">Digital Library</p>
          </div>
          <p className="text-xs text-[#718184]">
            © {new Date().getFullYear()} Meiporul. All rights reserved.
          </p>
        </div>
      </footer>
    </main>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-3xl border border-[#DFEAE8] bg-white px-6 py-16 text-center shadow-sm">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E9F5F2] text-2xl text-[#087F83]">
        PDF
      </div>
      <h3 className="mt-6 text-xl font-bold text-[#173B3D]">
        Resources coming soon
      </h3>
      <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[#718184]">
        {message}
      </p>
    </div>
  );
}

function ErrorPage({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F4F8F7] px-6">
      <div className="rounded-2xl border border-[#DFEAE8] bg-white p-10 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-[#173B3D]">
          Unable to load this page
        </h1>
        <p className="mt-3 text-sm text-[#718184]">{message}</p>
        <Link
          href="/library"
          className="mt-6 inline-block font-bold text-[#087F83]"
        >
          ← Back to Library
        </Link>
      </div>
    </main>
  );
}
