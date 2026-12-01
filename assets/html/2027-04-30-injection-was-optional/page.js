// Page-level behaviour for the post (owner: builder-design).
(function () {
  var nav = document.querySelector('d-contents nav');
  if (!nav || document.querySelector('.toc-pill')) return;
  var pill = document.createElement('div');
  pill.className = 'toc-pill';
  var details = document.createElement('details');
  var summary = document.createElement('summary');
  summary.textContent = 'Contents';
  details.appendChild(summary);
  var list = document.createElement('nav');
  list.className = 'toc-list';
  list.setAttribute('aria-label', 'Contents');
  var heading = nav.querySelector('h3');
  if (heading) heading.remove();
  while (nav.firstChild) list.appendChild(nav.firstChild);
  details.appendChild(list);
  pill.appendChild(details);
  list.addEventListener('click', function (event) { if (event.target.closest('a')) details.open = false; });
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') details.open = false; });
  document.addEventListener('click', function (event) { if (details.open && !pill.contains(event.target)) details.open = false; });
  // A click inside a figure's iframe never reaches this document; it blurs the window instead.
  window.addEventListener('blur', function () { details.open = false; });
  // A fixed pill covers text wherever the side margin is narrower than the pill. At 960 px and
  // wider it floats in the left margin, clear of the 704 px column; narrower, it sits in the
  // flow right after the abstract, where it never covers anything. The abstract is the element
  // with id "abstract": a container, or a heading followed by the abstract's text (paragraphs and
  // lists, up to the first figure or heading). A page without one gets the pill after its first
  // paragraph.
  var wide = window.matchMedia('(min-width: 960px)');
  var article = document.querySelector('d-article');
  var anchor = article && article.querySelector(':scope > #abstract');
  if (anchor && /^H[1-6]$/.test(anchor.tagName)) {
    while (anchor.nextElementSibling && /^(P|UL|OL|BLOCKQUOTE)$/.test(anchor.nextElementSibling.tagName)) {
      anchor = anchor.nextElementSibling;
    }
  } else if (!anchor) {
    anchor = article && article.querySelector(':scope > p');
  }
  function place() {
    if (wide.matches || !anchor) {
      pill.classList.remove('inline');
      // Outside d-article: its "contain: layout" would make it the box a fixed element is placed in.
      document.body.appendChild(pill);
    } else {
      pill.classList.add('inline');
      anchor.after(pill);
    }
  }
  place();
  wide.addEventListener('change', place);
})();

// Numbers line up in every table: a cell whose text starts with a digit, a sign or "<" is
// numeric. A column whose numeric body cells are at least as many as its text cells (cells that
// mark a missing value, such as empty, a dash, "not run" or "n/a", do not count) is a numeric
// column: all its cells, header and words such as a verdict row's included, are .num
// (right-aligned, tabular figures), so the column keeps one edge. Any other column stays left,
// numbers included. The first (label) column stays left. A numeric cell breaks only between
// its values, never inside one: "< 0.001" or "(68-85)" stays on one line.
(function () {
  var NUMERIC = /^[0-9+\-\u2212\u00b1<>\u2264\u2265~\u2248]/;
  var BLANK = /^(?:[\u2014\u2013-]?|not run(?: yet)?|n\/a)$/i;
  function kind(cell) {
    var text = cell.textContent.trim();
    if (BLANK.test(text)) return 'blank';
    return NUMERIC.test(text) ? 'num' : 'text';
  }
  // A cell's values: a number with its unit ("15 sites"), a comparison sign with its number
  // ("< 0.001"), a change, a comparison or a count with both its sides ("83 \u2192 12",
  // "100 vs 98", "0 of 20") and a parenthesised group ("(0.42 to 2.0)", "(72 : 1, p < 0.001)")
  // each stay whole. A parenthesised group after the cell's first value is its interval
  // (.interval): the fit code below keeps a column's intervals all inline or all on their own
  // line, and lets an interval break after a comma or a semicolon in it ("(72 : 1, / p < 0.001)")
  // only where the table would not fit its box otherwise (Table 3 at 390).
  var SIGN = /^[<>=\u2264\u2265~\u2248]$/;
  var CONNECTOR = /^(?:\u2192|vs\.?|of)$/;
  function valuesOf(text) {
    var out = [];
    var depth = 0;
    text.trim().split(/\s+/).forEach(function (word) {
      var last = out.length - 1;
      var lastWord = last >= 0 ? out[last].split(' ').pop() : '';
      var joins = last >= 0 && (depth > 0 || SIGN.test(lastWord) || CONNECTOR.test(lastWord) ||
        CONNECTOR.test(word) || (/^[A-Za-z]/.test(word) && out[last].charAt(0) !== '('));
      if (joins) out[last] += ' ' + word;
      else out.push(word);
      depth = Math.max(0, depth + (word.match(/\(/g) || []).length - (word.match(/\)/g) || []).length);
    });
    return out;
  }
  function valueSpan(value, interval) {
    var span = document.createElement('span');
    span.className = interval ? 'nowrap interval' : 'nowrap';
    var parts = value.replace(/([,;]) /g, '$1\n').split('\n');
    if (!interval || parts.length === 1) {
      span.textContent = value;
      return span;
    }
    parts.forEach(function (part, i) {
      if (i > 0) span.appendChild(document.createTextNode(' '));
      var whole = document.createElement('span');
      whole.className = 'nowrap';
      whole.textContent = part;
      span.appendChild(whole);
    });
    return span;
  }
  // Only the cell's own text is split into values; its markup (a nowrap span the post wrote, a
  // superscript) stays as it is.
  function keepValuesWhole(cell) {
    var first = true;
    Array.prototype.slice.call(cell.childNodes).forEach(function (node) {
      var text = node.textContent;
      if (node.nodeType !== Node.TEXT_NODE) {
        if (text.trim()) first = false;
        return;
      }
      if (!text.trim()) return;
      var fragment = document.createDocumentFragment();
      if (/^\s/.test(text) && !first) fragment.appendChild(document.createTextNode(' '));
      valuesOf(text).forEach(function (value, i) {
        if (i > 0) fragment.appendChild(document.createTextNode(' '));
        fragment.appendChild(valueSpan(value, !first && value.charAt(0) === '('));
        first = false;
      });
      if (/\s$/.test(text)) fragment.appendChild(document.createTextNode(' '));
      cell.replaceChild(fragment, node);
    });
  }
  document.querySelectorAll('d-article table').forEach(function (table) {
    var rows = Array.prototype.slice.call(table.rows);
    var width = rows.reduce(function (n, row) { return Math.max(n, row.cells.length); }, 0);
    for (var col = 1; col < width; col++) {
      var cells = rows.map(function (row) { return row.cells[col]; }).filter(Boolean);
      var body = cells.filter(function (cell) { return cell.tagName === 'TD'; });
      var kinds = body.map(kind);
      var count = function (k) { return kinds.filter(function (x) { return x === k; }).length; };
      if (count('num') === 0 || count('num') < count('text')) continue;
      cells.forEach(function (cell) {
        cell.classList.add('num');
        // A numeric header of one or two words ("Exact p", "Holm p"): the fit code below keeps it
        // on one line where the table allows.
        if (cell.tagName === 'TH' && cell.textContent.trim().split(/\s+/).length <= 2) cell.classList.add('short-head');
      });
      body.forEach(function (cell, i) { if (kinds[i] === 'num') keepValuesWhole(cell); });
    }
  });
})();

// A hyphenated word never breaks at its hyphens in the post's tables (reviewer 5 R9): model
// names (Qwen3.8-Flash-Next, Flash-Next) and run and scenario labels (benign-lookup) each go in a
// nowrap span. The verdict words power-limited and discovery-limited still break at the hyphen:
// whole, they fill five columns of the family table, which then needs 878 px of the 680 px
// column at 1280. A table wider than the column scrolls in its own box (page.css).
(function () {
  var HYPHENATED = /[A-Za-z0-9][A-Za-z0-9.,]*(?:-[A-Za-z0-9][A-Za-z0-9.]*)+/g;
  var BREAKABLE = /^(?:power|discovery)-limited$/;
  document.querySelectorAll('d-article table').forEach(function (table) {
    var walker = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) {
      var node = walker.currentNode;
      if (!node.parentElement.closest('.nowrap') && node.data.search(HYPHENATED) >= 0) nodes.push(node);
    }
    nodes.forEach(function (node) {
      var words = node.data.match(HYPHENATED);
      var parts = node.data.split(HYPHENATED);
      var frag = document.createDocumentFragment();
      parts.forEach(function (part, i) {
        if (part) frag.appendChild(document.createTextNode(part));
        if (i < words.length && BREAKABLE.test(words[i])) frag.appendChild(document.createTextNode(words[i]));
        else if (i < words.length) {
          var span = document.createElement('span');
          span.className = 'nowrap';
          span.textContent = words[i];
          frag.appendChild(span);
        }
      });
      node.parentNode.replaceChild(frag, node);
    });
  });
})();

// A heading row that spans the whole table (Table A2's group rows) keeps its words in view while
// a narrow table scrolls sideways: its content goes in a sticky span (page.css .row-label).
(function () {
  document.querySelectorAll('d-article table').forEach(function (table) {
    var columns = Math.max.apply(null, Array.prototype.map.call(table.rows, function (row) {
      return Array.prototype.reduce.call(row.cells, function (n, cell) { return n + cell.colSpan; }, 0);
    }));
    Array.prototype.forEach.call(table.querySelectorAll('th[colspan], td[colspan]'), function (cell) {
      if (columns < 2 || cell.colSpan < columns) return;
      var label = document.createElement('span');
      label.className = 'row-label';
      while (cell.firstChild) label.appendChild(cell.firstChild);
      cell.appendChild(label);
    });
  });
})();

// Each table's fit is measured while it is laid out: on load, after the fonts load, on a resize
// and when a <details> opens.
// - Below 420 px, a table of four or more columns that overflows its box by 60 px or less (Table
//   3 at 390: 45 px) sets its cells at 13 px with 4 px side padding (page.css .fit-small), when
//   that makes it fit; a table that would still scroll keeps its size.
// - A table that scrolls anyway keeps its numeric cells (.whole-nums) and its short numeric
//   headers (.whole-head) on one line: it gets wider, and no row grows. In a table that fits its
//   box, numeric cells may wrap between values (reviewer-ui R11: whole numbers squeezed a label
//   column to 6 lines); a value and its unit never break inside, nor does a parenthesised group
//   except as the next point says.
// - A table that does not fit its box lets its intervals break after a comma or a semicolon
//   (.loose-groups), and keeps that only if the table then fits (Table 3 at 390).
// - In a table that fits, its numeric headers of one or two words ("With it", "Exact p") stay on
//   one line together, or all wrap: they stay whole only if the table still fits and, against
//   the table with every header free, its header row and its body each grow by one line at most.
//   One rule for the whole table keeps parallel headers ("Attack: token", "Benign: token") alike
//   (reviewer-ui R12); a two-word header split in two reads worse than one more line.
// - Last, in each numeric column, if any "value (interval)" cell wraps, every interval in that
//   column goes on its own line under its value (.stack-interval); otherwise all stay inline. A
//   column never mixes the two layouts.
(function () {
  var narrow = window.matchMedia('(max-width: 419px)');
  function columns(table) {
    return Math.max.apply(null, Array.prototype.map.call(table.rows, function (row) {
      return Array.prototype.reduce.call(row.cells, function (n, cell) { return n + cell.colSpan; }, 0);
    }));
  }
  function fits(table) { return table.scrollWidth <= table.clientWidth; }
  function heights(table) {
    var head = table.tHead ? table.tHead.offsetHeight : 0;
    return {head: head, body: table.offsetHeight - head};
  }
  function lineHeight(table) {
    var style = getComputedStyle(table.querySelector('th, td') || table);
    return parseFloat(style.lineHeight) || 1.2 * parseFloat(style.fontSize);
  }
  function setWhole(heads, whole) {
    heads.forEach(function (head) { head.classList.toggle('whole-head', whole); });
  }
  function keepHeadsWhole(table, heads) {
    var free = heights(table);
    setWhole(heads, true);
    var now = heights(table);
    var slack = lineHeight(table) + 1;
    if (!fits(table) || now.body > free.body + slack || now.head > free.head + slack) setWhole(heads, false);
  }
  function columnOf(cell) {
    var column = 0;
    for (var prev = cell.previousElementSibling; prev; prev = prev.previousElementSibling) column += prev.colSpan;
    return column;
  }
  // A cell wraps when any part of its interval sits below its first value.
  function wraps(cell) {
    var rects = cell.querySelector('.interval').getClientRects();
    if (!rects.length) return false;
    return rects[rects.length - 1].top > cell.firstElementChild.getBoundingClientRect().top + 1;
  }
  // Decide every column from one layout, apply, and repeat while a column that stays inline wraps
  // in the new layout (at most three passes).
  function stackIntervals(table) {
    var byColumn = {};
    table.querySelectorAll('td.num > .interval').forEach(function (interval) {
      var cell = interval.parentElement;
      var column = columnOf(cell);
      (byColumn[column] = byColumn[column] || []).push(cell);
    });
    var columnCells = Object.keys(byColumn).map(function (column) { return byColumn[column]; });
    for (var pass = 0; pass < 3; pass++) {
      var stack = columnCells.filter(function (cells) {
        return !cells[0].classList.contains('stack-interval') && cells.some(wraps);
      });
      if (!stack.length) return;
      stack.forEach(function (cells) { cells.forEach(function (cell) { cell.classList.add('stack-interval'); }); });
    }
  }
  function refit() {
    document.querySelectorAll('d-article table').forEach(function (table) {
      table.classList.remove('fit-small', 'whole-nums', 'loose-groups');
      table.querySelectorAll('.whole-head, .stack-interval').forEach(function (cell) {
        cell.classList.remove('whole-head', 'stack-interval');
      });
      if (!table.clientWidth) return;
      var loose = !fits(table) && table.querySelector('.interval > .nowrap') !== null;
      if (loose) table.classList.add('loose-groups');
      var over = table.scrollWidth - table.clientWidth;
      if (narrow.matches && columns(table) >= 4 && over > 0 && over <= 60) {
        table.classList.add('fit-small');
        if (!fits(table)) table.classList.remove('fit-small');
      }
      if (loose && !fits(table)) table.classList.remove('loose-groups');
      var heads = table.querySelectorAll('th.short-head');
      if (!fits(table)) {
        if (table.querySelector('td.num')) table.classList.add('whole-nums');
        setWhole(heads, true);
      } else if (heads.length) {
        keepHeadsWhole(table, heads);
      }
      stackIntervals(table);
    });
  }
  refit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
  var pending = 0;
  window.addEventListener('resize', function () { clearTimeout(pending); pending = setTimeout(refit, 150); });
  document.addEventListener('toggle', function (event) { if (event.target.open) refit(); }, true);
})();

// In-page links into a collapsed <details> (the appendix): browsers that do not open a closed
// <details> on fragment navigation would land on nothing. On a click of such a link, on a hash
// change and on load, open every <details> around the target, then go to it. A link whose
// target is already visible is left to the browser.
(function () {
  function targetOf(hash) {
    if (!hash || hash.length < 2) return null;
    var id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch (error) { /* keep the raw id */ }
    return document.getElementById(id);
  }
  // Opens the closed <details> around TARGET (the target itself too, if it is one); true if any.
  function openAround(target) {
    var opened = false;
    for (var details = target.closest('details'); details;
      details = details.parentElement && details.parentElement.closest('details')) {
      if (!details.open) { details.open = true; opened = true; }
    }
    return opened;
  }
  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey) return;
    var link = event.target.closest && event.target.closest('a[href^="#"]');
    var target = link && targetOf(link.getAttribute('href'));
    if (!target || !target.closest('details:not([open])')) return;
    event.preventDefault();
    openAround(target);
    if (location.hash === link.getAttribute('href')) target.scrollIntoView({block: 'start'});
    else location.hash = link.getAttribute('href');
  });
  function revealHash() {
    var target = targetOf(location.hash);
    if (target && openAround(target)) target.scrollIntoView({block: 'start'});
  }
  window.addEventListener('hashchange', revealHash);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', revealHash);
  else revealHash();
})();
