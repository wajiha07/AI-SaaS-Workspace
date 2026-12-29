'use client';

import { useId, useRef, useState, type ComponentProps } from 'react';
import { flushSync } from 'react-dom';
import { Textarea, cn } from '@ai-workspace/ui';
import { Avatar } from '@/components/layout/page';

type Person = { id: string; name: string; email: string };

const MAX_SHOWN = 6;

/** The "@..." being typed just before the caret, if any. */
function openMention(text: string, caret: number): { at: number; query: string } | null {
  const match = /(?:^|[\s(])@([^@\n]{0,40})$/.exec(text.slice(0, caret));
  return match ? { at: caret - match[1]!.length - 1, query: match[1]!.toLowerCase() } : null;
}

/** A textarea that suggests people after "@". */
export function MentionTextarea({
  value,
  onValueChange,
  people,
  onSubmit,
  className,
  ...props
}: Omit<ComponentProps<typeof Textarea>, 'value' | 'onChange' | 'onSubmit'> & {
  value: string;
  onValueChange: (value: string) => void;
  people: Person[];
  /** Makes Enter submit; Shift+Enter adds a line. */
  onSubmit?: () => void;
}) {
  const listId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  /** Position of an "@" whose list was closed or completed. */
  const [closedAt, setClosedAt] = useState<number | null>(null);

  const mention = openMention(value, caret);
  const matches =
    mention && focused && mention.at !== closedAt
      ? people
          .filter((person) => {
            const name = person.name.toLowerCase();
            return name.startsWith(mention.query) || name.includes(` ${mention.query}`);
          })
          .slice(0, MAX_SHOWN)
      : [];
  const open = matches.length > 0;
  const current = Math.min(active, matches.length - 1);

  function choose(person: Person) {
    if (!mention) return;
    const before = `${value.slice(0, mention.at)}@${person.name} `;
    // The caret has to move before the next key press, or fast typing lands in the wrong place.
    flushSync(() => {
      onValueChange(before + value.slice(caret).replace(/^ /, ''));
      setClosedAt(mention.at);
      setCaret(before.length);
    });
    input.current?.focus();
    input.current?.setSelectionRange(before.length, before.length);
  }

  return (
    <div className="relative min-w-0 flex-1">
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="People"
          className="absolute bottom-full left-0 z-20 mb-1 w-full max-w-xs rounded-md border border-border bg-popover p-1 shadow-glass"
        >
          {matches.map((person, i) => (
            <li
              key={person.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === current}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm',
                i === current && 'bg-accent',
              )}
              // Keeps the focus, and so the caret, in the textarea.
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(person)}
            >
              <Avatar name={person.name} className="size-6 text-[10px]" />
              <span className="min-w-0">
                <span className="block truncate">{person.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{person.email}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Textarea
        {...props}
        ref={input}
        value={value}
        className={className}
        aria-autocomplete="list"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${current}` : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onChange={(e) => {
          const next = e.target.value;
          const position = e.target.selectionStart;
          onValueChange(next);
          setCaret(position);
          setActive(0);
          if (openMention(next, position)?.at !== closedAt) setClosedAt(null);
        }}
        onKeyDown={(e) => {
          // Enter also confirms a word in Bangla and other input methods.
          if (e.nativeEvent.isComposing) return;
          if (open) {
            const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
            if (step) {
              e.preventDefault();
              setActive((current + step + matches.length) % matches.length);
              return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              choose(matches[current]!);
              return;
            }
            if (e.key === 'Escape') {
              e.stopPropagation();
              setClosedAt(mention!.at);
              return;
            }
          }
          if (onSubmit && e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
    </div>
  );
}
