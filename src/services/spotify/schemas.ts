import { z } from "zod";
import type { PlaybackSnapshot, SpotifyProfile, Track } from "../../types";

/* Response validation — loose enough to survive Spotify adding fields,
   strict about the fields SONET depends on. */

const Image = z.object({ url: z.string().url(), width: z.number().nullable().optional() });

const TrackItem = z.object({
  type: z.literal("track"),
  id: z.string().nullable(),
  uri: z.string().optional(),
  name: z.string(),
  duration_ms: z.number(),
  explicit: z.boolean().optional(),
  track_number: z.number().optional(),
  is_local: z.boolean().optional(),
  external_urls: z.object({ spotify: z.string().optional() }).partial().optional(),
  artists: z.array(z.object({ name: z.string() })),
  album: z.object({
    name: z.string(),
    images: z.array(Image).optional().default([]),
    release_date: z.string().optional(),
  }),
});

const EpisodeItem = z.object({
  type: z.literal("episode"),
  id: z.string(),
  name: z.string(),
  duration_ms: z.number(),
  images: z.array(Image).optional().default([]),
  show: z.object({ name: z.string(), publisher: z.string().optional() }).partial().optional(),
});

export const PlaybackStateSchema = z.object({
  is_playing: z.boolean(),
  progress_ms: z.number().nullable(),
  shuffle_state: z.boolean().optional(),
  repeat_state: z.enum(["off", "track", "context"]).optional(),
  currently_playing_type: z.string().optional(),
  device: z
    .object({
      id: z.string().nullable(),
      name: z.string(),
      type: z.string(),
      volume_percent: z.number().nullable().optional(),
      supports_volume: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  actions: z.object({ disallows: z.record(z.string(), z.boolean().optional()).optional() }).optional(),
  item: z.union([TrackItem, EpisodeItem]).nullable().optional(),
});

export const MeSchema = z.object({
  id: z.string(),
  display_name: z.string().nullable().optional(),
  images: z.array(Image).optional().default([]),
});

function pickImages(images: { url: string; width?: number | null }[]) {
  const sorted = [...images].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  const large = sorted[0]?.url ?? null;
  const small = sorted.find((i) => (i.width ?? 0) <= 320)?.url ?? sorted.at(-1)?.url ?? large;
  return { large, small };
}

export function toSnapshot(raw: unknown): PlaybackSnapshot {
  const p = PlaybackStateSchema.parse(raw);
  const type = p.currently_playing_type;
  const itemType = (type === "track" || type === "episode" || type === "ad" ? type : "unknown") as
    | "track"
    | "episode"
    | "ad"
    | "unknown";

  let track: Track | null = null;
  const item = p.item;
  if (item?.type === "track") {
    track = {
      id: item.id ?? item.uri ?? `${item.name}-${item.duration_ms}`,
      name: item.name,
      artists: item.artists.map((a) => a.name),
      album: item.album.name,
      durationMs: item.duration_ms,
      artwork: pickImages(item.album.images),
      url: item.external_urls?.spotify ?? null,
      explicit: !!item.explicit,
      trackNumber: item.track_number ?? null,
      releaseYear: item.album.release_date?.slice(0, 4) ?? null,
    };
  } else if (item?.type === "episode") {
    track = {
      id: item.id,
      name: item.name,
      artists: item.show?.publisher ? [item.show.publisher] : [],
      album: item.show?.name ?? "",
      durationMs: item.duration_ms,
      artwork: pickImages(item.images),
      url: null,
      explicit: false,
      trackNumber: null,
      releaseYear: null,
    };
  }

  const disallows = Object.entries(p.actions?.disallows ?? {})
    .filter(([, v]) => v)
    .map(([k]) => k);

  return {
    kind: "active",
    itemType,
    track,
    isPlaying: p.is_playing,
    progressMs: p.progress_ms ?? 0,
    device: p.device
      ? {
          id: p.device.id,
          name: p.device.name,
          type: p.device.type,
          volume: p.device.volume_percent ?? null,
          supportsVolume: p.device.supports_volume ?? p.device.volume_percent != null,
        }
      : null,
    shuffle: !!p.shuffle_state,
    repeat: p.repeat_state ?? "off",
    disallows,
  };
}

export function toProfile(raw: unknown): SpotifyProfile {
  const me = MeSchema.parse(raw);
  return { id: me.id, displayName: me.display_name ?? null, image: pickImages(me.images).small };
}
