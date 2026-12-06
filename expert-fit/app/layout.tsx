import type { Metadata } from 'next';
import WorkspaceTabsShell from '@/components/WorkspaceTabsShell';
import './globals.css';

export const metadata: Metadata = {
  title: 'Expert Fit',
  description: 'Phác đồ tập luyện và dinh dưỡng cá nhân hóa',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="dark">
      <body className="bg-zinc-950 text-zinc-100 antialiased">
        <WorkspaceTabsShell>{children}</WorkspaceTabsShell>
      </body>
    </html>
  );
}
