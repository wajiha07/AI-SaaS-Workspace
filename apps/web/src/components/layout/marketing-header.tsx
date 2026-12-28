import Link from 'next/link';
import { Button } from '@ai-workspace/ui';
import { APP_NAME } from '@ai-workspace/shared';
import { BrandMark } from '@/components/layout/brand-mark';
import { ThemeToggle } from '@/components/layout/theme-toggle';

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/95">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <BrandMark />
          <span className="hidden sm:inline">{APP_NAME}</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-muted-foreground sm:flex">
          <Link href="/#product" className="hover:text-foreground">
            Product
          </Link>
          <Link href="/pricing" className="hover:text-foreground">
            Pricing
          </Link>
          <Link href="/about" className="hover:text-foreground">
            About
          </Link>
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/login" className="whitespace-nowrap text-sm text-muted-foreground hover:text-foreground">
            Sign in
          </Link>
          <ThemeToggle />
          <Link href="/register">
            <Button>Get started</Button>
          </Link>
        </div>
      </div>
    </header>
  );
}
