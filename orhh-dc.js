/* Off Road Hip Hop: a small page engine for the site's templates.
   Each page carries <template data-dc="Name"> markup with {{holes}}, <sc-if>, <sc-for> and
   <dc-import>, plus a <script type="text/x-dc" data-dc="Name"> logic class
   (class Component extends DCLogic { renderVals() {...} }). This file turns them into
   React components. Needs React 18 and ReactDOM 18 loaded first. */
(function () {
  'use strict';
  var h = React.createElement;

  // ---------- attribute names ----------
  var EVENTS = ('Click DoubleClick ContextMenu MouseDown MouseUp MouseEnter MouseLeave MouseMove MouseOver MouseOut ' +
    'PointerDown PointerUp PointerMove PointerEnter PointerLeave PointerCancel PointerOver PointerOut GotPointerCapture LostPointerCapture ' +
    'TouchStart TouchEnd TouchMove TouchCancel KeyDown KeyUp KeyPress Focus Blur Input Change Submit Reset Scroll Wheel ' +
    'Load Error Play Pause Ended TimeUpdate LoadedMetadata LoadedData CanPlay Playing Waiting Seeked VolumeChange DurationChange ' +
    'DragStart Drag DragEnd DragEnter DragLeave DragOver Drop Copy Cut Paste Select AnimationEnd TransitionEnd Toggle').split(' ');
  var EV = {};
  EVENTS.forEach(function (e) { EV['on' + e.toLowerCase()] = 'on' + e; });
  EV.ondblclick = 'onDoubleClick';
  var ATTR = {
    'class': 'className', 'for': 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength',
    minlength: 'minLength', colspan: 'colSpan', rowspan: 'rowSpan', autocomplete: 'autoComplete', autofocus: 'autoFocus',
    autoplay: 'autoPlay', playsinline: 'playsInline', crossorigin: 'crossOrigin', srcset: 'srcSet', inputmode: 'inputMode',
    enterkeyhint: 'enterKeyHint', contenteditable: 'contentEditable', spellcheck: 'spellCheck', datetime: 'dateTime',
    accesskey: 'accessKey', allowfullscreen: 'allowFullScreen', frameborder: 'frameBorder', novalidate: 'noValidate',
    referrerpolicy: 'referrerPolicy', 'http-equiv': 'httpEquiv', 'accept-charset': 'acceptCharset', usemap: 'useMap',
    formaction: 'formAction', hreflang: 'hrefLang', enctype: 'encType', 'xlink:href': 'xlinkHref', 'xml:space': 'xmlSpace',
    'xmlns:xlink': 'xmlnsXlink', 'value': 'value', 'checked': 'checked', 'selected': 'selected'
  };
  var BOOL = { disabled: 1, checked: 1, selected: 1, hidden: 1, readOnly: 1, required: 1, multiple: 1, autoFocus: 1, autoPlay: 1,
    controls: 1, loop: 1, muted: 1, playsInline: 1, open: 1, allowFullScreen: 1, noValidate: 1, defer: 1, async: 1, reversed: 1 };
  function camel(s) { return s.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); }); }
  function propName(n, svg) {
    if (EV[n]) return EV[n];
    if (ATTR[n]) return ATTR[n];
    if (n.indexOf('data-') === 0 || n.indexOf('aria-') === 0) return n;
    if (svg && n.indexOf('-') > 0) return camel(n);
    return n;
  }

  // ---------- holes ----------
  var HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  function literal(p) {
    if (p === 'true') return { v: true }; if (p === 'false') return { v: false };
    if (p === 'null') return { v: null }; if (p === 'undefined') return { v: undefined };
    if (/^-?\d+(\.\d+)?$/.test(p)) return { v: Number(p) };
    var m = /^'(.*)'$|^"(.*)"$/.exec(p); if (m) return { v: m[1] != null ? m[1] : m[2] };
    return null;
  }
  function lookup(path, scope) {
    var lit = literal(path); if (lit) return lit.v;
    var parts = path.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  function parseText(s) { // -> array of strings and {p: path}
    var out = [], last = 0, m; HOLE.lastIndex = 0;
    while ((m = HOLE.exec(s))) { if (m.index > last) out.push(s.slice(last, m.index)); out.push({ p: m[1] }); last = HOLE.lastIndex; }
    if (last < s.length) out.push(s.slice(last));
    return out;
  }
  function whole(s) { var m = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/.exec(s); return m ? m[1] : null; }
  function interp(parts, scope) {
    var s = ''; for (var i = 0; i < parts.length; i++) { var x = parts[i]; if (typeof x === 'string') s += x; else { var v = lookup(x.p, scope); if (v != null && v !== false) s += v; } }
    return s;
  }
  function cssObject(text) {
    var o = {}; if (!text) return o;
    text.split(';').forEach(function (d) {
      var i = d.indexOf(':'); if (i < 0) return;
      var k = d.slice(0, i).trim(), v = d.slice(i + 1).trim(); if (!k) return;
      if (k.indexOf('--') === 0) o[k] = v; else o[camel(k.replace(/^-ms-/, 'ms-'))] = v;
    });
    return o;
  }

  // ---------- compile templates to render functions ----------
  function compileChildren(nodes, svg) {
    var fns = [];
    for (var i = 0; i < nodes.length; i++) { var f = compileNode(nodes[i], svg); if (f) fns.push(f); }
    return function (scope) {
      var out = [];
      for (var i = 0; i < fns.length; i++) { var r = fns[i](scope, i); if (Array.isArray(r)) out.push.apply(out, r); else if (r != null && r !== '') out.push(r); }
      return out;
    };
  }
  function keyed(list, prefix) { return list.map(function (c, i) { return (c && typeof c === 'object' && c.key == null) ? React.cloneElement(c, { key: prefix + i }) : c; }); }
  function compileNode(n, svg) {
    if (n.nodeType === 3) {
      var t = n.nodeValue; if (t.indexOf('{{') < 0) return function () { return t; };
      var parts = parseText(t);
      return function (scope) { return parts.map(function (x) { if (typeof x === 'string') return x; var v = lookup(x.p, scope); return (v == null || typeof v === 'boolean') ? '' : String(v); }).join(''); };
    }
    if (n.nodeType !== 1) return null;
    var tag = n.localName, inSvg = svg || tag === 'svg';
    if (tag === 'sc-if') {
      var cond = whole(n.getAttribute('value') || '') || '', kids = compileChildren(n.childNodes, svg);
      return function (scope, i) { return lookup(cond, scope) ? keyed(kids(scope), 'if' + i + '_') : null; };
    }
    if (tag === 'sc-for') {
      var lp = whole(n.getAttribute('list') || '') || '', as = n.getAttribute('as') || 'item', body = compileChildren(n.childNodes, svg);
      return function (scope, i) {
        var list = lookup(lp, scope); if (!list || !list.length) return null;
        var out = [];
        for (var k = 0; k < list.length; k++) {
          var s = Object.create(scope); s[as] = list[k]; s.$index = k;
          var it = list[k], key = (it && typeof it === 'object' && (it.id != null ? it.id : it.key != null ? it.key : null));
          out.push(h(React.Fragment, { key: 'f' + i + '_' + (key != null ? key + '_' + k : k) }, keyed(body(s), 'c')));
        }
        return out;
      };
    }
    if (tag === 'dc-import') {
      var cname = n.getAttribute('name'), aps = [];
      for (var a = 0; a < n.attributes.length; a++) {
        var at = n.attributes[a]; if (at.name === 'name' || at.name.indexOf('hint-') === 0) continue;
        var w = whole(at.value); aps.push({ k: camel(at.name), w: w, parts: w ? null : parseText(at.value) });
      }
      return function (scope, i) {
        var props = { key: 'dc' + i };
        aps.forEach(function (x) { props[x.k] = x.w != null ? lookup(x.w, scope) : interp(x.parts, scope); });
        return h(component(cname), props);
      };
    }
    // ordinary element (table and select parts arrive renamed dc-table, dc-tr, ... so the parser keeps them in place)
    if (tag.indexOf('dc-') === 0) tag = tag.slice(3);
    var attrs = [];
    for (var b = 0; b < n.attributes.length; b++) {
      var att = n.attributes[b], name = propName(att.name, inSvg), val = att.value, wp = whole(val);
      if (name === 'style') attrs.push({ k: 'style', style: true, w: wp, parts: wp ? null : parseText(val), lit: val.indexOf('{{') < 0 ? cssObject(val) : null });
      else if (wp != null) attrs.push({ k: name, w: wp });
      else if (val.indexOf('{{') >= 0) attrs.push({ k: name, parts: parseText(val) });
      else attrs.push({ k: name, v: (BOOL[name] && val === '') ? true : val });
    }
    var content = (tag === 'template') ? n.content.childNodes : n.childNodes;
    var raw = (tag === 'style' || tag === 'script') ? n.textContent : null;
    var ch = raw == null ? compileChildren(content, inSvg) : null;
    return function (scope, i) {
      var p = {};
      for (var j = 0; j < attrs.length; j++) {
        var x = attrs[j];
        if (x.style) { if (x.lit) p.style = x.lit; else if (x.w != null) { var sv = lookup(x.w, scope); p.style = typeof sv === 'string' ? cssObject(sv) : sv; } else p.style = cssObject(interp(x.parts, scope)); }
        else if (x.w != null) { var v = lookup(x.w, scope); if (v !== undefined) p[x.k] = v; }
        else if (x.parts) p[x.k] = interp(x.parts, scope);
        else p[x.k] = x.v;
      }
      if (raw != null) { p.dangerouslySetInnerHTML = { __html: raw }; return h(tag, p); }
      var kids = ch(scope);
      return kids.length ? h.apply(null, [tag, p].concat(kids)) : h(tag, p);
    };
  }

  // ---------- components ----------
  class DCLogic extends React.Component {
    renderVals() { return {}; }
    render() {
      var vals = this.renderVals() || {}, scope = Object.create(this.props || {});
      for (var k in vals) scope[k] = vals[k];
      var out = this.constructor.__tpl(scope);
      return out.length === 1 ? out[0] : h(React.Fragment, null, keyed(out, 'r'));
    }
  }
  window.DCLogic = DCLogic;
  var cache = {};
  function component(name) {
    if (cache[name]) return cache[name];
    var tpl = document.querySelector('template[data-dc="' + name + '"]');
    var sc = document.querySelector('script[type="text/x-dc"][data-dc="' + name + '"]');
    if (!tpl) { console.error('Missing template for ' + name); return cache[name] = function () { return null; }; }
    var Logic = DCLogic;
    if (sc) {
      try { Logic = new Function('DCLogic', 'React', sc.textContent + '\n;return typeof Component !== "undefined" ? Component : DCLogic;')(DCLogic, React); }
      catch (e) { console.error('Logic error in ' + name, e); }
    }
    // data-props defaults only seed the canvas editor; the canvas passes no default props, so neither do we
    var C = class extends Logic {};
    C.__tpl = compileChildren(tpl.content.childNodes, false);
    C.displayName = name;
    return cache[name] = C;
  }
  window.OrhhDC = { component: component };

  function start() {
    var root = document.getElementById('root'), page = root && root.getAttribute('data-page');
    if (!page) return;
    ReactDOM.createRoot(root).render(h(component(page)));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
