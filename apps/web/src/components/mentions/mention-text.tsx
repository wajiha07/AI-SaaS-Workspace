import { splitMentions } from '@ai-workspace/shared';

/** Text with each `@Name` of a member highlighted. */
export function MentionText({ text, names }: { text: string; names: string[] }) {
  return splitMentions(text, names).map((part, i) =>
    part.name ? (
      <span key={i} className="rounded bg-primary/10 px-0.5 font-medium text-primary">
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );
}
