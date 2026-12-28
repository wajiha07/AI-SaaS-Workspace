import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { Button } from '@ai-workspace/ui';
import { APP_NAME } from '@ai-workspace/shared';
import { ThemeToggle } from '@/components/layout/theme-toggle';

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <span className="flex size-8 items-center justify-center rounded-lg bg-foreground text-background">
            <Sparkles className="size-4" />
          </span>
          {APP_NAME}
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
          <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground">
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
