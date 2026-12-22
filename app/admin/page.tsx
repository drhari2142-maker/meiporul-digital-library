
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";

type Category = {
  id: string;
  name: string;
};

type Subject = {
  id: string;
  category_id: string;
  name: string;
};

type Topic = {
  id: string;
  subject_id: string;
  name: string;
};

type Product = {
  id: string;
  title: string;
  slug: string;
  price_inr: number;
  is_published: boolean;
  original_file_path: string;
  topic_id: string;
};

export default function AdminPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [categoryId, setCategoryId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [priceInr, setPriceInr] = useState("0");
  const [file, setFile] = useState<File | null>(null);

  const supabase = useMemo(() => createClient(), []);

  const filteredSubjects = subjects.filter(
    (subject) => subject.category_id === categoryId
  );

  const filteredTopics = topics.filter(
    (topic) => topic.subject_id === subjectId
  );

  async function loadProducts() {
    const { data, error } = await supabase
      .from("pdf_products")
      .select(
        "id, title, slug, price_inr, is_published, original_file_path, topic_id"
      )
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Unable to load PDFs: " + error.message);
      setIsError(true);
      return;
    }

    setProducts((data || []) as Product[]);
  }

  useEffect(() => {
    async function initialise() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError || profile?.role !== "admin") {
        router.replace("/dashboard");
        return;
      }

      const [categoryResult, subjectResult, topicResult] =
        await Promise.all([
          supabase.from("categories").select("id, name").order("name"),
          supabase
            .from("subjects")
            .select("id, category_id, name")
            .order("name"),
          supabase
            .from("topics")
            .select("id, subject_id, name")
            .order("name"),
        ]);

      if (
        categoryResult.error ||
        subjectResult.error ||
        topicResult.error
      ) {
        setMessage(
          categoryResult.error?.message ||
            subjectResult.error?.message ||
            topicResult.error?.message ||
            "Unable to load categories."
        );
        setIsError(true);
        setLoading(false);
        return;
      }

      setCategories((categoryResult.data || []) as Category[]);
      setSubjects((subjectResult.data || []) as Subject[]);
      setTopics((topicResult.data || []) as Topic[]);

      await loadProducts();
      setLoading(false);
    }

    initialise();
  }, [router, supabase]);

  function makeSlug(value: string) {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function handleTitleChange(value: string) {
    setTitle(value);
    setSlug(makeSlug(value));
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsError(false);

    if (!categoryId || !subjectId || !topicId) {
      setMessage("Please select a category, subject and topic.");
      setIsError(true);
      return;
    }

    if (!title.trim() || !slug.trim()) {
      setMessage("Please enter the PDF title.");
      setIsError(true);
      return;
    }

    const parsedPrice = Number(priceInr);

    if (
      priceInr.trim() === "" ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0
    ) {
      setMessage("Please enter a valid price of ₹0 or above.");
      setIsError(true);
      return;
    }

    if (!file) {
      setMessage("Please select a PDF file.");
      setIsError(true);
      return;
    }

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setMessage("Only PDF files are allowed.");
      setIsError(true);
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setMessage("PDF file size must not exceed 50 MB.");
      setIsError(true);
      return;
    }

    setUploading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profile?.role !== "admin") {
        throw new Error("You are not authorised to upload PDFs.");
      }

      const safeFileName = file.name.replace(
        /[^a-zA-Z0-9._-]/g,
        "-"
      );

      const filePath = `${user.id}/${Date.now()}-${safeFileName}`;

      const { error: storageError } = await supabase.storage
        .from("original-pdfs")
        .upload(filePath, file, {
          contentType: "application/pdf",
          upsert: false,
        });

      if (storageError) {
        throw new Error("PDF upload failed: " + storageError.message);
      }

      const { error: insertError } = await supabase
        .from("pdf_products")
        .insert({
          topic_id: topicId,
          title: title.trim(),
          slug: slug.trim(),
          description: description.trim(),
          price_inr: parsedPrice,
          original_file_path: filePath,
          is_published: false,
          sort_order: 0,
        });

      if (insertError) {
        await supabase.storage
          .from("original-pdfs")
          .remove([filePath]);

        throw new Error(
          "Could not save PDF details: " + insertError.message
        );
      }

      setMessage(
        parsedPrice === 0
          ? "PDF uploaded successfully as FREE. It is currently unpublished."
          : `PDF uploaded successfully at ₹${parsedPrice}. It is currently unpublished.`
      );
      setIsError(false);

      setTitle("");
      setSlug("");
      setDescription("");
      setPriceInr("0");
      setFile(null);

      const fileInput = document.getElementById(
        "pdf-file"
      ) as HTMLInputElement | null;

      if (fileInput) fileInput.value = "";

      await loadProducts();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong."
      );
      setIsError(true);
    } finally {
      setUploading(false);
    }
  }

  async function togglePublish(product: Product) {
    setMessage("");
    setIsError(false);

    const { error } = await supabase
      .from("pdf_products")
      .update({ is_published: !product.is_published })
      .eq("id", product.id);

    if (error) {
      setMessage("Could not update publication status: " + error.message);
      setIsError(true);
      return;
    }

    setMessage(
      product.is_published
        ? "PDF unpublished successfully."
        : "PDF published successfully."
    );

    await loadProducts();
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F4F8F7]">
        <p className="font-semibold text-[#087F83]">
          Loading admin dashboard...
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F4F8F7]">
      <header className="border-b border-[#DCE9E7] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <div>
            <h1 className="text-2xl font-black text-[#087F83]">
              MEIPORUL<span className="text-[#75D7C8]">.</span>
            </h1>
            <p className="text-[9px] font-semibold tracking-[0.28em] text-[#718184]">
              DIGITAL LIBRARY · ADMIN
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => router.push("/dashboard")}
              className="rounded-xl border border-[#DCE9E7] px-4 py-2 text-sm font-semibold text-[#087F83]"
            >
              Student Dashboard
            </button>

            <button
              onClick={handleLogout}
              className="rounded-xl bg-[#087F83] px-4 py-2 text-sm font-semibold text-white"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-10">
        <section className="rounded-3xl bg-[#073F43] p-8 text-white">
          <p className="text-sm font-bold tracking-widest text-[#75D7C8]">
            ADMIN CONTROL PANEL
          </p>
          <h2 className="mt-3 text-3xl font-extrabold">
            PDF Library Management
          </h2>
          <p className="mt-2 text-sm text-[#D1E8E4]">
            Upload, organise and publish learning resources for students.
          </p>
        </section>

        {message && (
          <div
            role="status"
            className={`mt-6 rounded-xl p-4 text-sm ${
              isError
                ? "bg-red-50 text-red-700"
                : "bg-emerald-50 text-emerald-800"
            }`}
          >
            {message}
          </div>
        )}

        <section className="mt-8 rounded-2xl border border-[#DCE9E7] bg-white p-6 sm:p-8">
          <h3 className="text-xl font-bold text-[#173B3D]">
            Upload a new PDF
          </h3>
          <p className="mt-1 text-sm text-[#718184]">
            Uploaded PDFs remain hidden from students until you publish them.
          </p>

          <form onSubmit={handleUpload} className="mt-6 space-y-5">
            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#344B4E]">
                  Category
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setSubjectId("");
                    setTopicId("");
                  }}
                  className="w-full rounded-xl border border-[#DCE9E7] bg-white px-4 py-3 text-sm text-[#173B3D]"
                  required
                >
                  <option value="">Select category</option>
                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-[#344B4E]">
                  Subject
                </label>
                <select
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setTopicId("");
                  }}
                  disabled={!categoryId}
                  className="w-full rounded-xl border border-[#DCE9E7] bg-white px-4 py-3 text-sm text-[#173B3D] disabled:bg-gray-100"
                  required
                >
                  <option value="">Select subject</option>
                  {filteredSubjects.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-[#344B4E]">
                  Topic
                </label>
                <select
                  value={topicId}
                  onChange={(e) => setTopicId(e.target.value)}
                  disabled={!subjectId}
                  className="w-full rounded-xl border border-[#DCE9E7] bg-white px-4 py-3 text-sm text-[#173B3D] disabled:bg-gray-100"
                  required
                >
                  <option value="">Select topic</option>
                  {filteredTopics.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-[#344B4E]">
                PDF title
              </label>
              <input
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g. Cardiac Cycle - Notes"
                className="w-full rounded-xl border border-[#DCE9E7] px-4 py-3 text-sm text-[#173B3D] outline-none focus:border-[#087F83]"
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-[#344B4E]">
                URL slug
              </label>
              <input
                value={slug}
                onChange={(e) => setSlug(makeSlug(e.target.value))}
                placeholder="cardiac-cycle-notes"
                className="w-full rounded-xl border border-[#DCE9E7] px-4 py-3 text-sm text-[#173B3D] outline-none focus:border-[#087F83]"
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-[#344B4E]">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description of this resource"
                rows={3}
                className="w-full rounded-xl border border-[#DCE9E7] px-4 py-3 text-sm text-[#173B3D] outline-none focus:border-[#087F83]"
              />
            </div>

            {/* PDF PRICE */}
            <div className="max-w-sm">
              <label
                htmlFor="pdf-price"
                className="mb-2 block text-sm font-semibold text-[#344B4E]"
              >
                PDF Price (₹)
              </label>

              <input
                id="pdf-price"
                type="number"
                min="0"
                step="1"
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                placeholder="Enter 0 for free"
                className="w-full rounded-xl border border-[#DCE9E7] px-4 py-3 text-sm text-[#173B3D] outline-none focus:border-[#087F83]"
                required
              />

              <p className="mt-2 text-xs text-[#718184]">
                Enter 0 to offer this PDF free. Enter any positive amount
                to mark it as a paid resource.
              </p>

              <div className="mt-3 rounded-xl bg-[#EAF6F3] px-4 py-3 text-sm">
                {priceInr !== "" &&
                Number.isFinite(Number(priceInr)) &&
                Number(priceInr) >= 0 ? (
                  Number(priceInr) === 0 ? (
                    <span className="font-bold text-[#087F83]">
                      Student display: FREE
                    </span>
                  ) : (
                    <span className="font-bold text-[#087F83]">
                      Student display: ₹{Number(priceInr).toLocaleString("en-IN")} · Purchase
                    </span>
                  )
                ) : (
                  <span className="text-red-600">
                    Please enter a valid price.
                  </span>
                )}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-[#344B4E]">
                Select PDF file
              </label>
              <input
                id="pdf-file"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full rounded-xl border border-[#DCE9E7] bg-white px-4 py-3 text-sm text-[#173B3D]"
                required
              />
              <p className="mt-2 text-xs text-[#718184]">
                PDF only. Maximum file size: 50 MB.
              </p>
            </div>

            <button
              type="submit"
              disabled={uploading}
              className="rounded-xl bg-[#087F83] px-7 py-3.5 font-bold text-white transition hover:bg-[#073F43] disabled:opacity-60"
            >
              {uploading ? "Uploading..." : "Upload PDF"}
            </button>
          </form>
        </section>

        <section className="mt-10">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold text-[#173B3D]">
                Uploaded PDFs
              </h3>
              <p className="mt-1 text-sm text-[#718184]">
                Publish a PDF to make it visible in the student library.
              </p>
            </div>

            <span className="rounded-full bg-[#E4F4F1] px-4 py-2 text-sm font-bold text-[#087F83]">
              {products.length} PDFs
            </span>
          </div>

          <div className="space-y-4">
            {products.length === 0 ? (
              <div className="rounded-2xl border border-[#DCE9E7] bg-white p-8 text-center text-sm text-[#718184]">
                No PDFs uploaded yet.
              </div>
            ) : (
              products.map((product) => (
                <div
                  key={product.id}
                  className="flex flex-col gap-4 rounded-2xl border border-[#DCE9E7] bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <h4 className="break-words font-bold text-[#173B3D]">
                      {product.title}
                    </h4>

                    <p className="mt-1 break-all text-xs text-[#718184]">
                      {product.original_file_path}
                    </p>

                    <p className="mt-2 text-xs text-[#718184]">
                      {product.slug}
                    </p>

                    <p className="mt-2 text-sm font-bold text-[#087F83]">
                      {Number(product.price_inr) === 0
                        ? "FREE"
                        : `₹${Number(product.price_inr).toLocaleString("en-IN")}`}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                        product.is_published
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {product.is_published ? "Published" : "Unpublished"}
                    </span>

                    <button
                      onClick={() => togglePublish(product)}
                      className={`rounded-xl px-4 py-2.5 text-sm font-bold text-white ${
                        product.is_published
                          ? "bg-gray-600 hover:bg-gray-700"
                          : "bg-[#087F83] hover:bg-[#073F43]"
                      }`}
                    >
                      {product.is_published ? "Unpublish" : "Publish"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
