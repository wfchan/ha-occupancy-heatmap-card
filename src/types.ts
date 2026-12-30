export type HeatmapMode = "auto" | "numeric" | "categorical";
export type ResolvedHeatmapMode = Exclude<HeatmapMode, "auto">;
export type NumericIntensity = "duration" | "value";

export interface OccupancyHeatmapCardConfig {
  type?: string;
  entity?: string;
  title?: string;
  days?: number;
  start_hour?: number;
  end_hour?: number;
  mode?: HeatmapMode;
  numeric_threshold?: number;
  numeric_intensity?: NumericIntensity;
  numeric_color?: string;
  state_colors?: Record<string, string>;
  excluded_states?: string[];
  show_legend?: boolean;
}

export interface NormalizedOccupancyHeatmapCardConfig {
  type: "custom:occupancy-heatmap-card";
  entity: string;
  title: string | undefined;
  days: number;
  start_hour: number;
  end_hour: number;
  mode: HeatmapMode;
  numeric_threshold: number;
  numeric_intensity: NumericIntensity;
  numeric_color: string;
  state_colors: Record<string, string>;
  excluded_states: string[];
  show_legend: boolean;
}

export interface HistoryState {
  s: string;
  lu: number;
  lc?: number;
  a?: Record<string, unknown>;
}

export type HistoryStates = Record<string, HistoryState[]>;

export interface HassEntity {
  entity_id: string;
  state: string;
  last_changed: string;
  attributes: {
    friendly_name?: string;
    unit_of_measurement?: string;
    [key: string]: unknown;
  };
}

export interface HomeAssistant {
  connection?: HistoryConnection;
  states: Record<string, HassEntity>;
  config: { time_zone: string };
  locale: { language: string };
  callWS<T>(message: Record<string, unknown>): Promise<T>;
}

export interface HistoryConnection {
  subscribeMessage(
    receive: (message: { states: HistoryStates }) => void,
    params: Record<string, unknown>,
    options: { resubscribe: boolean }
  ): Promise<() => Promise<void>>;
  addEventListener(event: "ready", callback: () => void): void;
  removeEventListener(event: "ready", callback: () => void): void;
}
