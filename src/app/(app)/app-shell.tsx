"use client";

import { Sidebar } from "@/components/sidebar";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background lg:flex lg:items-stretch">
      <Sidebar />
      <main id="conteudo" className="min-w-0 flex-1 overflow-x-auto">
        <div className="mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 lg:py-6 lg:pr-8 lg:pl-7">
          {children}
        </div>
      </main>
    </div>
  );
}
