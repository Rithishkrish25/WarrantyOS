import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WarrantyOS — QR-based warranty & after-sales platform",
  description: "One QR code is the complete life of a product: activation, claims, technician tracking, AMC and analytics for appliance brands in India.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
