/* dc-lite: a tiny template renderer for the Work page.
   Supports {{ path }} holes, <sc-for list as>, <sc-if value>, onX="{{ fn }}" events,
   and a React-like class with state, setState, renderVals and componentDidMount. */
(function () {
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return parseFloat(path);
    if (/^(['"]).*\1$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(p, scope);
      return v == null ? '' : String(v);
    });
  }

  function renderChildren(src, out, scope) {
    for (var c = src.firstChild; c; c = c.nextSibling) renderNode(c, out, scope);
  }

  function renderNode(node, out, scope) {
    if (node.nodeType === 3) {
      out.appendChild(document.createTextNode(node.nodeValue.indexOf('{{') < 0 ? node.nodeValue : interp(node.nodeValue, scope)));
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.localName;
    if (tag === 'sc-for') {
      var m = WHOLE.exec(node.getAttribute('list') || '');
      var list = m ? lookup(m[1], scope) : null;
      var as = node.getAttribute('as') || 'item';
      if (list && list.length) {
        for (var i = 0; i < list.length; i++) {
          var s = Object.create(scope);
          s[as] = list[i];
          s.$index = i;
          renderChildren(node, out, s);
        }
      }
      return;
    }
    if (tag === 'sc-if') {
      var mv = WHOLE.exec(node.getAttribute('value') || '');
      if (mv && lookup(mv[1], scope)) renderChildren(node, out, scope);
      return;
    }
    var el = node.cloneNode(false);
    var attrs = Array.prototype.slice.call(node.attributes);
    for (var a = 0; a < attrs.length; a++) {
      var name = attrs[a].name, val = attrs[a].value;
      if (val.indexOf('{{') < 0) continue;
      var w = WHOLE.exec(val);
      if (w && name.slice(0, 2) === 'on') {
        el.removeAttribute(name);
        var fn = lookup(w[1], scope);
        if (typeof fn === 'function') el.addEventListener(name.slice(2), fn);
      } else if (w && typeof lookup(w[1], scope) === 'boolean') {
        if (lookup(w[1], scope)) el.setAttribute(name, ''); else el.removeAttribute(name);
      } else {
        el.setAttribute(name, interp(val, scope));
      }
    }
    if (tag === 'video' && el.hasAttribute('muted')) { el.muted = true; el.defaultMuted = true; }
    renderChildren(node.content || node, el, scope);
    out.appendChild(el);
  }

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var self = this;
    var next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, next);
    if (!this._pending) {
      this._pending = true;
      Promise.resolve().then(function () { self._pending = false; self._render(); });
    }
  };
  DCLogic.prototype.forceUpdate = function () { this._render(); };
  DCLogic.prototype._render = function () {
    var vals = this.renderVals ? this.renderVals() : {};
    var frag = document.createDocumentFragment();
    renderChildren(this._tpl, frag, vals);
    this._root.replaceChildren(frag);
  };

  window.DCLogic = DCLogic;
  window.DC = {
    mount: function (Component, tplId, rootId) {
      var c = new Component({});
      c._tpl = document.getElementById(tplId || 'dc-template').content;
      c._root = document.getElementById(rootId || 'dc-root');
      c._render();
      if (c.componentDidMount) c.componentDidMount();
      return c;
    }
  };
})();
