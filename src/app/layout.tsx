import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AuthGate } from "@/components/auth-gate";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/toast";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Painel de Marketing Interno | Nexa Lab",
  description:
    "Organização de conteúdos, ideias e programação dos Instagrams Franquias e App MG CNH",
};

export const viewport: Viewport = {
  themeColor: "#090b0a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${jakarta.variable} h-full dark`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("nexa-theme");var d=t!=="light";if(d){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}else{document.documentElement.classList.remove("dark");document.documentElement.style.colorScheme="light";}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full bg-background font-sans text-foreground antialiased">
        <Providers>
          <AuthGate>{children}</AuthGate>
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
