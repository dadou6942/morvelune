// Story text helpers.
//
//   {né|née}           masculine form, then feminine form, for the character
//   {child:un|une}     the same, for the person playing a part ("child", "spouse"...)
//   {name}             any token given in `tokens`; {Name} capitalises its first letter
//   {de child}         "de Radegonde", "d'Isabeau"; {que child} works the same way

const TOKEN = /\{([^{}]*)\}/g;
const VOWEL = /^[aeiouyéèêâîôûœæ]/i;

export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function agree(forms, gender) {
  const [masculine, feminine] = forms.split('|');
  return gender === 'female' ? feminine : masculine;
}

export function fillText(text, gender, tokens = {}, genders = {}) {
  return text.replace(TOKEN, (whole, inside) => {
    if (inside.includes('|')) {
      const [, role, forms] = inside.match(/^(\w+):(.*)$/) ?? [];
      if (role && !(role in genders)) return whole;
      return role ? agree(forms, genders[role]) : agree(inside, gender);
    }
    const [, link, linked] = inside.match(/^(de|que) (\w+)$/) ?? [];
    if (link && linked in tokens) {
      const value = String(tokens[linked]);
      return VOWEL.test(value) ? `${link.slice(0, -1)}'${value}` : `${link} ${value}`;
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
