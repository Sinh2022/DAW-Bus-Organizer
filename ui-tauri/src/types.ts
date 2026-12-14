export type AppView = "existing" | "multitrack" | "recent" | "settings";

export interface BusDef {
  name: string;
  hex_color: string;
}

export interface TrackItem {
  id: string;
  name: string;
  auto_bus: string | null;
  bus: string | null;
  hex_color: string;
  wav_path?: string | null;
  filename?: string;
  duration_sec?: number;
  sr?: number;
}

export interface InspectedProject {
  daw: string;
  ext: string;
  path: string;
  project_name: string;
  bpm: number | null;
  bpm_is_default: boolean;
  time_sig: string;
  wav_paths: string[];
  tracks: TrackItem[];
  buses: BusDef[];
}

export interface InspectedMultitrack {
  wav_count: number;
  source_dir: string;
  fallback_out_dir: string;
  default_out_dir: string;
  default_project_name: string;
  wav_paths: string[];
  tracks: TrackItem[];
  buses: BusDef[];
  target_daws: Record<string, [string, string]>;
}

export interface SilenceConfigState {
  enabled: boolean;
  preset: "natural" | "standard" | "tight" | "custom";
  threshold_db: number;
  min_silence_sec: number;
  fade_in_ms: number;
  fade_out_ms: number;
  align_window_sec: number;
  grid_snap: "bar" | "half_bar" | "beat" | "half_beat" | "off";
  auto_tempo: boolean;
  bpm_override: string;
}

export interface RecentItem {
  kind: "existing" | "multitrack";
  title: string;
  subtitle: string;
  path: string;
  output_path: string;
  bpm: number | null;
  timestamp: string;
}

export interface AppSettings {
  quickRunOnDrop: boolean;
  colorChildren: boolean;
  groupVocals: boolean;
  overwriteExisting: boolean;
  mtOutDir: string;
  mtCreateSubfolder: boolean;
  mtCopyAudio: boolean;
  mtTargetDaws: string[];
  silence: SilenceConfigState;
  recent: RecentItem[];
}

export interface EngineProgress {
  type: "progress";
  step: string;
  pct: number;
  msg: string;
}

export interface LogEntry {
  id: string;
  time: string;
  level: "info" | "success" | "warn" | "error" | "bus";
  text: string;
  color?: string;
}

export interface OrganizeResult {
  daw: string;
  output_path: string;
  note: string;
  groups: Record<string, string[]>;
  silence_stats?: {
    bpm?: number;
    bpm_old?: number;
    tempo_updated?: boolean;
    tracks_split?: number;
    total_segments?: number;
    silence_removed_sec?: number;
    grid_snap?: string;
    grid_sec?: number;
    time_sig?: string;
  };
}

export interface CreateResult {
  bpm: number;
  bpm_source: string;
  wav_count: number;
  out_dir: string;
  project_name: string;
  audio_copied: boolean;
  audio_dir: string;
  outputs: OrganizeResult[];
}
