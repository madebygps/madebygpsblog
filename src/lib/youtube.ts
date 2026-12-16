// The GPS channel on YouTube (youtube.com/@madebygps).
const CHANNEL_ID = 'UCbjgKwnWnGG7sKCPTRgrFcw';

// "UULF" plus the channel ID is the playlist of full videos, without Shorts or live streams.
const FEED_URL = `https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${CHANNEL_ID.slice(2)}`;

export type Video = {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  published: string;
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(text: string) {
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (match, code: string) => {
    if (code[0] !== '#') return ENTITIES[code] ?? match;
    return String.fromCodePoint(code[1] === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1)));
  });
}

// Reads the newest full video when the site builds. If YouTube does not answer,
// the build continues and the home page leaves out the video.
export async function getLatestVideo(): Promise<Video | null> {
  try {
    const response = await fetch(FEED_URL, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const entry = (await response.text()).match(/<entry>[\s\S]*?<\/entry>/)?.[0];
    const id = entry?.match(/<yt:videoId>(.*?)<\/yt:videoId>/)?.[1];
    const title = entry?.match(/<title>(.*?)<\/title>/)?.[1];
    const published = entry?.match(/<published>(.*?)<\/published>/)?.[1];
    if (!id || !title || !published) throw new Error('the feed has no videos');
    return {
      id,
      title: decode(title),
      url: `https://www.youtube.com/watch?v=${id}`,
      thumbnail: await pickThumbnail(id),
      published: published.slice(0, 10)
    };
  } catch (error) {
    console.warn(`Could not load the latest YouTube video: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

// YouTube makes the 1280px "maxresdefault" image only for some videos. "hqdefault" always exists.
async function pickThumbnail(id: string) {
  const sharp = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
  try {
    const response = await fetch(sharp, { method: 'HEAD', signal: AbortSignal.timeout(5_000) });
    if (response.ok) return sharp;
  } catch {
    // Use the smaller image below.
  }
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}
