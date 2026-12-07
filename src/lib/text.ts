/** The text with its first letter in upper case ("socket 2" → "Socket 2") */
export const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
