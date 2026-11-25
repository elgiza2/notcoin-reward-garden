export const AD_OFFER_COOLDOWN_MS = 120_000;

export function shouldOfferRewardAd(input: {
  configured: boolean;
  visible: boolean;
  occupied: boolean;
  elapsed: number;
  chance: number;
}) {
  return input.configured && input.visible && !input.occupied &&
    input.elapsed >= AD_OFFER_COOLDOWN_MS && input.chance < 0.35;
}