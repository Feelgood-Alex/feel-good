/* Feel Good : navigation, fiches, fiche d'exercice, séance guidée (minuteur, sons, voix) et suivi.
   Les fiches viennent de src/fiches.js (généré par outils/importer-design.py).
   Plan : 1. Suivi et réglages  2. Utilitaires  3. Catalogue et colonne  4. Écrans  5. Fiche d'exercice
          6. Séance : lecture des doses, construction des étapes, réglage, lecteur, sons  7. Navigation */
(function () {
  'use strict';

  var D = window.FICHES;
  var $ = function (id) { return document.getElementById(id); };
  var vue = $('vue'), cote = $('cote'), titreBarre = $('barre-titre'), btnRetour = $('retour'), btnImprimer = $('imprimer');
  var feuille = $('feuille'), reglage = $('reglage'), dlgSeance = $('seance');
  var pont = window.webkit && window.webkit.messageHandlers;   // app Mac
  var NOMS_CAT = { sport: 'Sport', soins: 'Soins', relax: 'Relax' };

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
  function ecrireStore(s) {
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
    return { bips: r.bips !== false, voix: !!r.voix, tic: !!r.tic, prepa: r.prepa || 10 };
  }
  function enregistrerReglages(r) { var s = lireStore(); s.reglages = r; ecrireStore(s); }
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
    relax: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M31 24A12 12 0 1 1 16 9A9.5 9.5 0 0 0 31 24Z"/></svg>',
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
  function etiquetteSeance(f) {
    var s = f.seance;
    if (s.mode === 'circuit') return s.effort + '″ / ' + s.recup + '″';
    if (s.mode === 'routine') return 'Enchaînement';
    return 'Séries';
  }
  function faitsFiche(id) { return faitsDuJour().filter(function (c) { return c.indexOf(id + '/') === 0; }).length; }

  function dessinerCote() {
    var h = '<a class="marque" href="#/"><span>FEEL</span> <b>GOOD</b></a>';
    D.categories.forEach(function (c) {
      h += '<div class="cote-cat" data-cat="' + c.id + '"><a class="cote-titre" href="#/' + c.id + '">' + ICO[c.id] + '<span>' + c.nom + '</span></a>';
      c.groupes.forEach(function (g) {
        h += '<div class="cote-groupe">' + esc(g.nom) + '</div>';
        g.fiches.forEach(function (id) {
          h += '<a class="cote-fiche" href="#/fiche/' + id + '" data-fiche="' + id + '">' + esc(D.fiches[id].nom) + '</a>';
        });
      });
      h += '</div>';
    });
    cote.innerHTML = h;
  }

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
      '<div class="ligne-titre">' + esc(f.titre) + '</div>' +
      '<div class="ligne-sous">' + pluriel(f.exos, 'exercice') +
      (f.seance.mode === 'circuit' ? ' · <span class="puce">' + ICO.chrono + etiquetteSeance(f) + '</span>' : '') +
      (faits ? ' · <span class="ok">✓ ' + faits + ' aujourd\'hui</span>' : '') + '</div></div>' +
      '<span class="chevron" aria-hidden="true"></span></a>';
  }

  function ecranAccueil() {
    var faits = faitsDuJour().length, sug = suggestion(), der = lireStore().derniere;
    var h = '<div class="ecran">' +
      hero('Sport · Soins · Relax', 'Feel <span>Good</span>', 'Choisis une fiche, touche un exercice pour le voir en grand, ou lance la séance guidée : le minuteur s\'occupe du rythme.');
    h += '<div class="duo">' +
      '<div><div class="mini-titre">' + sug.quand + '</div>' + carteFiche(D.fiches[sug.id], true) + '</div>' +
      (der && D.fiches[der] && der !== sug.id ? '<div><div class="mini-titre">Reprendre</div>' + carteFiche(D.fiches[der], true) + '</div>' : '') +
      '</div>';
    h += '<div class="tuiles">' + D.categories.map(function (c) {
      var ids = fichesDe(c);
      return '<a class="tuile" data-cat="' + c.id + '" href="#/' + c.id + '"><div class="tuile-ico">' + ICO[c.id] + '</div>' +
        '<div><div class="tuile-nom">' + c.nom + '</div><div class="tuile-accroche">' + c.accroche + '</div>' +
        '<div class="tuile-detail">' + pluriel(ids.length, 'fiche') + ' · ' + c.groupes.map(function (g) { return g.nom; }).join(', ') + '</div></div>' +
        '<span class="chevron" aria-hidden="true"></span></a>';
    }).join('') + '</div>';
    if (faits) h += '<div class="stat"><b>' + faits + '</b><div><strong>' + (faits > 1 ? 'exercices faits' : 'exercice fait') + ' aujourd\'hui.</strong> Chaque séance compte !</div></div>';
    return h + '</div>';
  }

  var INTRO = {
    sport: ['Sport', 'Bouge <span>bien</span>', 'Échauffements, muscu, circuits chronométrés et course à pied.'],
    soins: ['Soins · tendinites', 'Rééduc <span>pas à pas</span>', 'Mobilité, renforcement doux et étirements · régularité avant intensité.'],
    relax: ['Relax · étirements & récup', 'Respire, <span>relâche</span>', 'Des routines pour chaque moment de la journée, par zone, du souffle et de quoi bien récupérer.']
  };
  function ecranCategorie(cat) {
    var t = INTRO[cat.id];
    var h = '<div class="ecran">' + hero(t[0], t[1], t[2]);
    cat.groupes.forEach(function (g) {
      h += section(g.nom.toUpperCase()) + '<div class="liste">' + g.fiches.map(function (id) { return carteFiche(D.fiches[id]); }).join('') + '</div>';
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
      '<button type="button" class="btn-pdf" data-act="pdf" title="Imprimer ou enregistrer la fiche en PDF A4 (recto verso)">' + ICO.pdf + '<span>PDF A4</span></button></div>' +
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
  function preparerExercices() {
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
        if (routine) E.push({ type: 'transition', dur: 8, x: x, label: 'Mets-toi en place' });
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
  function ouvrirReglage() {
    var f = courant, s = f.seance, exos = courant.exercices;
    var exclus = function (x) { return s.exclure.indexOf(x.section) >= 0; };
    var choix = {};
    var niveauDefaut = s.niveaux.length ? s.niveaux[Math.min(1, s.niveaux.length - 1)] : null;
    if (s.presets.length) {
      s.presets[0].nums.forEach(function (n) { exos.forEach(function (x, i) { if (x.num === n) choix[i] = true; }); });
    } else if (niveauDefaut && niveauDefaut.n) {
      exos.forEach(function (x, i) { if (!x.mini && !exclus(x) && i < niveauDefaut.n) choix[i] = true; });
    } else {
      exos.forEach(function (x, i) { if (!exclus(x)) choix[i] = true; });
    }
    prep = { f: f, exos: exos, choix: choix, tours: niveauDefaut && niveauDefaut.tours ? niveauDefaut.tours : 2, repos: s.repos, niveau: niveauDefaut ? niveauDefaut.nom : (s.presets[0] ? s.presets[0].nom : '') };
    dessinerReglage();
    reglage.showModal();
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
    h += '<div class="rg-bloc"><div class="rg-lab">Sons</div><div class="bascules">' +
      bascule('bips', 'Bips', 'décompte 3-2-1 et changements', r.bips) +
      bascule('voix', 'Voix', 'annonce l\'exercice suivant', r.voix) +
      bascule('tic', 'Tic-tac', 'une pulsation par seconde pendant l\'effort', r.tic) + '</div></div>';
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
      prep.niveau = o.nom;
      if (o.tours) prep.tours = o.tours;
      if (o.nums) { prep.choix = {}; prep.exos.forEach(function (x, i) { if (o.nums.indexOf(x.num) >= 0) prep.choix[i] = true; }); }
      if (o.n) { prep.choix = {}; prep.exos.forEach(function (x, i) { if (!x.mini && i < o.n) prep.choix[i] = true; }); }
    } else if (a === 'tours') { prep.tours = Math.min(8, Math.max(1, prep.tours + (+b.dataset.d))); prep.niveau = ''; }
    else if (a === 'repos') prep.repos = +b.dataset.v;
    else if (a === 'tout') { prep.exos.forEach(function (x, i) { prep.choix[i] = true; }); prep.niveau = ''; }
    else if (a === 'rien') { prep.choix = {}; prep.niveau = ''; }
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
    tic: function () { this.bip(1500, 0.03, 0.08); },
    effort: function () { this.bip(880, 0.12); this.bip(1175, 0.25, 0.3, 0.14); },
    repos: function () { this.bip(523, 0.3, 0.25); },
    fin: function () { [0, 0.18, 0.36].forEach(function (q, i) { son.bip([784, 988, 1319][i], 0.22, 0.3, q); }); }
  };
  function parler(texte) {
    if (!reglages().voix || !window.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(texte);
      u.lang = 'fr-FR'; u.rate = 1.05;
      var v = speechSynthesis.getVoices().filter(function (v) { return /^fr/i.test(v.lang); })[0];
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch (e) { /* voix indisponible */ }
  }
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
    son.init();
    var E = construireEtapes(prep.f, choisis(), { prepa: r.prepa, tours: prep.tours, repos: prep.repos });
    S = { f: prep.f, E: E, i: -1, debut: Date.now(), faits: {}, pause: false, t: null };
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
    S.pause = false;
    S.reste = e.dur;
    S.fin = Date.now() + e.dur * 1000;
    S.ecoule0 = Date.now();
    S.dernierSec = Math.ceil(e.dur);
    S.phase = -1;
    dessinerSeance();
    var r = reglages();
    if (e.type === 'fin') { terminer(); return; }
    if (r.bips) { if (e.type === 'effort') son.effort(); else if (e.type === 'repos' || e.type === 'transition') son.repos(); else if (e.type === 'manuel') son.bip(880, 0.15); }
    annoncer(e);
  }
  function annoncer(e) {
    var d = lireDose(e.x.dose);
    if (e.type === 'prepa') parler('Prépare-toi. Premier exercice : ' + e.x.titre);
    else if (e.type === 'effort') {
      var avant = S.E[S.i - 1];
      if (avant && avant.type === 'transition' && /^Change/.test(avant.label)) parler(e.label.split(' · ').pop());   // 2e côté
      else parler(e.x.titre + ', ' + vocal(e.dur));
    }
    else if (e.type === 'manuel') parler(e.x.titre + (e.label ? ', ' + e.label.replace('/', ' sur ') : '') + (e.reps ? ', ' + e.reps.replace('–', ' à ').replace('/', 'par') : ''));
    else if (e.type === 'repos') parler((e.label === 'Récup' ? 'Récup' : e.label) + '. Ensuite : ' + e.x.titre);
    else if (e.type === 'transition') parler(e.label);
    return d;
  }
  function vocal(s) { return s >= 60 && s % 60 === 0 ? (s / 60) + (s === 60 ? ' minute' : ' minutes') : s + ' secondes'; }
  function tick() {
    if (!S || S.pause) return;
    var e = etape(), r = reglages();
    if (!e || e.type === 'fin') return;
    if (e.type === 'manuel') { majTemps(); return; }
    S.reste = Math.max(0, (S.fin - Date.now()) / 1000);
    var sec = Math.ceil(S.reste);
    if (sec !== S.dernierSec) {
      S.dernierSec = sec;
      if (r.bips && sec > 0 && sec <= 3 && e.dur >= 5) son.bip(660, 0.09);
      else if (r.tic && e.type === 'effort' && sec > 0 && !e.souffle) son.tic();
    }
    if (e.souffle) majSouffle(e);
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
    var PH = { prepa: 'Prépare-toi', effort: e.souffle ? 'Respire' : f.seance.mode === 'routine' ? 'En place' : 'Effort', manuel: 'À ton rythme', repos: e.label === 'Récup' ? 'Récup' : 'Repos', transition: 'Transition' };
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
    if (e.type === 'manuel') { el.innerHTML = '<span class="sc-chrono-up">' + chrono((Date.now() - S.ecoule0) / 1000) + '</span>'; return; }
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
    if (reglages().bips) son.fin();
    parler('Séance terminée. Bravo !');
    var tps = (Date.now() - S.debut) / 1000;
    dlgSeance.innerHTML = '<div class="sc sc-final" data-type="fin"><div class="sc-bravo">' +
      '<div class="hero-kicker">' + esc(S.f.nom) + '</div><h2>Bravo <span>!</span></h2>' +
      '<p>' + pluriel(cles.length, 'exercice') + ' en ' + duree(tps) + '. ' + (S.f.categorie === 'relax' ? 'Prends le temps de respirer.' : 'Pense à boire un verre d\'eau.') + '</p>' +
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
    else if (a === 'son') { var r = reglages(), on = !(r.bips || r.voix); r.bips = on; if (!on) { r.voix = false; r.tic = false; } enregistrerReglages(r); if (on) son.bip(880, 0.08); dessinerSeance(); }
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

  // ---------- 7. Navigation ----------
  function route() {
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
    } else if (categorie(h[0])) {
      cat = h[0]; titre = NOMS_CAT[cat]; retour = '#/';
      html = ecranCategorie(categorie(cat));
    } else {
      html = ecranAccueil();
    }
    document.body.dataset.cat = cat;
    vue.innerHTML = html;
    titreBarre.textContent = titre;
    document.title = titre === 'Feel Good' ? 'Feel Good' : titre + ' · Feel Good';
    btnRetour.hidden = !retour;
    btnRetour.dataset.vers = retour || '';
    btnImprimer.hidden = !courant;
    Array.prototype.forEach.call(document.querySelectorAll('.onglets a'), function (a) {
      if (a.dataset.onglet === (cat || 'accueil')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    Array.prototype.forEach.call(cote.querySelectorAll('a'), function (a) {
      var actif = ficheId ? a.dataset.fiche === ficheId : (a.getAttribute('href') === '#/' + (cat || ''));
      if (actif) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (courant) preparerExercices();
    window.scrollTo(0, 0);
    vue.scrollTop = 0;
  }

  btnRetour.addEventListener('click', function () { location.hash = btnRetour.dataset.vers || '#/'; });
  btnImprimer.addEventListener('click', imprimer);
  function imprimer() { if (pont && pont.imprimer) pont.imprimer.postMessage(''); else window.print(); }
  vue.addEventListener('click', function (e) {
    var a = e.target.closest('[data-act="seance"]');
    if (a && courant) { ouvrirReglage(); return; }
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
  });
  // Raccourcis appelés par les menus de l'app Mac
  window.__feelgood = {
    seance: function () { if (courant && !dlgSeance.open) ouvrirReglage(); },
    imprimer: imprimer
  };

  // ---------- 8. Version iPhone (app web installée sur l'écran d'accueil) ----------
  // Hors ligne et mises à jour : sw.js. Une nouvelle version s'affiche au changement d'écran suivant,
  // jamais au milieu d'une séance.
  var majPrete = false;
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) {
    var dejaControle = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(function () { /* pas grave : l'app marche en ligne */ });
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (dejaControle) majPrete = true; });
  }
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
  function majBoutonInstaller() {
    btnInstaller.hidden = !(!pont && /^https?:$/.test(location.protocol) && !estInstallee() &&
      (estIOS || !!invite || navigator.maxTouchPoints > 0));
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
    var etapes = estIOS ? [
      'Touche <b>Partager</b> <i class="partager"></i> ' + (estIPad ? 'en haut' : 'en bas') + ' de l\'écran.',
      'Touche <b>« Afficher plus »</b> (ou <b>« Plus »</b>) dans la liste des actions : « Sur l\'écran d\'accueil » s\'y cache.',
      'Touche <b>« Sur l\'écran d\'accueil »</b>, puis <b>« Ajouter »</b> en haut à droite. L\'icône Feel Good apparaît sur ton écran.'
    ] : [
      'Ouvre le menu <b>⋮</b> de ton navigateur (Samsung Internet : le menu <b>≡</b>).',
      'Touche <b>« Installer l\'application »</b> ou <b>« Ajouter à l\'écran d\'accueil »</b> (Samsung Internet : « Ajouter la page à », puis « Écran d\'accueil »).',
      'Confirme : l\'icône Feel Good apparaît sur ton écran.'
    ];
    dlgInstall.innerHTML = '<div class="f-corps"><div class="f-haut"><span class="f-ou">Installer l\'app</span>' +
      '<button type="button" class="f-fermer" data-i="fermer" aria-label="Fermer">' + ICO.x + '</button></div>' +
      '<h2 class="f-titre" id="installation-titre">Feel Good sur ton écran d\'accueil</h2>' +
      '<ol class="etapes">' + etapes.map(function (t, k) { return '<li><span>' + (k + 1) + '</span><div>' + t + '</div></li>'; }).join('') + '</ol>' +
      (autreAppli ? '<p class="note">Ce lien s\'est ouvert dans une autre app (Messenger, Instagram…) : touche d\'abord <b>« Ouvrir dans ' + (estIOS ? 'Safari' : 'Chrome') + ' »</b> (menu ⋯ ou ⋮), puis refais ces gestes.</p>' : '') +
      '<p class="note">Une fois installée, l\'app s\'ouvre en plein écran et marche même sans réseau.</p>' +
      (estIOS && !estIPad ? '<div class="fleche-bas" aria-hidden="true">↓</div>' : '') + '</div>';
    dlgInstall.showModal();
  }
  dlgInstall.addEventListener('click', function (e) {
    if (e.target === dlgInstall || e.target.closest('[data-i="fermer"]')) dlgInstall.close();
  });
  majBoutonInstaller();

  dessinerCote();
  window.addEventListener('hashchange', route);
  route();
})();
