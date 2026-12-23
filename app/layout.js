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
      <body>
        {children}
        <noscript>
          <main style={{ maxWidth: 560, margin: "48px auto", padding: "0 20px", fontFamily: "sans-serif" }}>
            <h1>Openlist</h1>
            <p>A simple to-do list app with private accounts. Sign up, create lists, add items and tick them off. Your lists are stored on the server and follow you to any device.</p>
            <p>Openlist needs JavaScript to sign in. Please enable it in your browser.</p>
          </main>
        </noscript>
      </body>
    </html>
  );
}
