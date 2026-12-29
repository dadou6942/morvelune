// The one saved life of this browser. Storage can be missing or full
// (private browsing, blocked cookies), so every access may fail.

const KEY = 'morvelune.life';

export function readSaved() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function writeSaved(text) {
  try {
    localStorage.setItem(KEY, text);
    return true;
  } catch {
    return false;
  }
}
