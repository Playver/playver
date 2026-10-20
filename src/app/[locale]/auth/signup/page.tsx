// /auth/signup — thin page wrapper around SignUpForm; same ?callbackUrl=
// pass-through pattern as auth/signin/page.tsx. The heading lives in the
// form so it can hide it on the "check your inbox" step.
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import SignUpForm from "@/components/auth/SignUpForm";

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-zinc-50 flex items-center justify-center py-16 px-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm px-8 py-10">
            <SignUpForm callbackUrl={callbackUrl} />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
