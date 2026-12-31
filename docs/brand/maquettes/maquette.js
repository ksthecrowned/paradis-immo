// Rejoue les maquettes hors ligne : conditions, valeurs et clics.
class DCLogic {
  constructor() { this.props = {}; }
  setState(next) { this.state = { ...this.state, ...next }; this.draw(); }
}
function demarrer(Component) {
  const modele = document.getElementById('modele').innerHTML;
  const cible = document.getElementById('ecran');
  const logique = new Component();
  const lire = (valeurs, chemin) => chemin.split('.').reduce((o, k) => (o == null ? o : o[k]), valeurs);
  logique.draw = () => {
    const valeurs = logique.renderVals();
    const defile = [...cible.querySelectorAll('.defile')].map((e) => [e.scrollLeft, e.scrollTop]);
    cible.innerHTML = modele
      .replace(/<sc-if value="{{ (\S+) }}"[^>]*>([\s\S]*?)<\/sc-if>/g, (_, c, h) => (lire(valeurs, c) ? h : ''))
      .replace(/ onClick="{{ (\S+) }}"/g, ' data-clic="$1"')
      .replace(/ onInput="{{ (\S+) }}"/g, ' data-saisie="$1"')
      .replace(/ onChange="[^"]*"/g, '')
      .replace(/{{ (\S+) }}/g, (_, c) => lire(valeurs, c) ?? '');
    cible.querySelectorAll('.defile').forEach((e, i) => { if (defile[i]) [e.scrollLeft, e.scrollTop] = defile[i]; });
    cible.querySelectorAll('[data-clic]').forEach((e) => { e.onclick = () => lire(logique.renderVals(), e.dataset.clic)(); });
    cible.querySelectorAll('[data-saisie]').forEach((e) => { e.onchange = (ev) => lire(logique.renderVals(), e.dataset.saisie)(ev); });
  };
  logique.draw();
}
