/**
 * Función de hashing FNV-1a de 32 bits determinista y síncrona.
 *
 * Utilizada para la detección y supresión rápida de ecos de React
 * (Editor -> onChange -> setState -> props.value -> Editor)
 * sin depender de librerías criptográficas externas.
 */
export function computeContentHash(content: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    hash ^= content.charCodeAt(i);
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
