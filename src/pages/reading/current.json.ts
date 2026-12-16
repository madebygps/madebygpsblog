import type { APIRoute } from 'astro';
import { currentBooks } from '../../lib/reading';

// The iPhone shortcut reads this list to let me pick a book. Keys are what the
// shortcut shows, and values are the book ids that the Reading update Action expects.
export const GET: APIRoute = () => {
  const choices = Object.fromEntries(currentBooks.map((book) => [book.title, book.id]));
  return new Response(JSON.stringify(choices, null, 2), {
    headers: { 'Content-Type': 'application/json' }
  });
};
