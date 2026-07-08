import type { Metadata } from "next";
import { DeskWalletProvider } from "@/components/WalletProvider";
import { Toaster } from 'sonner';
import "./globals.css";

export const metadata: Metadata = {
  title: "DESK_SETTLEMENT_ENGINE",
  description: "Functional Absolutism",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <DeskWalletProvider>
          {children}
          <Toaster 
            position="bottom-right"
            toastOptions={{
              style: {
                background: 'var(--glass-surface)',
                backdropFilter: 'var(--glass-blur)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontFamily: 'inherit',
              },
            }}
          />
        </DeskWalletProvider>
      </body>
    </html>
  );
}
