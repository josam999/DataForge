/* DataForge engine: a small SQL interpreter and spreadsheet evaluator that run fully in the page. */
(function (global) {
  'use strict';
  var DF = global.DF = global.DF || {};

  /* ------------------------------ SQL ------------------------------ */
  function tok(sql) {
    var t = [], i = 0, s = String(sql), c, j, v;
    while (i < s.length) {
      c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '-' && s[i + 1] === '-') { while (i < s.length && s[i] !== '\n') i++; continue; }
      if (c === "'") {
        j = i + 1; v = '';
        for (;;) {
          if (j >= s.length) throw new Error('نص غير مغلق بقوس واحد');
          if (s[j] === "'") { if (s[j + 1] === "'") { v += "'"; j += 2; continue; } break; }
          v += s[j++];
        }
        t.push({ k: 'str', v: v }); i = j + 1; continue;
      }
      if (/[0-9]/.test(c)) { j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++; t.push({ k: 'num', v: parseFloat(s.slice(i, j)), d: s.slice(i, j).indexOf('.') >= 0 }); i = j; continue; }
      if (/[A-Za-z_\u0600-\u06FF]/.test(c)) { j = i; while (j < s.length && /[A-Za-z0-9_$\u0600-\u06FF]/.test(s[j])) j++; t.push({ k: 'id', v: s.slice(i, j) }); i = j; continue; }
      var two = s.substr(i, 2);
      if (two === '<=' || two === '>=' || two === '<>' || two === '!=' || two === '||') { t.push({ k: 'op', v: two }); i += 2; continue; }
      if ('(),.*+-/%=<>;'.indexOf(c) >= 0) { t.push({ k: 'op', v: c }); i++; continue; }
      throw new Error('رمز غير معروف: ' + c);
    }
    t.push({ k: 'eof', v: '' });
    return t;
  }

  var KW = ('select from where group by having order limit join left inner outer on as distinct and or not in between like is null asc desc case when then else end over partition count sum avg min max round abs upper lower length coalesce ifnull cast union all true false').split(' ');

  function Parser(sql) {
    this.t = tok(sql); this.p = 0;
  }
  Parser.prototype.peek = function () { return this.t[this.p]; };
  Parser.prototype.next = function () { return this.t[this.p++]; };
  Parser.prototype.isKw = function (w) {
    var x = this.peek();
    return x.k === 'id' && x.v.toLowerCase() === w;
  };
  Parser.prototype.acceptKw = function (w) { if (this.isKw(w)) { this.p++; return true; } return false; };
  Parser.prototype.expectKw = function (w) { if (!this.acceptKw(w)) throw new Error('متوقع ' + w.toUpperCase()); };
  Parser.prototype.isOp = function (o) { var x = this.peek(); return x.k === 'op' && x.v === o; };
  Parser.prototype.acceptOp = function (o) { if (this.isOp(o)) { this.p++; return true; } return false; };
  Parser.prototype.expectOp = function (o) { if (!this.acceptOp(o)) throw new Error('متوقع "' + o + '"'); };

  Parser.prototype.parseQuery = function () {
    var q = { select: [], distinct: false, from: null, joins: [], where: null, groupBy: [], having: null, orderBy: [], limit: null };
    this.expectKw('select');
    if (this.acceptKw('distinct')) q.distinct = true;
    do { q.select.push(this.parseSelectItem()); } while (this.acceptOp(','));
    if (this.acceptKw('from')) {
      q.from = this.parseTableRef();
      for (;;) {
        var left = false;
        if (this.isKw('left')) { this.next(); left = true; this.acceptKw('outer'); this.expectKw('join'); }
        else if (this.isKw('inner')) { this.next(); this.expectKw('join'); }
        else if (this.isKw('join')) { this.next(); }
        else break;
        var t = this.parseTableRef();
        this.expectKw('on');
        q.joins.push({ table: t, on: this.parseExpr(), left: left });
      }
    }
    if (this.acceptKw('where')) q.where = this.parseExpr();
    if (this.acceptKw('group')) { this.expectKw('by'); do { q.groupBy.push(this.parseExpr()); } while (this.acceptOp(',')); }
    if (this.acceptKw('having')) q.having = this.parseExpr();
    if (this.acceptKw('order')) {
      this.expectKw('by');
      do {
        var e = this.parseExpr(), dir = 'asc';
        if (this.acceptKw('desc')) dir = 'desc'; else this.acceptKw('asc');
        q.orderBy.push({ expr: e, dir: dir });
      } while (this.acceptOp(','));
    }
    if (this.acceptKw('limit')) { q.limit = this.next().v; }
    if (this.acceptOp(';')) { /* trailing semicolon ok */ }
    var tail = this.peek();
    if (tail.k !== 'eof' && !(tail.k === 'op' && tail.v === ')')) throw new Error('جزء غير مفهوم في نهاية الاستعلام: ' + tail.v);
    return q;
  };

  Parser.prototype.parseTableRef = function () {
    var n = this.next();
    if (n.k !== 'id') throw new Error('متوقع اسم جدول');
    var name = n.v, alias = name;
    if (this.acceptKw('as')) alias = this.next().v;
    else if (this.peek().k === 'id' && KW.indexOf(this.peek().v.toLowerCase()) < 0) alias = this.next().v;
    return { name: name, alias: alias };
  };

  Parser.prototype.parseSelectItem = function () {
    if (this.isOp('*')) { this.next(); return { star: true }; }
    // table.* form
    if (this.peek().k === 'id' && this.t[this.p + 1] && this.t[this.p + 1].v === '.' && this.t[this.p + 2] && this.t[this.p + 2].v === '*') {
      var t = this.next().v; this.next(); this.next(); return { star: true, table: t };
    }
    var e = this.parseExpr(), alias = null;
    if (this.acceptKw('as')) alias = this.next().v;
    else if (this.peek().k === 'id' && KW.indexOf(this.peek().v.toLowerCase()) < 0) alias = this.next().v;
    return { expr: e, alias: alias };
  };

  Parser.prototype.parseExpr = function () { return this.parseOr(); };
  Parser.prototype.parseOr = function () {
    var l = this.parseAnd();
    while (this.isKw('or')) { this.next(); l = { t: 'bin', op: 'or', l: l, r: this.parseAnd() }; }
    return l;
  };
  Parser.prototype.parseAnd = function () {
    var l = this.parseNot();
    while (this.isKw('and')) { this.next(); l = { t: 'bin', op: 'and', l: l, r: this.parseNot() }; }
    return l;
  };
  Parser.prototype.parseNot = function () {
    if (this.isKw('not')) { this.next(); return { t: 'un', op: 'not', e: this.parseNot() }; }
    return this.parseCmp();
  };
  Parser.prototype.parseCmp = function () {
    var l = this.parseAdd();
    for (;;) {
      var x = this.peek();
      if (x.k === 'op' && ['=', '<', '>', '<=', '>=', '<>', '!='].indexOf(x.v) >= 0) {
        this.next(); l = { t: 'bin', op: x.v === '!=' ? '<>' : x.v, l: l, r: this.parseAdd() }; continue;
      }
      if (this.isKw('is')) {
        this.next(); var neg = this.acceptKw('not'); this.expectKw('null');
        l = { t: 'isnull', e: l, neg: neg }; continue;
      }
      var neg2 = false, save = this.p;
      if (this.isKw('not')) { this.next(); neg2 = true; }
      if (this.isKw('in')) {
        this.next(); this.expectOp('(');
        var list = [];
        if (this.isKw('select')) { list.push({ t: 'sub', q: this.parseQuery() }); this.expectOp(')'); l = { t: 'in', e: l, list: list, neg: neg2 }; continue; }
        if (!this.isOp(')')) { do { list.push(this.parseExpr()); } while (this.acceptOp(',')); }
        this.expectOp(')'); l = { t: 'in', e: l, list: list, neg: neg2 }; continue;
      }
      if (this.isKw('between')) {
        this.next(); var a = this.parseAdd(); this.expectKw('and'); var b = this.parseAdd();
        l = { t: 'between', e: l, a: a, b: b, neg: neg2 }; continue;
      }
      if (this.isKw('like')) { this.next(); l = { t: 'like', e: l, pat: this.parseAdd(), neg: neg2 }; continue; }
      this.p = save;
      break;
    }
    return l;
  };
  Parser.prototype.parseAdd = function () {
    var l = this.parseMul();
    while (this.isOp('+') || this.isOp('-')) { var o = this.next().v; l = { t: 'bin', op: o, l: l, r: this.parseMul() }; }
    return l;
  };
  Parser.prototype.parseMul = function () {
    var l = this.parseUnary();
    while (this.isOp('*') || this.isOp('/') || this.isOp('%') || this.isOp('||')) { var o = this.next().v; l = { t: 'bin', op: o, l: l, r: this.parseUnary() }; }
    return l;
  };
  Parser.prototype.parseUnary = function () {
    if (this.isOp('-')) { this.next(); return { t: 'un', op: '-', e: this.parseUnary() }; }
    if (this.isOp('+')) { this.next(); return this.parseUnary(); }
    return this.parsePrimary();
  };
  Parser.prototype.parsePrimary = function () {
    var x = this.next();
    if (x.k === 'num') return { t: 'num', v: x.v, d: !!x.d };
    if (x.k === 'str') return { t: 'str', v: x.v };
    if (x.k === 'op' && x.v === '(') {
      if (this.isKw('select')) { var sq = this.parseQuery(); this.expectOp(')'); return { t: 'sub', q: sq }; }
      var e = this.parseExpr(); this.expectOp(')'); return e;
    }
    if (x.k === 'id') {
      var low = x.v.toLowerCase();
      if (low === 'case') {
        var whens = [], els = null;
        for (;;) {
          if (this.acceptKw('when')) { var w = this.parseExpr(); this.expectKw('then'); whens.push({ w: w, v: this.parseExpr() }); continue; }
          if (this.acceptKw('else')) { els = this.parseExpr(); }
          this.expectKw('end'); break;
        }
        return { t: 'case', whens: whens, els: els };
      }
      if (low === 'null') return { t: 'null' };
      if (low === 'true') return { t: 'num', v: 1 };
      if (low === 'false') return { t: 'num', v: 0 };
      if (this.isOp('(')) {
        this.next();
        var args = [], distinct = false;
        if (this.acceptKw('distinct')) distinct = true;
        if (!this.isOp(')')) { do { if (this.isOp('*')) { this.next(); args.push({ t: 'star' }); } else args.push(this.parseExpr()); } while (this.acceptOp(',')); }
        this.expectOp(')');
        var node = { t: 'fn', name: low, args: args, distinct: distinct };
        if (this.isKw('over')) {
          this.next(); this.expectOp('(');
          var part = [], ord = [];
          if (this.acceptKw('partition')) { this.expectKw('by'); do { part.push(this.parseExpr()); } while (this.acceptOp(',')); }
          if (this.acceptKw('order')) { this.expectKw('by'); do { var oe = this.parseExpr(), d = 'asc'; if (this.acceptKw('desc')) d = 'desc'; else this.acceptKw('asc'); ord.push({ expr: oe, dir: d }); } while (this.acceptOp(',')); }
          this.expectOp(')');
          node.window = { partition: part, order: ord };
        }
        return node;
      }
      if (this.isOp('.')) { this.next(); var col = this.next(); return { t: 'col', table: x.v, name: col.v }; }
      return { t: 'col', name: x.v };
    }
    throw new Error('تعبير غير مفهوم قرب: ' + (x.v || x.k));
  };

  var AGGS = { count: 1, sum: 1, avg: 1, min: 1, max: 1, total: 1, group_concat: 1 };
  function isAgg(node) {
    if (!node || typeof node !== 'object') return false;
    if (node.t === 'fn' && AGGS[node.name] && !node.window) return true;
    var kids = node.l ? [node.l, node.r] : node.args || [];
    for (var i = 0; i < kids.length; i++) if (isAgg(kids[i])) return true;
    if (node.whens) { for (var j = 0; j < node.whens.length; j++) { if (isAgg(node.whens[j].w) || isAgg(node.whens[j].v)) return true; } }
    if (node.els && isAgg(node.els)) return true;
    if (node.e && isAgg(node.e)) return true;
    return false;
  }

  function num(v) { return typeof v === 'number' ? v : (v === null || v === undefined || v === '' ? null : (isNaN(+v) ? null : +v)); }

  function cmp(a, b) {
    if (a === null || a === undefined || b === null || b === undefined) return null;
    if (typeof a === 'number' && typeof b === 'number') return a === b ? 0 : (a < b ? -1 : 1);
    var x = String(a), y = String(b);
    return x === y ? 0 : (x < y ? -1 : 1);
  }

  function like(v, pat) {
    if (v === null || v === undefined) return false;
    var re = String(pat).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '[\\s\\S]*').replace(/_/g, '[\\s\\S]');
    return new RegExp('^' + re + '$', 'i').test(String(v));
  }

  function evalExpr(n, ctx) {
    if (n === null || n === undefined) return null;
    switch (n.t) {
      case 'num': return n.v;
      case 'str': return n.v;
      case 'null': return null;
      case 'star': return 1;
      case 'col': {
        var row = ctx.row || {};
        if (n.table) {
          var k = (n.table + '.' + n.name).toLowerCase();
          if (!(k in row)) throw new Error('عمود غير معروف: ' + n.table + '.' + n.name);
          return row[k];
        }
        var k2 = n.name.toLowerCase();
        if (k2 in row) return row[k2];
        // allow alias of select item inside order by
        if (ctx.aliases && k2 in ctx.aliases) return ctx.aliases[k2];
        throw new Error('عمود غير معروف: ' + n.name);
      }
      case 'un':
        if (n.op === 'not') { var v0 = evalExpr(n.e, ctx); return v0 === null ? null : (v0 ? 0 : 1); }
        var v1 = num(evalExpr(n.e, ctx)); return v1 === null ? null : -v1;
      case 'bin': {
        if (n.op === 'and') { var a1 = evalExpr(n.l, ctx), b1 = evalExpr(n.r, ctx); return (a1 && b1) ? 1 : 0; }
        if (n.op === 'or') { var a2 = evalExpr(n.l, ctx), b2 = evalExpr(n.r, ctx); return (a2 || b2) ? 1 : 0; }
        var l = evalExpr(n.l, ctx), r = evalExpr(n.r, ctx);
        if (n.op === '||') return (l === null ? '' : l) + (r === null ? '' : r);
        if (n.op === '=' || n.op === '<>' || n.op === '<' || n.op === '>' || n.op === '<=' || n.op === '>=') {
          var c = cmp(l, r);
          if (c === null) return null;
          if (n.op === '=') return c === 0 ? 1 : 0;
          if (n.op === '<>') return c !== 0 ? 1 : 0;
          if (n.op === '<') return c < 0 ? 1 : 0;
          if (n.op === '>') return c > 0 ? 1 : 0;
          if (n.op === '<=') return c <= 0 ? 1 : 0;
          return c >= 0 ? 1 : 0;
        }
        var x = num(l), y = num(r);
        if (x === null || y === null) return null;
        if (n.op === '+') return x + y;
        if (n.op === '-') return x - y;
        if (n.op === '*') return x * y;
        if (n.op === '/') {
          if (y === 0) return null;
          /* SQL divides two integers into an integer: 7 / 2 is 3, so id / 2 = 1 also
             matches the odd ids. A decimal written anywhere in the expression
             (7.0 / 2) keeps the fraction, which is what SQLite and Postgres do and
             what JavaScript would have done in both cases. */
          var q = x / y;
          return (Number.isInteger(x) && Number.isInteger(y) && !hasDecimal(n)) ? (q < 0 ? Math.ceil(q) : Math.floor(q)) : q;
        }
        if (n.op === '%') return y === 0 ? null : x % y;
        throw new Error('معامل غير معروف: ' + n.op);
      }
      case 'isnull': { var v = evalExpr(n.e, ctx), isn = (v === null || v === undefined); return (n.neg ? !isn : isn) ? 1 : 0; }
      case 'in': {
        /* a NULL on either side makes the test unknown, and unknown matches nothing:
           "dept_id NOT IN (1,2)" used to return the rows whose dept_id is NULL */
        var vv = evalExpr(n.e, ctx), found = false;
        var unknown = (vv === null || vv === undefined);
        if (n.list.length === 1 && n.list[0].t === 'sub') {
          var sub = runParsed(CURRENT_DB, n.list[0].q);
          for (var si = 0; si < sub.rows.length; si++) {
            var sv = sub.rows[si][0];
            if (sv === null || sv === undefined) { unknown = true; continue; }
            if (cmp(vv, sv) === 0) { found = true; break; }
          }
        } else {
          for (var i = 0; i < n.list.length; i++) {
            var lv2 = evalExpr(n.list[i], ctx);
            if (lv2 === null || lv2 === undefined) { unknown = true; continue; }
            if (cmp(vv, lv2) === 0) { found = true; break; }
          }
        }
        if (found) return n.neg ? 0 : 1;
        if (unknown) return null;
        return n.neg ? 1 : 0;
      }
      case 'between': {
        /* cmp returns null for a NULL operand, and null >= 0 is true in JavaScript,
           so a NULL salary used to pass BETWEEN */
        var v3 = evalExpr(n.e, ctx), lo = evalExpr(n.a, ctx), hi = evalExpr(n.b, ctx);
        var c1 = cmp(v3, lo), c2 = cmp(v3, hi);
        if (c1 === null || c2 === null) return null;
        var ok = c1 >= 0 && c2 <= 0;
        return (n.neg ? !ok : ok) ? 1 : 0;
      }
      case 'like': {
        var lv = evalExpr(n.e, ctx), pv = evalExpr(n.pat, ctx);
        if (lv === null || lv === undefined || pv === null || pv === undefined) return null;
        var m = like(lv, pv); return (n.neg ? !m : m) ? 1 : 0;
      }
      case 'case': {
        for (var wi = 0; wi < n.whens.length; wi++) { if (evalExpr(n.whens[wi].w, ctx)) return evalExpr(n.whens[wi].v, ctx); }
        return n.els ? evalExpr(n.els, ctx) : null;
      }
      case 'sub': {
        var rr = runParsed(CURRENT_DB, n.q);
        if (rr.rows.length > 1) throw new Error('الاستعلام المتداخل رجع أكتر من صف، محتاج صف واحد');
        return rr.rows.length ? rr.rows[0][0] : null;
      }
      case 'fn': return evalFn(n, ctx);
    }
    throw new Error('تعبير غير مدعوم');
  }

  function evalFn(n, ctx) {
    var name = n.name;
    if (AGGS[name] && !n.window) {
      if (!ctx.agg) throw new Error('الدالة ' + name.toUpperCase() + ' مش مسموح تستخدم هنا من غير GROUP BY');
      var rows = ctx.agg.rows, vals = [];
      if (name === 'count' && n.args.length && n.args[0].t === 'star') return rows.length;
      for (var i = 0; i < rows.length; i++) {
        var v = evalExpr(n.args[0], { row: rows[i], agg: null });
        if (v !== null && v !== undefined) vals.push(v);
      }
      if (n.distinct) { var seen = {}, u = []; for (var j = 0; j < vals.length; j++) { var k = typeof vals[j] + ':' + vals[j]; if (!seen[k]) { seen[k] = 1; u.push(vals[j]); } } vals = u; }
      if (name === 'count') return vals.length;
      if (name === 'sum' || name === 'total') { var s = 0, any = false; for (var a = 0; a < vals.length; a++) { var q = num(vals[a]); if (q !== null) { s += q; any = true; } } return any ? s : null; }
      if (name === 'avg') { var t = 0, c = 0; for (var b = 0; b < vals.length; b++) { var w = num(vals[b]); if (w !== null) { t += w; c++; } } return c ? t / c : null; }
      if (name === 'min') { var mn = null; for (var d = 0; d < vals.length; d++) { if (mn === null || cmp(vals[d], mn) < 0) mn = vals[d]; } return mn; }
      if (name === 'max') { var mx = null; for (var e = 0; e < vals.length; e++) { if (mx === null || cmp(vals[e], mx) > 0) mx = vals[e]; } return mx; }
      if (name === 'group_concat') return vals.join(',');
    }
    var a = [];
    for (var z = 0; z < n.args.length; z++) a.push(evalExpr(n.args[z], ctx));
    switch (name) {
      case 'round': { var v0 = num(a[0]); if (v0 === null) return null; var dg = a.length > 1 ? num(a[1]) : 0; var m = Math.pow(10, dg); return Math.round(v0 * m) / m; }
      case 'abs': { var v1 = num(a[0]); return v1 === null ? null : Math.abs(v1); }
      case 'upper': return a[0] === null ? null : String(a[0]).toUpperCase();
      case 'lower': return a[0] === null ? null : String(a[0]).toLowerCase();
      case 'length': return a[0] === null ? null : String(a[0]).length;
      case 'coalesce': case 'ifnull': for (var y = 0; y < a.length; y++) if (a[y] !== null && a[y] !== undefined) return a[y]; return null;
      case 'cast': return a[0];
      case 'date': case 'strftime': return a[0];
      case 'substr': case 'substring': { var st = num(a[1]) || 1; return a[0] === null ? null : String(a[0]).substr(st - 1, a[2] ? num(a[2]) : undefined); }
      case 'replace': return a[0] === null ? null : String(a[0]).split(String(a[1])).join(String(a[2]));
      case 'min2': return null;
    }
    throw new Error('دالة غير معروفة: ' + name.toUpperCase());
  }

  function tableOf(db, name) {
    var key = null;
    for (var k in db) if (k.toLowerCase() === String(name).toLowerCase()) key = k;
    if (!key) throw new Error('جدول غير موجود: ' + name);
    return db[key];
  }

  function rowObject(db, tables, values) {
    // tables: [{alias, cols}], values: array per table of arrays
    var row = {}, seen = {};
    for (var i = 0; i < tables.length; i++) {
      var tb = tables[i];
      for (var c = 0; c < tb.cols.length; c++) {
        var col = tb.cols[c], val = values[i][c];
        row[(tb.alias + '.' + col).toLowerCase()] = val;
        var low = col.toLowerCase();
        if (!(low in seen)) { seen[low] = 1; row[low] = val; }
        else { seen[low] = 2; delete row[low]; }
      }
    }
    return row;
  }

  var CURRENT_DB = null;
  /* did the person write a decimal point anywhere in this expression? "7.0 / 2"
     has to stay 3.5 even though 7.0 parses to the number 7 */
  function hasDecimal(n) {
    if (!n || typeof n !== 'object') return false;
    if (n._dec !== undefined) return n._dec;
    var d = false;
    if (n.t === 'num') d = !!n.d;
    else if (n.t === 'bin') d = hasDecimal(n.l) || hasDecimal(n.r);
    else if (n.t === 'un') d = hasDecimal(n.e);
    else if (n.t === 'fn') d = (n.args || []).some(hasDecimal);
    n._dec = d;
    return d;
  }

  function exec(db, sql) {
    var prevDb = CURRENT_DB; CURRENT_DB = db;
    try { return execParsed(db, sql); } finally { CURRENT_DB = prevDb; }
  }
  function execParsed(db, sql) { return runParsed(db, new Parser(sql).parseQuery()); }
  function runParsed(db, q) {
    if (!q.from) throw new Error('الاستعلام لازم يبدأ بـ FROM وجدول');
    var tables = [{ alias: q.from.alias, cols: tableOf(db, q.from.name).cols, rows: tableOf(db, q.from.name).rows }];
    var rows = [];
    var first = tables[0];
    for (var i = 0; i < first.rows.length; i++) rows.push([first.rows[i]]);

    for (var j = 0; j < q.joins.length; j++) {
      var jt = { alias: q.joins[j].table.alias, cols: tableOf(db, q.joins[j].table.name).cols, rows: tableOf(db, q.joins[j].table.name).rows };
      tables.push(jt);
      var next = [];
      for (var r = 0; r < rows.length; r++) {
        var matched = false;
        for (var t = 0; t < jt.rows.length; t++) {
          var cand = rows[r].concat([jt.rows[t]]);
          var obj = rowObject(db, tables, cand);
          if (evalExpr(q.joins[j].on, { row: obj })) { next.push(cand); matched = true; }
        }
        if (!matched && q.joins[j].left) {
          var blank = [];
          for (var b = 0; b < jt.cols.length; b++) blank.push(null);
          next.push(rows[r].concat([blank]));
        }
      }
      rows = next;
    }

    var objs = [];
    for (var m = 0; m < rows.length; m++) objs.push(rowObject(db, tables, rows[m]));

    if (q.where) objs = objs.filter(function (o) { return evalExpr(q.where, { row: o }); });

    var aggQ = q.groupBy.length > 0 || isAgg(q.having) ||
      q.select.some(function (s) { return s.expr && isAgg(s.expr); }) ||
      q.orderBy.some(function (s) { return isAgg(s.expr); }) ||
      q.having;

    /* GROUP BY and HAVING may name a SELECT alias ("... END AS band GROUP BY band"),
       the same way ORDER BY already can. A real column of that name still wins. */
    var aliasMap = {};
    for (var ai = 0; ai < q.select.length; ai++) {
      var si = q.select[ai];
      if (si.alias && si.expr && si.expr.t !== 'star') aliasMap[String(si.alias).toLowerCase()] = si.expr;
    }
    function isInputCol(nm) {
      var low = String(nm).toLowerCase();
      for (var ti2 = 0; ti2 < tables.length; ti2++) {
        for (var ci2 = 0; ci2 < tables[ti2].cols.length; ci2++) {
          if (String(tables[ti2].cols[ci2]).toLowerCase() === low) return true;
        }
      }
      return false;
    }
    function substAliases(node) {
      if (!node || typeof node !== 'object') return node;
      if (node.t === 'col') {
        if (!node.table && !isInputCol(node.name) && aliasMap[String(node.name).toLowerCase()]) {
          return aliasMap[String(node.name).toLowerCase()];
        }
        return node;
      }
      if (node.t === 'bin') return { t: 'bin', op: node.op, l: substAliases(node.l), r: substAliases(node.r) };
      if (node.t === 'un') return { t: 'un', op: node.op, e: substAliases(node.e) };
      if (node.t === 'isnull') return { t: 'isnull', e: substAliases(node.e), neg: node.neg };
      if (node.t === 'in') return { t: 'in', e: substAliases(node.e), list: node.list, neg: node.neg };
      if (node.t === 'between') return { t: 'between', e: substAliases(node.e), a: substAliases(node.a), b: substAliases(node.b), neg: node.neg };
      if (node.t === 'like') return { t: 'like', e: substAliases(node.e), pat: substAliases(node.pat), neg: node.neg };
      if (node.t === 'case') {
        return {
          t: 'case',
          whens: node.whens.map(function (w) { return { w: substAliases(w.w), v: substAliases(w.v) }; }),
          els: node.els ? substAliases(node.els) : node.els
        };
      }
      if (node.t === 'fn') {
        return { t: 'fn', name: node.name, args: node.args.map(substAliases), distinct: node.distinct, window: node.window };
      }
      return node;
    }

    var groups = [];
    if (aggQ) {
      if (q.groupBy.length) {
        var map = {}, order = [];
        for (var g = 0; g < objs.length; g++) {
          var keyVals = q.groupBy.map(function (e) { return evalExpr(substAliases(e), { row: objs[g] }); });
          var key = JSON.stringify(keyVals);
          if (!map[key]) { map[key] = { rows: [], first: objs[g], keyVals: keyVals }; order.push(key); }
          map[key].rows.push(objs[g]);
        }
        groups = order.map(function (k) { return map[k]; });
      } else {
        /* An aggregate with no GROUP BY is one group, even when the WHERE matched
           nothing: SELECT COUNT(*) over no rows is 0, and SUM/AVG/MIN/MAX are
           NULL. It used to return an empty table, which reads as "the query
           broke" instead of "there is nothing to count". */
        groups = [{ rows: objs, first: objs[0] || {}, keyVals: [] }];
      }
    } else {
      groups = objs.map(function (o) { return { rows: [o], first: o, keyVals: [] }; });
    }

    if (q.having) groups = groups.filter(function (gr) { return evalExpr(substAliases(q.having), { row: gr.first, agg: { rows: gr.rows } }); });

    // expand select list
    var items = [];
    for (var s = 0; s < q.select.length; s++) {
      var it = q.select[s];
      if (it.star) {
        var tabs = it.table ? tables.filter(function (x) { return x.alias.toLowerCase() === it.table.toLowerCase(); }) : tables;
        if (!tabs.length) throw new Error('جدول غير معروف في *: ' + it.table);
        for (var ti = 0; ti < tabs.length; ti++) for (var ci = 0; ci < tabs[ti].cols.length; ci++) items.push({ name: tabs[ti].cols[ci], expr: { t: 'col', table: tabs[ti].alias, name: tabs[ti].cols[ci] } });
      } else {
        var nm = it.alias;
        if (!nm) {
          if (it.expr.t === 'col') nm = it.expr.name;
          else if (it.expr.t === 'fn') nm = it.expr.name + '(...)';
          else nm = 'expr' + (s + 1);
        }
        items.push({ name: nm, expr: it.expr });
      }
    }

    var out = [];
    for (var gi = 0; gi < groups.length; gi++) {
      var gr = groups[gi], ctx = { row: gr.first, agg: { rows: gr.rows } };
      var vals = [], aliases = {};
      for (var ii = 0; ii < items.length; ii++) {
        if (items[ii].expr && items[ii].expr.t === 'fn' && items[ii].expr.window) { vals.push(null); aliases[items[ii].name.toLowerCase()] = null; continue; }
        var v = evalExpr(items[ii].expr, ctx);
        vals.push(v); aliases[items[ii].name.toLowerCase()] = v;
      }
      out.push({ vals: vals, ctx: ctx, aliases: aliases });
    }

    // window functions
    var winItems = [];
    items.forEach(function (item, idx) { if (item.expr.t === 'fn' && item.expr.window) winItems.push(idx); });
    if (winItems.length) {
      winItems.forEach(function (idx) {
        var node = items[idx].expr, w = node.window;
        var parts = {};
        out.forEach(function (o) {
          var key = JSON.stringify(w.partition.map(function (e) { return evalExpr(e, o.ctx); }));
          (parts[key] = parts[key] || []).push(o);
        });
        for (var pk in parts) {
          var pr = parts[pk];
          if (w.order.length) {
            pr.sort(function (A, B) {
              for (var oi = 0; oi < w.order.length; oi++) {
                var c = cmp(evalExpr(w.order[oi].expr, A.ctx), evalExpr(w.order[oi].expr, B.ctx));
                if (c) return w.order[oi].dir === 'desc' ? -c : c;
              }
              return 0;
            });
          }
          var running = [];
          for (var pi = 0; pi < pr.length; pi++) {
            var o2 = pr[pi];
            if (node.name === 'row_number') o2.vals[idx] = pi + 1;
            else if (node.name === 'rank' || node.name === 'dense_rank') {
              var rk = 1, dense = 1;
              for (var qi = 1; qi <= pi; qi++) {
                var same = true;
                for (var oi2 = 0; oi2 < w.order.length; oi2++) { if (cmp(evalExpr(w.order[oi2].expr, pr[qi].ctx), evalExpr(w.order[oi2].expr, pr[qi - 1].ctx)) !== 0) { same = false; break; } }
                if (!same) { rk = qi + 1; dense++; }
              }
              o2.vals[idx] = node.name === 'rank' ? rk : dense;
            } else {
              // aggregate over window
              running.push(evalExpr(node.args[0], o2.ctx));
              var scope = w.order.length ? running : pr.map(function (z) { return evalExpr(node.args[0], z.ctx); });
              var clean = scope.filter(function (v) { return v !== null && v !== undefined; });
              if (node.name === 'count') o2.vals[idx] = clean.length;
              else if (node.name === 'sum') o2.vals[idx] = clean.reduce(function (a, b) { return a + (+b || 0); }, 0);
              else if (node.name === 'avg') o2.vals[idx] = clean.length ? clean.reduce(function (a, b) { return a + (+b || 0); }, 0) / clean.length : null;
              else if (node.name === 'min') o2.vals[idx] = clean.length ? clean.reduce(function (a, b) { return cmp(b, a) < 0 ? b : a; }) : null;
              else if (node.name === 'max') o2.vals[idx] = clean.length ? clean.reduce(function (a, b) { return cmp(b, a) > 0 ? b : a; }) : null;
              else throw new Error('دالة نافذة غير مدعومة: ' + node.name);
            }
          }
        }
      });
    }

    if (winItems.length) {
      out.forEach(function (o) { items.forEach(function (it, k) { if (o.vals[k] !== undefined) o.aliases[it.name.toLowerCase()] = o.vals[k]; }); });
    }
    if (q.distinct) {
      var seen = {}, uniq = [];
      out.forEach(function (o) { var k = JSON.stringify(o.vals); if (!seen[k]) { seen[k] = 1; uniq.push(o); } });
      out = uniq;
    }

    if (q.orderBy.length) {
      out.sort(function (A, B) {
        for (var oi = 0; oi < q.orderBy.length; oi++) {
          var ob = q.orderBy[oi];
          var av = orderVal(ob.expr, A), bv = orderVal(ob.expr, B);
          var c = cmp(av, bv);
          if (c) return ob.dir === 'desc' ? -c : c;
        }
        return 0;
      });
    }
    if (q.limit !== null && q.limit !== undefined && !isNaN(+q.limit)) out = out.slice(0, +q.limit);

    return { columns: items.map(function (i) { return i.name; }), rows: out.map(function (o) { return o.vals; }) };
  }

  function orderVal(expr, o) {
    // ORDER BY 1 / ORDER BY 2 ... sorts by the select column at that position
    if (expr.t === 'num') {
      var pos = expr.v;
      if (pos === Math.floor(pos) && pos >= 1 && pos <= o.vals.length) return o.vals[pos - 1];
      return expr.v;
    }
    // ORDER BY may use a select alias
    if (expr.t === 'col' && !expr.table) {
      var k = expr.name.toLowerCase();
      if (k in o.aliases) return o.aliases[k];
    }
    return evalExpr(expr, o.ctx);
  }

  DF.runSQL = function (db, sql) {
    if (!sql || !String(sql).trim()) throw new Error('اكتب استعلام الأول');
    return exec(db, sql);
  };
  DF.makeDB = function (tables) {
    var db = {};
    tables.forEach(function (t) { db[t.name] = { cols: t.cols, rows: t.rows }; });
    return db;
  };

  /* ---------------------------- Spreadsheet ---------------------------- */
  function colIndex(letters) {
    var n = 0;
    for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return n;
  }
  function colName(n) {
    var s = '';
    while (n > 0) { var r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }

  function xTok(s) {
    var t = [], i = 0;
    while (i < s.length) {
      var c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '"') { var j = i + 1, v = ''; while (j < s.length && s[j] !== '"') v += s[j++]; t.push({ k: 'str', v: v }); i = j + 1; continue; }
      if (/[0-9]/.test(c)) { var j2 = i; while (j2 < s.length && /[0-9.]/.test(s[j2])) j2++; t.push({ k: 'num', v: parseFloat(s.slice(i, j2)) }); i = j2; continue; }
      if (/[A-Za-z]/.test(c)) {
        var j3 = i; while (j3 < s.length && /[A-Za-z0-9_.$]/.test(s[j3])) j3++;
        var w = s.slice(i, j3);
        var m = /^\$?([A-Za-z]{1,2})\$?([0-9]{1,4})$/.exec(w);
        if (m) t.push({ k: 'ref', v: m[1].toUpperCase() + m[2] });
        else t.push({ k: 'id', v: w });
        i = j3; continue;
      }
      var two = s.substr(i, 2);
      if (['<=', '>=', '<>', '!='].indexOf(two) >= 0) { t.push({ k: 'op', v: two }); i += 2; continue; }
      if ('(),:+-*/%^&=<>'.indexOf(c) >= 0) { t.push({ k: 'op', v: c }); i++; continue; }
      throw new Error('رمز غير معروف في المعادلة: ' + c);
    }
    t.push({ k: 'eof' }); return t;
  }

  function XP(src) { this.t = xTok(src); this.p = 0; }
  XP.prototype.peek = function () { return this.t[this.p]; };
  XP.prototype.next = function () { return this.t[this.p++]; };
  XP.prototype.isOp = function (o) { var x = this.peek(); return x.k === 'op' && x.v === o; };
  XP.prototype.acceptOp = function (o) { if (this.isOp(o)) { this.p++; return true; } return false; };
  XP.prototype.parse = function () { var e = this.or(); if (this.peek().k !== 'eof') throw new Error('المعادلة فيها جزء مش مفهوم'); return e; };
  XP.prototype.or = function () { var l = this.and(); while (this.peek().k === 'id' && /^(or|أو)$/i.test(this.peek().v)) { this.next(); l = { t: 'bin', op: 'or', l: l, r: this.and() }; } return l; };
  XP.prototype.and = function () { var l = this.not(); while (this.peek().k === 'id' && /^(and|و)$/i.test(this.peek().v)) { this.next(); l = { t: 'bin', op: 'and', l: l, r: this.not() }; } return l; };
  XP.prototype.not = function () { if (this.peek().k === 'id' && /^not$/i.test(this.peek().v)) { this.next(); return { t: 'un', op: 'not', e: this.not() }; } return this.cmp(); };
  XP.prototype.cmp = function () {
    var l = this.add();
    for (;;) {
      var x = this.peek();
      if (x.k === 'op' && ['=', '<>', '<', '>', '<=', '>=', '!='].indexOf(x.v) >= 0) { this.next(); l = { t: 'bin', op: x.v === '!=' ? '<>' : x.v, l: l, r: this.add() }; continue; }
      break;
    }
    return l;
  };
  XP.prototype.add = function () { var l = this.mul(); while (this.isOp('+') || this.isOp('-')) { var o = this.next().v; l = { t: 'bin', op: o, l: l, r: this.mul() }; } return l; };
  XP.prototype.mul = function () { var l = this.unary(); while (this.isOp('*') || this.isOp('/') || this.isOp('%')) { var o = this.next().v; l = { t: 'bin', op: o, l: l, r: this.unary() }; } return l; };
  XP.prototype.unary = function () { if (this.isOp('-')) { this.next(); return { t: 'un', op: '-', e: this.unary() }; } if (this.isOp('+')) { this.next(); return this.unary(); } return this.primary(); };
  XP.prototype.primary = function () {
    var x = this.next();
    if (x.k === 'num') return { t: 'num', v: x.v };
    if (x.k === 'str') return { t: 'str', v: x.v };
    if (x.k === 'op' && x.v === '(') { var e = this.or(); if (!this.acceptOp(')')) throw new Error('قوس مش مقفول'); return e; }
    if (x.k === 'ref') {
      if (this.isOp(':')) { this.next(); var y = this.next(); if (y.k !== 'ref') throw new Error('مدى غير صحيح'); return { t: 'range', a: x.v, b: y.v }; }
      return { t: 'ref', v: x.v };
    }
    if (x.k === 'id') {
      if (this.isOp('(')) {
        this.next();
        var args = [];
        if (!this.isOp(')')) { do { args.push(this.or()); } while (this.acceptOp(',')); }
        if (!this.acceptOp(')')) throw new Error('قوس مش مقفول في ' + x.v);
        return { t: 'fn', name: x.v.toUpperCase(), args: args };
      }
      if (/^(true|false)$/i.test(x.v)) return { t: 'num', v: /^true$/i.test(x.v) ? 1 : 0 };
      throw new Error('اسم غير معروف: ' + x.v);
    }
    throw new Error('تعبير غير صحيح في المعادلة');
  };

  function expandRange(a, b) {
    var ma = /^([A-Z]+)([0-9]+)$/.exec(a), mb = /^([A-Z]+)([0-9]+)$/.exec(b);
    var c1 = colIndex(ma[1]), c2 = colIndex(mb[1]), r1 = +ma[2], r2 = +mb[2];
    var out = [];
    for (var c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) for (var r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) out.push(colName(c) + r);
    return out;
  }

  function Sheet(cells, opts) {
    this.cells = cells || {};
    this.cache = {};
    this.busy = {};
    this.opts = opts || {};
  }
  Sheet.prototype.raw = function (ref) {
    var v = this.cells[ref];
    return v === undefined ? null : v;
  };
  Sheet.prototype.value = function (ref) {
    if (ref in this.cache) return this.cache[ref];
    if (this.busy[ref]) throw new Error('مرجع دائري في ' + ref);
    var raw = this.raw(ref);
    if (raw === null || raw === '') { this.cache[ref] = null; return null; }
    if (typeof raw === 'number') { this.cache[ref] = raw; return raw; }
    if (typeof raw === 'string' && raw.charAt(0) === '=') {
      this.busy[ref] = 1;
      var v;
      try { v = this.evalFormula(raw.slice(1)); } finally { delete this.busy[ref]; }
      this.cache[ref] = v; return v;
    }
    this.cache[ref] = raw; return raw;
  };
  Sheet.prototype.evalFormula = function (src) {
    var ast = new XP(src).parse();
    return this.evalNode(ast);
  };
  Sheet.prototype.evalNode = function (n) {
    var self = this;
    switch (n.t) {
      case 'num': return n.v;
      case 'str': return n.v;
      case 'ref': return this.value(n.v);
      case 'range': return expandRange(n.a, n.b).map(function (r) { return self.value(r); });
      case 'un': { var v = toNum(this.evalNode(n.e)); return n.op === '-' ? (v === null ? null : -v) : (this.evalNode(n.e) ? 0 : 1); }
      case 'bin': {
        if (n.op === 'and') return (this.evalNode(n.l) && this.evalNode(n.r)) ? 1 : 0;
        if (n.op === 'or') return (this.evalNode(n.l) || this.evalNode(n.r)) ? 1 : 0;
        var l = this.evalNode(n.l), r = this.evalNode(n.r);
        if (['=', '<>', '<', '>', '<=', '>='].indexOf(n.op) >= 0) {
          var c = xcmp(l, r);
          if (c === null) return null;
          if (n.op === '=') return c === 0 ? 1 : 0;
          if (n.op === '<>') return c !== 0 ? 1 : 0;
          if (n.op === '<') return c < 0 ? 1 : 0;
          if (n.op === '>') return c > 0 ? 1 : 0;
          if (n.op === '<=') return c <= 0 ? 1 : 0;
          return c >= 0 ? 1 : 0;
        }
        var a = toNum(l), b = toNum(r);
        if (a === null || b === null) return null;
        if (n.op === '+') return a + b;
        if (n.op === '-') return a - b;
        if (n.op === '*') return a * b;
        if (n.op === '/') return b === 0 ? null : a / b;
        if (n.op === '%') return b === 0 ? null : a % b;
        throw new Error('معامل غير معروف: ' + n.op);
      }
      case 'fn': return this.callFn(n);
    }
    throw new Error('تعبير غير مدعوم في المعادلة');
  };
  Sheet.prototype.callFn = function (n) {
    var self = this;
    function arg(i) { return n.args[i] ? self.evalNode(n.args[i]) : null; }
    function flat(i) { var v = arg(i); return Array.isArray(v) ? v : [v]; }
    function nums(i) {
      var out = [];
      flat(i).forEach(function (v) { var q = toNum(v); if (q !== null) out.push(q); });
      return out;
    }
    switch (n.name) {
      case 'SUM': { var a = nums(0); return a.reduce(function (x, y) { return x + y; }, 0); }
      case 'AVERAGE': case 'AVG': { var b = nums(0); return b.length ? b.reduce(function (x, y) { return x + y; }, 0) / b.length : null; }
      case 'MIN': { var c = nums(0); return c.length ? Math.min.apply(null, c) : null; }
      case 'MAX': { var d = nums(0); return d.length ? Math.max.apply(null, d) : null; }
      case 'COUNT': { var e = flat(0).filter(function (v) { return toNum(v) !== null; }); return e.length; }
      case 'COUNTA': { var f = flat(0).filter(function (v) { return v !== null && v !== ''; }); return f.length; }
      case 'COUNTBLANK': { var g = flat(0).filter(function (v) { return v === null || v === ''; }); return g.length; }
      case 'IF': { var cond = arg(0); return cond ? arg(1) : (n.args[2] ? arg(2) : 0); }
      case 'AND': { for (var i1 = 0; i1 < n.args.length; i1++) if (!arg(i1)) return 0; return 1; }
      case 'OR': { for (var i2 = 0; i2 < n.args.length; i2++) if (arg(i2)) return 1; return 0; }
      case 'NOT': return arg(0) ? 0 : 1;
      /* Excel rounds the number written in the cell, halves away from zero. Math.round
         rounds .5 up, so -2.5 came out -2 instead of -3, and 1.005 * 100 lands on
         100.49999999999999, so ROUND(1.005,2) came out 1 instead of 1.01. */
      case 'ROUND': {
        var v0 = toNum(arg(0)); if (v0 === null) return null;
        var dg = arg(1) === null ? 0 : toNum(arg(1)); if (dg === null) dg = 0;
        var m = Math.pow(10, dg), a = Math.abs(v0) * m;
        var fl = Math.floor(a), frac = a - fl, tol = a * 1e-12;
        var r = frac >= 0.5 - tol ? fl + 1 : fl;
        return (v0 < 0 ? -r : r) / m;
      }
      case 'ABS': { var v1 = toNum(arg(0)); return v1 === null ? null : Math.abs(v1); }
      case 'LEN': { var v2 = arg(0); return v2 === null ? 0 : String(v2).length; }
      case 'UPPER': { var v3 = arg(0); return v3 === null ? null : String(v3).toUpperCase(); }
      case 'LOWER': { var v4 = arg(0); return v4 === null ? null : String(v4).toLowerCase(); }
      /* RIGHT("abc",0) used to come back "abc": slice(-0) is slice(0). A count of zero
         is an empty string, as it is in the sheet, and a missing count means one. */
      case 'LEFT': {
        var v5 = arg(0), n5 = toNum(arg(1)); if (n5 === null) n5 = 1;
        return v5 === null ? null : (n5 <= 0 ? '' : String(v5).slice(0, n5));
      }
      case 'RIGHT': {
        var v6 = arg(0), n6 = toNum(arg(1)); if (n6 === null) n6 = 1;
        return v6 === null ? null : (n6 <= 0 ? '' : String(v6).slice(-n6));
      }
      case 'COUNTIF': {
        var rng = flat(0), crit = arg(1), cnt = 0;
        rng.forEach(function (v) { if (matchCrit(v, crit)) cnt++; });
        return cnt;
      }
      case 'SUMIF': {
        var rng2 = flat(0), crit2 = arg(1), sumR = n.args[2] ? flat(2) : rng2, s = 0;
        rng2.forEach(function (v, idx) { if (matchCrit(v, crit2)) { var q = toNum(sumR[idx]); if (q !== null) s += q; } });
        return s;
      }
      case 'AVERAGEIF': {
        var rng3 = flat(0), crit3 = arg(1), avgR = n.args[2] ? flat(2) : rng3, tot = 0, n2 = 0;
        rng3.forEach(function (v, idx) { if (matchCrit(v, crit3)) { var q = toNum(avgR[idx]); if (q !== null) { tot += q; n2++; } } });
        return n2 ? tot / n2 : null;
      }
      case 'VLOOKUP': {
        var key = arg(0), rng4 = arg(1), colIdx = toNum(arg(2)), exact = n.args[3] === undefined ? 1 : arg(3);
        var rr = this.rangeGrid(n.args[1]);
        for (var ri = 0; ri < rr.length; ri++) {
          if (xcmp(rr[ri][0], key) === 0) return rr[ri][colIdx - 1];
        }
        if (!exact) throw new Error('VLOOKUP التقريبي غير مدعوم، استخدم 0 أو FALSE');
        throw new Error('VLOOKUP مالقاش القيمة: ' + key);
      }
      case 'SUMIFS': {
        var sumR = flat(0), total = 0;
        for (var r1 = 0; r1 < sumR.length; r1++) {
          var okAll = true;
          for (var p1 = 1; p1 + 1 < n.args.length + 1; p1 += 2) {
            if (!n.args[p1 + 1]) break;
            var rng1 = flat(p1), crit1 = arg(p1 + 1);
            if (!matchCrit(rng1[r1], crit1)) { okAll = false; break; }
          }
          if (okAll) { var q1 = toNum(sumR[r1]); if (q1 !== null) total += q1; }
        }
        return total;
      }
      case 'COUNTIFS': {
        var first = flat(0), cnt2 = 0;
        for (var r2 = 0; r2 < first.length; r2++) {
          var ok2 = true;
          for (var p2 = 0; p2 + 1 < n.args.length; p2 += 2) {
            var rng2 = flat(p2), crit2 = arg(p2 + 1);
            if (!matchCrit(rng2[r2], crit2)) { ok2 = false; break; }
          }
          if (ok2) cnt2++;
        }
        return cnt2;
      }
      case 'AVERAGEIFS': {
        var avgR2 = flat(0), tot2 = 0, cnt3 = 0;
        for (var r3 = 0; r3 < avgR2.length; r3++) {
          var ok3 = true;
          for (var p3 = 1; p3 + 1 < n.args.length + 1; p3 += 2) {
            if (!n.args[p3 + 1]) break;
            var rng3 = flat(p3), crit3 = arg(p3 + 1);
            if (!matchCrit(rng3[r3], crit3)) { ok3 = false; break; }
          }
          if (ok3) { var q3 = toNum(avgR2[r3]); if (q3 !== null) { tot2 += q3; cnt3++; } }
        }
        return cnt3 ? tot2 / cnt3 : null;
      }
      case 'IFERROR': { try { return arg(0); } catch (err) { return arg(1); } }
      case 'SUMPRODUCT': { var l1 = flat(0), l2 = flat(1), t = 0; for (var z = 0; z < l1.length; z++) { t += (toNum(l1[z]) || 0) * (toNum(l2[z]) || 0); } return t; }
      case 'TEXT': return String(arg(0));
      case 'MEDIAN': { var mm = nums(0).sort(function (x, y) { return x - y; }); if (!mm.length) return null; var mid = Math.floor(mm.length / 2); return mm.length % 2 ? mm[mid] : (mm[mid - 1] + mm[mid]) / 2; }
    }
    throw new Error('دالة غير معروفة: ' + n.name);
  };
  Sheet.prototype.rangeGrid = function (node) {
    if (!node || node.t !== 'range') throw new Error('VLOOKUP محتاج مدى زي A2:C10');
    var cells = expandRange(node.a, node.b);
    var ma = /^([A-Z]+)([0-9]+)$/.exec(node.a), mb = /^([A-Z]+)([0-9]+)$/.exec(node.b);
    var c1 = colIndex(ma[1]), c2 = colIndex(mb[1]), r1 = +ma[2], r2 = +mb[2];
    var rows = [], self = this;
    for (var r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      var row = [];
      for (var c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) row.push(this.value(colName(c) + r));
      rows.push(row);
    }
    return rows;
  };

  function toNum(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    var n = parseFloat(String(v).replace(/,/g, ''));
    return isNaN(n) ? null : n;
  }
  function xcmp(a, b) {
    if (a === null || a === undefined || b === null || b === undefined) return null;
    var x = toNum(a), y = toNum(b);
    if (x !== null && y !== null) return x === y ? 0 : (x < y ? -1 : 1);
    var s1 = String(a), s2 = String(b);
    return s1 === s2 ? 0 : (s1 < s2 ? -1 : 1);
  }
  function matchCrit(v, crit) {
    if (crit === null || crit === undefined) return false;
    var c = String(crit), m = /^(>=|<=|<>|>|<|=)?(.*)$/.exec(c);
    var op = m[1] || '=', val = m[2];
    if (op === '=' && /[*?]/.test(val)) return like(v, val);
    var nv = toNum(val);
    if (op === '=' || op === '<>') {
      var eq = nv !== null ? toNum(v) === nv : String(v) === val;
      return op === '=' ? eq : !eq;
    }
    var x = toNum(v), y = nv;
    if (x === null || y === null) return false;
    if (op === '>') return x > y;
    if (op === '<') return x < y;
    if (op === '>=') return x >= y;
    return x <= y;
  }

  DF.Sheet = Sheet;
  DF.evalFormula = function (cells, formula) {
    var s = new Sheet(cells);
    return s.evalFormula(String(formula).replace(/^=/, ''));
  };
  DF.colName = colName;
})(typeof window !== 'undefined' ? window : globalThis);
