export interface CropBox { left: number; top: number; width: number; height: number }

export function rangeError(start: number, end: number, duration: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "Enter both start and end times in seconds.";
  if (start < 0 || end < 0) return "Start and end times cannot be negative.";
  if (end < start + 0.1 - 1e-9) return "The end must be at least 0.1 s after the start.";
  if (end > duration) return `The end cannot exceed the video length of ${duration} s.`;
  return "";
}

export function cropError(box: CropBox, width: number, height: number) {
  const { left, top, width: w, height: h } = box;
  if (![left, top, w, h].every(Number.isInteger)) return "Enter all four crop values in whole pixels.";
  if (left < 0 || top < 0) return "Left and top must be zero or greater.";
  if (w < 16 || h < 16) return "Crop width and height must each be at least 16 px.";
  if (left + w > width || top + h > height) return `Keep the crop inside the ${width} × ${height} px video.`;
  if (w % 2 || h % 2) return "Use even pixel values for the crop width and height.";
  return "";
}

type AudioFrame = { timestamp: number; duration: number };

/** The packet at or before the cut and the first packet starting in or after it.
 * A partial frame needs sample trimming, not an expanded copy or silent output. */
export function aacCut(start: number, end: number, at: AudioFrame | null, first: AudioFrame | null) {
  if (!at && !first) return "invalid";
  for (const frame of [at, first]) {
    if (frame && (!Number.isFinite(frame.timestamp + frame.duration) || frame.duration <= 0)) return "invalid";
  }
  if (first && first.timestamp >= start && first.timestamp + first.duration <= end) return "copy";
  if ((at && at.timestamp + at.duration > start) || (first && first.timestamp < end)) return "encode";
  return "gap";
}

/** Align a short cut to a physical packet boundary. Declaring a shorter
 * duration alone still leaves a padded packet in decoded PCM. */
export function packetPadding(packets: AudioFrame[], end: number, rate: number) {
  const target = Math.round(end * rate);
  for (const [index, packet] of packets.entries()) {
    const start = Math.round(packet.timestamp * rate);
    const finish = Math.round((packet.timestamp + packet.duration) * rate);
    if (finish >= target) {
      if (target <= 0 || start >= target || finish - target > 4096) return null;
      return { count: index + 1, prefix: finish - target };
    }
  }
  return null;
}
