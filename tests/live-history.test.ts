import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../src/ha-occupancy-heatmap-card";
import type { OccupancyHeatmapCard } from "../src/card";
import type {
  HistoryStates,
  HomeAssistant,
  OccupancyHeatmapCardConfig,
} from "../src/types";

const midnight = Date.parse("2026-07-28T00:00:00+08:00") / 1000;
const room = "sensor.room";

function mount(config: OccupancyHeatmapCardConfig = {}) {
  const ready = new Set<() => void>();
  const unsubscribe = vi.fn(async () => {});
  const subscribeMessage = vi.fn(
    async (
      _receive: (message: { states: HistoryStates }) => void,
      _params: Record<string, unknown>,
      _options: { resubscribe: boolean }
    ) => unsubscribe
  );
  const connection = {
    subscribeMessage,
    addEventListener: (_event: "ready", callback: () => void) => ready.add(callback),
    removeEventListener: (_event: "ready", callback: () => void) =>
      ready.delete(callback),
  };
  const entity = {
    entity_id: room,
    state: "1",
    last_changed: new Date(midnight * 1000).toISOString(),
    attributes: {},
  };
  const hass: HomeAssistant = {
    connection,
    states: { [room]: entity, "sensor.other": { ...entity, entity_id: "sensor.other" } },
    locale: { language: "en" },
    config: { time_zone: "Asia/Hong_Kong" },
    callWS: vi.fn(),
  };
  const card = document.createElement("occupancy-heatmap-card") as OccupancyHeatmapCard;
  card.setConfig({ entity: room, days: 1, mode: "numeric", ...config });
  card.hass = hass;
  document.body.append(card);
  const send = async (index: number, states: HistoryStates) => {
    subscribeMessage.mock.calls[index]![0]({ states });
    await card.updateComplete;
  };
  return {
    card,
    hass,
    ready,
    subscribeMessage,
    send,
    unsubscribe,
    root: card.shadowRoot!,
  };
}

describe("live recorder history", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date((midnight + 3600) * 1000));
  });
  afterEach(() => vi.useRealTimers());

  it("stops counting when the live value goes to zero, including in the selected cell", async () => {
    const { card, hass, root, subscribeMessage, send } = mount();
    expect(subscribeMessage).toHaveBeenCalledWith(
      expect.any(Function),
      {
        type: "history/stream",
        start_time: "2026-07-27T16:00:00.000Z",
        entity_ids: [room],
        minimal_response: true,
        no_attributes: true,
      },
      { resubscribe: false }
    );
    await send(0, { [room]: [{ s: "4", lu: midnight }] });
    root.querySelector<HTMLButtonElement>(".cell")!.click();
    card.hass = {
      ...hass,
      states: {
        [room]: {
          ...hass.states[room]!,
          state: "0",
          last_changed: new Date().toISOString(),
        },
      },
    };
    await send(0, { [room]: [{ s: "0", lu: midnight + 1800 }] });
    await send(0, {});
    await vi.advanceTimersByTimeAsync(60000);
    expect(root.querySelector(".summary")?.textContent).toContain("0.5 h occupied");
    expect(root.querySelector(".details")?.textContent).toContain("30 min");
    expect(subscribeMessage).toHaveBeenCalledTimes(1);
    expect(hass.callWS).not.toHaveBeenCalled();
  });

  it("accepts delayed recorder backfill after live updates without losing either", async () => {
    const { send, root } = mount();
    await send(0, {});
    expect(root.querySelector("[data-state=empty]")).toBeTruthy();
    await send(0, { [room]: [{ s: "0", lu: midnight + 2700 }] });
    await send(0, { [room]: [{ s: "2", lu: midnight + 900 }] });
    expect(root.querySelector(".summary")?.textContent).toContain("0.5 h occupied");
  });

  it("replaces the replay on reconnect and ignores old callbacks after reconfiguration or removal", async () => {
    const { card, ready, subscribeMessage, send, unsubscribe, root } = mount();
    await send(0, { [room]: [{ s: "1", lu: midnight + 900 }] });
    for (const onReady of [...ready]) onReady();
    await send(1, { [room]: [{ s: "0", lu: midnight }] });
    await send(0, { [room]: [{ s: "1", lu: midnight + 1500 }] });
    expect(root.querySelector(".summary")?.textContent).toContain("0.0 h occupied");
    card.setConfig({ entity: "sensor.other", days: 1 });
    await send(2, { "sensor.other": [{ s: "Kitchen", lu: midnight }] });
    await send(1, { [room]: [{ s: "1", lu: midnight + 1800 }] });
    expect(root.querySelector(".legend")?.textContent).toContain("Kitchen");
    expect(subscribeMessage).toHaveBeenCalledTimes(3);
    card.remove();
    expect(ready.size).toBe(0);
    expect(unsubscribe).toHaveBeenCalled();
    document.body.append(card);
    expect(subscribeMessage).toHaveBeenCalledTimes(4);
  });

  it("unsubscribes even if removed before the subscription resolves", async () => {
    const { card, unsubscribe, ready } = mount();
    card.remove();
    await Promise.resolve();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(ready.size).toBe(0);
  });

  it("shows future slots and starts recording at the first displayed hour without a state change", async () => {
    vi.setSystemTime(new Date((midnight + 7190) * 1000));
    const { card, root, subscribeMessage, send } = mount({ start_hour: 2, end_hour: 3 });
    await card.updateComplete;
    expect(subscribeMessage).not.toHaveBeenCalled();
    expect(root.querySelectorAll("button.cell:disabled")).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(60000);
    expect(subscribeMessage.mock.calls[0]![1].start_time).toBe(
      "2026-07-27T18:00:00.000Z"
    );
    await send(0, { [room]: [{ s: "1", lu: midnight + 7200 }] });
    expect(root.querySelectorAll(".cell.filled")).toHaveLength(1);
  });

  it("renews the history window at local midnight and on a reconnect after sleep", async () => {
    vi.setSystemTime(new Date((midnight + 86370) * 1000));
    const { subscribeMessage, ready } = mount({ days: 2 });
    await vi.advanceTimersByTimeAsync(60000);
    expect(subscribeMessage.mock.calls[1]![1].start_time).toBe(
      "2026-07-27T16:00:00.000Z"
    );
    vi.setSystemTime(new Date((midnight + 172900) * 1000));
    for (const onReady of [...ready]) onReady();
    expect(subscribeMessage.mock.calls[2]![1].start_time).toBe(
      "2026-07-28T16:00:00.000Z"
    );
  });

  it("refreshes snapshots for older servers without history streaming", async () => {
    const { hass, ready, root, subscribeMessage } = mount();
    subscribeMessage.mockRejectedValue({ code: "unknown_command" });
    const callWS = vi
      .fn()
      .mockResolvedValueOnce({ [room]: [{ s: "1", lu: midnight }] })
      .mockResolvedValueOnce({
        [room]: [
          { s: "1", lu: midnight },
          { s: "0", lu: midnight + 1800 },
        ],
      });
    hass.callWS = callWS;
    for (const onReady of ready) onReady();
    await vi.advanceTimersByTimeAsync(0);
    expect(root.querySelector(".summary")?.textContent).toContain("1.0 h occupied");
    await vi.advanceTimersByTimeAsync(60000);
    expect(root.querySelector(".summary")?.textContent).toContain("0.5 h occupied");
    expect(callWS).toHaveBeenCalledTimes(2);
  });

  it("retries a failed subscription and recovers when an entity returns", async () => {
    const { card, hass, ready, root, subscribeMessage, send } = mount();
    subscribeMessage.mockRejectedValueOnce(new Error("History unavailable"));
    for (const onReady of ready) onReady();
    await vi.advanceTimersByTimeAsync(0);
    expect(root.querySelector("[data-state=error]")).toBeTruthy();
    await vi.advanceTimersByTimeAsync(60000);
    await send(2, { [room]: [{ s: "1", lu: midnight }] });
    expect(root.querySelector(".summary")).toBeTruthy();
    card.hass = { ...hass, states: {} };
    await send(2, { [room]: [{ s: "1", lu: midnight }] });
    expect(root.querySelector("[data-state=missing]")).toBeTruthy();
    card.hass = hass;
    await send(3, { [room]: [{ s: "1", lu: midnight }] });
    expect(root.querySelector(".summary")).toBeTruthy();
  });

  it("lets Sections size the heatmap to its content", () => {
    expect(mount({ days: 31 }).card.getGridOptions()).toMatchObject({
      columns: 12,
      rows: "auto",
    });
  });
});
