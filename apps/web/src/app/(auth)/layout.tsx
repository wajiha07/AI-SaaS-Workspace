import Link from 'next/link';
import { APP_NAME } from '@ai-workspace/shared';
import { BrandMark } from '@/components/layout/brand-mark';
import { ThemeToggle } from '@/components/layout/theme-toggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background px-4 pb-16">
      <header className="flex items-center justify-between py-4">
        <Link href="/" className="flex items-center gap-2.5 text-sm font-semibold">
          <BrandMark />
          {APP_NAME}
        </Link>
        <ThemeToggle />
      </header>
      <div className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
