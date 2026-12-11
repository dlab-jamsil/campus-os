export function downloadFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = fileName;
  document.body.append(anchor); anchor.click(); anchor.remove();
  // Leave the object URL alive until the browser has consumed the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
