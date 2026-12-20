export const PCM_SAMPLE_RATES = Object.freeze([44100, 48000, 88200, 96000, 176400, 192000]);
export const AAC_SAMPLE_RATES = Object.freeze([44100, 48000, 96000]);
export const DSD_BASE_RATE = 176400;
export const DSD64_RATE = 2822400;

export function rateLabel(rate) {
  return `${rate / 1000} kHz`;
}
