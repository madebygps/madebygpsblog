import { getCollection, type CollectionEntry } from 'astro:content';

export type BlogPost = CollectionEntry<'blog'>;

const byNewest = (a: BlogPost, b: BlogPost) =>
  b.data.pubDate.valueOf() - a.data.pubDate.valueOf();

export async function getListedPosts(): Promise<BlogPost[]> {
  const posts = await getCollection('blog');
  return posts.filter((post) => !post.data.unlisted).sort(byNewest);
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
