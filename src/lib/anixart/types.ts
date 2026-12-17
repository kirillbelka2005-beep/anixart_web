export type JsonDict = Record<string, unknown>;

export type ProfileSummary = {
  id: number;
  login: string | null;
  avatar: string | null;
  status: string | null;
  watching_count: number | null;
  plan_count: number | null;
  completed_count: number | null;
  hold_on_count: number | null;
  dropped_count: number | null;
  favorite_count: number | null;
};

export type ReleaseSummary = {
  id: number;
  title_ru: string | null;
  title_original: string | null;
  image: string | null;
  description: string | null;
  grade: number | null;
  episodes_total: number | null;
  episodes_released: number | null;
  year: string | null;
  genres: string | null;
  country: string | null;
  studio: string | null;
  status_name: string | null;
};

export type RelatedFranchise = {
  id: number | null;
  name: string | null;
  releases: ReleaseSummary[];
};

export type ReleaseDetail = {
  summary: ReleaseSummary;
  screenshots: string[];
  director: string | null;
  author: string | null;
  translators: string | null;
  season: number | null;
  is_favorite: boolean;
  profile_list_status: number | null;
  related: RelatedFranchise | null;
};

export type WatchHistoryItem = {
  release: ReleaseSummary;
  episode_position: number | null;
  episode_name: string | null;
  dubber_name: string | null;
  source_name: string | null;
  type_id: number | null;
  source_id: number | null;
  playback_seconds: number | null;
};

export type CollectionSummary = {
  id: number;
  title: string | null;
  image: string | null;
  description: string | null;
  releases_count: number | null;
};

export type DubberType = { id: number; name: string | null };
export type EpisodeSource = { id: number; name: string | null; episodes_count: number | null };
export type EpisodeItem = {
  id: number;
  position: number;
  name: string | null;
  url: string | null;
  is_watched: boolean | null;
  iframe: boolean | null;
};

export type SkipTimings = {
  opening_start: number | null;
  opening_end: number | null;
  ending_start: number | null;
  ending_end: number | null;
};

export type StreamOption = {
  id: string;
  label: string;
  stream_url: string;
};

export type QrAuthSession = {
  key: string;
  secret: string;
  pin: string;
  expires_in: number;
  poll_interval: number;
  sign_in_url: string;
  qr_data_url: string;
};

export type SessionUser = {
  token: string;
  profile_id: number | null;
  login: string | null;
};
