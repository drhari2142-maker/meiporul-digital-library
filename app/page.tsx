
import Link from "next/link";

const integratedTopics = [
  { name: "Cardiology", slug: "cardiology" },
  { name: "Nephrology", slug: "nephrology" },
  { name: "Neurology", slug: "neurology" },
  { name: "Pulmonology", slug: "pulmonology" },
  { name: "Endocrinology", slug: "endocrinology" },
  { name: "Rheumatology", slug: "rheumatology" },
  { name: "GI & Hepatology", slug: "gi-hepatology" },
  { name: "Hematology", slug: "hematology" },
  { name: "General Pathology", slug: "general-pathology" },
  { name: "General Pharmacology", slug: "general-pharmacology" },
  { name: "General Physiology", slug: "general-physiology" },
];

const clinicalSubjects = [
  { name: "Medicine", slug: "medicine" },
  { name: "Surgery", slug: "surgery" },
  {
    name: "Obstetrics & Gynaecology",
    slug: "obstetrics-gynaecology",
  },
  { name: "Pediatrics", slug: "pediatrics" },
  { name: "Orthopedics", slug: "orthopedics" },
];

type Topic = {
  name: string;
  slug: string;
};

function SectionCard({
  title,
  items,
  category,
}: {
  title: string;
  items: Topic[];
  category: string;
}) {
  return (
    <section className="rounded-2xl border border-[#366366] bg-[#1F5356] p-6 shadow-lg">
      <h2 className="mb-6 text-2xl font-semibold text-[#75D7C8]">
        {title}
      </h2>

      <div className="space-y-3">
        {items.map((item) => (
          <Link
            key={item.slug}
            href={`/library/${category}/${item.slug}`}
            className="flex w-full items-center justify-between rounded-xl border border-[#366366] bg-[#073F43] px-4 py-4 text-white transition-colors hover:border-[#75D7C8] hover:bg-[#087F83]"
          >
            <span className="font-medium">{item.name}</span>
            <span className="text-[#75D7C8]">→</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function LibraryPage() {
  return (
    <main className="min-h-screen bg-[#073F43] px-6 py-12 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-12 flex items-center justify-between">
          <Link
            href="/"
            className="text-2xl font-bold tracking-tight text-[#75D7C8]"
          >
            MEIPORUL.
            <span className="mt-1 block text-[10px] tracking-[0.25em] text-white">
              DIGITAL LIBRARY
            </span>
          </Link>

          <Link
            href="/login"
            className="rounded-full bg-[#087F83] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#075F62]"
          >
            Student Login →
          </Link>
        </header>

        <div className="mb-10">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-[#75D7C8]">
            MEIPORUL DIGITAL LIBRARY
          </p>

          <h1 className="text-4xl font-bold tracking-tight">
            Library
          </h1>

          <p className="mt-3 text-sm text-[#B9D5D3]">
            Browse study materials by category.
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          <SectionCard
            title="Integrated Medicine"
            items={integratedTopics}
            category="integrated-medicine"
          />

          <SectionCard
            title="Clinical Discussion"
            items={clinicalSubjects}
            category="clinical-discussion"
          />
        </div>
      </div>
    </main>
  );
}
