/**
 * Cross-platform file download/share helper with full iOS & iPadOS Safari support.
 *
 * On iOS/iPadOS, programmatic `<a download>` on Blob URLs is frequently ignored or
 * fails silently in Safari and installed PWAs. Using the native Web Share API
 * (`navigator.share({ files })`) opens the iOS Share Sheet ("Save to Files",
 * AirDrop, Open in Excel, etc.). On desktop and Android, standard `<a download>`
 * is used with a safe revoke delay.
 */

function isIosOrIpadOs(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isClassicIos = /iPad|iPhone|iPod/.test(ua);
  const isIpadDesktopMode =
    navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  return isClassicIos || isIpadDesktopMode;
}

export type SaveOrShareStatus = 'shared' | 'downloaded' | 'cancelled';

export async function saveOrShareFile(
  blob: Blob,
  filename: string,
  mimeType: string,
): Promise<SaveOrShareStatus> {
  // On iOS/iPadOS, prefer the native Web Share Sheet when file sharing is supported.
  if (isIosOrIpadOs() && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: mimeType });
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;

      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: filename,
        });
        return 'shared';
      }
    } catch (err) {
      // If the user dismissed the iOS Share Sheet, do not treat it as an error or fallback.
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Otherwise fall through to the anchor download fallback.
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Give mobile browsers plenty of time to finish reading the Blob URL before revoking.
  const revokeDelayMs = isIosOrIpadOs() ? 60_000 : 5_000;
  setTimeout(() => URL.revokeObjectURL(url), revokeDelayMs);

  return 'downloaded';
}
