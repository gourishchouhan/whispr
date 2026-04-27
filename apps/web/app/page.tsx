import Link from "next/link";
import { TinCanTelephone } from "../components/tin-can-telephone";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-black px-5 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-7xl flex-col border border-white/12 bg-black">
        <section className="flex flex-col items-center border-b border-white/12 px-6 py-10 text-center sm:px-10 sm:py-14">
          <div className="flex w-full max-w-4xl flex-col items-center">
            <h1 className="text-6xl font-medium tracking-[-0.12em] text-white sm:text-8xl lg:text-[8.5rem]">
              Whispr
            </h1>
          </div>

          <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-0 border border-white/12 bg-white/6 p-1">
            <Link
              href="/register"
              className="min-w-36 bg-white px-6 py-3 text-sm font-medium !text-black transition hover:bg-white/90"
            >
              Sign up
            </Link>
            <span aria-hidden="true" className="h-7 w-px bg-black" />
            <Link
              href="/login"
              className="min-w-36 bg-white px-6 py-3 text-sm font-medium !text-black transition hover:bg-white/90"
            >
              Log in
            </Link>
          </div>
        </section>

        <section className="relative flex-1 overflow-hidden">
          <div className="absolute inset-0">
            <TinCanTelephone />
          </div>
        </section>
      </div>
    </main>
  );
}
