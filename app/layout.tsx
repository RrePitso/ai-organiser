export const metadata = { title: "AI Organiser" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", margin: 16 }}>{children}</body>
    </html>
  );
}
