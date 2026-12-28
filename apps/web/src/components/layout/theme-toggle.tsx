'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { Button, cn } from '@ai-workspace/ui';

export function ThemeToggle({ labeled = false }: { labeled?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const dark = !mounted || resolvedTheme !== 'light';

  return (
    <Button
      type="button"
      variant="ghost"
      size={labeled ? 'default' : 'icon'}
      className={cn(labeled && 'w-full justify-start')}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      {labeled && <span>{dark ? 'Light mode' : 'Dark mode'}</span>}
    </Button>
  );
}
