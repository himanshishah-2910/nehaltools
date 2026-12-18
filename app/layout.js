import './globals.css';
import { ToastProvider } from '@/components/ui';

export const metadata = { title: 'Nehal Tools – Business Dashboard', description: 'Nehal Tools internal systems' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
