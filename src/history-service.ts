import type { HistoryState, HistoryStates, HomeAssistant } from "./types";

export interface HistoryLoadResult {
  states: HistoryState[];
  stale: boolean;
}

export class HistoryService {
  private generation = 0;
  private readonly pending = new Map<string, Promise<HistoryLoadResult>>();

  watch(
    hass: HomeAssistant,
    entityId: string,
    start: Date,
    receive: (states: HistoryState[], live: boolean) => void,
    onError: (error: unknown) => void
  ): () => void {
    let stopped = false;
    let unsubscribe: (() => Promise<void>) | undefined;
    const snapshot = async () => {
      const result = await this.load(hass, entityId, start, new Date());
      if (!stopped && !result.stale) receive(result.states, false);
    };

    const subscribe = async () => {
      if (!hass.connection) return snapshot();
      const history: HistoryState[] = [];
      try {
        unsubscribe = await hass.connection.subscribeMessage(
          ({ states }) => {
            if (stopped) return;
            // Recorder can send a late backfill after live events. Aggregation
            // sorts by timestamp, so keep both even when they arrive out of order.
            for (const state of states[entityId] ?? []) history.push(state);
            receive(history, true);
          },
          {
            type: "history/stream",
            start_time: start.toISOString(),
            entity_ids: [entityId],
            minimal_response: true,
            no_attributes: true,
          },
          { resubscribe: false }
        );
      } catch (error) {
        if (stopped) return;
        if ((error as { code?: string })?.code === "unknown_command") return snapshot();
        throw error;
      }
      if (stopped) await unsubscribe();
    };

    void subscribe().catch((error: unknown) => {
      if (!stopped) onError(error);
    });
    return () => {
      stopped = true;
      void unsubscribe?.().catch(() => undefined);
    };
  }

  load(
    hass: HomeAssistant,
    entityId: string,
    startTime: Date,
    endTime: Date
  ): Promise<HistoryLoadResult> {
    const key = [entityId, startTime.toISOString(), endTime.toISOString()].join("|");
    const existing = this.pending.get(key);
    if (existing) {
      return existing;
    }

    const requestGeneration = ++this.generation;
    const request = hass
      .callWS<HistoryStates>({
        type: "history/history_during_period",
        start_time: startTime.toISOString(),
        end_time: endTime.toISOString(),
        entity_ids: [entityId],
        minimal_response: true,
        no_attributes: true,
      })
      .then((history) => ({
        states: history[entityId] ?? [],
        stale: requestGeneration !== this.generation,
      }))
      .catch((error: unknown): HistoryLoadResult => {
        if (requestGeneration !== this.generation) {
          return { states: [], stale: true };
        }
        throw error;
      })
      .finally(() => {
        if (this.pending.get(key) === request) {
          this.pending.delete(key);
        }
      });

    this.pending.set(key, request);
    return request;
  }
}
