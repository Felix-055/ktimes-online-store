import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Order Details | KTIMES Collections",
  description: "Review order status, fulfillment, payment, and customer details.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
