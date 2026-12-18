export type CapabilityStatus = "full" | "partial" | "read_only" | "unsupported";

export interface DawCapabilityEntry {
  id: string;
  name: string;
  ext: string;
  writable: boolean;
  inspect: CapabilityStatus;
  organize: CapabilityStatus;
  createMultitrack: CapabilityStatus;
  busRouting: CapabilityStatus;
  colorSync: CapabilityStatus;
  tempoWrite: CapabilityStatus;
  silenceFades: CapabilityStatus;
  markersWrite: CapabilityStatus;
  gainStage: CapabilityStatus;
  summary: string;
  limitationNote?: string;
}

export const DAW_CAPABILITIES: DawCapabilityEntry[] = [
  {
    id: "nuendo",
    name: "Steinberg Nuendo",
    ext: ".npr",
    writable: true,
    inspect: "full",
    organize: "full",
    createMultitrack: "full",
    busRouting: "full",
    colorSync: "full",
    tempoWrite: "full",
    silenceFades: "full",
    markersWrite: "full",
    gainStage: "full",
    summary: "Folder tracks, Group routing, colors, tempo, native fades, Marker Track, binary Clip Gain.",
  },
  {
    id: "cubase",
    name: "Steinberg Cubase",
    ext: ".cpr",
    writable: true,
    inspect: "full",
    organize: "full",
    createMultitrack: "full",
    busRouting: "full",
    colorSync: "full",
    tempoWrite: "full",
    silenceFades: "full",
    markersWrite: "full",
    gainStage: "full",
    summary: "Folder tracks, Group routing, colors, tempo, native fades, Marker Track, binary Clip Gain.",
  },
  {
    id: "flstudio",
    name: "FL Studio",
    ext: ".flp",
    writable: true,
    inspect: "full",
    organize: "full",
    createMultitrack: "full",
    busRouting: "full",
    colorSync: "full",
    tempoWrite: "full",
    silenceFades: "partial",
    markersWrite: "full",
    gainStage: "partial",
    summary: "Playlist Track Groups, Mixer Bus routing, colors, tempo, Playlist silence trim, Song Markers.",
    limitationNote: "FL Studio writes silence clip splits & Song Markers natively; per-clip fade curves & clip gain require manual adjustment via the exported dB reference table.",
  },
  {
    id: "dawproject",
    name: "DAWproject (Studio One 6.5+ / Bitwig)",
    ext: ".dawproject",
    writable: true,
    inspect: "full",
    organize: "full",
    createMultitrack: "full",
    busRouting: "full",
    colorSync: "full",
    tempoWrite: "full",
    silenceFades: "full",
    markersWrite: "full",
    gainStage: "full",
    summary: "Open XML standard with Bus groups, routing, colors, tempo, native fades, markers, and clip gain.",
  },
  {
    id: "reaper",
    name: "Cockos REAPER",
    ext: ".rpp",
    writable: true,
    inspect: "full",
    organize: "full",
    createMultitrack: "full",
    busRouting: "full",
    colorSync: "full",
    tempoWrite: "full",
    silenceFades: "full",
    markersWrite: "full",
    gainStage: "full",
    summary: "Folder tracks, routing, native RGB colors, tempo, item fades, markers, and item VOLPAN clip gain.",
  },
  {
    id: "ableton",
    name: "Ableton Live",
    ext: ".als",
    writable: true,
    inspect: "full",
    organize: "full",
    createMultitrack: "full",
    busRouting: "full",
    colorSync: "full",
    tempoWrite: "full",
    silenceFades: "full",
    markersWrite: "full",
    gainStage: "full",
    summary: "GroupTracks, routing, palette colors, tempo, sample fades, locators, and SampleVolume clip gain.",
  },
  {
    id: "waveform",
    name: "Tracktion Waveform",
    ext: ".tracktionedit",
    writable: true,
    inspect: "full",
    organize: "full",
    createMultitrack: "full",
    busRouting: "full",
    colorSync: "full",
    tempoWrite: "full",
    silenceFades: "full",
    markersWrite: "full",
    gainStage: "full",
    summary: "FOLDERTRACK grouping, colors, tempo, clip fades, marker track, and clip gain.",
  },
  {
    id: "ardour",
    name: "Ardour / Harrison Mixbus",
    ext: ".ardour",
    writable: true,
    inspect: "full",
    organize: "full",
    createMultitrack: "full",
    busRouting: "full",
    colorSync: "full",
    tempoWrite: "full",
    silenceFades: "full",
    markersWrite: "full",
    gainStage: "full",
    summary: "RouteGroups, Bus routing, colors, tempo, region fades, locations, and region envelope/gain.",
  },
  {
    id: "studio_one_song",
    name: "Studio One Legacy (.song)",
    ext: ".song",
    writable: false,
    inspect: "read_only",
    organize: "unsupported",
    createMultitrack: "unsupported",
    busRouting: "unsupported",
    colorSync: "unsupported",
    tempoWrite: "unsupported",
    silenceFades: "unsupported",
    markersWrite: "unsupported",
    gainStage: "unsupported",
    summary: "Read-only inspection of track names inside .song archives.",
    limitationNote: "Studio One's proprietary .song format is read-only. Export your session as .dawproject (Studio One 6.5+/7) for full organization, markers, and Gain-Staging.",
  },
];

export const WRITABLE_DAW_CAPABILITIES = DAW_CAPABILITIES.filter((d) => d.writable);
export const WRITABLE_DAW_IDS = WRITABLE_DAW_CAPABILITIES.map((d) => d.id);
export const WRITABLE_DAW_ID_SET = new Set<string>(WRITABLE_DAW_IDS);
