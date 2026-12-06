import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Numerical Integration Calculator & Visualizer",
  description:
    "Interactive definite integral calculator, visualizer, and convergence analyzer for Trapezoidal, Simpson's 1/3, and Simpson's 3/8 rules (CSE 4746).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
