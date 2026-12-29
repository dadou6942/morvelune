// Story text helpers.
//
//   {né|née}    masculine form, then feminine form
//   {name}      any token given in `tokens`; {Name} capitalises its first letter

const TOKEN = /\{([^{}]*)\}/g;

export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function fillText(text, gender, tokens = {}) {
  return text.replace(TOKEN, (whole, inside) => {
    if (inside.includes('|')) {
      const [masculine, feminine] = inside.split('|');
      return gender === 'female' ? feminine : masculine;
    }
    if (inside in tokens) return String(tokens[inside]);
    const lower = inside.charAt(0).toLowerCase() + inside.slice(1);
    if (lower in tokens) return capitalize(String(tokens[lower]));
    return whole;
  });
}

// French typography: curly apostrophes, non-breaking spaces around quotes and
// before double punctuation.
export function typeset(text) {
  return text
    .replace(/'/g, '’')
    .replace(/« /g, '«\u00a0')
    .replace(/ ([»;:!?%])/g, '\u00a0$1');
}
