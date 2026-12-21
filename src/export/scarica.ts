/** Fa scaricare un file dal browser. */
export function scaricaFile(blob: Blob, nomeFile: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeFile;
  link.click();
  // Lascia al browser il tempo di avviare lo scaricamento prima di liberare l'URL.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
