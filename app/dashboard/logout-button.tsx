
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);

    const supabase = createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      setLoading(false);
      alert("Unable to log out. Please try again.");
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      onClick={handleLogout}
      disabled={loading}
      className="rounded-xl border border-[#DCE9E7] px-5 py-2.5 text-sm font-bold text-[#087F83] transition hover:bg-[#F4F8F7] disabled:opacity-50"
    >
      {loading ? "Logging out..." : "Logout"}
    </button>
  );
}