import { RichText } from '@/features/modifiers/components/RichText';
import { tokenizeInline } from '@/features/modifiers/utils/modifierContent';

/** One line of help content markup (`code`, **bold**, links, `skill:` links with the skill peek) */
export function HelpRichText({ text }: { readonly text: string }) {
  return <RichText line={tokenizeInline(text)} />;
}
