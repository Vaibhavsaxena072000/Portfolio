import type { Metadata, Viewport } from "next";
import { Press_Start_2P, Silkscreen, VT323 } from "next/font/google";
import "./globals.css";

const sans = VT323({ subsets: ["latin"], weight: "400", variable: "--font-sans", display: "swap" });
const display = Press_Start_2P({ subsets: ["latin"], weight: "400", variable: "--font-display", display: "swap" });
const mono = Silkscreen({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Vaibhav Saxena, AI Engineer",
  description:
    "Vaibhav Saxena, AI Engineer. I build real-time voice AI, RAG pipelines on Milvus and computer-vision models. Projects, experience and contact.",
  openGraph: {
    title: "Vaibhav Saxena, AI Engineer",
    description: "Real-time voice AI, RAG pipelines and computer vision. See my projects and experience.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f0f1e",
};

// Hides animated headings before first paint so they can assemble from dots.
// If the animation code never starts (blocked script, very slow device), show them after 4s.
const preload = `document.documentElement.classList.add('js');setTimeout(function(){if(!window.__emb)document.documentElement.classList.remove('js')},4000);`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preload }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
