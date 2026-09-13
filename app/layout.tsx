import "./globals.css";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {/* Pi requires its SDK to be loaded as a browser script before client code. */}
        <script src="https://sdk.minepi.com/pi-sdk.js" />
        {children}
      </body>
    </html>
  );
}
