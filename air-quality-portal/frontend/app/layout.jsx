import './globals.css';

export const metadata = {
  title: 'Air Quality Portal — Annual Recording & Reporting',
  description:
    'Submit air quality readings (PM2.5 / PM10), pay the submission fee or premium report via Paystack, and receive instant email confirmation.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
