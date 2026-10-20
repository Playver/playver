// Shared shell for the small auth pages (verify email, forgot/reset
// password): navbar, centered white card, footer — same look as sign-in.
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

export default function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-zinc-50 flex items-center justify-center py-16 px-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm px-8 py-10">
            <h1 className="text-3xl font-bold text-zinc-900 mb-2" style={{ fontFamily: "var(--font-playfair)" }}>
              {title}
            </h1>
            {subtitle && <p className="text-zinc-500 text-sm mb-8">{subtitle}</p>}
            {children}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
