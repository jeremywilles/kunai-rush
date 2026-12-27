/** Everything the player can ask for in one frame. The game never reads devices directly. */
export interface Actions {
  mx: number; mz: number; lookX: number; lookY: number;
  fire: boolean; aim: boolean;
  jump: boolean; dash: boolean; reload: boolean; melee: boolean; kunai: boolean; nade: boolean; nadeSwap: boolean;
  heal: boolean; interact: boolean; view: boolean;
  slot: number; cycle: number; pad: boolean;
}
export const noActions = (): Actions => ({
  mx: 0, mz: 0, lookX: 0, lookY: 0, fire: false, aim: false, jump: false, dash: false, reload: false, melee: false, kunai: false,
  nade: false, nadeSwap: false, heal: false, interact: false, view: false, slot: -1, cycle: 0, pad: false,
});
