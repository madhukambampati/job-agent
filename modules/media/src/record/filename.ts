/** Use the same local clock as the list of takes, including the local calendar day. */
export function recordingName(prefix: "voice" | "recording", at: Date, extension: string) {
  const time = [at.getFullYear(), at.getMonth() + 1, at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds()]
    .map(value => String(value).padStart(2, "0")).join("-");
  return `${prefix}-${time}.${extension}`;
}
