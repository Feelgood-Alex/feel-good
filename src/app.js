/* Feel Good : navigation, fiches, fiche d'exercice, séance guidée (minuteur, sons, voix) et suivi.
   Les fiches viennent de src/fiches.js (généré par outils/importer-design.py).
   Plan : 1. Suivi et réglages  2. Utilitaires  3. Catalogue et colonne  4. Écrans  5. Fiche d'exercice
          6. Séance : lecture des doses, construction des étapes, réglage, lecteur, sons  7. Navigation */
(function () {
  'use strict';
  var VERSION_APP = '20261223-0943-9cd1a914';   // remplacé à chaque publication par outils/publier-iphone.sh

  var D = window.FICHES;
  var $ = function (id) { return document.getElementById(id); };
  var vue = $('vue'), cote = $('cote'), titreBarre = $('barre-titre'), btnRetour = $('retour');
  var feuille = $('feuille'), reglage = $('reglage'), dlgSeance = $('seance');
  var pont = window.webkit && window.webkit.messageHandlers;   // app Mac
  var NOMS_CAT = { sport: 'Sport', soins: 'Soins', etirements: 'Étirements', relax: 'Relax' };

  // ---------- 1. Suivi « fait aujourd'hui » et réglages ----------
  // App Mac : suivi.json injecté dans window.__SUIVI__ et réécrit par le pont « sauvegarde ».
  // Navigateur : localStorage. Forme : { jours: {"AAAA-MM-JJ": ["fiche/partie/n", …]}, reglages: {…}, derniere: id }
  var CLE = 'feel-good-v1', CLE_ANCIENNE = 'mes-fiches-v1';
  function jour() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function lireStore() {
    var s = null;
    if (window.__SUIVI__ && typeof window.__SUIVI__ === 'object') s = JSON.parse(JSON.stringify(window.__SUIVI__));
    else {
      try { s = JSON.parse(localStorage.getItem(CLE) || localStorage.getItem(CLE_ANCIENNE)); } catch (e) { s = null; }
    }
    s = s || {};
    s.jours = s.jours || {};
    s.reglages = s.reglages || {};
    return s;
  }
  // Chaque jour du suivi et du planning garde l'heure de sa dernière modification (s.mt) : c'est ce qui permet
  // à la synchronisation entre appareils de garder la version la plus récente de chaque jour.
  var sy = { enCours: false, tim: 0, relance: 0, msg: '' };
  function empreintes(s) {
    var o = {}, p = (s.plan && s.plan.seances) || {};
    Object.keys(s.jours || {}).forEach(function (d) { o['j:' + d] = JSON.stringify(s.jours[d]); });
    Object.keys(p).forEach(function (d) { o['p:' + d] = JSON.stringify(p[d]); });
    return o;
  }
  function ecrireStore(s, brut) {
    if (!brut) {
      var av = empreintes(lireStore()), ap = empreintes(s), maintenant = Date.now();
      s.mt = s.mt || {};
      Object.keys(av).concat(Object.keys(ap)).forEach(function (k) { if (av[k] !== ap[k]) s.mt[k] = maintenant; });
      if (s.sync && s.sync.id) planifierSync();
    }
    if (pont && pont.sauvegarde) { window.__SUIVI__ = s; pont.sauvegarde.postMessage(JSON.stringify(s)); return; }
    try { localStorage.setItem(CLE, JSON.stringify(s)); } catch (e) { /* stockage indisponible */ }
  }
  function faitsDuJour() { return lireStore().jours[jour()] || []; }
  function estFait(cle) { return faitsDuJour().indexOf(cle) >= 0; }
  function marquer(cles, valeur) {
    var s = lireStore(), j = jour(), liste = s.jours[j] || [];
    cles.forEach(function (c) {
      var i = liste.indexOf(c);
      if (valeur && i < 0) liste.push(c);
      if (!valeur && i >= 0) liste.splice(i, 1);
    });
    s.jours[j] = liste;
    ecrireStore(s);
  }
  function reglages() {
    var r = lireStore().reglages;
    return { bips: r.bips !== false, voix: r.voixChoisie ? !!r.voix : true, voixChoisie: !!r.voixChoisie, mains: r.mains !== false, tic: !!r.tic, prepa: r.prepa || 10, voixGenre: r.voixGenre || 'f', voixNom: r.voixNom || '', vitesse: r.vitesse || 1, decrire: r.decrire !== false, materiel: r.materiel !== false };
  }
  // La voix est active par défaut ; dès que l'utilisateur la règle lui-même (voixChoisie), on respecte son choix.
  function enregistrerReglages(r) { var s = lireStore(), cur = reglages(); if (r.voix !== cur.voix) r.voixChoisie = true; s.reglages = r; ecrireStore(s); }
  function memoriserDerniere(id) { var s = lireStore(); if (s.derniere !== id) { s.derniere = id; ecrireStore(s); } }

  // ---------- 2. Utilitaires ----------
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pluriel(n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); }
  function duree(s) {
    s = Math.max(0, Math.round(s));
    if (s < 60) return s + ' s';
    var m = Math.round(s / 60);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
  }
  function chrono(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function hero(kicker, titreHtml, texte) {
    return '<div class="hero"><span class="raie"></span><div class="hero-kicker">' + kicker + '</div>' +
      '<h1>' + titreHtml + '</h1>' + (texte ? '<p>' + texte + '</p>' : '') + '</div>';
  }
  function section(nom) { return '<div class="sec-app"><div class="tag"><div>' + nom + '</div></div><div class="regle"></div></div>'; }
  var ICO = {
    sport: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 15V25M10 10V30M30 10V30M35 15V25M10 20H30"/></svg>',
    soins: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 33S7 25 7 15.5A6.5 6.5 0 0 1 20 12A6.5 6.5 0 0 1 33 15.5C33 25 20 33 20 33ZM13 20H17L19 16L22 24L24 20H27"/></svg>',
    etirements: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="9" r="3.5"/><path d="M20 14V25M8 18L20 14L32 18M20 25L13 35M20 25L27 35"/></svg>',
    relax: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 15H22A5 5 0 1 0 17 10M5 25H27A5 5 0 1 1 22 30M5 20H13"/></svg>',
    plan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7H20V20H4ZM4 11H20M8 4V8M16 4V8M9 15L11 17L15 13"/></svg>',
    gauche: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5L8 12L15 19"/></svg>',
    droite: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5L16 12L9 19"/></svg>',
    maison: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11L12 4L20 11V20H14V14H10V20H4Z"/></svg>',
    loupe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M16 16L21 21"/></svg>',
    aide: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5A2.5 2.5 0 1 1 12 12V14M12 17H12.01"/></svg>',
    sync: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11A8 8 0 0 1 18 6L20 8M20 4V8H16M20 13A8 8 0 0 1 6 18L4 16M4 20V16H8"/></svg>',
    telecharger: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4V15M7.5 10.5L12 15L16.5 10.5M5 19H19"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L19 12L8 19Z" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5V19M16 5V19"/></svg>',
    prec: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L10 12L18 18ZM6 6V18"/></svg>',
    suiv: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6L14 12L6 18ZM18 6V18"/></svg>',
    son: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9H8L13 5V19L8 15H4ZM16.5 8.5A5 5 0 0 1 16.5 15.5M19 6A8.5 8.5 0 0 1 19 18"/></svg>',
    muet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9H8L13 5V19L8 15H4ZM17 9L22 15M22 9L17 15"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18"/></svg>',
    pdf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3H14L19 8V21H7ZM14 3V8H19M10 13H16M10 17H16"/></svg>',
    chrono: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9V13L15 15M9 2H15"/></svg>'
  };

  // ---------- 3. Catalogue et colonne de gauche ----------
  function categorie(id) { return D.categories.filter(function (c) { return c.id === id; })[0] || null; }
  function fichesDe(cat) { return cat.groupes.reduce(function (a, g) { return a.concat(g.fiches); }, []); }
  // Matériel : si on n'en a pas, les fiches qui demandent de vrais haltères / élastiques sont masquées.
  function visible(id) { var f = D.fiches[id]; return !!f && (reglages().materiel || !(f.materiel >= 2)); }
  var MAT = ['Sans matériel', 'Matériel maison', 'Haltères · élastique'];
  function pastilleMat(f) { return f.categorie === 'sport' || f.categorie === 'soins' ? '<span class="mat mat' + (f.materiel || 0) + '">' + MAT[f.materiel || 0] + '</span>' : ''; }
  function boutonMateriel() {
    return '<label class="bascule bascule-mat"><input type="checkbox" data-mat' + (reglages().materiel ? ' checked' : '') + '><span class="b-ui" aria-hidden="true"></span>' +
      '<span><b>J\'ai du matériel</b><small>haltères, élastique, barre. Désactivé : on ne montre que les fiches sans matériel.</small></span></label>';
  }
  function etiquetteSeance(f) {
    var s = f.seance;
    if (s.mode === 'circuit') return s.effort + '″ / ' + s.recup + '″';
    if (s.mode === 'routine') return 'Enchaînement';
    return 'Séries';
  }
  function faitsFiche(id) { return faitsDuJour().filter(function (c) { return c.indexOf(id + '/') === 0; }).length; }

  function dessinerCote(actif) {
    // Une seule catégorie est dépliée (celle où l'on est) : la colonne reste courte.
    var h = '<a class="marque" href="#/"><span>FEEL</span> <b>GOOD</b></a>' +
      '<div class="cote-outils"><button type="button" class="cote-rech" data-c="recherche">' + ICO.loupe + '<span>Rechercher</span></button>' +
      '<a class="cote-plan" href="#/planning" data-onglet="planning">' + ICO.plan + '<span>Planning</span></a></div>';
    D.categories.forEach(function (c) {
      var ouvert = c.id === actif, n = fichesDe(c).filter(visible).length;
      h += '<div class="cote-cat' + (ouvert ? ' ouvert' : '') + '" data-cat="' + c.id + '"><a class="cote-titre" href="#/' + c.id + '">' + ICO[c.id] + '<span>' + c.nom + '</span><i class="cote-fl" aria-hidden="true"></i></a>';
      if (ouvert) c.groupes.forEach(function (g) {
        var ids = g.fiches.filter(visible); if (!ids.length) return;
        h += '<div class="cote-groupe">' + esc(g.nom) + '</div>';
        ids.forEach(function (id) {
          h += '<a class="cote-fiche" href="#/fiche/' + id + '" data-fiche="' + id + '">' + esc(D.fiches[id].nom) + '</a>';
        });
      });
      h += '</div>';
    });
    cote.innerHTML = h;
  }
  cote.addEventListener('click', function (e) { if (e.target.closest('[data-c="recherche"]')) ouvrirRecherche(); });

  // ---------- 4. Écrans ----------
  function suggestion() {
    var h = new Date().getHours();
    if (h >= 5 && h < 11) return { id: 'reveil', quand: 'Ce matin' };
    if (h >= 11 && h < 19) return { id: 'bureau', quand: 'Une pause' };
    return { id: 'coucher', quand: 'Ce soir' };
  }
  function carteFiche(f, grande) {
    var faits = faitsFiche(f.id);
    return '<a class="ligne' + (grande ? ' grande' : '') + '" data-cat="' + f.categorie + '" href="#/fiche/' + f.id + '">' +
      '<div class="pic">' + f.vignette + '</div>' +
      '<div class="ligne-txt"><div class="ligne-nom">' + esc(f.nom) + '</div>' +
      (f.titre.toLowerCase() !== f.nom.toLowerCase() ? '<div class="ligne-titre">' + esc(f.titre) + '</div>' : '') +
      '<div class="ligne-sous">' + (grande ? '' : pastilleMat(f)) + pluriel(f.exos, 'exercice') +
      (f.seance.mode === 'circuit' ? ' · <span class="puce">' + ICO.chrono + etiquetteSeance(f) + '</span>' : '') +
      (faits ? ' · <span class="ok">✓ ' + faits + ' aujourd\'hui</span>' : '') + '</div></div>' +
      '<span class="chevron" aria-hidden="true"></span></a>';
  }

  function ecranAccueil() {
    var faits = faitsDuJour().length, sug = suggestion(), der = lireStore().derniere;
    var h = '<div class="ecran">' +
      hero('Sport · Soins · Étirements · Relax', 'Feel <span>Good</span>', 'Choisis une fiche, touche un exercice pour le voir en grand, ou lance la séance guidée : le minuteur s\'occupe du rythme.');
    h += bandeauInstallation();
    var auj = lirePlan().plan.seances[jour()] || [];
    h += '<a class="tuile tuile-plan" href="#/planning"><div class="tuile-ico">' + ICO.plan + '</div><div><div class="tuile-nom">Planning</div><div class="tuile-accroche">' +
      (auj.length ? 'Aujourd\'hui : ' + auj.map(function (x) { return (x.fait ? '✓ ' : '') + (D.fiches[x.f] ? esc(D.fiches[x.f].nom) : ''); }).join(', ') : 'Programme tes séances ou laisse-toi guider') +
      '</div></div><span class="chevron" aria-hidden="true"></span></a>';
    h += '<div class="tuiles">' + D.categories.map(function (c) {
      var ids = fichesDe(c).filter(visible);
      return '<a class="tuile" data-cat="' + c.id + '" href="#/' + c.id + '"><div class="tuile-ico">' + ICO[c.id] + '</div>' +
        '<div><div class="tuile-nom">' + c.nom + '</div><div class="tuile-accroche">' + c.accroche + '</div>' +
        '<div class="tuile-detail">' + pluriel(ids.length, 'fiche') + ' · ' + c.groupes.filter(function (g) { return g.fiches.some(visible); }).map(function (g) { return g.nom; }).join(', ') + '</div></div>' +
        '<span class="chevron" aria-hidden="true"></span></a>';
    }).join('') + '</div>';
    if (faits) h += '<div class="stat"><b>' + faits + '</b><div><strong>' + (faits > 1 ? 'exercices faits' : 'exercice fait') + ' aujourd\'hui.</strong> Chaque séance compte !</div></div>';
    return h + '</div>';
  }

  var INTRO = {
    sport: ['Sport', 'Bouge <span>bien</span>', 'Échauffements, muscu, circuits chronométrés et course à pied.'],
    soins: ['Soins · tendinites', 'Rééduc <span>pas à pas</span>', 'Mobilité, renforcement doux et étirements · régularité avant intensité.'],
    etirements: ['Étirements', 'Gagne en <span>souplesse</span>', 'Des routines pour chaque moment de la journée, par zone du corps, et pour bien récupérer après l\'effort.'],
    relax: ['Relax · respiration', 'Respire, <span>relâche</span>', 'Calmer le stress, mieux dormir, travailler son souffle de sportif ou d\'apnéiste.']
  };
  function ecranCategorie(cat) {
    var t = INTRO[cat.id];
    var h = '<div class="ecran">' + hero(t[0], t[1], t[2]);
    if (cat.id === 'sport') h += '<div class="mat-choix">' + boutonMateriel() + '</div>';
    cat.groupes.forEach(function (g) {
      var ids = g.fiches.filter(visible); if (!ids.length) return;
      h += section(g.nom.toUpperCase()) + '<div class="liste">' + ids.map(function (id) { return carteFiche(D.fiches[id]); }).join('') + '</div>';
    });
    if (cat.id === 'soins') h += '<div class="avertissement">Ces fiches ne remplacent pas un avis médical : demande l\'avis de ton médecin et de ton kiné avant de commencer, et consulte si la douleur persiste ou s\'aggrave.</div>';
    return h + '</div>';
  }

  var courant = null; // fiche affichée
  function ecranFiche(f) {
    var tmp = document.createElement('div');
    tmp.innerHTML = f.html;
    var chips = Array.prototype.map.call(tmp.querySelectorAll('.sec .tag div'), function (t, i) {
      return '<button type="button" class="chip" data-aller="' + i + '">' + esc(t.textContent.trim().toLowerCase()) + '</button>';
    }).join('');
    return '<div class="outils"><div class="outils-in">' +
      '<div class="outils-btns"><button type="button" class="btn-seance" data-act="seance">' + ICO.play + '<span>Séance guidée</span><small>' + etiquetteSeance(f) + '</small></button>' +
      '<button type="button" class="btn-pdf" data-act="pdf" title="Exporter la fiche en PDF A4 (recto verso)">' + ICO.pdf + '<span>Exporter en PDF</span></button></div>' +
      '<div class="chips" aria-label="Aller à la section">' + chips + '</div></div></div>' +
      '<div class="fiche-page"><div class="fiche">' + f.html + '</div></div>';
  }

  // Exercices d'une fiche (dans l'ordre), avec leur section et leur clé de suivi « fiche/partie/n ».
  function listerExercices(racine, f) {
    var parIdx = {};
    return Array.prototype.map.call(racine.querySelectorAll('.card, .cardv, .mini'), function (el) {
      var part = el.closest('.fiche-part'), p = part ? part.dataset.part : '0';
      parIdx[p] = (parIdx[p] || 0);
      var q = function (s) { return el.querySelector(s); };
      var bloc = el.parentElement && el.parentElement.parentElement;
      var sec = bloc && bloc.querySelector(':scope > .sec .tag div');
      var dose = q('.dose') || q('.bc');
      return {
        el: el, cle: f.id + '/' + p + '/' + (parIdx[p]++),
        num: q('.num') ? q('.num').textContent.trim() : '',
        titre: q('.t') ? q('.t').textContent.trim() : 'Exercice',
        eq: q('.eq') ? q('.eq').textContent.trim() : '',
        desc: q('.d') ? q('.d').innerHTML : '', descTexte: q('.d') ? q('.d').textContent : '',
        dose: dose ? dose.textContent.trim() : '',
        svg: q('svg') ? q('svg').outerHTML : '',
        section: sec ? sec.textContent.trim() : '',
        mini: el.classList.contains('mini')
      };
    });
  }
  // Les cases de niveau de la fiche (Facile / Normal / Costaud, Débutant · 25 min…) ouvrent la séance guidée réglée sur ce niveau.
  function rendreNiveauxCliquables() {
    var s = courant.seance, noms = s.presets.concat(s.niveaux).map(function (n) { return n.nom.toLowerCase(); });
    if (!noms.length) return;
    Array.prototype.forEach.call(vue.querySelectorAll('.fiche-part div'), function (d) {
      var t = d.firstElementChild;
      if (!t || d.children.length > 4 || d.classList.contains('niveau-clic') || !t.textContent) return;
      var nom = t.textContent.trim().toLowerCase();
      if (noms.indexOf(nom) < 0 || d.querySelector('.card, .cardv, .mini')) return;
      d.classList.add('niveau-clic'); d.dataset.niveau = t.textContent.trim();
      d.setAttribute('role', 'button'); d.setAttribute('tabindex', '0');
      d.setAttribute('title', 'Régler la séance guidée sur ce niveau');
    });
  }
  function preparerExercices() {
    rendreNiveauxCliquables();
    var exos = listerExercices(vue, courant);
    exos.forEach(function (x, i) {
      x.el.classList.add('ex');
      x.el.dataset.ex = i;
      x.el.setAttribute('role', 'button');
      x.el.setAttribute('tabindex', '0');
      x.el.setAttribute('aria-label', x.titre + (estFait(x.cle) ? ' (fait)' : ''));
      x.el.classList.toggle('fait', estFait(x.cle));
    });
    courant.exercices = exos;
  }

  // ---------- 5. Fiche d'exercice (feuille) ----------
  var exoOuvert = -1, mini = { total: 0, reste: 0, t: null };
  function ouvrirExercice(i) {
    var x = courant.exercices[i];
    if (!x) return;
    arreterMini();
    exoOuvert = i;
    var d = lireDose(x.dose), dur = d.dur || 0, fait = estFait(x.cle);
    mini.total = mini.reste = dur;
    feuille.innerHTML =
      '<div class="f-corps fiche">' +
      '<div class="f-haut">' + (x.num ? '<span class="f-num">' + esc(x.num) + '</span>' : '') +
      '<span class="f-ou">' + esc(courant.nom) + (x.section ? ' · ' + esc(x.section.toLowerCase()) : '') + '</span>' +
      '<button type="button" class="f-fermer" data-f="fermer" aria-label="Fermer">' + ICO.x + '</button></div>' +
      '<div class="f-dessin">' + x.svg + (x.dose ? '<span class="f-dose">' + esc(x.dose) + '</span>' : '') + '</div>' +
      '<div><h2 class="f-titre" id="feuille-titre">' + esc(x.titre) + '</h2>' + (x.eq ? '<div class="f-eq">' + esc(x.eq) + '</div>' : '') + '</div>' +
      (x.desc ? '<p class="f-texte">' + x.desc + '</p>' : '') +
      (dur ? '<div class="minichrono"><div class="minichrono-temps" id="mc-temps">' + chrono(dur) + '</div>' +
        '<button type="button" class="go" data-f="mc" id="mc-go">Lancer</button>' +
        '<button type="button" data-f="mc-zero" aria-label="Remettre à zéro"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12A8 8 0 1 0 6.5 6.2M4 4V9H9"/></svg></button></div>' : '') +
      '<div class="f-actions">' +
      '<button type="button" class="btn" data-f="prec" aria-label="Exercice précédent"' + (i === 0 ? ' disabled' : '') + '><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5L8 12L15 19"/></svg></button>' +
      '<button type="button" class="btn plein" data-f="fait" aria-pressed="' + fait + '">' + (fait ? '✓ Fait aujourd\'hui' : 'Marquer comme fait') + '</button>' +
      '<button type="button" class="btn" data-f="suiv" aria-label="Exercice suivant"' + (i === courant.exercices.length - 1 ? ' disabled' : '') + '><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5L16 12L9 19"/></svg></button>' +
      '</div></div>';
    if (!feuille.open) feuille.showModal();
    feuille.scrollTop = 0;
  }
  feuille.addEventListener('close', function () { arreterMini(); if (courant) preparerExercices(); });
  feuille.addEventListener('click', function (e) {
    if (e.target === feuille) { feuille.close(); return; }
    var b = e.target.closest('[data-f]');
    if (!b) return;
    var a = b.dataset.f;
    if (a === 'fermer') feuille.close();
    else if (a === 'prec') ouvrirExercice(exoOuvert - 1);
    else if (a === 'suiv') ouvrirExercice(exoOuvert + 1);
    else if (a === 'fait') {
      var cle = courant.exercices[exoOuvert].cle, v = !estFait(cle);
      marquer([cle], v);
      b.setAttribute('aria-pressed', v);
      b.textContent = v ? '✓ Fait aujourd\'hui' : 'Marquer comme fait';
    } else if (a === 'mc') { if (mini.t) arreterMini(); else lancerMini(); }
    else if (a === 'mc-zero') { arreterMini(); mini.reste = mini.total; afficherMini(); }
  });
  function afficherMini() {
    var t = $('mc-temps'), go = $('mc-go');
    if (!t) return;
    t.textContent = mini.reste > 0 ? chrono(mini.reste) : 'Bravo !';
    go.textContent = mini.t ? 'Pause' : (mini.reste <= 0 ? 'Encore' : (mini.reste < mini.total ? 'Reprendre' : 'Lancer'));
  }
  function lancerMini() {
    son.init();
    if (mini.reste <= 0) mini.reste = mini.total;
    var fin = Date.now() + mini.reste * 1000, dernier = Math.ceil(mini.reste);
    mini.t = setInterval(function () {
      mini.reste = Math.max(0, (fin - Date.now()) / 1000);
      var s = Math.ceil(mini.reste);
      if (s !== dernier) { dernier = s; if (s > 0 && s <= 3 && reglages().bips) son.bip(660, 0.09); }
      if (mini.reste <= 0) { arreterMini(); if (reglages().bips) son.fin(); }
      afficherMini();
    }, 100);
    afficherMini();
  }
  function arreterMini() { if (mini.t) clearInterval(mini.t); mini.t = null; afficherMini(); }

  // ---------- 6. Séance guidée ----------
  // 6a. Lecture d'une dose : « 3 × 10–12 », « 3–5 × 30 S », « 30 S / CÔTÉ », « 1–2 MIN », « 2 × 20 M »…
  function lireDose(dose) {
    var d = String(dose || '').toUpperCase().replace(/\s+/g, ' ').trim();
    var r = { texte: dose || '', series: 1, dur: 0, reps: '', cote: '' };
    var c = /\/ ?(CÔTÉ|BRAS|JAMBE|PIED)\b/.exec(d);
    if (c) r.cote = c[1].toLowerCase();
    var m = /^(\d+)(?:\s*[–-]\s*\d+)?\s*×\s*(.+)$/.exec(d), reste = d;
    if (m) { r.series = parseInt(m[1], 10); reste = m[2]; }
    var s = /^(\d+) SÉRIES?$/.exec(d);
    if (s) { r.series = parseInt(s[1], 10); reste = ''; }
    var t = /(\d+)(?:\s*[–-]\s*\d+)?\s*(MIN|S)\b/.exec(reste);
    if (t) r.dur = parseInt(t[1], 10) * (t[2] === 'MIN' ? 60 : 1);
    else r.reps = reste.toLowerCase();
    return r;
  }
  // Respiration guidée : « Inspire 5 s, expire 5 s », « inspire 4 s, bloque 4 s, expire 4 s, bloque 4 s ».
  function lireSouffle(texte) {
    var phases = [], re = /(inspire|bloque|expire)\s+(\d+)\s*s/gi, m;
    while ((m = re.exec(texte))) phases.push({ nom: m[1].toLowerCase(), dur: parseInt(m[2], 10) });
    return phases.length >= 2 ? phases : null;
  }
  function cycleDuree(ph) { return ph.reduce(function (a, p) { return a + p.dur; }, 0); }
  var COTES = { 'côté': ['Côté gauche', 'Côté droit'], bras: ['Bras gauche', 'Bras droit'], jambe: ['Jambe gauche', 'Jambe droite'], pied: ['Pied gauche', 'Pied droit'] };

  // 6b. Construction des étapes : prépa, effort (chronométré), manuel (« Terminé »), repos, transition.
  function construireEtapes(f, exos, cfg) {
    var E = [], mode = f.seance.mode;
    if (!exos.length) return E;
    E.push({ type: 'prepa', dur: cfg.prepa, x: exos[0], label: 'Prépare-toi' });
    var circuit = [], autres = exos;
    if (mode === 'circuit') {
      circuit = exos.filter(function (x) { var d = lireDose(x.dose); return !x.mini && d.dur === f.seance.effort; });
      autres = exos.filter(function (x) { return circuit.indexOf(x) < 0; });
      for (var t = 1; t <= cfg.tours; t++) {
        circuit.forEach(function (x, i) {
          E.push({ type: 'effort', dur: f.seance.effort, x: x, label: 'Tour ' + t + '/' + cfg.tours + ' · exo ' + (i + 1) + '/' + circuit.length, tour: t });
          if (i < circuit.length - 1) E.push({ type: 'repos', dur: f.seance.recup, x: circuit[i + 1], label: 'Récup' });
          else if (t < cfg.tours) E.push({ type: 'repos', dur: f.seance.pauseTour, x: circuit[0], label: 'Pause avant le tour ' + (t + 1) });
        });
      }
    }
    autres.forEach(function (x, i) {
      var routine = mode !== 'series' || x.mini;
      if (i > 0 || circuit.length) {
        var apresMini = i > 0 && autres[i - 1].mini && !x.mini;   // après l'échauffement : on enchaîne, pas de repos
        if (routine || apresMini) E.push({ type: 'transition', dur: 8, x: x, label: 'Mets-toi en place' });
        else E.push({ type: 'repos', dur: cfg.repos, x: x, label: 'Repos' });
      }
      var d = lireDose(x.dose), souffle = lireSouffle(x.descTexte);
      if (souffle && !d.dur) {
        var n = parseInt(d.reps, 10);
        if (/CYCLE|TOUR/i.test(d.reps) && n) { d.dur = n * cycleDuree(souffle); d.reps = ''; }
      }
      for (var s = 1; s <= d.series; s++) {
        var serie = d.series > 1 ? 'Série ' + s + '/' + d.series : '';
        if (d.dur) {
          var cotes = d.cote ? COTES[d.cote] : [''];
          cotes.forEach(function (c, j) {
            if (j > 0) E.push({ type: 'transition', dur: 5, x: x, label: 'Change de ' + d.cote });
            E.push({ type: 'effort', dur: d.dur, x: x, label: [serie, c].filter(Boolean).join(' · '), souffle: souffle });
          });
        } else {
          E.push({ type: 'manuel', dur: 0, x: x, label: serie, reps: d.reps || d.texte.toLowerCase(), estime: routine ? 30 : 40 });
        }
        if (s < d.series) E.push({ type: 'repos', dur: routine ? (d.dur && d.dur <= 10 ? 3 : 10) : cfg.repos, x: x, label: 'Repos' });
      }
    });
    E.push({ type: 'fin', dur: 0, label: 'Bravo' });
    return E;
  }
  function dureeEstimee(E) { return E.reduce(function (a, e) { return a + (e.dur || e.estime || 0); }, 0); }

  // 6c. Écran de réglage avant de lancer
  var prep = null; // { f, exos, choix:Set d'index, tours, repos }
  function ouvrirReglage(nomNiveau) {
    var f = courant, s = f.seance, exos = courant.exercices;
    var exclus = function (x) { return s.exclure.indexOf(x.section) >= 0; };
    var choix = {};
    var niveauDefaut = s.niveaux.length ? s.niveaux[Math.min(1, s.niveaux.length - 1)] : null;
    if (s.presets.length) {
      s.presets[0].nums.forEach(function (n) { exos.forEach(function (x, i) { if (x.num === n) choix[i] = true; }); });
      exos.forEach(function (x, i) { if (x.mini) choix[i] = true; });   // échauffement et retour au calme inclus
    } else if (niveauDefaut && niveauDefaut.n) {
      exos.forEach(function (x, i) { if (!x.mini && !exclus(x) && i < niveauDefaut.n) choix[i] = true; });
    } else {
      exos.forEach(function (x, i) { if (!exclus(x)) choix[i] = true; });
    }
    prep = { f: f, exos: exos, choix: choix, tours: niveauDefaut && niveauDefaut.tours ? niveauDefaut.tours : 2, repos: s.repos, niveau: niveauDefaut ? niveauDefaut.nom : (s.presets[0] ? s.presets[0].nom : '') };
    if (nomNiveau) {
      var o = s.presets.concat(s.niveaux).filter(function (n) { return n.nom.toLowerCase() === nomNiveau.toLowerCase(); })[0];
      if (o) appliquerNiveau(o);
    }
    dessinerReglage();
    reglage.showModal();
  }
  function appliquerNiveau(o) {
    prep.niveau = o.nom;
    if (o.tours) prep.tours = o.tours;
    if (o.nums) { prep.choix = {}; prep.exos.forEach(function (x, i) { if (x.mini || o.nums.indexOf(x.num) >= 0) prep.choix[i] = true; }); }
    if (o.n) { prep.choix = {}; prep.exos.forEach(function (x, i) { if (!x.mini && i < o.n) prep.choix[i] = true; }); }
  }
  function dessinerReglage() {
    var f = prep.f, s = f.seance, r = reglages();
    var desc = s.mode === 'circuit' ? s.effort + ' s d\'effort, ' + s.recup + ' s de récup, ' + duree(s.pauseTour) + ' de pause entre les tours.'
      : s.mode === 'routine' ? 'Les exercices s\'enchaînent : le minuteur tient chaque position pour toi, avec le changement de côté.'
        : 'Les positions tenues sont chronométrées ; pour les répétitions, appuie sur « Terminé » et le repos démarre tout seul.';
    var h = '<div class="f-corps rg"><div class="f-haut"><span class="f-ou">Séance guidée</span>' +
      '<button type="button" class="f-fermer" data-r="fermer" aria-label="Fermer">' + ICO.x + '</button></div>' +
      '<h2 class="f-titre" id="reglage-titre">' + esc(f.nom) + '</h2><p class="rg-desc">' + desc + '</p>';
    // Niveaux et séances types
    var opts = s.presets.map(function (p) { return { nom: p.nom, nums: p.nums }; }).concat(s.niveaux.map(function (n) { return n; }));
    if (opts.length) {
      h += '<div class="rg-bloc"><div class="rg-lab">' + (s.presets.length ? 'Séance type' : 'Niveau') + '</div><div class="seg">' + opts.map(function (o, i) {
        var detail = o.tours ? pluriel(o.tours, 'tour') : o.n ? o.n + ' exos' : o.nums ? o.nums.join(' · ') : '';
        return '<button type="button" data-r="niveau" data-i="' + i + '" aria-pressed="' + (prep.niveau === o.nom) + '"><b>' + esc(o.nom) + '</b><small>' + detail + '</small></button>';
      }).join('') + '</div></div>';
    }
    if (s.mode === 'circuit') {
      h += '<div class="rg-bloc"><div class="rg-lab">Tours</div><div class="pas"><button type="button" data-r="tours" data-d="-1" aria-label="Un tour de moins">−</button><b>' + prep.tours + '</b><button type="button" data-r="tours" data-d="1" aria-label="Un tour de plus">+</button></div></div>';
    }
    if (s.mode === 'series') {
      h += '<div class="rg-bloc"><div class="rg-lab">Repos entre les séries</div><div class="seg">' + [30, 45, 60, 75, 90].map(function (v) {
        return '<button type="button" data-r="repos" data-v="' + v + '" aria-pressed="' + (prep.repos === v) + '"><b>' + v + ' s</b></button>';
      }).join('') + '</div></div>';
    }
    // Liste des exercices
    var sec = null;
    h += '<div class="rg-bloc"><div class="rg-lab">Exercices <button type="button" class="lien" data-r="tout">tout</button> · <button type="button" class="lien" data-r="rien">aucun</button></div><div class="rg-liste">';
    prep.exos.forEach(function (x, i) {
      if (x.section !== sec) { sec = x.section; h += '<div class="rg-sec">' + esc((sec || 'Exercices').toLowerCase()) + '</div>'; }
      h += '<label class="rg-exo"><input type="checkbox" data-r="exo" data-i="' + i + '"' + (prep.choix[i] ? ' checked' : '') + '>' +
        '<span class="rg-num">' + esc(x.num || '·') + '</span><span class="rg-nom">' + esc(x.titre) + '</span><span class="rg-dose">' + esc(x.dose) + '</span></label>';
    });
    h += '</div></div>';
    // Sons
    h += '<div class="rg-bloc"><div class="rg-lab">Sans regarder l\'écran</div><div class="bascules">' +
      bascule('voix', 'Voix', 'annonce l\'exercice, « dix secondes », « à mi-parcours »', r.voix) +
      bascule('bips', 'Bips', '3-2-1 avant chaque changement, bip long au départ', r.bips) +
      bascule('mains', 'Mains libres', 'les exercices en répétitions avancent seuls (≈ 3 s la répétition)', r.mains) +
      bascule('decrire', 'Décrire l\'exercice', 'lit la description une fois, au premier passage', r.decrire) +
      bascule('tic', 'Tic-tac', 'une pulsation par seconde pendant l\'effort', r.tic) + '</div>' +
      '<div class="rg-sons"><button type="button" class="btn" data-r="test">' + ICO.son + ' Tester le son</button>' +
      '<button type="button" class="lien" data-r="voixchoix">Choisir la voix (féminine ou masculine)…</button></div>' +
      '<p class="rg-note">iPhone : si tu n\'entends rien, monte le volume et vérifie que le commutateur latéral n\'est pas en mode silence.</p></div>';
    var E = construireEtapes(f, choisis(), { prepa: r.prepa, tours: prep.tours, repos: prep.repos });
    var n = choisis().length;
    h += '<div class="rg-pied"><div class="rg-total">' + (n ? '≈ ' + duree(dureeEstimee(E)) + '<small>' + pluriel(n, 'exercice') + '</small>' : '<small>Choisis au moins un exercice</small>') + '</div>' +
      '<button type="button" class="btn plein go-seance" data-r="go"' + (n ? '' : ' disabled') + '>' + ICO.play + ' C\'est parti</button></div></div>';
    var y = reglage.scrollTop;
    reglage.innerHTML = h;
    reglage.scrollTop = y;
  }
  function bascule(cle, nom, detail, on) {
    return '<label class="bascule"><input type="checkbox" data-r="son" data-k="' + cle + '"' + (on ? ' checked' : '') + '><span class="b-ui" aria-hidden="true"></span><span><b>' + nom + '</b><small>' + detail + '</small></span></label>';
  }
  function choisis() { return prep.exos.filter(function (x, i) { return prep.choix[i]; }); }
  reglage.addEventListener('click', function (e) {
    if (e.target === reglage) { reglage.close(); return; }
    var b = e.target.closest('[data-r]');
    if (!b || b.tagName === 'INPUT') return;
    var a = b.dataset.r, s = prep.f.seance;
    if (a === 'fermer') { reglage.close(); return; }
    if (a === 'niveau') {
      var opts = s.presets.concat(s.niveaux), o = opts[+b.dataset.i];
      appliquerNiveau(o);
    } else if (a === 'tours') { prep.tours = Math.min(8, Math.max(1, prep.tours + (+b.dataset.d))); prep.niveau = ''; }
    else if (a === 'repos') prep.repos = +b.dataset.v;
    else if (a === 'tout') { prep.exos.forEach(function (x, i) { prep.choix[i] = true; }); prep.niveau = ''; }
    else if (a === 'rien') { prep.choix = {}; prep.niveau = ''; }
    else if (a === 'voixchoix') { ouvrirVoix(); return; }
    else if (a === 'test') { son.init(); son.silence(); debloquerVoix(); son.effort(); parler('Voici ta voix. Trois, deux, un : les bips te préviennent avant chaque changement.'); return; }
    else if (a === 'go') { reglage.close(); demarrer(); return; }
    dessinerReglage();
  });
  reglage.addEventListener('change', function (e) {
    var b = e.target;
    if (b.dataset.r === 'exo') { prep.choix[+b.dataset.i] = b.checked; prep.niveau = ''; }
    if (b.dataset.r === 'son') { var r = reglages(); r[b.dataset.k] = b.checked; enregistrerReglages(r); if (b.checked) { son.init(); son.bip(880, 0.08); } }
    dessinerReglage();
  });

  // 6d. Sons et voix
  var son = {
    ctx: null,
    init: function () {
      try {
        if (!this.ctx) { var C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); }
        if (this.ctx.state === 'suspended') this.ctx.resume();
      } catch (e) { this.ctx = null; }
    },
    bip: function (freq, dur, vol, quand) {
      if (!this.ctx) return;
      var c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + (quand || 0);
      o.type = 'sine'; o.frequency.value = freq; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.02);
    },
    // Sur iPhone, le commutateur « silence » coupe les bips : lire un son muet en boucle les remet dans le canal média.
    silence: function () {
      try {
        if (this.audio) { this.audio.play(); return; }
        var n = 8000, b = new ArrayBuffer(44 + n), v = new DataView(b), w = function (o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
        w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
        v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
        for (var i = 0; i < n; i++) v.setUint8(44 + i, 128);
        var a = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); a.loop = true; a.volume = 0.01; a.setAttribute('playsinline', '');
        this.audio = a; a.play().catch(function () { /* refusé */ });
      } catch (e) { /* non disponible */ }
    },
    tic: function () { this.bip(1500, 0.03, 0.08); },
    effort: function () { this.bip(880, 0.12); this.bip(1175, 0.25, 0.3, 0.14); },
    repos: function () { this.bip(523, 0.3, 0.25); },
    fin: function () { [0, 0.18, 0.36].forEach(function (q, i) { son.bip([784, 988, 1319][i], 0.22, 0.3, q); }); }
  };
  function eveil(on) {   // empêche la mise en veille de l'écran pendant la séance
    if (pont && pont.eveil) { pont.eveil.postMessage(on ? 'on' : 'off'); return; }
    try {
      if (on && navigator.wakeLock && !eveil.verrou) navigator.wakeLock.request('screen').then(function (l) { eveil.verrou = l; }, function () { /* refusé */ });
      if (!on && eveil.verrou) { eveil.verrou.release(); eveil.verrou = null; }
    } catch (e) { /* non disponible */ }
  }

  // 6e. Lecteur de séance
  var S = null; // { f, E, i, fin, reste, pause, debut, faits:Set, dernierSec }
  function demarrer() {
    var r = reglages();
    son.init(); son.silence(); debloquerVoix();
    var E = construireEtapes(prep.f, choisis(), { prepa: r.prepa, tours: prep.tours, repos: prep.repos });
    S = { f: prep.f, E: E, i: -1, debut: Date.now(), faits: {}, dits: {}, pause: false, t: null };
    dlgSeance.dataset.cat = prep.f.categorie;
    dlgSeance.showModal();
    eveil(true);
    aller(0);
    S.t = setInterval(tick, 100);
  }
  function etape() { return S.E[S.i]; }
  function aller(i) {
    if (!S) return;
    // L'exercice d'un effort ou d'une étape manuelle qu'on quitte en avançant compte comme fait.
    var avant = etape();
    if (avant && i > S.i && (avant.type === 'effort' || avant.type === 'manuel')) S.faits[avant.x.cle] = true;
    S.i = Math.max(0, Math.min(S.E.length - 1, i));
    var e = etape();
    if (e.type === 'manuel' && reglages().mains) {   // mains libres : les répétitions sont chronométrées (≈ 3 s l'une)
      var nb = (String(e.reps).match(/\d+/g) || []).map(Number), n = nb.length ? Math.max.apply(null, nb) : 0;
      if (/jambe|côté|bras|pied/i.test(e.reps)) n *= 2;
      e.auto = true; e.dur = n ? Math.min(90, Math.max(20, Math.round(n * 3 + 6))) : e.estime;
    }
    S.pause = false;
    S.reste = e.dur;
    S.fin = Date.now() + e.dur * 1000;
    S.ecoule0 = Date.now();
    S.dernierSec = Math.ceil(e.dur);
    S.phase = -1; S.dernierVoc = -1;
    dessinerSeance();
    var r = reglages();
    if (e.type === 'fin') { terminer(); return; }
    if (r.bips) { if (e.type === 'effort') son.effort(); else if (e.type === 'repos' || e.type === 'transition') son.repos(); else if (e.type === 'manuel') son.bip(880, 0.15); }
    annoncer(e);
  }
  // Voix spéciales : certaines fiches ont leurs propres répliques (clin d'œil pour un copain).
  var REPLIQUES = {
    'corps-guerrier': {
      debut: 'Garde à vous, Aurélien ! Ici ton sergent. Mission du jour : le haut du corps. Une barre, deux chaises, zéro excuse. Premier exercice : ',
      exo: [
        'A comme archer. Vise juste, Aurélien : l\'ennemi ne fait pas de pompes.',
        'U comme underhand. Menton au-dessus de la barre, sinon ça ne compte pas. Le sergent regarde.',
        'R comme rowing. Tire comme si c\'était la dernière baguette de la boulangerie.',
        'É comme explosif. Décolle ces mains : la gravité, c\'est pour les civils.',
        'L comme L-sit. Bras tendus, jambes tendues, excuses interdites.',
        'I comme isométrie. Tiens bon. Un guerrier ne lâche pas la barre, même pour répondre au téléphone.',
        'E comme épuisement. Les dips, c\'est l\'heure de vérité. Les chaises sont solides. Toi, on verra.',
        'N comme négatives. Descends en cinq secondes. Oui, c\'est long. C\'est le but.'],
      tour: ['Encore ! Un guerrier ne compte pas, il enchaîne.', 'La fatigue, c\'est dans la tête, Aurélien. Et un peu dans les triceps.',
        'Tu as déjà fait pire. Peut-être.', 'Le sergent est fier. Il ne le dira jamais.', 'Pas de pitié, pas de pause café.'],
      milieu: ['Plus que la moitié, Aurélien !', 'Tiens bon, soldat !', 'La douleur est temporaire, la fierté est éternelle.',
        'Respire, guerrier, respire !', 'Ne regarde pas le chrono, regarde l\'ennemi.'],
      repos: ['Repos, soldat. Respire.', 'Vite fait, on ne traîne pas.', 'Secoue les bras, Aurélien.', 'Bois une gorgée. Une gorgée, pas la bouteille.'],
      pause: ['Fin du tour. Une minute de repos, pas de négociation.', 'Tour terminé. Aurélien, tu es toujours vivant ? Parfait. On repart.'],
      fin: 'Mission accomplie, Aurélien. Rompez ! Tu peux relâcher les épaules. Enfin, presque. La douleur est temporaire, la fierté est éternelle. Bravo, guerrier !',
      titreFin: 'Mission <span>accomplie</span>', texteFin: 'Rompez, Aurélien ! La douleur est temporaire, la fierté est éternelle.'
    }
  };
  function repliques() { return S && S.f && REPLIQUES[S.f.id] || null; }
  function nomVocal(x) { return x.titre.replace(/^[A-ZÉ] · /, ''); }
  function alea(liste) { S.cptRep = (S.cptRep || 0) + 1; return liste[S.cptRep % liste.length]; }

  function annoncer(e) {
    var d = lireDose(e.x.dose), R = repliques();
    if (R) {
      if (e.type === 'prepa') { parler(R.debut + nomVocal(e.x)); return; }
      if (e.type === 'repos') { parler((e.label.indexOf('Pause') === 0 ? alea(R.pause) : alea(R.repos)) + ' Ensuite : ' + nomVocal(e.x)); return; }
      var avantR = S.E[S.i - 1], k = /exo (\d+)/.exec(e.label || '');
      if (e.type === 'effort' && k && !(avantR && avantR.type === 'transition')) {
        var blague = (e.tour || 1) === 1 ? R.exo[(parseInt(k[1], 10) - 1) % R.exo.length] : alea(R.tour);
        parler(nomVocal(e.x) + ', ' + vocal(e.dur) + '. ' + blague + ' ' + premiereDescription(e.x, e.dur));
        return;
      }
    }
    if (e.type === 'prepa') parler('Prépare-toi. Premier exercice : ' + e.x.titre);
    else if (e.type === 'effort') {
      var avant = S.E[S.i - 1];
      if (avant && avant.type === 'transition' && /^Change/.test(avant.label)) parler(e.label.split(' · ').pop());   // 2e côté
      else parler(e.x.titre + ', ' + vocal(e.dur) + '. ' + premiereDescription(e.x, e.dur));
    }
    else if (e.type === 'manuel') parler(e.x.titre + (e.label ? ', ' + e.label.replace('/', ' sur ') : '') + (e.reps ? ', ' + e.reps.replace('–', ' à ').replace('/', 'par') : '') + '. ' + premiereDescription(e.x, 0) + (e.auto ? ' Je te laisse ' + vocal(e.dur) + '.' : ''));
    else if (e.type === 'repos') parler((e.label === 'Récup' ? 'Récup' : e.label) + '. Ensuite : ' + e.x.titre);
    else if (e.type === 'transition') parler(e.label);
    return d;
  }
  function premiereDescription(x, dur) {   // la description n'est lue qu'au premier passage
    if (!reglages().decrire || S.dits[x.cle]) return '';
    S.dits[x.cle] = true;
    return texteDescription(x, dur);
  }
  function vocal(s) { return s >= 60 && s % 60 === 0 ? (s / 60) + (s === 60 ? ' minute' : ' minutes') : s + ' secondes'; }
  function tick() {
    if (!S || S.pause) return;
    var e = etape(), r = reglages();
    if (!e || e.type === 'fin') return;
    if (e.type === 'manuel' && !e.auto) { majTemps(); return; }
    S.reste = Math.max(0, (S.fin - Date.now()) / 1000);
    var sec = Math.ceil(S.reste);
    if (sec !== S.dernierSec) {
      S.dernierSec = sec;
      if (r.bips && sec > 0 && sec <= 3 && e.dur >= 5) son.bip(660, 0.13, 0.45);
      else if (r.tic && e.type === 'effort' && sec > 0 && !e.souffle) son.tic();
    }
    if (e.souffle) majSouffle(e);
    // Repères parlés pour ne pas avoir à regarder l'écran : mi-parcours et « dix secondes ».
    if (sec !== S.dernierVoc && r.voix && (e.type === 'effort' || e.auto) && !e.souffle) {
      if (sec === 10 && e.dur >= 30) { S.dernierVoc = sec; parler('Dix secondes', true); }
      else if (sec === Math.round(e.dur / 2) && e.dur >= 40 && !repliques()) { S.dernierVoc = sec; parler('À mi-parcours', true); }
    }
    var R = repliques();
    if (R && e.type === 'effort' && !e.mid && e.dur >= 30 && S.reste <= e.dur / 2) { e.mid = true; parler(alea(R.milieu), true); }
    majTemps();
    if (S.reste <= 0) aller(S.i + 1);
  }
  function basculerPause() {
    if (!S) return;
    var e = etape();
    if (e.type === 'manuel') { aller(S.i + 1); return; }
    S.pause = !S.pause;
    if (!S.pause) S.fin = Date.now() + S.reste * 1000;
    dessinerSeance();
  }
  // Respiration : texte et cercle qui suivent les phases (inspire / bloque / expire).
  function majSouffle(e) {
    var ecoule = e.dur - S.reste, cyc = cycleDuree(e.souffle), t = ecoule % cyc, k = 0;
    while (k < e.souffle.length - 1 && t >= e.souffle[k].dur) { t -= e.souffle[k].dur; k++; }
    var ph = e.souffle[k], el = $('sc-souffle');
    if (!el) return;
    if (S.phase !== k) {
      S.phase = k;
      el.textContent = ph.nom === 'inspire' ? 'Inspire' : ph.nom === 'expire' ? 'Expire' : 'Bloque';
      el.dataset.phase = ph.nom;
      el.style.transitionDuration = ph.dur + 's';
      if (reglages().bips) son.bip(ph.nom === 'inspire' ? 523 : ph.nom === 'expire' ? 392 : 440, 0.25, 0.15);
    }
  }

  function dessinerSeance() {
    var e = etape(), f = S.f, r = reglages();
    if (e.type === 'fin') return;
    var suiv = null;
    for (var k = S.i + 1; k < S.E.length; k++) {
      if ((S.E[k].type === 'effort' || S.E[k].type === 'manuel') && S.E[k].x !== e.x) { suiv = S.E[k]; break; }
    }
    var restant = dureeEstimee(S.E.slice(S.i + 1)) + (e.dur ? S.reste : 0);
    var nbEff = S.E.filter(function (x) { return x.type === 'effort' || x.type === 'manuel'; }).length;
    var faitEff = S.E.slice(0, S.i).filter(function (x) { return x.type === 'effort' || x.type === 'manuel'; }).length;
    var PH = { prepa: 'Prépare-toi', effort: e.souffle ? 'Respire' : f.seance.mode === 'routine' ? 'En place' : 'Effort', manuel: e.auto ? 'Répétitions' : 'À ton rythme', repos: e.label === 'Récup' ? 'Récup' : 'Repos', transition: 'Transition' };
    var phase = e.type === 'repos' && e.label !== 'Récup' && e.label !== 'Repos' ? e.label : PH[e.type];
    var x = e.x;
    var h = '<div class="sc" data-type="' + e.type + '"' + (S.pause ? ' data-pause="1"' : '') + '>' +
      '<div class="sc-haut"><div class="sc-fiche"><b>' + esc(f.nom) + '</b><span>' + faitEff + '/' + nbEff + ' · reste ≈ ' + duree(restant) + '</span></div>' +
      '<button type="button" class="sc-ic" data-s="son" aria-label="' + (r.bips ? 'Couper les sons' : 'Activer les sons') + '" title="Sons (S)">' + (r.bips || r.voix ? ICO.son : ICO.muet) + '</button>' +
      '<button type="button" class="sc-ic" data-s="quitter" aria-label="Quitter la séance" title="Quitter (Échap)">' + ICO.x + '</button></div>' +
      '<div class="sc-barre"><i style="width:' + Math.round(100 * S.i / (S.E.length - 1)) + '%"></i></div>' +
      '<div class="sc-corps">' +
      '<div class="sc-dessin">' + x.svg + '</div>' +
      '<div class="sc-info">' +
      '<div class="sc-phase">' + esc(phase) + (e.label && e.type !== 'repos' && e.type !== 'prepa' && e.type !== 'transition' ? '<span>' + esc(e.label) + '</span>' : '') + '</div>' +
      (e.type === 'repos' || e.type === 'prepa' ? '<div class="sc-ensuite">' + (e.type === 'prepa' ? 'Premier exercice' : 'Ensuite') + '</div>' : '') +
      '<h2 class="sc-titre">' + esc(x.titre) + '</h2>' +
      (e.type === 'manuel' ? '<div class="sc-reps">' + esc(e.reps) + '</div>' : '') +
      (e.souffle ? '<div class="sc-souffle-zone"><div class="sc-souffle" id="sc-souffle" data-phase="">…</div></div>' : '') +
      '<div class="sc-temps" id="sc-temps"></div>' +
      (x.desc ? '<p class="sc-desc">' + x.desc + '</p>' : '') +
      '</div></div>' +
      '<div class="sc-bas"><div class="sc-suiv">' + (suiv && e.type !== 'repos' && e.type !== 'prepa' ? 'Ensuite : <b>' + esc(suiv.x.titre) + '</b>' : '') + '</div>' +
      '<div class="sc-cmd">' +
      '<button type="button" class="sc-ic" data-s="prec" aria-label="Étape précédente" title="Précédent (←)"' + (S.i === 0 ? ' disabled' : '') + '>' + ICO.prec + '</button>' +
      (e.type === 'manuel'
        ? '<button type="button" class="sc-go" data-s="pause" title="Espace">✓ Terminé</button>'
        : '<button type="button" class="sc-go" data-s="pause" aria-label="' + (S.pause ? 'Reprendre' : 'Pause') + '" title="Espace">' + (S.pause ? ICO.play + ' Reprendre' : ICO.pause + ' Pause') + '</button>') +
      '<button type="button" class="sc-ic" data-s="suiv" aria-label="Étape suivante" title="Suivant (→)">' + ICO.suiv + '</button>' +
      '</div></div>' +
      '<div class="sc-confirm" id="sc-confirm" hidden><div><b>Arrêter la séance ?</b><p>Les exercices déjà faits restent cochés.</p>' +
      '<div class="sc-cmd"><button type="button" class="btn" data-s="rester">Continuer</button><button type="button" class="btn plein" data-s="arreter">Arrêter</button></div></div></div>' +
      '</div>';
    dlgSeance.innerHTML = h;
    majTemps();
  }
  function majTemps() {
    var el = $('sc-temps'), e = etape();
    if (!el || !e) return;
    if (e.type === 'manuel' && !e.auto) { el.innerHTML = '<span class="sc-chrono-up">' + chrono((Date.now() - S.ecoule0) / 1000) + '</span>'; return; }
    var p = e.dur ? Math.max(0, Math.min(1, S.reste / e.dur)) : 0, R = 54, C = 2 * Math.PI * R;
    el.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="anneau-fond" cx="60" cy="60" r="' + R + '"/>' +
      '<circle class="anneau" cx="60" cy="60" r="' + R + '" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - p)).toFixed(1) + '"/></svg>' +
      '<span>' + chrono(S.reste) + '</span>';
  }
  function terminer() {
    clearInterval(S.t);
    eveil(false);
    var cles = Object.keys(S.faits);
    marquer(cles, true);
    planFait(S.f.id);
    if (reglages().bips) son.fin();
    var RF = repliques();
    parler(RF ? RF.fin : 'Séance terminée. Bravo !');
    var tps = (Date.now() - S.debut) / 1000;
    dlgSeance.innerHTML = '<div class="sc sc-final" data-type="fin"><div class="sc-bravo">' +
      '<div class="hero-kicker">' + esc(S.f.nom) + '</div><h2>' + (RF ? RF.titreFin : 'Bravo <span>!</span>') + '</h2>' +
      '<p>' + pluriel(cles.length, 'exercice') + ' en ' + duree(tps) + '. ' + (RF ? RF.texteFin : S.f.categorie === 'relax' ? 'Prends le temps de respirer.' : 'Pense à boire un verre d\'eau.') + '</p>' +
      '<div class="sc-cmd"><button type="button" class="btn plein" data-s="fermer">Terminer</button></div></div></div>';
  }
  function quitter() {
    if (!S) { dlgSeance.close(); return; }
    clearInterval(S.t);
    eveil(false);
    if (window.speechSynthesis) speechSynthesis.cancel();
    marquer(Object.keys(S.faits), true);
    S = null;
    if (dlgSeance.open) dlgSeance.close();
    if (courant) preparerExercices();
  }
  function demanderQuitter() {
    var e = S && etape();
    if (!S || !e || e.type === 'fin' || S.i === 0) { quitter(); return; }
    if (!S.pause) basculerPause();
    var c = $('sc-confirm'); if (c) c.hidden = false;
  }
  dlgSeance.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-s]');
    if (!b) return;
    var a = b.dataset.s;
    if (a === 'pause') basculerPause();
    else if (a === 'suiv') aller(S.i + 1);
    else if (a === 'prec') aller(S.i - 1);
    else if (a === 'son') { var r = reglages(), on = !(r.bips || r.voix); r.bips = on; r.voix = on; if (!on) { r.tic = false; } enregistrerReglages(r); if (on) son.bip(880, 0.08); dessinerSeance(); }
    else if (a === 'quitter') demanderQuitter();
    else if (a === 'rester') { $('sc-confirm').hidden = true; basculerPause(); }
    else if (a === 'arreter' || a === 'fermer') quitter();
  });
  dlgSeance.addEventListener('cancel', function (ev) { ev.preventDefault(); demanderQuitter(); });
  // Écouté sur le document : quand l'écran est redessiné, le bouton qui avait le focus disparaît.
  document.addEventListener('keydown', function (ev) {
    if (!S || !dlgSeance.open) return;
    if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); if (!$('sc-confirm') || $('sc-confirm').hidden) basculerPause(); }
    else if (ev.key === 'ArrowRight') aller(S.i + 1);
    else if (ev.key === 'ArrowLeft') aller(S.i - 1);
    else if (ev.key === 's' || ev.key === 'S') { var b = dlgSeance.querySelector('[data-s="son"]'); if (b) b.click(); }
  });

  // ---------- 6f. Voix : choix féminine / masculine, vitesse ----------
  var FEM = /amélie|amelie|audrey|aurélie|aurelie|marie|julie|hortense|denise|eloise|éloïse|céline|celine|claire|sandy|shelley|flo\b|léa|lea\b|chloé|virginie|paulina|sara|vivienne|google français|lucie|jolie/i;
  var MASC = /thomas|daniel|jacques|henri|paul\b|rocko|eddy|reed|grandpa|fred|antoine|rémy|remy|nicolas|claude|mathieu|guillaume|alain|bruno|julien|male|homme/i;
  function voixFr() {
    if (!window.speechSynthesis) return [];
    var l = speechSynthesis.getVoices().filter(function (v) { return /^fr/i.test(v.lang); });
    function note(v) { return (/premium|enhanced|améliorée|neural|natural/i.test(v.name) ? 20 : 0) + (/fr[-_]FR/i.test(v.lang) ? 5 : 0) + (v.localService ? 2 : 0) - (/compact|novelty|bad|whisper|zarvox|trinoids|cellos|bells|boing|organ|bubbles|jester|albert|grandma|grandpa|rocko/i.test(v.name) ? 50 : 0); }
    l.sort(function (a, b) { return note(b) - note(a); });
    return l.filter(function (v) { return note(v) > -20; });
  }
  function genreVoix(v) { return MASC.test(v.name) && !FEM.test(v.name) ? 'm' : FEM.test(v.name) ? 'f' : '?'; }
  function choisirVoix() {
    var r = reglages(), l = voixFr(), g = r.voixGenre;
    var nom = l.filter(function (v) { return v.name === r.voixNom; })[0];
    if (nom && genreVoix(nom) !== (g === 'f' ? 'm' : 'f')) return { v: nom, pitch: 1 };
    var ok = l.filter(function (v) { return genreVoix(v) === g; })[0];
    if (ok) return { v: ok, pitch: 1 };
    var autre = l.filter(function (v) { return genreVoix(v) === '?'; })[0] || l[0];
    return { v: autre, pitch: g === 'm' ? 0.78 : 1.08 };   // pas de voix de ce genre : on ajuste la hauteur
  }
  function debloquerVoix() {   // iPhone : la première parole doit partir d'un geste de l'utilisateur
    try { if (window.speechSynthesis) { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) { /* voix indisponible */ }
  }
  function parler(texte, doux) {
    if (!reglages().voix || !window.speechSynthesis) return;
    try {
      if (doux && speechSynthesis.speaking) return;
      var occupe = speechSynthesis.speaking || speechSynthesis.pending;
      if (occupe) speechSynthesis.cancel();
      var c = choisirVoix(), r = reglages();
      var u = new SpeechSynthesisUtterance(texte);
      u.lang = 'fr-FR'; u.rate = r.vitesse; u.pitch = c.pitch; u.volume = 1;
      if (c.v) { u.voice = c.v; u.lang = c.v.lang; }
      if (speechSynthesis.paused) speechSynthesis.resume();
      if (occupe) setTimeout(function () { speechSynthesis.speak(u); }, 60); else speechSynthesis.speak(u);
    } catch (e) { /* voix indisponible */ }
  }
  var dlgVoix = $('voix');
  function ouvrirVoix() { dessinerVoix(); if (!dlgVoix.open) dlgVoix.showModal(); }
  function dessinerVoix() {
    var r = reglages(), l = voixFr(), cur = choisirVoix();
    var h = '<div class="f-corps rg"><div class="f-haut"><span class="f-ou">Son et voix</span><button type="button" class="f-fermer" data-v="fermer" aria-label="Fermer">' + ICO.x + '</button></div>' +
      '<h2 class="f-titre">Une voix agréable</h2>' +
      '<div class="rg-bloc"><div class="rg-lab">Voix</div><div class="seg">' +
      '<button type="button" data-v="genre" data-g="f" aria-pressed="' + (r.voixGenre === 'f') + '"><b>Féminine</b></button>' +
      '<button type="button" data-v="genre" data-g="m" aria-pressed="' + (r.voixGenre === 'm') + '"><b>Masculine</b></button></div></div>';
    var liste = l.filter(function (v) { return genreVoix(v) === r.voixGenre || genreVoix(v) === '?'; });
    if (liste.length) {
      h += '<div class="rg-bloc"><div class="rg-lab">Choisir une voix</div><div class="voix-liste">' + liste.map(function (v, i) {
        var actif = cur.v && cur.v.name === v.name;
        return '<div class="voix-ligne"><button type="button" class="voix-nom" data-v="nom" data-i="' + i + '" aria-pressed="' + actif + '"><b>' + esc(v.name.replace(/\(.*\)/, '').trim()) + '</b><small>' + esc(v.lang) + (/premium|enhanced|améliorée/i.test(v.name) ? ' · haute qualité' : '') + '</small></button>' +
          '<button type="button" class="voix-ecoute" data-v="ecoute" data-i="' + i + '" aria-label="Écouter">' + ICO.play + '</button></div>';
      }).join('') + '</div></div>';
    }
    if (!l.length) h += '<p class="note">Aucune voix française n\'est installée sur cet appareil : les annonces vocales utiliseront la voix par défaut.</p>';
    else if (!liste.some(function (v) { return genreVoix(v) === r.voixGenre; })) h += '<p class="note">Pas de voix ' + (r.voixGenre === 'm' ? 'masculine' : 'féminine') + ' installée : la voix disponible est adaptée (plus ' + (r.voixGenre === 'm' ? 'grave' : 'aiguë') + ').</p>';
    h += '<div class="rg-bloc"><div class="rg-lab">Vitesse</div><div class="seg">' + [[0.85, 'Posée'], [1, 'Normale'], [1.15, 'Dynamique']].map(function (a) {
      return '<button type="button" data-v="vitesse" data-n="' + a[0] + '" aria-pressed="' + (Math.abs(r.vitesse - a[0]) < 0.01) + '"><b>' + a[1] + '</b></button>';
    }).join('') + '</div></div>' +
      '<div class="bascules">' + bascule('voix', 'Voix', 'annonce les exercices', r.voix) + bascule('decrire', 'Décrire l\'exercice', 'lit une fois la description au premier passage', r.decrire) + '</div>' +
      '<button type="button" class="btn plein" data-v="test">' + ICO.play + ' Écouter un exemple</button>' +
      '<p class="note">Pour des voix plus naturelles sur Mac : Réglages Système, Accessibilité, Contenu énoncé, Voix du système, puis télécharge une voix française « Premium » ou « Améliorée ». Elle apparaîtra ici.</p></div>';
    dlgVoix.innerHTML = h;
  }
  dlgVoix.addEventListener('click', function (e) {
    if (e.target === dlgVoix) { dlgVoix.close(); return; }
    var b = e.target.closest('[data-v]'); if (!b) return;
    var a = b.dataset.v, r = reglages();
    if (a === 'fermer') { dlgVoix.close(); return; }
    if (a === 'genre') { r.voixGenre = b.dataset.g; r.voixNom = ''; r.voix = true; enregistrerReglages(r); dessinerVoix(); parler('Bonjour, je serai ta voix pendant la séance.'); return; }
    if (a === 'nom' || a === 'ecoute') {
      var l = voixFr().filter(function (v) { return genreVoix(v) === r.voixGenre || genreVoix(v) === '?'; }), v = l[+b.dataset.i];
      if (v) { r.voixNom = v.name; r.voix = true; enregistrerReglages(r); dessinerVoix(); parler('Bonjour, je serai ta voix pendant la séance.'); }
      return;
    }
    if (a === 'vitesse') { r.vitesse = +b.dataset.n; enregistrerReglages(r); dessinerVoix(); }
    if (a === 'test') { r.voix = true; enregistrerReglages(r); parler('Pompes. Trente secondes. Mains sous les épaules, corps aligné, descends en gardant le dos droit, puis remonte en soufflant.'); }
  });
  dlgVoix.addEventListener('change', function (e) {
    var b = e.target; if (b.dataset.r !== 'son') return;
    var r = reglages(); r[b.dataset.k] = b.checked; enregistrerReglages(r); dessinerVoix();
  });
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = function () { if (dlgVoix.open) dessinerVoix(); };

  // Description lue une seule fois par exercice : version courte si l'effort est court.
  function texteDescription(x, dur) {
    var t = (x.descTexte || '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    var phrases = t.match(/[^.!?]+[.!?]*/g) || [t], max = dur && dur <= 45 ? 220 : 520, out = '';
    for (var i = 0; i < phrases.length; i++) { if (out && (out + phrases[i]).length > max) break; out += phrases[i]; }
    return out.trim();
  }

  // ---------- 6g. Planning : séances programmées et faites ----------
  var JOURS_C = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  var MOIS_N = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function ds(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dp(s) { var a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function ajouterJours(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }
  function lirePlan() { var s = lireStore(); s.plan = s.plan || {}; s.plan.seances = s.plan.seances || {}; return s; }
  function pid() { return 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function planAjouter(date, fid, fait) {
    var s = lirePlan(); (s.plan.seances[date] = s.plan.seances[date] || []).push({ id: pid(), f: fid, fait: !!fait });
    ecrireStore(s);
  }
  function planFait(fid) {   // une séance guidée terminée : coche la séance prévue aujourd'hui, ou en ajoute une
    var s = lirePlan(), j = jour(), l = s.plan.seances[j] = s.plan.seances[j] || [];
    var it = l.filter(function (x) { return x.f === fid && !x.fait; })[0];
    if (it) it.fait = true; else l.push({ id: pid(), f: fid, fait: true });
    ecrireStore(s);
  }
  var planVue = { mois: null, sel: null };
  function pastille(it) {
    var f = D.fiches[it.f]; if (!f) return '';
    return '<i class="pt' + (it.fait ? ' fait' : '') + '" data-cat="' + f.categorie + '"></i>';
  }
  function ecranPlanning() {
    var auj = new Date(), s = lirePlan(), pl = s.plan.seances;
    if (!planVue.mois) planVue.mois = new Date(auj.getFullYear(), auj.getMonth(), 1);
    if (!planVue.sel) planVue.sel = ds(auj);
    var m = planVue.mois, premier = (m.getDay() + 6) % 7, nb = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    // bilan de la semaine
    var lun = ajouterJours(auj, -((auj.getDay() + 6) % 7)), prevues = 0, faites = 0;
    for (var k = 0; k < 7; k++) (pl[ds(ajouterJours(lun, k))] || []).forEach(function (x) { prevues++; if (x.fait) faites++; });
    var h = '<div class="ecran">' + hero('Planning', 'Ma <span>semaine</span>', 'Programme tes séances, coche celles que tu as faites, ou laisse Feel Good construire un planning selon ton objectif.');
    h += '<div class="plan-haut"><div class="stat"><b>' + faites + '/' + prevues + '</b><div><strong>séances cette semaine</strong>' + (prevues ? '' : ' Rien de prévu pour l\'instant.') + '</div></div>' +
      '<button type="button" class="btn plein" data-pl="assistant">' + ICO.plan + ' Créer mon planning</button></div>';
    var aPlan = Object.keys(pl).some(function (d) { return pl[d].length; });
    if (aPlan && !planVue.suppr) h += '<div class="plan-sup"><button type="button" class="lien" data-pl="suppr">Supprimer mon planning</button>' + (s.plan.obj ? ' <span>Objectif actuel : ' + s.plan.obj.obj.map(function (i) { return esc(objectif(i).nom); }).join(', ') + '</span>' : '') + '</div>';
    if (planVue.suppr) h += '<div class="plan-conf"><b>Que veux-tu supprimer ?</b><div><button type="button" class="btn" data-pl="supprAvenir">Les séances à venir<small>garde ce que tu as déjà fait</small></button>' +
      '<button type="button" class="btn danger" data-pl="supprTout">Tout effacer<small>même l\'historique</small></button><button type="button" class="btn" data-pl="annuler">Annuler</button></div></div>';
    h += '<div class="cal"><div class="cal-nav"><button type="button" class="barre-btn cal-b" data-pl="prec" aria-label="Mois précédent">' + ICO.gauche + '</button><b>' + MOIS_N[m.getMonth()] + ' ' + m.getFullYear() + '</b>' +
      '<button type="button" class="barre-btn cal-b" data-pl="suiv" aria-label="Mois suivant">' + ICO.droite + '</button></div><div class="cal-grille">';
    JOURS_C.forEach(function (j) { h += '<div class="cal-j">' + j + '</div>'; });
    for (var v = 0; v < premier; v++) h += '<div></div>';
    for (var i = 1; i <= nb; i++) {
      var d = ds(new Date(m.getFullYear(), m.getMonth(), i)), l = pl[d] || [];
      h += '<button type="button" class="cal-c' + (d === ds(auj) ? ' auj' : '') + (d === planVue.sel ? ' sel' : '') + '" data-pl="jour" data-d="' + d + '"><span>' + i + '</span><div class="pts">' + l.slice(0, 4).map(pastille).join('') + '</div></button>';
    }
    h += '</div></div>';
    var jd = dp(planVue.sel), liste = pl[planVue.sel] || [];
    h += section(((planVue.sel === ds(auj) ? 'Aujourd\'hui' : JOURS_C[(jd.getDay() + 6) % 7] + ' ' + jd.getDate() + ' ' + MOIS_N[jd.getMonth()])).toUpperCase());
    h += '<div class="liste">' + (liste.length ? liste.map(function (it) {
      var f = D.fiches[it.f]; if (!f) return '';
      return '<div class="plan-ligne" data-cat="' + f.categorie + '"><button type="button" class="plan-coche" data-pl="coche" data-id="' + it.id + '" aria-pressed="' + !!it.fait + '" aria-label="Marquer comme faite">' + (it.fait ? '✓' : '') + '</button>' +
        '<a class="plan-nom" href="#/fiche/' + f.id + '"><b>' + esc(f.nom) + '</b><small>' + esc(NOMS_CAT[f.categorie]) + ' · ' + pluriel(f.exos, 'exercice') + '</small></a>' +
        '<button type="button" class="plan-x" data-pl="retirer" data-id="' + it.id + '" aria-label="Retirer">' + ICO.x + '</button></div>';
    }).join('') : '<p class="plan-vide">Rien de prévu ce jour-là.</p>') + '</div>';
    h += '<div class="plan-ajout"><label for="plan-sel">Ajouter une séance</label><select id="plan-sel"><option value="">Choisir une fiche…</option>' +
      D.categories.map(function (c) { return '<optgroup label="' + esc(c.nom) + '">' + fichesDe(c).filter(visible).map(function (id) { return '<option value="' + id + '">' + esc(D.fiches[id].nom) + '</option>'; }).join('') + '</optgroup>'; }).join('') +
      '</select><button type="button" class="btn" data-pl="ajouter">Ajouter</button></div>';
    return h + '</div>';
  }
  // Objectifs → fiches utiles. Chaque objectif propose SES fiches, que l'on peut cocher une à une.
  var OBJECTIFS = [
    { id: 'muscle', nom: 'Me muscler', fiches: ['pecs', 'dos', 'jambes', 'epaules', 'biceps', 'abdos-soft', 'corps-fullbody', 'corps-pecs', 'corps-dos', 'corps-epaules', 'corps-bras', 'corps-jambes'] },
    { id: 'course', nom: 'Courir mieux', fiches: ['renfo-coureur', 'gainage-coureur', 'corps-cardio', 'echauffement-cardio', 'hanches', 'retour-calme', 'etirements-jambes'] },
    { id: 'forme', nom: 'Rester en forme', fiches: ['express', 'relax-energie', 'corps-fullbody', 'corps-cardio', 'abdos-circuit', 'echauffement-renfo', 'global', 'retour-calme'] },
    { id: 'souple', nom: 'Gagner en souplesse', fiches: ['etirements-dos', 'hanches', 'global', 'etirements-jambes', 'bureau', 'retour-calme'] },
    { id: 'detente', nom: 'Me détendre, mieux dormir', fiches: ['stress', 'relax-presence', 'relax-coherence', 'relax-corps', 'relax-enfant', 'respirer-dormir', 'coucher', 'respiration'] },
    { id: 'apnee', nom: 'Apnée et souffle', fiches: ['apnee', 'souffle-sport', 'respiration', 'hanches'] },
    { id: 'soin', nom: 'Soigner une tendinite', fiches: ['epaule', 'poignet', 'soin-dos', 'soin-nuque', 'soin-genou', 'soin-rotule', 'soin-cheville'], aucune: true, soin: true, aide: 'Choisis la zone à soigner : seules les fiches cochées seront programmées.' },
    { id: 'perso', nom: 'Je choisis mes fiches', fiches: null, aucune: true, aide: 'Coche toutes les fiches que tu veux voir tourner dans ton planning.' }
  ];
  function objectif(id) { return OBJECTIFS.filter(function (o) { return o.id === id; })[0]; }
  function fichesObjectif(o) { return (o.fiches || Object.keys(D.fiches)).filter(visible); }
  var assist = { obj: [], fiches: {}, jours: [0, 2, 4], semaines: 4, douce: true, soinFreq: 'jour', mode: 'remplacer', rappel: { actif: false, heure: '18:00' }, etape: 0, perso: false };
  var dlgAssist = $('assistant');
  function cocherDefaut(id) { var o = objectif(id); assist.fiches[id] = o.aucune ? [] : fichesObjectif(o).slice(); }
  function ouvrirAssistant() {
    var p = lirePlan().plan.obj;
    if (p) { assist = JSON.parse(JSON.stringify(p)); assist.mode = 'remplacer'; }
    assist.rappel = assist.rappel || { actif: false, heure: '18:00' };
    assist.fiches = assist.fiches || {};
    if (!assist.obj || !assist.obj.length) assist.obj = [];
    OBJECTIFS.forEach(function (o) { if (!assist.fiches[o.id]) cocherDefaut(o.id); });
    assist.etape = 0; assist.perso = false;
    dessinerAssistant(); dlgAssist.showModal();
  }
  function aSoinAssist() { return assist.obj.some(function (i) { return objectif(i).soin; }); }
  // Les étapes : une question par écran. « Les fiches » n'apparaît que si c'est nécessaire (soins, choix libre) ou demandé.
  function etapesAssist() {
    var l = ['obj'];
    if (assist.perso || assist.obj.some(function (i) { return objectif(i).aucune; })) l.push('fiches');
    return l.concat(['jours', 'duree', 'douce', 'rappel', 'recap']);
  }
  function etapeValide(e) {
    if (e === 'obj') return assist.obj.length > 0;
    if (e === 'fiches') return assist.obj.every(function (i) { return assist.fiches[i].length; });
    if (e === 'jours') return assist.jours.length > 0 || (aSoinAssist() && assist.soinFreq !== 'train');
    return true;
  }
  function assistValide() { return etapesAssist().every(etapeValide); }
  function genererPlan(a, debut) {   // → { 'AAAA-MM-JJ': [fiche, …] }
    var fin = ajouterJours(debut, a.semaines * 7), out = {};
    var rot = [], soins = [];
    a.obj.forEach(function (id) {
      var o = objectif(id), l = (a.fiches[id] || []).filter(visible);
      if (o.soin) soins = soins.concat(l); else if (l.length) rot.push(l);
    });
    var cptObj = 0, cptF = rot.map(function () { return 0; }), derniere = '';
    function suivante() {
      for (var essai = 0; essai < 8; essai++) {
        var o = cptObj % rot.length; cptObj++;
        var pool = rot[o], f = pool[cptF[o] % pool.length]; cptF[o]++;
        if (f !== derniere || pool.length === 1) { derniere = f; return f; }
      }
      return derniere;
    }
    var douces = ['reveil', 'coucher', 'stress', 'respirer-dormir', 'bureau'].filter(function (f) { return D.fiches[f]; }), kd = 0, alt = 0;
    for (var d = debut; d < fin; d = ajouterJours(d, 1)) {
      var idx = (d.getDay() + 6) % 7, date = ds(d), train = a.jours.indexOf(idx) >= 0, l = out[date] = [];
      if (train && rot.length) l.push(suivante());
      if (soins.length && (train || a.soinFreq !== 'train')) soins.forEach(function (f) { if (l.indexOf(f) < 0) l.push(f); });
      if (!train && !l.length && a.douce && (alt++ % 2 === 0)) l.push(douces[kd++ % douces.length]);
    }
    return out;
  }
  function resumeObjectifs() {
    return assist.obj.map(function (i) { var o = objectif(i); return o.nom + ' (' + assist.fiches[i].map(function (f) { return D.fiches[f].nom; }).join(', ') + ')'; }).join(' · ');
  }
  function choix(attrs, texte, actif, aide) {
    return '<button type="button" class="choix" ' + attrs + ' aria-pressed="' + actif + '"><span class="choix-coche" aria-hidden="true"></span><span><b>' + texte + '</b>' + (aide ? '<small>' + aide + '</small>' : '') + '</span></button>';
  }
  var AIDE_OBJ = { muscle: 'Pectoraux, dos, jambes, bras… avec ou sans matériel', course: 'Renfo, gainage, étirements du coureur', forme: 'Un peu de tout, simple et régulier', souple: 'Étirements et mobilité', detente: 'Respiration, relaxation, sommeil', apnee: 'Souffle et capacité respiratoire', soin: 'Rééducation douce, zone par zone', perso: 'Tu composes toi-même' };
  function dessinerAssistant() {
    var s = lirePlan(), existe = Object.keys(s.plan.seances).some(function (d) { return d >= jour() && s.plan.seances[d].some(function (x) { return !x.fait; }); });
    var et = etapesAssist(); if (assist.etape >= et.length) assist.etape = et.length - 1;
    var cur = et[assist.etape], dernier = assist.etape === et.length - 1;
    var h = '<div class="f-corps rg"><div class="f-haut"><span class="f-ou">Créer mon planning · étape ' + (assist.etape + 1) + ' sur ' + et.length + '</span><button type="button" class="f-fermer" data-a="fermer" aria-label="Fermer">' + ICO.x + '</button></div>' +
      '<div class="etape-barre" aria-hidden="true"><i style="width:' + Math.round((assist.etape + 1) / et.length * 100) + '%"></i></div>';
    if (cur === 'obj') {
      h += '<h2 class="f-titre">Quel est ton objectif du moment ?</h2><p class="note">Choisis-en un ou plusieurs.</p><div class="choix-liste">' +
        OBJECTIFS.map(function (o) { return choix('data-a="obj" data-id="' + o.id + '"', o.nom, assist.obj.indexOf(o.id) >= 0, AIDE_OBJ[o.id]); }).join('') + '</div>';
    } else if (cur === 'fiches') {
      h += '<h2 class="f-titre">Quelles fiches veux-tu faire ?</h2><p class="note">Touche pour cocher ou décocher.</p>';
      assist.obj.forEach(function (id) {
        var o = objectif(id), liste = fichesObjectif(o), n = assist.fiches[id].length;
        h += '<div class="rg-bloc sous"><div class="rg-lab">' + esc(o.nom) + ' <button type="button" class="lien" data-a="tout" data-id="' + id + '">tout</button> · <button type="button" class="lien" data-a="aucune" data-id="' + id + '">aucune</button></div>' +
          (o.aide && !n ? '<p class="alerte">' + o.aide + '</p>' : '') + '<div class="chips2">' + liste.map(function (f) {
            return '<button type="button" class="chip2 petit" data-cat="' + D.fiches[f].categorie + '" data-a="fic" data-id="' + id + '" data-f="' + f + '" aria-pressed="' + (assist.fiches[id].indexOf(f) >= 0) + '">' + esc(D.fiches[f].nom) + '</button>';
          }).join('') + '</div></div>';
      });
    } else if (cur === 'jours') {
      h += '<h2 class="f-titre">Quels jours t\'entraînes-tu ?</h2><p class="note">Touche les jours de la semaine.</p><div class="chips2">' + JOURS_C.map(function (j, i) {
        return '<button type="button" class="chip2" data-a="jour" data-i="' + i + '" aria-pressed="' + (assist.jours.indexOf(i) >= 0) + '">' + j + '</button>';
      }).join('') + '</div>';
      if (aSoinAssist()) h += '<div class="rg-bloc"><div class="rg-lab">Et pour les soins (tendinite) ?</div><div class="choix-liste">' +
        choix('data-a="soinfreq" data-v="jour"', 'Chaque jour', assist.soinFreq === 'jour', 'la régularité compte plus que l\'intensité') +
        choix('data-a="soinfreq" data-v="train"', 'Seulement les jours d\'entraînement', assist.soinFreq === 'train') + '</div></div>';
    } else if (cur === 'duree') {
      h += '<h2 class="f-titre">Pour combien de temps ?</h2><div class="choix-liste">' + [[2, '2 semaines', 'pour essayer'], [4, '4 semaines', 'un bon début'], [8, '8 semaines', 'pour voir des progrès'], [12, '12 semaines', 'un vrai programme']].map(function (x) {
        return choix('data-a="sem" data-n="' + x[0] + '"', x[1], assist.semaines === x[0], x[2]);
      }).join('') + '</div>';
    } else if (cur === 'douce') {
      h += '<h2 class="f-titre">Des routines douces les jours de repos ?</h2><div class="choix-liste">' +
        choix('data-a="douce" data-v="1"', 'Oui', assist.douce, 'réveil, étirements, respiration : 5 à 10 minutes, un jour sur deux') +
        choix('data-a="douce" data-v="0"', 'Non, vrai repos', !assist.douce) + '</div>';
    } else if (cur === 'rappel') {
      h += '<h2 class="f-titre">Un rappel avant chaque séance ?</h2><div class="choix-liste">' +
        choix('data-a="rap" data-v="0"', 'Non merci', !assist.rappel.actif) +
        choix('data-a="rap" data-v="1"', 'Oui, me rappeler à cette heure', assist.rappel.actif, 'une notification de ton calendrier, même quand l\'app est fermée') + '</div>' +
        (assist.rappel.actif ? '<label class="heure-rappel">Heure du rappel <input type="time" id="rappel-heure" value="' + assist.rappel.heure + '"></label><p class="note">À la fin, on ajoute tes séances à l\'agenda de ton téléphone ou de ton ordinateur (un toucher).</p>' : '');
    } else {
      var nbF = 0; assist.obj.forEach(function (i) { nbF += assist.fiches[i].length; });
      var lignes = [
        ['obj', 'Objectif', assist.obj.map(function (i) { return objectif(i).nom; }).join(', ')],
        ['fiches', 'Fiches', pluriel(nbF, 'fiche')],
        ['jours', 'Jours', assist.jours.length ? assist.jours.slice().sort().map(function (i) { return JOURS_C[i]; }).join(' · ') + (aSoinAssist() ? ' (soins : ' + (assist.soinFreq === 'jour' ? 'chaque jour' : 'jours d\'entraînement') + ')' : '') : 'soins chaque jour'],
        ['duree', 'Durée', assist.semaines + ' semaines'],
        ['douce', 'Jours de repos', assist.douce ? 'routines douces' : 'repos complet'],
        ['rappel', 'Rappel', assist.rappel.actif ? 'à ' + assist.rappel.heure : 'aucun']
      ];
      h += '<h2 class="f-titre">Voilà ton planning</h2><div class="recap">' + lignes.map(function (l) {
        return '<div><span>' + l[1] + '</span><b>' + esc(l[2]) + '</b><button type="button" class="lien" data-a="aller" data-e="' + l[0] + '">modifier</button></div>';
      }).join('') + '</div>';
      if (assist.obj.length && !assist.perso && !assist.obj.some(function (i) { return objectif(i).aucune; })) h += '<p class="note">Les fiches sont choisies pour toi. <button type="button" class="lien" data-a="perso">Je veux choisir mes fiches</button></p>';
      if (existe) h += '<div class="rg-bloc"><div class="rg-lab">Ton planning actuel</div><div class="choix-liste">' +
        choix('data-a="mode" data-v="remplacer"', 'Le remplacer', assist.mode === 'remplacer', 'efface les séances à venir') +
        choix('data-a="mode" data-v="ajouter"', 'L\'ajouter par-dessus', assist.mode === 'ajouter', 'garde tout et ajoute') + '</div></div>';
      var apercu = genererPlan(assist, new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));
      h += '<div class="rg-bloc"><div class="rg-lab">Aperçu des 7 premiers jours</div><div class="apercu">' + Object.keys(apercu).sort().slice(0, 7).map(function (d) {
        var dd = dp(d); return '<div><b>' + JOURS_C[(dd.getDay() + 6) % 7] + ' ' + dd.getDate() + '</b><span>' + (apercu[d].length ? apercu[d].map(function (f) { return esc(D.fiches[f].nom); }).join(' + ') : 'repos') + '</span></div>';
      }).join('') + '</div></div>';
    }
    h += '<div class="etape-pied">' + (assist.etape > 0 ? '<button type="button" class="btn" data-a="prec">Retour</button>' : '') +
      (dernier ? '<button type="button" class="btn plein" data-a="go"' + (assistValide() ? '' : ' disabled') + '>' + ICO.plan + ' Construire mon planning</button>' :
        '<button type="button" class="btn plein" data-a="suiv"' + (etapeValide(cur) ? '' : ' disabled') + '>Suivant</button>') + '</div></div>';
    var y = dlgAssist.scrollTop; dlgAssist.innerHTML = h; dlgAssist.scrollTop = assist.neuf ? 0 : y; assist.neuf = false;
  }
  function construirePlanning(a) {
    var s = lirePlan(), pl = s.plan.seances, auj = new Date(), debut = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate());
    if (a.mode !== 'ajouter') Object.keys(pl).forEach(function (d) {   // on retire les séances prévues non faites à partir d'aujourd'hui
      if (d >= ds(debut)) { pl[d] = pl[d].filter(function (x) { return x.fait; }); if (!pl[d].length) delete pl[d]; }
    });
    var gen = genererPlan(a, debut);
    Object.keys(gen).forEach(function (d) {
      gen[d].forEach(function (f) {
        pl[d] = pl[d] || [];
        if (!pl[d].some(function (x) { return x.f === f; })) pl[d].push({ id: pid(), f: f, fait: false });
      });
    });
    s.plan.obj = JSON.parse(JSON.stringify(a)); s.plan.obj.mode = 'remplacer';
    ecrireStore(s);
  }
  function supprimerPlanning(tout) {
    var s = lirePlan(), pl = s.plan.seances;
    Object.keys(pl).forEach(function (d) {
      if (tout) delete pl[d];
      else if (d >= jour()) { pl[d] = pl[d].filter(function (x) { return x.fait; }); if (!pl[d].length) delete pl[d]; }
    });
    delete s.plan.obj;
    ecrireStore(s);
  }
  dlgAssist.addEventListener('click', function (e) {
    if (e.target === dlgAssist) { dlgAssist.close(); return; }
    var b = e.target.closest('[data-a]'); if (!b || b.tagName === 'INPUT') return;
    var a = b.dataset.a;
    if (a === 'fermer') { dlgAssist.close(); return; }
    if (a === 'obj') { var i = assist.obj.indexOf(b.dataset.id); if (i >= 0) assist.obj.splice(i, 1); else { assist.obj.push(b.dataset.id); cocherDefaut(b.dataset.id); } }
    else if (a === 'fic') { var l = assist.fiches[b.dataset.id], q = l.indexOf(b.dataset.f); if (q >= 0) l.splice(q, 1); else l.push(b.dataset.f); }
    else if (a === 'tout') assist.fiches[b.dataset.id] = fichesObjectif(objectif(b.dataset.id)).slice();
    else if (a === 'aucune') assist.fiches[b.dataset.id] = [];
    else if (a === 'jour') { var k = +b.dataset.i, j = assist.jours.indexOf(k); if (j >= 0) assist.jours.splice(j, 1); else assist.jours.push(k); }
    else if (a === 'sem') assist.semaines = +b.dataset.n;
    else if (a === 'soinfreq') assist.soinFreq = b.dataset.v;
    else if (a === 'mode') assist.mode = b.dataset.v;
    else if (a === 'douce') assist.douce = b.dataset.v === '1';
    else if (a === 'rap') assist.rappel.actif = b.dataset.v === '1';
    else if (a === 'suiv') { if (etapeValide(etapesAssist()[assist.etape])) { assist.etape++; assist.neuf = true; } }
    else if (a === 'prec') { assist.etape = Math.max(0, assist.etape - 1); assist.neuf = true; }
    else if (a === 'perso') { assist.perso = true; assist.etape = etapesAssist().indexOf('fiches'); assist.neuf = true; }
    else if (a === 'aller') { assist.etape = Math.max(0, etapesAssist().indexOf(b.dataset.e)); assist.neuf = true; }
    else if (a === 'go') { if (!assistValide()) return; construirePlanning(assist); dlgAssist.close(); planVue.mois = null; planVue.sel = null; if (location.hash === '#/planning') route(); else location.hash = '#/planning';
      if (assist.rappel.actif) setTimeout(function () { ouvrirRappel(true); }, 400); return; }
    dessinerAssistant();
  });
  dlgAssist.addEventListener('change', function (e) { if (e.target.id === 'rappel-heure' && /^\d{2}:\d{2}$/.test(e.target.value)) assist.rappel.heure = e.target.value; });

  // ---------- 6g-bis. Rappels de séance : fichier agenda (.ics) avec alarme ----------
  // Une appli web ne peut pas programmer de notification quand elle est fermée (il faudrait un service payant).
  // On ajoute donc les séances à l'agenda de l'appareil (iPhone, Android, Mac, PC) : l'alarme de l'agenda est la notification.
  var dlgRappel = $('rappel');
  function icsTexte(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function genererIcs(heure) {
    var pl = lirePlan().plan.seances, auj = jour(), hm = heure.split(':'), n = 0;
    var maintenant = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Feel Good//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Feel Good'];
    Object.keys(pl).sort().forEach(function (d) {
      if (d < auj) return;
      var l = pl[d].filter(function (x) { return !x.fait && D.fiches[x.f]; }); if (!l.length) return;
      var noms = l.map(function (x) { return D.fiches[x.f].nom; }).join(' + '), j = d.replace(/-/g, '');
      var fin = String((+hm[0] * 60 + +hm[1] + 45) % 1440), fh = ('0' + Math.floor(fin / 60)).slice(-2) + ('0' + fin % 60).slice(-2);
      L.push('BEGIN:VEVENT', 'UID:fg-' + j + '@feelgood', 'DTSTAMP:' + maintenant, 'DTSTART:' + j + 'T' + hm[0] + hm[1] + '00', 'DTEND:' + j + 'T' + fh + '00',
        'SUMMARY:' + icsTexte('Séance Feel Good : ' + noms), 'DESCRIPTION:' + icsTexte('Ouvre Feel Good : ' + noms),
        'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsTexte('Séance : ' + noms), 'END:VALARM', 'END:VEVENT');
      n++;
    });
    L.push('END:VCALENDAR');
    return { texte: L.join('\r\n') + '\r\n', n: n };
  }
  function ouvrirRappel(apresCreation) {
    var p = lirePlan().plan.rappelHeure || (assist.rappel && assist.rappel.heure) || '18:00';
    dessinerRappel(p, apresCreation); if (!dlgRappel.open) dlgRappel.showModal();
  }
  function dessinerRappel(heure, apres, msg) {
    dlgRappel.innerHTML = '<div class="f-corps rg"><div class="f-haut"><span class="f-ou">Rappels de séance</span><button type="button" class="f-fermer" data-r="fermer" aria-label="Fermer">' + ICO.x + '</button></div>' +
      '<h2 class="f-titre">' + (apres ? 'Ton planning est prêt' : 'Être prévenu avant chaque séance') + '</h2>' +
      '<p class="note">' + (apres ? 'Veux-tu être prévenu ? ' : '') + 'On ajoute tes séances à venir à l\'agenda de cet appareil : à l\'heure choisie, une <b>notification</b> te rappelle la séance, même si l\'app est fermée.</p>' +
      '<label class="heure-rappel">Heure du rappel <input type="time" id="rappel-h" value="' + heure + '"></label>' +
      '<button type="button" class="btn plein" data-r="ics">' + ICO.plan + ' Ajouter à mon agenda</button>' +
      (msg ? '<p class="note"><b>' + esc(msg) + '</b></p>' : '') +
      '<p class="note">Sur iPhone : ouvre le fichier reçu, puis « Tout ajouter ». Sur Android : ouvre le fichier avec ton agenda. Sur Mac, l\'agenda s\'ouvre tout seul. Si tu changes ton planning, refais cette étape : les séances déjà ajoutées se mettent à jour, mais celles supprimées restent à effacer à la main dans l\'agenda.</p>' +
      '<button type="button" class="btn" data-r="fermer">' + (apres ? 'Plus tard' : 'Fermer') + '</button></div>';
  }
  dlgRappel.addEventListener('click', function (e) {
    if (e.target === dlgRappel) { dlgRappel.close(); return; }
    var b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === 'fermer') { dlgRappel.close(); return; }
    var h = ($('rappel-h').value || '18:00'), r = genererIcs(h);
    var st = lireStore(); st.plan = st.plan || {}; st.plan.rappelHeure = h; ecrireStore(st, true);
    if (!r.n) { dessinerRappel(h, false, 'Aucune séance à venir dans ton planning.'); return; }
    if (pont && pont.ics) pont.ics.postMessage(r.texte);
    else {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.texte], { type: 'text/calendar' }));
      a.download = 'Feel-Good-seances.ics'; document.body.appendChild(a); a.click(); a.remove();
    }
    dessinerRappel(h, false, r.n + ' séance' + (r.n > 1 ? 's' : '') + ' envoyée' + (r.n > 1 ? 's' : '') + ' vers ton agenda.');
  });

  // ---------- 6h. Menu, recherche, impression sur une feuille recto verso ----------
  var dlgMenu = $('menu'), dlgRech = $('recherche');
  function ouvrirMenu() {
    var h = '<div class="menu-in"><a href="#/" data-m="aller">' + ICO.maison + 'Accueil</a><a href="#/planning" data-m="aller">' + ICO.plan + 'Planning</a>' +
      '<button type="button" data-m="recherche">' + ICO.loupe + 'Rechercher</button><div class="menu-sep"></div>' +
      D.categories.map(function (c) { return '<a href="#/' + c.id + '" data-m="aller" data-cat="' + c.id + '">' + ICO[c.id] + c.nom + '</a>'; }).join('') + '<div class="menu-sep"></div>' +
      boutonMateriel() + '<div class="menu-sep"></div>' +
      '<button type="button" data-m="voix">' + ICO.son + 'Son et voix</button>' +
      '<button type="button" data-m="tuto">' + ICO.aide + 'Comment ça marche</button>' +
      '<button type="button" data-m="synchro">' + ICO.sync + 'Synchroniser mes appareils</button>' +
      (courant ? '<button type="button" data-m="pdf">' + ICO.pdf + 'Exporter en PDF</button>' : '') +
      (!btnInstaller.hidden ? '<button type="button" data-m="installer">' + ICO.telecharger + 'Installer l\'app</button>' : '') + '</div>';
    dlgMenu.innerHTML = h; dlgMenu.showModal();
  }
  dlgMenu.addEventListener('click', function (e) {
    if (e.target === dlgMenu) { dlgMenu.close(); return; }
    var b = e.target.closest('[data-m]'); if (!b) return;
    var a = b.dataset.m; dlgMenu.close();
    if (a === 'recherche') ouvrirRecherche();
    else if (a === 'voix') ouvrirVoix();
    else if (a === 'synchro') ouvrirSync();
    else if (a === 'tuto') ouvrirTuto();
    else if (a === 'pdf') imprimer();
    else if (a === 'installer') btnInstaller.click();
  });
  document.addEventListener('change', function (e) {
    if (!e.target.matches || !e.target.matches('input[data-mat]')) return;
    var r = reglages(); r.materiel = e.target.checked; enregistrerReglages(r);
    document.querySelectorAll('input[data-mat]').forEach(function (c) { c.checked = r.materiel; });
    route();
  });
  var sansAccent = function (t) { return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  var indexRech = null;
  function ouvrirRecherche() {
    if (!indexRech) {
      var tmp = document.createElement('div');
      indexRech = Object.keys(D.fiches).map(function (id) {
        var f = D.fiches[id]; tmp.innerHTML = f.html;
        var exos = Array.prototype.map.call(tmp.querySelectorAll('.t'), function (t) { return t.textContent.trim(); });
        return { f: f, exos: exos, txt: sansAccent([f.nom, f.titre, NOMS_CAT[f.categorie]].concat(exos).join(' | ')) };
      });
    }
    dlgRech.innerHTML = '<div class="f-corps"><div class="f-haut"><span class="f-ou">Rechercher</span><button type="button" class="f-fermer" data-q="fermer" aria-label="Fermer">' + ICO.x + '</button></div>' +
      '<input type="search" id="rech-champ" class="rech-champ" placeholder="Une fiche, un exercice, un muscle…" autocomplete="off"><div id="rech-res" class="rech-res"></div></div>';
    dlgRech.showModal(); majRecherche('');
    setTimeout(function () { var c = $('rech-champ'); if (c) c.focus(); }, 50);
  }
  function majRecherche(q) {
    q = sansAccent(q.trim());
    var res = indexRech.filter(function (x) { return visible(x.f.id) && (!q || x.txt.indexOf(q) >= 0); });
    $('rech-res').innerHTML = res.length ? res.map(function (x) {
      var hit = q ? x.exos.filter(function (t) { return sansAccent(t).indexOf(q) >= 0; }).slice(0, 3) : [];
      return '<a class="rech-ligne" data-cat="' + x.f.categorie + '" href="#/fiche/' + x.f.id + '" data-q="aller"><i></i><span><b>' + esc(x.f.nom) + '</b><small>' + esc(NOMS_CAT[x.f.categorie]) + ' · ' + pluriel(x.f.exos, 'exercice') + (hit.length ? ' · ' + esc(hit.join(', ')) : '') + '</small></span></a>';
    }).join('') : '<p class="plan-vide">Aucun résultat.</p>';
  }
  dlgRech.addEventListener('input', function (e) { if (e.target.id === 'rech-champ') majRecherche(e.target.value); });
  dlgRech.addEventListener('click', function (e) {
    if (e.target === dlgRech || e.target.closest('[data-q]')) dlgRech.close();
  });

  // Impression : toujours UNE feuille A4 recto verso (2 pages).
  //  - fiche à 2 parties : recto et verso sont réduits au besoin pour tenir chacun sur une page ;
  //  - fiche à 1 partie : la fiche en recto, et au verso un « pense-bête » généré (exercices, cases à cocher, notes).
  var H_PAGE = 940;   // hauteur utile d'une page A4 (marges 10 mm) en pixels, avec une petite réserve
  function preparerImpression() {
    if (!courant) return;
    var page = vue.querySelector('.fiche-page'), fiche = vue.querySelector('.fiche');
    if (!page || !fiche) return;
    var parts = fiche.querySelectorAll('.fiche-part');
    var mesure = document.createElement('div');
    mesure.style.cssText = 'position:absolute;left:-9999px;top:0;width:718px;visibility:hidden';
    mesure.innerHTML = '<div class="fiche" data-cat="' + courant.categorie + '"></div>';
    document.body.appendChild(mesure);
    var cadre = mesure.firstChild;
    Array.prototype.forEach.call(parts, function (p) {
      cadre.innerHTML = ''; var c = p.cloneNode(true); cadre.appendChild(c);
      var h = c.getBoundingClientRect().height;
      p.style.setProperty('--zp', h > H_PAGE ? (H_PAGE / h).toFixed(3) : '1');
    });
    document.body.removeChild(mesure);
    var ancien = page.querySelector('.verso-auto'); if (ancien) ancien.remove();
    if (parts.length < 2) {
      var v = document.createElement('div'); v.className = 'verso-auto'; v.dataset.cat = courant.categorie; v.innerHTML = versoAuto(courant);
      page.appendChild(v);
    }
  }
  function versoAuto(f) {
    var exos = f.exercices || [], sec = null;
    var h = '<div class="va-tete"><div class="va-k">' + esc(NOMS_CAT[f.categorie]) + ' · Pense-bête</div><h2>' + (sansAccent(f.titre).indexOf(sansAccent(f.nom)) === 0 ? esc(f.titre) : esc(f.nom) + ' <span>' + esc(f.titre) + '</span>') + '</h2><p>' + pluriel(exos.length, 'exercice') + ' · ' + esc(etiquetteSeance(f)) + '. Coche au fur et à mesure.</p></div><table class="va-tab"><tbody>';
    exos.forEach(function (x, i) {
      if (x.section !== sec) { sec = x.section; h += '<tr class="va-sec"><td colspan="4">' + esc(sec || 'Exercices') + '</td></tr>'; }
      h += '<tr><td class="va-n">' + esc(x.num || (i + 1)) + '</td><td><b>' + esc(x.titre) + '</b>' + (x.eq ? '<small>' + esc(x.eq) + '</small>' : '') + '<em>' + esc(texteDescription(x, 30)) + '</em></td><td class="va-d">' + esc(x.dose) + '</td><td class="va-c"><i></i><i></i><i></i></td></tr>';
    });
    h += '</tbody></table><div class="va-notes"><b>Notes</b><div></div><div></div><div></div><div></div></div>' +
      '<div class="va-pied">Date : ____ / ____ / ________ &nbsp;&nbsp; Ressenti : ☐ facile &nbsp; ☐ bien &nbsp; ☐ dur</div>';
    return h;
  }
  window.addEventListener('beforeprint', preparerImpression);

  // ---------- 7. Navigation ----------
  function route() {
    var ms = /^#\/sync\/([0-9a-f]{32})/i.exec(location.hash || '');
    if (ms) { history.replaceState(null, '', location.pathname + location.search + '#/'); setTimeout(function () { ouvrirSync(ms[1].toLowerCase()); }, 300); }
    if (feuille.open) feuille.close();
    if (reglage.open) reglage.close();
    var h = (location.hash || '#/').slice(2).split('/');
    var cat = '', titre = 'Feel Good', retour = null, html, ficheId = '';
    courant = null;
    if (h[0] === 'fiche' && D.fiches[h[1]]) {
      var f = D.fiches[h[1]];
      courant = f; cat = f.categorie; ficheId = f.id;
      titre = f.nom; retour = '#/' + f.categorie;
      html = ecranFiche(f);
      memoriserDerniere(f.id);
    } else if (h[0] === 'planning') {
      cat = 'planning'; titre = 'Planning'; retour = '#/';
      html = ecranPlanning();
    } else if (categorie(h[0])) {
      cat = h[0]; titre = NOMS_CAT[cat]; retour = '#/';
      html = ecranCategorie(categorie(cat));
    } else {
      html = ecranAccueil();
    }
    document.body.dataset.cat = cat;
    dessinerCote(cat === 'planning' ? '' : cat);
    vue.innerHTML = html;
    titreBarre.textContent = titre;
    document.title = titre === 'Feel Good' ? 'Feel Good : Forme' : titre + ' · Feel Good';
    btnRetour.hidden = !retour;
    btnRetour.dataset.vers = retour || '';
    Array.prototype.forEach.call(document.querySelectorAll('.onglets a'), function (a) {
      if (a.dataset.onglet === (cat || 'accueil')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    Array.prototype.forEach.call(cote.querySelectorAll('a'), function (a) {
      var actif = ficheId ? a.dataset.fiche === ficheId : (a.getAttribute('href') === '#/' + (cat || '') && !a.classList.contains('marque'));
      if (actif) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (courant) preparerExercices();
    window.scrollTo(0, 0);
    vue.scrollTop = 0;
  }

  btnRetour.addEventListener('click', function () { location.hash = btnRetour.dataset.vers || '#/'; });
  function imprimer() {
    preparerImpression();
    setTimeout(function () { if (pont && pont.imprimer) pont.imprimer.postMessage(''); else window.print(); }, 60);
  }
  $('menu-btn').addEventListener('click', ouvrirMenu);
  vue.addEventListener('click', function (e) {
    var pb = e.target.closest('[data-pl]');
    if (pb) { actionPlanning(pb); return; }
    var a = e.target.closest('[data-act="seance"]');
    if (a && courant) { ouvrirReglage(); return; }
    var nv = e.target.closest('.niveau-clic');
    if (nv && courant) { ouvrirReglage(nv.dataset.niveau); return; }
    if (e.target.closest('[data-act="pdf"]')) { imprimer(); return; }
    var c = e.target.closest('[data-aller]');
    if (c) {
      var cible = vue.querySelectorAll('.fiche .sec')[+c.dataset.aller];
      if (cible) cible.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    var ex = e.target.closest('.ex');
    if (ex) ouvrirExercice(+ex.dataset.ex);
  });
  vue.addEventListener('keydown', function (e) {
    var ex = e.target.closest && e.target.closest('.ex');
    if (ex && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ouvrirExercice(+ex.dataset.ex); }
    var nv = e.target.closest && e.target.closest('.niveau-clic');
    if (nv && courant && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ouvrirReglage(nv.dataset.niveau); }
  });
  function actionPlanning(b) {
    var a = b.dataset.pl;
    if (a === 'assistant') { ouvrirAssistant(); return; }
    if (a === 'rappels') { ouvrirRappel(false); return; }
    if (a === 'suppr') planVue.suppr = true;
    else if (a === 'annuler') planVue.suppr = false;
    else if (a === 'supprAvenir' || a === 'supprTout') { supprimerPlanning(a === 'supprTout'); planVue.suppr = false; }
    else if (a === 'prec') planVue.mois = new Date(planVue.mois.getFullYear(), planVue.mois.getMonth() - 1, 1);
    else if (a === 'suiv') planVue.mois = new Date(planVue.mois.getFullYear(), planVue.mois.getMonth() + 1, 1);
    else if (a === 'jour') planVue.sel = b.dataset.d;
    else if (a === 'ajouter') { var v = $('plan-sel').value; if (!v) return; planAjouter(planVue.sel, v, false); }
    else if (a === 'coche' || a === 'retirer') {
      var s = lirePlan(), l = s.plan.seances[planVue.sel] || [];
      if (a === 'coche') l.forEach(function (x) { if (x.id === b.dataset.id) x.fait = !x.fait; });
      else s.plan.seances[planVue.sel] = l.filter(function (x) { return x.id !== b.dataset.id; });
      ecrireStore(s);
    }
    var y = window.scrollY; vue.innerHTML = ecranPlanning(); window.scrollTo(0, y);
  }
  // Raccourcis appelés par les menus de l'app Mac
  window.__feelgood = {
    seance: function () { if (courant && !dlgSeance.open) ouvrirReglage(); },
    imprimer: imprimer
  };

  // ---------- 8. Version iPhone (app web installée sur l'écran d'accueil) ----------
  // ---------- 6i. Synchronisation entre appareils (téléphone, Mac, PC) ----------
  // Le planning et les séances faites sont envoyés à un petit serveur gratuit (Supabase, le même que la liste de courses),
  // sous un identifiant secret de 32 caractères : qui a le lien a le planning. Pas de compte. Pour chaque jour, la version
  // la plus récente gagne. Les réglages (voix, bips) restent propres à chaque appareil.
  var SB = { url: 'https://rplnndfzbauoegbjmmtd.supabase.co', key: 'sb_publishable_3hw-WBpIFsV0Iy7tUj2Lqg_lYYwOPpE' };
  var LIEN_SYNC = 'https://feelgood-alex.github.io/feel-good/#/sync/';
  var dlgSync = $('synchro'), syncProposee = '', syncArret = false;
  function sbApi(fn, corps) {
    return fetch(SB.url + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB.key, Authorization: 'Bearer ' + SB.key }, body: JSON.stringify(corps)
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function syncId() { var y = lireStore().sync; return y && y.id ? y.id : ''; }
  function valeurSync(s, k) {
    var d = k.slice(2);
    var v = k.charAt(0) === 'j' ? s.jours[d] : (s.plan && s.plan.seances ? s.plan.seances[d] : undefined);
    return v === undefined ? null : v;
  }
  function planifierSync() { clearTimeout(sy.tim); sy.tim = setTimeout(cycleSync, 2500); }
  function appliquerSync(rem) {
    var s = lirePlan(), emp = empreintes(s), changement = false;
    s.mt = s.mt || {};
    Object.keys(rem || {}).forEach(function (k) {
      var it = rem[k];
      if (!/^[jp]:\d{4}-\d{2}-\d{2}$/.test(k) || !it || typeof it.t !== 'number') return;
      if (it.v !== null && !Array.isArray(it.v)) return;
      var local = s.mt[k] || (emp[k] !== undefined ? 1 : 0);
      if (it.t <= local) return;
      var d = k.slice(2), cible = k.charAt(0) === 'j' ? s.jours : s.plan.seances;
      if (it.v === null) delete cible[d]; else cible[d] = it.v;
      s.mt[k] = it.t; changement = true;
    });
    if (changement) ecrireStore(s, true);
    return changement;
  }
  function cycleSync(force) {
    var id = syncId();
    if (!id || sy.enCours || !navigator.onLine) { if (force) { sy.msg = 'Pas de connexion : ça repartira dès que le réseau revient.'; dessinerSync(); } return Promise.resolve(); }
    sy.enCours = true;
    var s = lirePlan(), emp = empreintes(s), pousse = s.sync.pousse || 0, items = {}, maxT = pousse, n = 0;
    Object.keys(emp).concat(Object.keys(s.mt || {})).forEach(function (k) {
      if (items[k]) return;
      var t = (s.mt || {})[k] || 1;
      if (t > pousse) { items[k] = { t: t, v: valeurSync(s, k) }; n++; if (t > maxT) maxT = t; }
    });
    var appel = n ? sbApi('fusionner', { p_id: id, p_items: items }) : sbApi('lire', { p_id: id });
    return appel.then(function (rem) {
      var change = appliquerSync(rem), s2 = lireStore();
      if (s2.sync) { s2.sync.pousse = Math.max(s2.sync.pousse || 0, maxT); s2.sync.dernier = Date.now(); ecrireStore(s2, true); }
      sy.msg = '';
      if (change && !dlgSeance.open && !document.querySelector('dialog[open]')) route();
    }).catch(function () { sy.msg = 'Serveur injoignable pour le moment : on réessaie tout seul.'; })
      .then(function () { sy.enCours = false; if (dlgSync.open) dessinerSync(); });
  }
  function depuis(t) {
    if (!t) return 'jamais';
    var m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'à l\'instant' : m < 60 ? 'il y a ' + m + ' min' : m < 1440 ? 'il y a ' + Math.round(m / 60) + ' h' : 'il y a ' + Math.round(m / 1440) + ' j';
  }
  function nouvelId() {
    var a = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function activerSync(id) {
    var s = lireStore(); s.sync = { id: id, pousse: 0, dernier: 0 }; ecrireStore(s, true);
    syncProposee = ''; sy.msg = ''; dessinerSync(); cycleSync(true);
  }
  function ouvrirSync(idPropose) {
    syncProposee = idPropose || ''; syncArret = false; dessinerSync();
    if (!dlgSync.open) { if (dlgMenu.open) dlgMenu.close(); dlgSync.showModal(); }
  }
  function dessinerSync() {
    var id = syncId(), y = lireStore().sync || {};
    var h = '<div class="f-corps rg"><div class="f-haut"><span class="f-ou">Synchronisation</span><button type="button" class="f-fermer" data-y="fermer" aria-label="Fermer">' + ICO.x + '</button></div>';
    if (syncProposee && syncProposee !== id) {
      h += '<h2 class="f-titre">Rejoindre ton planning ?</h2><p class="note">Ce lien vient d\'un autre de tes appareils. Les séances prévues et faites des deux appareils seront réunies.</p>' +
        '<button type="button" class="btn plein" data-y="rejoindre" data-id="' + syncProposee + '">Oui, synchroniser cet appareil</button>' +
        '<button type="button" class="btn" data-y="non">Non merci</button></div>';
    } else if (id) {
      var lien = LIEN_SYNC + id;
      h += '<h2 class="f-titre">Tes appareils sont reliés</h2>' +
        '<p class="note"><b>' + (sy.enCours ? 'Synchronisation…' : 'Dernière synchro : ' + depuis(y.dernier)) + '</b>' + (sy.msg ? '<br>' + esc(sy.msg) : '') + '</p>' +
        '<button type="button" class="btn plein" data-y="maintenant">Synchroniser maintenant</button>' +
        '<div class="rg-bloc"><div class="rg-lab">Ajouter un appareil</div>' +
        '<p class="note">Sur l\'autre appareil : ouvre ce lien (téléphone, PC), ou dans l\'app Mac : Menu, « Synchroniser mes appareils », puis colle-le.</p>' +
        '<div class="lien-copie"><code>' + esc(lien) + '</code><button type="button" data-y="copier" data-lien="' + esc(lien) + '">Copier le lien</button></div>' +
        '<p class="note">Ce lien est ton secret : ne le donne qu\'à toi-même.</p></div>' +
        '<p class="note">Synchronisés : le planning et les exercices faits. Les réglages de voix restent propres à chaque appareil.</p>' +
        '<button type="button" class="btn" data-y="arret">' + (syncArret ? 'Confirmer : arrêter ici' : 'Arrêter sur cet appareil') + '</button></div>';
    } else {
      h += '<h2 class="f-titre">Le même planning partout</h2>' +
        '<p class="note">Passe du téléphone au Mac ou au PC : tes séances prévues et faites se retrouvent. Gratuit, sans compte.</p>' +
        '<button type="button" class="btn plein" data-y="activer">Activer sur cet appareil</button>' +
        '<div class="rg-bloc"><div class="rg-lab">J\'ai déjà un lien</div>' +
        '<div class="lien-copie"><input type="text" id="sync-lien" class="champ-sync" placeholder="Colle le lien ici" autocomplete="off" autocapitalize="off" spellcheck="false">' +
        '<button type="button" data-y="coller">Rejoindre</button></div>' + (sy.msg ? '<p class="note">' + esc(sy.msg) + '</p>' : '') + '</div></div>';
    }
    dlgSync.innerHTML = h;
  }
  dlgSync.addEventListener('click', function (e) {
    if (e.target === dlgSync) { dlgSync.close(); return; }
    var b = e.target.closest('[data-y]'); if (!b) return;
    var a = b.dataset.y;
    if (a === 'fermer' || a === 'non') { syncProposee = ''; dlgSync.close(); }
    else if (a === 'activer') activerSync(nouvelId());
    else if (a === 'rejoindre') activerSync(b.dataset.id);
    else if (a === 'coller') {
      var m = /[0-9a-f]{32}/i.exec(($('sync-lien').value || '').trim());
      if (m) activerSync(m[0].toLowerCase()); else { sy.msg = 'Je ne trouve pas de lien de synchronisation dans ce texte.'; dessinerSync(); }
    }
    else if (a === 'maintenant') { sy.msg = ''; cycleSync(true).then(dessinerSync); dessinerSync(); }
    else if (a === 'copier') {
      var ok = function () { b.textContent = 'Lien copié ✓'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(b.dataset.lien).then(ok, function () { copierRepli(b.dataset.lien); ok(); });
      else { copierRepli(b.dataset.lien); ok(); }
    }
    else if (a === 'arret') {
      if (!syncArret) { syncArret = true; dessinerSync(); return; }
      var s = lireStore(); delete s.sync; ecrireStore(s, true); syncArret = false; dessinerSync();
    }
  });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') cycleSync(); });
  window.addEventListener('pageshow', function () { cycleSync(); });
  window.addEventListener('online', function () { cycleSync(); });
  setInterval(function () { if (!document.hidden) cycleSync(); }, 30000);
  setTimeout(cycleSync, 1500);

  // ---------- 6j. Tutoriel : quelques écrans qu'on fait glisser ----------
  // Ouvert tout seul à la première visite (clé « feel-good-tuto-vu »), à revoir depuis le menu : « Comment ça marche ».
  // À tenir à jour à chaque nouveauté visible de l'app.
  var dlgTuto = $('tuto'), tutoCible = 0, tutoLibre = true;
  var TICO = {
    fiches: '<path d="M6 3H15L19 7V21H6ZM14 3V8H19M9 12H16M9 16H16"/>',
    seance: '<path d="M3 9V15M6 6V18M18 6V18M21 9V15M6 12H18"/>',
    plan: '<path d="M4 7H20V20H4ZM4 11H20M8 4V8M16 4V8M8 15H10M14 15H16"/>',
    pdf: '<path d="M6 3H15L19 7V21H6ZM14 3V8H19M9 14H15M9 17H13"/>',
    sync: '<path d="M4 11A8 8 0 0 1 18 6L20 8M20 4V8H16M20 13A8 8 0 0 1 6 18L4 16M4 20V16H8"/>',
    tel: '<path d="M8 3H16V21H8ZM11 18H13"/>'
  };
  function tutoSlide(couleur, icone, titre, points, extra) {
    return '<section class="tuto-page" style="--c:' + couleur + '"><div class="tuto-ico"><svg viewBox="0 0 24 24" aria-hidden="true">' + icone + '</svg></div>' +
      '<h2 class="f-titre">' + titre + '</h2><ul>' + points.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' + (extra || '') + '</section>';
  }
  function tutoPages() {
    var inst = !btnInstaller.hidden ? '<button type="button" class="btn" data-t="installer">Mettre l\'icône sur l\'écran d\'accueil</button>' : '';
    return [
      tutoSlide('#FFC400', TICO.fiches, 'Des fiches claires', [
        'Quatre familles : <b>Sport</b>, <b>Soins</b> (douleurs, tendinites), <b>Étirements</b> et <b>Relax</b>.',
        'Chaque fiche tient sur une feuille <b>recto verso</b> : les exercices, puis les séances types et la récupération. Touche un exercice pour le voir en grand.',
        'Une idée en tête ? <b>Rechercher</b> (menu ou colonne de gauche) trouve un exercice ou une fiche.',
        'Quelques écrans pour tout comprendre. Fais glisser, ou touche <b>Suivant</b>.']),
      tutoSlide('#FF3D8B', TICO.seance, 'La séance guidée', [
        'Sur une fiche, touche <b>Séance guidée</b> : choisis ton niveau ou une séance type (les cases de niveau de la fiche, comme <b>Facile</b> ou <b>Costaud</b>, la lancent aussi).',
        'La voix annonce chaque exercice, les <b>bips</b> rythment l\'effort et la récupération : tu n\'as plus à regarder l\'écran.',
        'Voix, volume, bips et vitesse se règlent dans <b>Menu, Son et voix</b>. Si tu n\'entends rien, vérifie le son de l\'appareil.']),
      tutoSlide('#A58BFF', TICO.plan, 'Ton planning', [
        'Onglet <b>Planning</b> : le calendrier du mois. Touche un jour pour y ajouter une séance.',
        '<b>« Créer mon planning »</b> te pose quelques questions, une par écran : ton objectif, tes jours d\'entraînement, la durée. Le planning se construit tout seul, et tu peux ensuite le modifier jour par jour.',
        '<b>Un rappel ?</b> Les séances sont ajoutées à l\'agenda de ton téléphone ou de ton ordinateur : à l\'heure choisie, une notification te prévient (bouton <b>« Rappels de séance »</b> du planning).',
        'Une séance guidée terminée se <b>coche toute seule</b> dans le planning.']),
      tutoSlide('#2EE07A', TICO.pdf, 'Matériel et PDF', [
        'Pas de matériel à la maison ? Désactive <b>« J\'ai du matériel »</b> dans le menu : il ne reste que les fiches sans matériel.',
        '<b>Exporter en PDF</b> (sur une fiche, dans le menu) imprime la fiche en deux pages A4, recto et verso.']),
      tutoSlide('#1F4BFF', TICO.sync, 'Un seul planning, plusieurs appareils', [
        'Passe du téléphone au Mac ou au PC : <b>Menu, Synchroniser mes appareils</b>, puis <b>Activer</b>.',
        'Ouvre le <b>lien</b> obtenu sur l\'autre appareil (ou colle-le dans l\'app Mac) : le planning et les séances faites se retrouvent partout, quelques secondes après chaque changement.',
        'Ce lien est ton secret, ne le donne qu\'à toi-même. Les réglages de voix restent propres à chaque appareil.']),
      tutoSlide('#FFC400', TICO.tel, 'Toujours sur toi', [
        'Mets l\'icône sur ton écran d\'accueil : un toucher et l\'app s\'ouvre en plein écran, même sans réseau.',
        'Sur Mac et PC, le bouton <b>Installer</b> de la barre explique comment faire.',
        'Pour revoir ce tutoriel : <b>Menu, Comment ça marche</b>.'], inst)
    ];
  }
  function tutoVu() { try { return !!localStorage.getItem('feel-good-tuto-vu'); } catch (e) { return true; } }
  function ouvrirTuto() {
    try { localStorage.setItem('feel-good-tuto-vu', '1'); } catch (e) { /* sans effet */ }
    var p = tutoPages();
    dlgTuto.innerHTML = '<div class="f-corps tuto"><div class="f-haut"><span class="f-ou">Comment ça marche</span>' +
      '<button type="button" class="f-fermer" data-t="fermer" aria-label="Fermer">' + ICO.x + '</button></div>' +
      '<div class="tuto-piste" id="tuto-piste">' + p.join('') + '</div>' +
      '<div class="tuto-points" id="tuto-points">' + p.map(function (x, i) { return '<i' + (i ? '' : ' class="on"') + '></i>'; }).join('') + '</div>' +
      '<div class="tuto-pied"><button type="button" class="btn" data-t="passer">Passer</button><button type="button" class="btn plein" data-t="suivant">Suivant</button></div></div>';
    if (!dlgTuto.open) { if (dlgMenu.open) dlgMenu.close(); dlgTuto.showModal(); }
    var pi = dlgTuto.querySelector('#tuto-piste'); tutoCible = 0; tutoLibre = true;
    pi.addEventListener('scroll', function () { majTuto(); });
    ['touchstart', 'wheel', 'pointerdown'].forEach(function (ev) { pi.addEventListener(ev, function () { tutoLibre = true; }, { passive: true }); });
    majTuto();
  }
  function majTuto(force) {
    var pi = dlgTuto.querySelector('#tuto-piste'); if (!pi) return;
    var k = typeof force === 'number' ? force : Math.round(pi.scrollLeft / pi.clientWidth), fin = k >= pi.children.length - 1;
    dlgTuto.querySelectorAll('#tuto-points i').forEach(function (e, i) { e.className = i === k ? 'on' : ''; });
    dlgTuto.querySelector('[data-t=suivant]').textContent = fin ? 'C\'est parti' : 'Suivant';
    dlgTuto.querySelector('[data-t=passer]').hidden = fin;
    if (tutoLibre) tutoCible = k;
  }
  dlgTuto.addEventListener('click', function (e) {
    if (e.target === dlgTuto) { dlgTuto.close(); return; }
    var b = e.target.closest('[data-t]'); if (!b) return;
    var pi = dlgTuto.querySelector('#tuto-piste'), a = b.dataset.t;
    if (a === 'fermer' || a === 'passer') dlgTuto.close();
    else if (a === 'installer') { dlgTuto.close(); btnInstaller.click(); }
    else if (a === 'suivant') {
      if (tutoCible >= pi.children.length - 1) { dlgTuto.close(); return; }
      tutoLibre = false; tutoCible += 1; pi.scrollTo({ left: tutoCible * pi.clientWidth }); majTuto(tutoCible);
    }
  });

  // Hors ligne et mises à jour : sw.js. Une nouvelle version s'affiche au changement d'écran suivant,
  // jamais au milieu d'une séance.
  var majPrete = false;
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) {
    var dejaControle = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () { /* pas grave : l'app marche en ligne */ });
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (dejaControle) majPrete = true; });
  }
  // Mise à jour sans effort : au retour dans l'app (et 4 s après l'ouverture), on compare avec la version en ligne.
  // Identique : rien. Nouvelle et rien en cours : rechargement. Séance, saisie ou fenêtre ouverte : bandeau, au choix de la personne.
  function verifierVersion() {
    if (VERSION_APP === 'dev' || pont || !navigator.onLine || !/^https?:$/.test(location.protocol)) return;
    fetch('sw.js?v=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (t) {
      var m = t.match(/^var VERSION = '([^']+)'/m);
      if (!m || m[1] === VERSION_APP) return;
      var occupe = dlgSeance.open || document.querySelector('dialog[open]') ||
        Array.prototype.some.call(document.querySelectorAll('input[type=text],input:not([type]),textarea'), function (i) { return i.value; });
      if (!occupe) { location.reload(); return; }
      if (!document.getElementById('maj')) {
        var b = document.createElement('button'); b.id = 'maj'; b.type = 'button';
        b.textContent = 'Nouvelle version : toucher pour mettre à jour';
        b.onclick = function () { location.reload(); };
        document.body.appendChild(b);
      }
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') verifierVersion(); });
  window.addEventListener('pageshow', verifierVersion);
  setTimeout(verifierVersion, 4000);
  window.addEventListener('hashchange', function () {
    if (majPrete && !dlgSeance.open) { majPrete = false; location.reload(); }
  });
  // Bouton « Installer » de la barre : met l'icône de l'app sur l'écran d'accueil.
  // Android et Chrome le font d'un seul toucher ; Apple ne le permet pas aux sites sur iPhone :
  // le bouton ouvre alors un guide en trois gestes (Partager, Sur l'écran d'accueil, Ajouter).
  var btnInstaller = $('installer'), dlgInstall = $('installation'), invite = null;
  var UA = navigator.userAgent;
  var estIPad = /iPad/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var estIOS = /iPhone|iPod/.test(UA) || estIPad;
  function estInstallee() {
    return !!window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  }
  var bureau = !estIOS && !/Android|Mobi/i.test(UA);
  function installable() {
    return !pont && /^https?:$/.test(location.protocol) && !estInstallee() &&
      (estIOS || !!invite || navigator.maxTouchPoints > 0 || (bureau && /Chrome|Edg\/|Safari|Firefox/.test(UA)));
  }
  function majBoutonInstaller() { btnInstaller.hidden = !installable(); if ((location.hash === '' || location.hash === '#/') && !document.querySelector('.bandeau-install') !== !bandeauInstallation()) route(); }
  function bandeauInstallation() {
    var vu = +localStorage.getItem('feel-good-bandeau') || 0;
    if (!installable() || bureau || Date.now() - vu < 7 * 864e5) return '';
    return '<div class="bandeau-install"><div><b>Mets Feel Good sur ton écran d\'accueil</b><span>Une icône, un toucher : tes séances sont toujours sur toi.</span></div>' +
      '<button type="button" class="btn-i" data-ban="installer">Installer</button><button type="button" class="x" data-ban="plus-tard" aria-label="Plus tard">×</button></div>';
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); invite = e; majBoutonInstaller(); });
  window.addEventListener('appinstalled', function () { invite = null; majBoutonInstaller(); });
  btnInstaller.addEventListener('click', function () {
    if (invite) {
      var i = invite; invite = null;
      i.prompt();
      i.userChoice.then(majBoutonInstaller, majBoutonInstaller);
      return;
    }
    guideInstallation();
  });
  function guideInstallation() {
    var autreAppli = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|LinkedInApp|Twitter|GSA\//i.test(UA);
    localStorage.setItem('feel-good-guide-vu', '1');
    var etapes = bureau ? [
      'Ouvre ce lien dans <b>Edge</b> ou <b>Chrome</b> (sur Mac : <b>Safari</b> convient aussi).',
      'Clique sur l\'icône <b>Installer</b> à droite de la barre d\'adresse (un écran avec une flèche). Sinon : menu <b>⋯</b> ou <b>⋮</b>, puis <b>« Applications »</b> et <b>« Installer »</b> (Safari : menu <b>Fichier</b>, <b>« Ajouter au Dock »</b>).',
      'Confirme. Feel Good s\'ouvre dans sa propre fenêtre ; retrouve-le dans le menu <b>Démarrer</b> (Windows) ou le <b>Dock</b>. Tu peux l\'épingler à la barre des tâches.'
    ] : estIOS ? [
      'Ouvre le lien dans <b>Safari</b>. Pas dans Messages, WhatsApp ou Mail : ces apps ouvrent le lien dans une mini-fenêtre sans l\'option.',
      'Touche <b>Partager</b> <i class="partager"></i> ' + (estIPad ? 'en haut' : 'en bas') + ' de l\'écran.',
      'Touche <b>« Afficher plus »</b> (ou <b>« Plus »</b>) dans la liste des actions : « Sur l\'écran d\'accueil » s\'y cache.',
      'Touche <b>« Sur l\'écran d\'accueil »</b>, puis <b>« Ajouter »</b> en haut à droite. L\'icône Feel Good apparaît sur ton écran.'
    ] : [
      'Ouvre le menu <b>⋮</b> de ton navigateur (Samsung Internet : le menu <b>≡</b>).',
      'Touche <b>« Installer l\'application »</b> ou <b>« Ajouter à l\'écran d\'accueil »</b> (Samsung Internet : « Ajouter la page à », puis « Écran d\'accueil »).',
      'Confirme : l\'icône Feel Good apparaît sur ton écran.'
    ];
    var LIEN = 'https://feelgood-alex.github.io/feel-good/';
    etapes[0] += '<div class="lien-copie"><code>' + LIEN + '</code><button type="button" data-i="copier" data-lien="' + LIEN + '">Copier le lien</button></div>';
    dlgInstall.innerHTML = '<div class="f-corps"><div class="f-haut"><span class="f-ou">Installer l\'app</span>' +
      '<button type="button" class="f-fermer" data-i="fermer" aria-label="Fermer">' + ICO.x + '</button></div>' +
      '<h2 class="f-titre" id="installation-titre">Feel Good sur ton écran d\'accueil</h2>' +
      '<ol class="etapes">' + etapes.map(function (t, k) { return '<li><span>' + (k + 1) + '</span><div>' + t + '</div></li>'; }).join('') + '</ol>' +
      (autreAppli ? '<p class="note">Ce lien s\'est ouvert dans une autre app (Messenger, Instagram…) : touche d\'abord <b>« Ouvrir dans ' + (estIOS ? 'Safari' : 'Chrome') + ' »</b> (menu ⋯ ou ⋮), puis refais ces gestes.</p>' : '') +
      '<p class="note">Une fois installée, l\'app s\'ouvre en plein écran et marche même sans réseau.</p>' +
      (estIOS && !estIPad ? '<div class="fleche-bas" aria-hidden="true">↓</div>' : '') + '</div>';
    dlgInstall.showModal();
  }
  function copierRepli(t) {
    var x = document.createElement('textarea'); x.value = t; x.style.position = 'fixed'; x.style.opacity = '0';
    document.body.appendChild(x); x.select(); try { document.execCommand('copy'); } catch (_) {} x.remove();
  }
  dlgInstall.addEventListener('click', function (e) {
    var cp = e.target.closest('[data-i="copier"]');
    if (cp) {
      var ok = function () { cp.textContent = 'Lien copié ✓'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(cp.dataset.lien).then(ok, function () { copierRepli(cp.dataset.lien); ok(); });
      else { copierRepli(cp.dataset.lien); ok(); }
      return;
    }
    if (e.target === dlgInstall || e.target.closest('[data-i="fermer"]')) dlgInstall.close();
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ban]'); if (!b) return;
    if (b.dataset.ban === 'installer') btnInstaller.click();
    else { localStorage.setItem('feel-good-bandeau', String(Date.now())); route(); }
  });
  majBoutonInstaller();
  // iPhone : Apple n'autorise aucun ajout automatique, le guide s'ouvre donc tout seul la première fois
  // Première visite : le tutoriel d'abord (sa dernière page propose l'installation) ; sinon iPhone : le guide d'installation, une fois.
  if (!tutoVu()) setTimeout(function () { if (!dlgSync.open && !dlgInstall.open) ouvrirTuto(); }, 900);
  else if (estIOS && installable() && !localStorage.getItem('feel-good-guide-vu')) setTimeout(guideInstallation, 1200);

  window.addEventListener('hashchange', route);
  route();
})();
