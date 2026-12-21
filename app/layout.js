import "./globals.css";

export const metadata = {
  title: "Openlist — your lists, kept calm",
  description: "A simple to-do list app with private accounts. Your lists follow you to any device.",
  icons: { icon: "/icons/logo.svg", shortcut: "/icons/logo.svg", apple: "/icons/logo.svg" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
