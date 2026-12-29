import { loadContent } from './content.js';
import { startApp } from './ui/app.js';

const root = document.getElementById('app');

try {
  const content = await loadContent(async (file) => {
    const response = await fetch(new URL(`../data/${file}`, import.meta.url));
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return response.json();
  });
  startApp(root, content);
} catch (error) {
  console.error(error);
  const message = document.createElement('p');
  message.className = 'notice';
  message.textContent = 'Le jeu n’a pas pu se charger. Vérifie ta connexion, puis recharge la page.';
  root.replaceChildren(message);
}
