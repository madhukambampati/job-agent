/** Actual byte accounting, independent of codec, quality setting or progress completion. */
export function compressionStats(originalBytes: number, processedBytes: number, targetBytes?: number, minimumBytes?: number) {
  if (![originalBytes, processedBytes].every(n => Number.isSafeInteger(n) && n > 0) ||
      (targetBytes !== undefined && (!Number.isSafeInteger(targetBytes) || targetBytes <= 0)) ||
      (minimumBytes !== undefined && (!Number.isSafeInteger(minimumBytes) || minimumBytes < 0 || (targetBytes !== undefined && minimumBytes > targetBytes)))) throw new Error("Compression sizes must be valid byte counts.");
  const savedBytes = originalBytes - processedBytes;
  return {
    originalBytes, processedBytes, savedBytes,
    percentSaved: savedBytes / originalBytes * 100,
    smaller: savedBytes > 0,
    grew: savedBytes < 0,
    targetBytes,
    minimumBytes,
    targetReached: targetBytes === undefined && minimumBytes === undefined ? undefined : (targetBytes === undefined || processedBytes <= targetBytes) && (minimumBytes === undefined || processedBytes >= minimumBytes),
  };
}
