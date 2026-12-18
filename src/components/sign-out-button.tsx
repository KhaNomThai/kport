import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function signOut() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export function SignOutButton() {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className="border-border hover:bg-card rounded-md border px-3 py-1.5 text-sm"
      >
        Sign out
      </button>
    </form>
  );
}
