"use strict";
var PDEEngine = (() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod2) =>
    function __require() {
      return (
        mod2 ||
          (0, cb[__getOwnPropNames(cb)[0]])(
            (mod2 = { exports: {} }).exports,
            mod2
          ),
        mod2.exports
      );
    };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if ((from && typeof from === "object") || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, {
            get: () => from[key],
            enumerable:
              !(desc = __getOwnPropDesc(from, key)) || desc.enumerable,
          });
    }
    return to;
  };
  var __toESM = (mod2, isNodeMode, target) => (
    (target = mod2 != null ? __create(__getProtoOf(mod2)) : {}),
    __copyProps(
      // If the importer is in node compatibility mode or this is not an ESM
      // file that has been converted to a CommonJS file using a Babel-
      // compatible transform (i.e. "__esModule" has not been set), then set
      // "default" to the CommonJS "module.exports" for node compatibility.
      isNodeMode || !mod2 || !mod2.__esModule
        ? __defProp(target, "default", { value: mod2, enumerable: true })
        : target,
      mod2
    )
  );
  var __toCommonJS = (mod2) =>
    __copyProps(__defProp({}, "__esModule", { value: true }), mod2);

  // node_modules/moo/moo.js
  var require_moo = __commonJS({
    "node_modules/moo/moo.js"(exports, module) {
      (function (root, factory) {
        if (typeof define === "function" && define.amd) {
          define([], factory);
        } else if (typeof module === "object" && module.exports) {
          module.exports = factory();
        } else {
          root.moo = factory();
        }
      })(exports, function () {
        "use strict";
        var hasOwnProperty = Object.prototype.hasOwnProperty;
        var toString = Object.prototype.toString;
        var hasSticky = typeof new RegExp().sticky === "boolean";
        function isRegExp(o) {
          return o && toString.call(o) === "[object RegExp]";
        }
        function isObject(o) {
          return (
            o && typeof o === "object" && !isRegExp(o) && !Array.isArray(o)
          );
        }
        function reEscape(s) {
          return s.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
        }
        function reGroups(s) {
          var re = new RegExp("|" + s);
          return re.exec("").length - 1;
        }
        function reCapture(s) {
          return "(" + s + ")";
        }
        function reUnion(regexps) {
          if (!regexps.length) return "(?!)";
          var source = regexps
            .map(function (s) {
              return "(?:" + s + ")";
            })
            .join("|");
          return "(?:" + source + ")";
        }
        function regexpOrLiteral(obj) {
          if (typeof obj === "string") {
            return "(?:" + reEscape(obj) + ")";
          } else if (isRegExp(obj)) {
            if (obj.ignoreCase) throw new Error("RegExp /i flag not allowed");
            if (obj.global) throw new Error("RegExp /g flag is implied");
            if (obj.sticky) throw new Error("RegExp /y flag is implied");
            if (obj.multiline) throw new Error("RegExp /m flag is implied");
            return obj.source;
          } else {
            throw new Error("Not a pattern: " + obj);
          }
        }
        function pad(s, length) {
          if (s.length > length) {
            return s;
          }
          return Array(length - s.length + 1).join(" ") + s;
        }
        function lastNLines(string, numLines) {
          var position = string.length;
          var lineBreaks = 0;
          while (true) {
            var idx = string.lastIndexOf("\n", position - 1);
            if (idx === -1) {
              break;
            } else {
              lineBreaks++;
            }
            position = idx;
            if (lineBreaks === numLines) {
              break;
            }
            if (position === 0) {
              break;
            }
          }
          var startPosition = lineBreaks < numLines ? 0 : position + 1;
          return string.substring(startPosition).split("\n");
        }
        function objectToRules(object) {
          var keys = Object.getOwnPropertyNames(object);
          var result = [];
          for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            var thing = object[key];
            var rules2 = [].concat(thing);
            if (key === "include") {
              for (var j = 0; j < rules2.length; j++) {
                result.push({ include: rules2[j] });
              }
              continue;
            }
            var match = [];
            rules2.forEach(function (rule) {
              if (isObject(rule)) {
                if (match.length) result.push(ruleOptions(key, match));
                result.push(ruleOptions(key, rule));
                match = [];
              } else {
                match.push(rule);
              }
            });
            if (match.length) result.push(ruleOptions(key, match));
          }
          return result;
        }
        function arrayToRules(array) {
          var result = [];
          for (var i = 0; i < array.length; i++) {
            var obj = array[i];
            if (obj.include) {
              var include = [].concat(obj.include);
              for (var j = 0; j < include.length; j++) {
                result.push({ include: include[j] });
              }
              continue;
            }
            if (!obj.type) {
              throw new Error("Rule has no type: " + JSON.stringify(obj));
            }
            result.push(ruleOptions(obj.type, obj));
          }
          return result;
        }
        function ruleOptions(type, obj) {
          if (!isObject(obj)) {
            obj = { match: obj };
          }
          if (obj.include) {
            throw new Error("Matching rules cannot also include states");
          }
          var options = {
            defaultType: type,
            lineBreaks: !!obj.error || !!obj.fallback,
            pop: false,
            next: null,
            push: null,
            error: false,
            fallback: false,
            value: null,
            type: null,
            shouldThrow: false,
          };
          for (var key in obj) {
            if (hasOwnProperty.call(obj, key)) {
              options[key] = obj[key];
            }
          }
          if (typeof options.type === "string" && type !== options.type) {
            throw new Error(
              "Type transform cannot be a string (type '" +
                options.type +
                "' for token '" +
                type +
                "')"
            );
          }
          var match = options.match;
          options.match = Array.isArray(match) ? match : match ? [match] : [];
          options.match.sort(function (a, b) {
            return isRegExp(a) && isRegExp(b)
              ? 0
              : isRegExp(b)
                ? -1
                : isRegExp(a)
                  ? 1
                  : b.length - a.length;
          });
          return options;
        }
        function toRules(spec) {
          return Array.isArray(spec) ? arrayToRules(spec) : objectToRules(spec);
        }
        var defaultErrorRule = ruleOptions("error", {
          lineBreaks: true,
          shouldThrow: true,
        });
        function compileRules(rules2, hasStates) {
          var errorRule = null;
          var fast = /* @__PURE__ */ Object.create(null);
          var fastAllowed = true;
          var unicodeFlag = null;
          var groups = [];
          var parts = [];
          for (var i = 0; i < rules2.length; i++) {
            if (rules2[i].fallback) {
              fastAllowed = false;
            }
          }
          for (var i = 0; i < rules2.length; i++) {
            var options = rules2[i];
            if (options.include) {
              throw new Error("Inheritance is not allowed in stateless lexers");
            }
            if (options.error || options.fallback) {
              if (errorRule) {
                if (!options.fallback === !errorRule.fallback) {
                  throw new Error(
                    "Multiple " +
                      (options.fallback ? "fallback" : "error") +
                      " rules not allowed (for token '" +
                      options.defaultType +
                      "')"
                  );
                } else {
                  throw new Error(
                    "fallback and error are mutually exclusive (for token '" +
                      options.defaultType +
                      "')"
                  );
                }
              }
              errorRule = options;
            }
            var match = options.match.slice();
            if (fastAllowed) {
              while (
                match.length &&
                typeof match[0] === "string" &&
                match[0].length === 1
              ) {
                var word = match.shift();
                fast[word.charCodeAt(0)] = options;
              }
            }
            if (options.pop || options.push || options.next) {
              if (!hasStates) {
                throw new Error(
                  "State-switching options are not allowed in stateless lexers (for token '" +
                    options.defaultType +
                    "')"
                );
              }
              if (options.fallback) {
                throw new Error(
                  "State-switching options are not allowed on fallback tokens (for token '" +
                    options.defaultType +
                    "')"
                );
              }
            }
            if (match.length === 0) {
              continue;
            }
            fastAllowed = false;
            groups.push(options);
            for (var j = 0; j < match.length; j++) {
              var obj = match[j];
              if (!isRegExp(obj)) {
                continue;
              }
              if (unicodeFlag === null) {
                unicodeFlag = obj.unicode;
              } else if (
                unicodeFlag !== obj.unicode &&
                options.fallback === false
              ) {
                throw new Error("If one rule is /u then all must be");
              }
            }
            var pat = reUnion(match.map(regexpOrLiteral));
            var regexp = new RegExp(pat);
            if (regexp.test("")) {
              throw new Error("RegExp matches empty string: " + regexp);
            }
            var groupCount = reGroups(pat);
            if (groupCount > 0) {
              throw new Error(
                "RegExp has capture groups: " +
                  regexp +
                  "\nUse (?: \u2026 ) instead"
              );
            }
            if (!options.lineBreaks && regexp.test("\n")) {
              throw new Error("Rule should declare lineBreaks: " + regexp);
            }
            parts.push(reCapture(pat));
          }
          var fallbackRule = errorRule && errorRule.fallback;
          var flags = hasSticky && !fallbackRule ? "ym" : "gm";
          var suffix = hasSticky || fallbackRule ? "" : "|";
          if (unicodeFlag === true) flags += "u";
          var combined = new RegExp(reUnion(parts) + suffix, flags);
          return {
            regexp: combined,
            groups,
            fast,
            error: errorRule || defaultErrorRule,
          };
        }
        function compile2(rules2) {
          var result = compileRules(toRules(rules2));
          return new Lexer({ start: result }, "start");
        }
        function checkStateGroup(g, name, map) {
          var state = g && (g.push || g.next);
          if (state && !map[state]) {
            throw new Error(
              "Missing state '" +
                state +
                "' (in token '" +
                g.defaultType +
                "' of state '" +
                name +
                "')"
            );
          }
          if (g && g.pop && +g.pop !== 1) {
            throw new Error(
              "pop must be 1 (in token '" +
                g.defaultType +
                "' of state '" +
                name +
                "')"
            );
          }
        }
        function compileStates(states, start) {
          var all = states.$all ? toRules(states.$all) : [];
          delete states.$all;
          var keys = Object.getOwnPropertyNames(states);
          if (!start) start = keys[0];
          var ruleMap = /* @__PURE__ */ Object.create(null);
          for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            ruleMap[key] = toRules(states[key]).concat(all);
          }
          for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            var rules2 = ruleMap[key];
            var included = /* @__PURE__ */ Object.create(null);
            for (var j = 0; j < rules2.length; j++) {
              var rule = rules2[j];
              if (!rule.include) continue;
              var splice = [j, 1];
              if (rule.include !== key && !included[rule.include]) {
                included[rule.include] = true;
                var newRules = ruleMap[rule.include];
                if (!newRules) {
                  throw new Error(
                    "Cannot include nonexistent state '" +
                      rule.include +
                      "' (in state '" +
                      key +
                      "')"
                  );
                }
                for (var k = 0; k < newRules.length; k++) {
                  var newRule = newRules[k];
                  if (rules2.indexOf(newRule) !== -1) continue;
                  splice.push(newRule);
                }
              }
              rules2.splice.apply(rules2, splice);
              j--;
            }
          }
          var map = /* @__PURE__ */ Object.create(null);
          for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            map[key] = compileRules(ruleMap[key], true);
          }
          for (var i = 0; i < keys.length; i++) {
            var name = keys[i];
            var state = map[name];
            var groups = state.groups;
            for (var j = 0; j < groups.length; j++) {
              checkStateGroup(groups[j], name, map);
            }
            var fastKeys = Object.getOwnPropertyNames(state.fast);
            for (var j = 0; j < fastKeys.length; j++) {
              checkStateGroup(state.fast[fastKeys[j]], name, map);
            }
          }
          return new Lexer(map, start);
        }
        function keywordTransform(map) {
          var isMap = typeof Map !== "undefined";
          var reverseMap = isMap
            ? /* @__PURE__ */ new Map()
            : /* @__PURE__ */ Object.create(null);
          var types = Object.getOwnPropertyNames(map);
          for (var i = 0; i < types.length; i++) {
            var tokenType = types[i];
            var item = map[tokenType];
            var keywordList = Array.isArray(item) ? item : [item];
            keywordList.forEach(function (keyword) {
              if (typeof keyword !== "string") {
                throw new Error(
                  "keyword must be string (in keyword '" + tokenType + "')"
                );
              }
              if (isMap) {
                reverseMap.set(keyword, tokenType);
              } else {
                reverseMap[keyword] = tokenType;
              }
            });
          }
          return function (k) {
            return isMap ? reverseMap.get(k) : reverseMap[k];
          };
        }
        var Lexer = function (states, state) {
          this.startState = state;
          this.states = states;
          this.buffer = "";
          this.stack = [];
          this.reset();
        };
        Lexer.prototype.reset = function (data, info) {
          this.buffer = data || "";
          this.index = 0;
          this.line = info ? info.line : 1;
          this.col = info ? info.col : 1;
          this.queuedToken = info ? info.queuedToken : null;
          this.queuedText = info ? info.queuedText : "";
          this.queuedThrow = info ? info.queuedThrow : null;
          this.setState(info ? info.state : this.startState);
          this.stack = info && info.stack ? info.stack.slice() : [];
          return this;
        };
        Lexer.prototype.save = function () {
          return {
            line: this.line,
            col: this.col,
            state: this.state,
            stack: this.stack.slice(),
            queuedToken: this.queuedToken,
            queuedText: this.queuedText,
            queuedThrow: this.queuedThrow,
          };
        };
        Lexer.prototype.setState = function (state) {
          if (!state || this.state === state) return;
          this.state = state;
          var info = this.states[state];
          this.groups = info.groups;
          this.error = info.error;
          this.re = info.regexp;
          this.fast = info.fast;
        };
        Lexer.prototype.popState = function () {
          this.setState(this.stack.pop());
        };
        Lexer.prototype.pushState = function (state) {
          this.stack.push(this.state);
          this.setState(state);
        };
        var eat = hasSticky
          ? function (re, buffer) {
              return re.exec(buffer);
            }
          : function (re, buffer) {
              var match = re.exec(buffer);
              if (match[0].length === 0) {
                return null;
              }
              return match;
            };
        Lexer.prototype._getGroup = function (match) {
          var groupCount = this.groups.length;
          for (var i = 0; i < groupCount; i++) {
            if (match[i + 1] !== void 0) {
              return this.groups[i];
            }
          }
          throw new Error("Cannot find token type for matched text");
        };
        function tokenToString() {
          return this.value;
        }
        Lexer.prototype.next = function () {
          var index = this.index;
          if (this.queuedGroup) {
            var token = this._token(this.queuedGroup, this.queuedText, index);
            this.queuedGroup = null;
            this.queuedText = "";
            return token;
          }
          var buffer = this.buffer;
          if (index === buffer.length) {
            return;
          }
          var group3 = this.fast[buffer.charCodeAt(index)];
          if (group3) {
            return this._token(group3, buffer.charAt(index), index);
          }
          var re = this.re;
          re.lastIndex = index;
          var match = eat(re, buffer);
          var error2 = this.error;
          if (match == null) {
            return this._token(
              error2,
              buffer.slice(index, buffer.length),
              index
            );
          }
          var group3 = this._getGroup(match);
          var text3 = match[0];
          if (error2.fallback && match.index !== index) {
            this.queuedGroup = group3;
            this.queuedText = text3;
            return this._token(error2, buffer.slice(index, match.index), index);
          }
          return this._token(group3, text3, index);
        };
        Lexer.prototype._token = function (group3, text3, offset) {
          var lineBreaks = 0;
          if (group3.lineBreaks) {
            var matchNL = /\n/g;
            var nl = 1;
            if (text3 === "\n") {
              lineBreaks = 1;
            } else {
              while (matchNL.exec(text3)) {
                lineBreaks++;
                nl = matchNL.lastIndex;
              }
            }
          }
          var token = {
            type:
              (typeof group3.type === "function" && group3.type(text3)) ||
              group3.defaultType,
            value:
              typeof group3.value === "function" ? group3.value(text3) : text3,
            text: text3,
            toString: tokenToString,
            offset,
            lineBreaks,
            line: this.line,
            col: this.col,
          };
          var size = text3.length;
          this.index += size;
          this.line += lineBreaks;
          if (lineBreaks !== 0) {
            this.col = size - nl + 1;
          } else {
            this.col += size;
          }
          if (group3.shouldThrow) {
            var err = new Error(this.formatError(token, "invalid syntax"));
            throw err;
          }
          if (group3.pop) this.popState();
          else if (group3.push) this.pushState(group3.push);
          else if (group3.next) this.setState(group3.next);
          return token;
        };
        if (typeof Symbol !== "undefined" && Symbol.iterator) {
          var LexerIterator = function (lexer) {
            this.lexer = lexer;
          };
          LexerIterator.prototype.next = function () {
            var token = this.lexer.next();
            return { value: token, done: !token };
          };
          LexerIterator.prototype[Symbol.iterator] = function () {
            return this;
          };
          Lexer.prototype[Symbol.iterator] = function () {
            return new LexerIterator(this);
          };
        }
        Lexer.prototype.formatError = function (token, message) {
          if (token == null) {
            var text3 = this.buffer.slice(this.index);
            var token = {
              text: text3,
              offset: this.index,
              lineBreaks: text3.indexOf("\n") === -1 ? 0 : 1,
              line: this.line,
              col: this.col,
            };
          }
          var numLinesAround = 2;
          var firstDisplayedLine = Math.max(token.line - numLinesAround, 1);
          var lastDisplayedLine = token.line + numLinesAround;
          var lastLineDigits = String(lastDisplayedLine).length;
          var displayedLines = lastNLines(
            this.buffer,
            this.line - token.line + numLinesAround + 1
          ).slice(0, 5);
          var errorLines = [];
          errorLines.push(
            message + " at line " + token.line + " col " + token.col + ":"
          );
          errorLines.push("");
          for (var i = 0; i < displayedLines.length; i++) {
            var line2 = displayedLines[i];
            var lineNo = firstDisplayedLine + i;
            errorLines.push(pad(String(lineNo), lastLineDigits) + "  " + line2);
            if (lineNo === token.line) {
              errorLines.push(pad("", lastLineDigits + token.col + 1) + "^");
            }
          }
          return errorLines.join("\n");
        };
        Lexer.prototype.clone = function () {
          return new Lexer(this.states, this.state);
        };
        Lexer.prototype.has = function (tokenType) {
          return true;
        };
        return {
          compile: compile2,
          states: compileStates,
          error: Object.freeze({ error: true }),
          fallback: Object.freeze({ fallback: true }),
          keywords: keywordTransform,
        };
      });
    },
  });

  // node_modules/eastasianwidth/eastasianwidth.js
  var require_eastasianwidth = __commonJS({
    "node_modules/eastasianwidth/eastasianwidth.js"(exports, module) {
      var eaw = {};
      if ("undefined" == typeof module) {
        window.eastasianwidth = eaw;
      } else {
        module.exports = eaw;
      }
      eaw.eastAsianWidth = function (character) {
        var x = character.charCodeAt(0);
        var y = character.length == 2 ? character.charCodeAt(1) : 0;
        var codePoint = x;
        if (55296 <= x && x <= 56319 && 56320 <= y && y <= 57343) {
          x &= 1023;
          y &= 1023;
          codePoint = (x << 10) | y;
          codePoint += 65536;
        }
        if (
          12288 == codePoint ||
          (65281 <= codePoint && codePoint <= 65376) ||
          (65504 <= codePoint && codePoint <= 65510)
        ) {
          return "F";
        }
        if (
          8361 == codePoint ||
          (65377 <= codePoint && codePoint <= 65470) ||
          (65474 <= codePoint && codePoint <= 65479) ||
          (65482 <= codePoint && codePoint <= 65487) ||
          (65490 <= codePoint && codePoint <= 65495) ||
          (65498 <= codePoint && codePoint <= 65500) ||
          (65512 <= codePoint && codePoint <= 65518)
        ) {
          return "H";
        }
        if (
          (4352 <= codePoint && codePoint <= 4447) ||
          (4515 <= codePoint && codePoint <= 4519) ||
          (4602 <= codePoint && codePoint <= 4607) ||
          (9001 <= codePoint && codePoint <= 9002) ||
          (11904 <= codePoint && codePoint <= 11929) ||
          (11931 <= codePoint && codePoint <= 12019) ||
          (12032 <= codePoint && codePoint <= 12245) ||
          (12272 <= codePoint && codePoint <= 12283) ||
          (12289 <= codePoint && codePoint <= 12350) ||
          (12353 <= codePoint && codePoint <= 12438) ||
          (12441 <= codePoint && codePoint <= 12543) ||
          (12549 <= codePoint && codePoint <= 12589) ||
          (12593 <= codePoint && codePoint <= 12686) ||
          (12688 <= codePoint && codePoint <= 12730) ||
          (12736 <= codePoint && codePoint <= 12771) ||
          (12784 <= codePoint && codePoint <= 12830) ||
          (12832 <= codePoint && codePoint <= 12871) ||
          (12880 <= codePoint && codePoint <= 13054) ||
          (13056 <= codePoint && codePoint <= 19903) ||
          (19968 <= codePoint && codePoint <= 42124) ||
          (42128 <= codePoint && codePoint <= 42182) ||
          (43360 <= codePoint && codePoint <= 43388) ||
          (44032 <= codePoint && codePoint <= 55203) ||
          (55216 <= codePoint && codePoint <= 55238) ||
          (55243 <= codePoint && codePoint <= 55291) ||
          (63744 <= codePoint && codePoint <= 64255) ||
          (65040 <= codePoint && codePoint <= 65049) ||
          (65072 <= codePoint && codePoint <= 65106) ||
          (65108 <= codePoint && codePoint <= 65126) ||
          (65128 <= codePoint && codePoint <= 65131) ||
          (110592 <= codePoint && codePoint <= 110593) ||
          (127488 <= codePoint && codePoint <= 127490) ||
          (127504 <= codePoint && codePoint <= 127546) ||
          (127552 <= codePoint && codePoint <= 127560) ||
          (127568 <= codePoint && codePoint <= 127569) ||
          (131072 <= codePoint && codePoint <= 194367) ||
          (177984 <= codePoint && codePoint <= 196605) ||
          (196608 <= codePoint && codePoint <= 262141)
        ) {
          return "W";
        }
        if (
          (32 <= codePoint && codePoint <= 126) ||
          (162 <= codePoint && codePoint <= 163) ||
          (165 <= codePoint && codePoint <= 166) ||
          172 == codePoint ||
          175 == codePoint ||
          (10214 <= codePoint && codePoint <= 10221) ||
          (10629 <= codePoint && codePoint <= 10630)
        ) {
          return "Na";
        }
        if (
          161 == codePoint ||
          164 == codePoint ||
          (167 <= codePoint && codePoint <= 168) ||
          170 == codePoint ||
          (173 <= codePoint && codePoint <= 174) ||
          (176 <= codePoint && codePoint <= 180) ||
          (182 <= codePoint && codePoint <= 186) ||
          (188 <= codePoint && codePoint <= 191) ||
          198 == codePoint ||
          208 == codePoint ||
          (215 <= codePoint && codePoint <= 216) ||
          (222 <= codePoint && codePoint <= 225) ||
          230 == codePoint ||
          (232 <= codePoint && codePoint <= 234) ||
          (236 <= codePoint && codePoint <= 237) ||
          240 == codePoint ||
          (242 <= codePoint && codePoint <= 243) ||
          (247 <= codePoint && codePoint <= 250) ||
          252 == codePoint ||
          254 == codePoint ||
          257 == codePoint ||
          273 == codePoint ||
          275 == codePoint ||
          283 == codePoint ||
          (294 <= codePoint && codePoint <= 295) ||
          299 == codePoint ||
          (305 <= codePoint && codePoint <= 307) ||
          312 == codePoint ||
          (319 <= codePoint && codePoint <= 322) ||
          324 == codePoint ||
          (328 <= codePoint && codePoint <= 331) ||
          333 == codePoint ||
          (338 <= codePoint && codePoint <= 339) ||
          (358 <= codePoint && codePoint <= 359) ||
          363 == codePoint ||
          462 == codePoint ||
          464 == codePoint ||
          466 == codePoint ||
          468 == codePoint ||
          470 == codePoint ||
          472 == codePoint ||
          474 == codePoint ||
          476 == codePoint ||
          593 == codePoint ||
          609 == codePoint ||
          708 == codePoint ||
          711 == codePoint ||
          (713 <= codePoint && codePoint <= 715) ||
          717 == codePoint ||
          720 == codePoint ||
          (728 <= codePoint && codePoint <= 731) ||
          733 == codePoint ||
          735 == codePoint ||
          (768 <= codePoint && codePoint <= 879) ||
          (913 <= codePoint && codePoint <= 929) ||
          (931 <= codePoint && codePoint <= 937) ||
          (945 <= codePoint && codePoint <= 961) ||
          (963 <= codePoint && codePoint <= 969) ||
          1025 == codePoint ||
          (1040 <= codePoint && codePoint <= 1103) ||
          1105 == codePoint ||
          8208 == codePoint ||
          (8211 <= codePoint && codePoint <= 8214) ||
          (8216 <= codePoint && codePoint <= 8217) ||
          (8220 <= codePoint && codePoint <= 8221) ||
          (8224 <= codePoint && codePoint <= 8226) ||
          (8228 <= codePoint && codePoint <= 8231) ||
          8240 == codePoint ||
          (8242 <= codePoint && codePoint <= 8243) ||
          8245 == codePoint ||
          8251 == codePoint ||
          8254 == codePoint ||
          8308 == codePoint ||
          8319 == codePoint ||
          (8321 <= codePoint && codePoint <= 8324) ||
          8364 == codePoint ||
          8451 == codePoint ||
          8453 == codePoint ||
          8457 == codePoint ||
          8467 == codePoint ||
          8470 == codePoint ||
          (8481 <= codePoint && codePoint <= 8482) ||
          8486 == codePoint ||
          8491 == codePoint ||
          (8531 <= codePoint && codePoint <= 8532) ||
          (8539 <= codePoint && codePoint <= 8542) ||
          (8544 <= codePoint && codePoint <= 8555) ||
          (8560 <= codePoint && codePoint <= 8569) ||
          8585 == codePoint ||
          (8592 <= codePoint && codePoint <= 8601) ||
          (8632 <= codePoint && codePoint <= 8633) ||
          8658 == codePoint ||
          8660 == codePoint ||
          8679 == codePoint ||
          8704 == codePoint ||
          (8706 <= codePoint && codePoint <= 8707) ||
          (8711 <= codePoint && codePoint <= 8712) ||
          8715 == codePoint ||
          8719 == codePoint ||
          8721 == codePoint ||
          8725 == codePoint ||
          8730 == codePoint ||
          (8733 <= codePoint && codePoint <= 8736) ||
          8739 == codePoint ||
          8741 == codePoint ||
          (8743 <= codePoint && codePoint <= 8748) ||
          8750 == codePoint ||
          (8756 <= codePoint && codePoint <= 8759) ||
          (8764 <= codePoint && codePoint <= 8765) ||
          8776 == codePoint ||
          8780 == codePoint ||
          8786 == codePoint ||
          (8800 <= codePoint && codePoint <= 8801) ||
          (8804 <= codePoint && codePoint <= 8807) ||
          (8810 <= codePoint && codePoint <= 8811) ||
          (8814 <= codePoint && codePoint <= 8815) ||
          (8834 <= codePoint && codePoint <= 8835) ||
          (8838 <= codePoint && codePoint <= 8839) ||
          8853 == codePoint ||
          8857 == codePoint ||
          8869 == codePoint ||
          8895 == codePoint ||
          8978 == codePoint ||
          (9312 <= codePoint && codePoint <= 9449) ||
          (9451 <= codePoint && codePoint <= 9547) ||
          (9552 <= codePoint && codePoint <= 9587) ||
          (9600 <= codePoint && codePoint <= 9615) ||
          (9618 <= codePoint && codePoint <= 9621) ||
          (9632 <= codePoint && codePoint <= 9633) ||
          (9635 <= codePoint && codePoint <= 9641) ||
          (9650 <= codePoint && codePoint <= 9651) ||
          (9654 <= codePoint && codePoint <= 9655) ||
          (9660 <= codePoint && codePoint <= 9661) ||
          (9664 <= codePoint && codePoint <= 9665) ||
          (9670 <= codePoint && codePoint <= 9672) ||
          9675 == codePoint ||
          (9678 <= codePoint && codePoint <= 9681) ||
          (9698 <= codePoint && codePoint <= 9701) ||
          9711 == codePoint ||
          (9733 <= codePoint && codePoint <= 9734) ||
          9737 == codePoint ||
          (9742 <= codePoint && codePoint <= 9743) ||
          (9748 <= codePoint && codePoint <= 9749) ||
          9756 == codePoint ||
          9758 == codePoint ||
          9792 == codePoint ||
          9794 == codePoint ||
          (9824 <= codePoint && codePoint <= 9825) ||
          (9827 <= codePoint && codePoint <= 9829) ||
          (9831 <= codePoint && codePoint <= 9834) ||
          (9836 <= codePoint && codePoint <= 9837) ||
          9839 == codePoint ||
          (9886 <= codePoint && codePoint <= 9887) ||
          (9918 <= codePoint && codePoint <= 9919) ||
          (9924 <= codePoint && codePoint <= 9933) ||
          (9935 <= codePoint && codePoint <= 9953) ||
          9955 == codePoint ||
          (9960 <= codePoint && codePoint <= 9983) ||
          10045 == codePoint ||
          10071 == codePoint ||
          (10102 <= codePoint && codePoint <= 10111) ||
          (11093 <= codePoint && codePoint <= 11097) ||
          (12872 <= codePoint && codePoint <= 12879) ||
          (57344 <= codePoint && codePoint <= 63743) ||
          (65024 <= codePoint && codePoint <= 65039) ||
          65533 == codePoint ||
          (127232 <= codePoint && codePoint <= 127242) ||
          (127248 <= codePoint && codePoint <= 127277) ||
          (127280 <= codePoint && codePoint <= 127337) ||
          (127344 <= codePoint && codePoint <= 127386) ||
          (917760 <= codePoint && codePoint <= 917999) ||
          (983040 <= codePoint && codePoint <= 1048573) ||
          (1048576 <= codePoint && codePoint <= 1114109)
        ) {
          return "A";
        }
        return "N";
      };
      eaw.characterLength = function (character) {
        var code = this.eastAsianWidth(character);
        if (code == "F" || code == "W" || code == "A") {
          return 2;
        } else {
          return 1;
        }
      };
      function stringToArray(string) {
        return (
          string.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\uD800-\uDFFF]/g) || []
        );
      }
      eaw.length = function (string) {
        var characters = stringToArray(string);
        var len = 0;
        for (var i = 0; i < characters.length; i++) {
          len = len + this.characterLength(characters[i]);
        }
        return len;
      };
      eaw.slice = function (text3, start, end) {
        textLen = eaw.length(text3);
        start = start ? start : 0;
        end = end ? end : 1;
        if (start < 0) {
          start = textLen + start;
        }
        if (end < 0) {
          end = textLen + end;
        }
        var result = "";
        var eawLen = 0;
        var chars = stringToArray(text3);
        for (var i = 0; i < chars.length; i++) {
          var char = chars[i];
          var charLen = eaw.length(char);
          if (eawLen >= start - (charLen == 2 ? 1 : 0)) {
            if (eawLen + charLen <= end) {
              result += char;
            } else {
              break;
            }
          }
          eawLen += charLen;
        }
        return result;
      };
    },
  });

  // node_modules/emoji-regex/index.js
  var require_emoji_regex = __commonJS({
    "node_modules/emoji-regex/index.js"(exports, module) {
      "use strict";
      module.exports = function () {
        return /\uD83C\uDFF4\uDB40\uDC67\uDB40\uDC62(?:\uDB40\uDC77\uDB40\uDC6C\uDB40\uDC73|\uDB40\uDC73\uDB40\uDC63\uDB40\uDC74|\uDB40\uDC65\uDB40\uDC6E\uDB40\uDC67)\uDB40\uDC7F|(?:\uD83E\uDDD1\uD83C\uDFFF\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFF\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFB-\uDFFE])|(?:\uD83E\uDDD1\uD83C\uDFFE\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFE\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFB-\uDFFD\uDFFF])|(?:\uD83E\uDDD1\uD83C\uDFFD\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFD\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])|(?:\uD83E\uDDD1\uD83C\uDFFC\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFC\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFB\uDFFD-\uDFFF])|(?:\uD83E\uDDD1\uD83C\uDFFB\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFB\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFC-\uDFFF])|\uD83D\uDC68(?:\uD83C\uDFFB(?:\u200D(?:\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFF])|\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFF]))|\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFC-\uDFFF])|[\u2695\u2696\u2708]\uFE0F|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD]))?|(?:\uD83C[\uDFFC-\uDFFF])\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFF])|\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFF]))|\u200D(?:\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83D\uDC68|(?:\uD83D[\uDC68\uDC69])\u200D(?:\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67]))|\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFF\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFE])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFE\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFD\uDFFF])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFD\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFC\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB\uDFFD-\uDFFF])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|(?:\uD83C\uDFFF\u200D[\u2695\u2696\u2708]|\uD83C\uDFFE\u200D[\u2695\u2696\u2708]|\uD83C\uDFFD\u200D[\u2695\u2696\u2708]|\uD83C\uDFFC\u200D[\u2695\u2696\u2708]|\u200D[\u2695\u2696\u2708])\uFE0F|\u200D(?:(?:\uD83D[\uDC68\uDC69])\u200D(?:\uD83D[\uDC66\uDC67])|\uD83D[\uDC66\uDC67])|\uD83C\uDFFF|\uD83C\uDFFE|\uD83C\uDFFD|\uD83C\uDFFC)?|(?:\uD83D\uDC69(?:\uD83C\uDFFB\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D(?:\uD83D[\uDC68\uDC69])|\uD83D[\uDC68\uDC69])|(?:\uD83C[\uDFFC-\uDFFF])\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D(?:\uD83D[\uDC68\uDC69])|\uD83D[\uDC68\uDC69]))|\uD83E\uDDD1(?:\uD83C[\uDFFB-\uDFFF])\u200D\uD83E\uDD1D\u200D\uD83E\uDDD1)(?:\uD83C[\uDFFB-\uDFFF])|\uD83D\uDC69\u200D\uD83D\uDC69\u200D(?:\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67]))|\uD83D\uDC69(?:\u200D(?:\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D(?:\uD83D[\uDC68\uDC69])|\uD83D[\uDC68\uDC69])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFF\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFE\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFD\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFC\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFB\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD]))|\uD83E\uDDD1(?:\u200D(?:\uD83E\uDD1D\u200D\uD83E\uDDD1|\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFF\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFE\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFD\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFC\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFB\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD]))|\uD83D\uDC69\u200D\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC69\u200D\uD83D\uDC69\u200D(?:\uD83D[\uDC66\uDC67])|\uD83D\uDC69\u200D\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67])|(?:\uD83D\uDC41\uFE0F\u200D\uD83D\uDDE8|\uD83E\uDDD1(?:\uD83C\uDFFF\u200D[\u2695\u2696\u2708]|\uD83C\uDFFE\u200D[\u2695\u2696\u2708]|\uD83C\uDFFD\u200D[\u2695\u2696\u2708]|\uD83C\uDFFC\u200D[\u2695\u2696\u2708]|\uD83C\uDFFB\u200D[\u2695\u2696\u2708]|\u200D[\u2695\u2696\u2708])|\uD83D\uDC69(?:\uD83C\uDFFF\u200D[\u2695\u2696\u2708]|\uD83C\uDFFE\u200D[\u2695\u2696\u2708]|\uD83C\uDFFD\u200D[\u2695\u2696\u2708]|\uD83C\uDFFC\u200D[\u2695\u2696\u2708]|\uD83C\uDFFB\u200D[\u2695\u2696\u2708]|\u200D[\u2695\u2696\u2708])|\uD83D\uDE36\u200D\uD83C\uDF2B|\uD83C\uDFF3\uFE0F\u200D\u26A7|\uD83D\uDC3B\u200D\u2744|(?:(?:\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC70\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD35\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD4\uDDD6-\uDDDD])(?:\uD83C[\uDFFB-\uDFFF])|\uD83D\uDC6F|\uD83E[\uDD3C\uDDDE\uDDDF])\u200D[\u2640\u2642]|(?:\u26F9|\uD83C[\uDFCB\uDFCC]|\uD83D\uDD75)(?:\uFE0F|\uD83C[\uDFFB-\uDFFF])\u200D[\u2640\u2642]|\uD83C\uDFF4\u200D\u2620|(?:\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC70\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD35\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD4\uDDD6-\uDDDD])\u200D[\u2640\u2642]|[\xA9\xAE\u203C\u2049\u2122\u2139\u2194-\u2199\u21A9\u21AA\u2328\u23CF\u23ED-\u23EF\u23F1\u23F2\u23F8-\u23FA\u24C2\u25AA\u25AB\u25B6\u25C0\u25FB\u25FC\u2600-\u2604\u260E\u2611\u2618\u2620\u2622\u2623\u2626\u262A\u262E\u262F\u2638-\u263A\u2640\u2642\u265F\u2660\u2663\u2665\u2666\u2668\u267B\u267E\u2692\u2694-\u2697\u2699\u269B\u269C\u26A0\u26A7\u26B0\u26B1\u26C8\u26CF\u26D1\u26D3\u26E9\u26F0\u26F1\u26F4\u26F7\u26F8\u2702\u2708\u2709\u270F\u2712\u2714\u2716\u271D\u2721\u2733\u2734\u2744\u2747\u2763\u27A1\u2934\u2935\u2B05-\u2B07\u3030\u303D\u3297\u3299]|\uD83C[\uDD70\uDD71\uDD7E\uDD7F\uDE02\uDE37\uDF21\uDF24-\uDF2C\uDF36\uDF7D\uDF96\uDF97\uDF99-\uDF9B\uDF9E\uDF9F\uDFCD\uDFCE\uDFD4-\uDFDF\uDFF5\uDFF7]|\uD83D[\uDC3F\uDCFD\uDD49\uDD4A\uDD6F\uDD70\uDD73\uDD76-\uDD79\uDD87\uDD8A-\uDD8D\uDDA5\uDDA8\uDDB1\uDDB2\uDDBC\uDDC2-\uDDC4\uDDD1-\uDDD3\uDDDC-\uDDDE\uDDE1\uDDE3\uDDE8\uDDEF\uDDF3\uDDFA\uDECB\uDECD-\uDECF\uDEE0-\uDEE5\uDEE9\uDEF0\uDEF3])\uFE0F|\uD83C\uDFF3\uFE0F\u200D\uD83C\uDF08|\uD83D\uDC69\u200D\uD83D\uDC67|\uD83D\uDC69\u200D\uD83D\uDC66|\uD83D\uDE35\u200D\uD83D\uDCAB|\uD83D\uDE2E\u200D\uD83D\uDCA8|\uD83D\uDC15\u200D\uD83E\uDDBA|\uD83E\uDDD1(?:\uD83C\uDFFF|\uD83C\uDFFE|\uD83C\uDFFD|\uD83C\uDFFC|\uD83C\uDFFB)?|\uD83D\uDC69(?:\uD83C\uDFFF|\uD83C\uDFFE|\uD83C\uDFFD|\uD83C\uDFFC|\uD83C\uDFFB)?|\uD83C\uDDFD\uD83C\uDDF0|\uD83C\uDDF6\uD83C\uDDE6|\uD83C\uDDF4\uD83C\uDDF2|\uD83D\uDC08\u200D\u2B1B|\u2764\uFE0F\u200D(?:\uD83D\uDD25|\uD83E\uDE79)|\uD83D\uDC41\uFE0F|\uD83C\uDFF3\uFE0F|\uD83C\uDDFF(?:\uD83C[\uDDE6\uDDF2\uDDFC])|\uD83C\uDDFE(?:\uD83C[\uDDEA\uDDF9])|\uD83C\uDDFC(?:\uD83C[\uDDEB\uDDF8])|\uD83C\uDDFB(?:\uD83C[\uDDE6\uDDE8\uDDEA\uDDEC\uDDEE\uDDF3\uDDFA])|\uD83C\uDDFA(?:\uD83C[\uDDE6\uDDEC\uDDF2\uDDF3\uDDF8\uDDFE\uDDFF])|\uD83C\uDDF9(?:\uD83C[\uDDE6\uDDE8\uDDE9\uDDEB-\uDDED\uDDEF-\uDDF4\uDDF7\uDDF9\uDDFB\uDDFC\uDDFF])|\uD83C\uDDF8(?:\uD83C[\uDDE6-\uDDEA\uDDEC-\uDDF4\uDDF7-\uDDF9\uDDFB\uDDFD-\uDDFF])|\uD83C\uDDF7(?:\uD83C[\uDDEA\uDDF4\uDDF8\uDDFA\uDDFC])|\uD83C\uDDF5(?:\uD83C[\uDDE6\uDDEA-\uDDED\uDDF0-\uDDF3\uDDF7-\uDDF9\uDDFC\uDDFE])|\uD83C\uDDF3(?:\uD83C[\uDDE6\uDDE8\uDDEA-\uDDEC\uDDEE\uDDF1\uDDF4\uDDF5\uDDF7\uDDFA\uDDFF])|\uD83C\uDDF2(?:\uD83C[\uDDE6\uDDE8-\uDDED\uDDF0-\uDDFF])|\uD83C\uDDF1(?:\uD83C[\uDDE6-\uDDE8\uDDEE\uDDF0\uDDF7-\uDDFB\uDDFE])|\uD83C\uDDF0(?:\uD83C[\uDDEA\uDDEC-\uDDEE\uDDF2\uDDF3\uDDF5\uDDF7\uDDFC\uDDFE\uDDFF])|\uD83C\uDDEF(?:\uD83C[\uDDEA\uDDF2\uDDF4\uDDF5])|\uD83C\uDDEE(?:\uD83C[\uDDE8-\uDDEA\uDDF1-\uDDF4\uDDF6-\uDDF9])|\uD83C\uDDED(?:\uD83C[\uDDF0\uDDF2\uDDF3\uDDF7\uDDF9\uDDFA])|\uD83C\uDDEC(?:\uD83C[\uDDE6\uDDE7\uDDE9-\uDDEE\uDDF1-\uDDF3\uDDF5-\uDDFA\uDDFC\uDDFE])|\uD83C\uDDEB(?:\uD83C[\uDDEE-\uDDF0\uDDF2\uDDF4\uDDF7])|\uD83C\uDDEA(?:\uD83C[\uDDE6\uDDE8\uDDEA\uDDEC\uDDED\uDDF7-\uDDFA])|\uD83C\uDDE9(?:\uD83C[\uDDEA\uDDEC\uDDEF\uDDF0\uDDF2\uDDF4\uDDFF])|\uD83C\uDDE8(?:\uD83C[\uDDE6\uDDE8\uDDE9\uDDEB-\uDDEE\uDDF0-\uDDF5\uDDF7\uDDFA-\uDDFF])|\uD83C\uDDE7(?:\uD83C[\uDDE6\uDDE7\uDDE9-\uDDEF\uDDF1-\uDDF4\uDDF6-\uDDF9\uDDFB\uDDFC\uDDFE\uDDFF])|\uD83C\uDDE6(?:\uD83C[\uDDE8-\uDDEC\uDDEE\uDDF1\uDDF2\uDDF4\uDDF6-\uDDFA\uDDFC\uDDFD\uDDFF])|[#\*0-9]\uFE0F\u20E3|\u2764\uFE0F|(?:\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC70\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD35\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD4\uDDD6-\uDDDD])(?:\uD83C[\uDFFB-\uDFFF])|(?:\u26F9|\uD83C[\uDFCB\uDFCC]|\uD83D\uDD75)(?:\uFE0F|\uD83C[\uDFFB-\uDFFF])|\uD83C\uDFF4|(?:[\u270A\u270B]|\uD83C[\uDF85\uDFC2\uDFC7]|\uD83D[\uDC42\uDC43\uDC46-\uDC50\uDC66\uDC67\uDC6B-\uDC6D\uDC72\uDC74-\uDC76\uDC78\uDC7C\uDC83\uDC85\uDC8F\uDC91\uDCAA\uDD7A\uDD95\uDD96\uDE4C\uDE4F\uDEC0\uDECC]|\uD83E[\uDD0C\uDD0F\uDD18-\uDD1C\uDD1E\uDD1F\uDD30-\uDD34\uDD36\uDD77\uDDB5\uDDB6\uDDBB\uDDD2\uDDD3\uDDD5])(?:\uD83C[\uDFFB-\uDFFF])|(?:[\u261D\u270C\u270D]|\uD83D[\uDD74\uDD90])(?:\uFE0F|\uD83C[\uDFFB-\uDFFF])|[\u270A\u270B]|\uD83C[\uDF85\uDFC2\uDFC7]|\uD83D[\uDC08\uDC15\uDC3B\uDC42\uDC43\uDC46-\uDC50\uDC66\uDC67\uDC6B-\uDC6D\uDC72\uDC74-\uDC76\uDC78\uDC7C\uDC83\uDC85\uDC8F\uDC91\uDCAA\uDD7A\uDD95\uDD96\uDE2E\uDE35\uDE36\uDE4C\uDE4F\uDEC0\uDECC]|\uD83E[\uDD0C\uDD0F\uDD18-\uDD1C\uDD1E\uDD1F\uDD30-\uDD34\uDD36\uDD77\uDDB5\uDDB6\uDDBB\uDDD2\uDDD3\uDDD5]|\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC70\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD35\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD4\uDDD6-\uDDDD]|\uD83D\uDC6F|\uD83E[\uDD3C\uDDDE\uDDDF]|[\u231A\u231B\u23E9-\u23EC\u23F0\u23F3\u25FD\u25FE\u2614\u2615\u2648-\u2653\u267F\u2693\u26A1\u26AA\u26AB\u26BD\u26BE\u26C4\u26C5\u26CE\u26D4\u26EA\u26F2\u26F3\u26F5\u26FA\u26FD\u2705\u2728\u274C\u274E\u2753-\u2755\u2757\u2795-\u2797\u27B0\u27BF\u2B1B\u2B1C\u2B50\u2B55]|\uD83C[\uDC04\uDCCF\uDD8E\uDD91-\uDD9A\uDE01\uDE1A\uDE2F\uDE32-\uDE36\uDE38-\uDE3A\uDE50\uDE51\uDF00-\uDF20\uDF2D-\uDF35\uDF37-\uDF7C\uDF7E-\uDF84\uDF86-\uDF93\uDFA0-\uDFC1\uDFC5\uDFC6\uDFC8\uDFC9\uDFCF-\uDFD3\uDFE0-\uDFF0\uDFF8-\uDFFF]|\uD83D[\uDC00-\uDC07\uDC09-\uDC14\uDC16-\uDC3A\uDC3C-\uDC3E\uDC40\uDC44\uDC45\uDC51-\uDC65\uDC6A\uDC79-\uDC7B\uDC7D-\uDC80\uDC84\uDC88-\uDC8E\uDC90\uDC92-\uDCA9\uDCAB-\uDCFC\uDCFF-\uDD3D\uDD4B-\uDD4E\uDD50-\uDD67\uDDA4\uDDFB-\uDE2D\uDE2F-\uDE34\uDE37-\uDE44\uDE48-\uDE4A\uDE80-\uDEA2\uDEA4-\uDEB3\uDEB7-\uDEBF\uDEC1-\uDEC5\uDED0-\uDED2\uDED5-\uDED7\uDEEB\uDEEC\uDEF4-\uDEFC\uDFE0-\uDFEB]|\uD83E[\uDD0D\uDD0E\uDD10-\uDD17\uDD1D\uDD20-\uDD25\uDD27-\uDD2F\uDD3A\uDD3F-\uDD45\uDD47-\uDD76\uDD78\uDD7A-\uDDB4\uDDB7\uDDBA\uDDBC-\uDDCB\uDDD0\uDDE0-\uDDFF\uDE70-\uDE74\uDE78-\uDE7A\uDE80-\uDE86\uDE90-\uDEA8\uDEB0-\uDEB6\uDEC0-\uDEC2\uDED0-\uDED6]|(?:[\u231A\u231B\u23E9-\u23EC\u23F0\u23F3\u25FD\u25FE\u2614\u2615\u2648-\u2653\u267F\u2693\u26A1\u26AA\u26AB\u26BD\u26BE\u26C4\u26C5\u26CE\u26D4\u26EA\u26F2\u26F3\u26F5\u26FA\u26FD\u2705\u270A\u270B\u2728\u274C\u274E\u2753-\u2755\u2757\u2795-\u2797\u27B0\u27BF\u2B1B\u2B1C\u2B50\u2B55]|\uD83C[\uDC04\uDCCF\uDD8E\uDD91-\uDD9A\uDDE6-\uDDFF\uDE01\uDE1A\uDE2F\uDE32-\uDE36\uDE38-\uDE3A\uDE50\uDE51\uDF00-\uDF20\uDF2D-\uDF35\uDF37-\uDF7C\uDF7E-\uDF93\uDFA0-\uDFCA\uDFCF-\uDFD3\uDFE0-\uDFF0\uDFF4\uDFF8-\uDFFF]|\uD83D[\uDC00-\uDC3E\uDC40\uDC42-\uDCFC\uDCFF-\uDD3D\uDD4B-\uDD4E\uDD50-\uDD67\uDD7A\uDD95\uDD96\uDDA4\uDDFB-\uDE4F\uDE80-\uDEC5\uDECC\uDED0-\uDED2\uDED5-\uDED7\uDEEB\uDEEC\uDEF4-\uDEFC\uDFE0-\uDFEB]|\uD83E[\uDD0C-\uDD3A\uDD3C-\uDD45\uDD47-\uDD78\uDD7A-\uDDCB\uDDCD-\uDDFF\uDE70-\uDE74\uDE78-\uDE7A\uDE80-\uDE86\uDE90-\uDEA8\uDEB0-\uDEB6\uDEC0-\uDEC2\uDED0-\uDED6])|(?:[#\*0-9\xA9\xAE\u203C\u2049\u2122\u2139\u2194-\u2199\u21A9\u21AA\u231A\u231B\u2328\u23CF\u23E9-\u23F3\u23F8-\u23FA\u24C2\u25AA\u25AB\u25B6\u25C0\u25FB-\u25FE\u2600-\u2604\u260E\u2611\u2614\u2615\u2618\u261D\u2620\u2622\u2623\u2626\u262A\u262E\u262F\u2638-\u263A\u2640\u2642\u2648-\u2653\u265F\u2660\u2663\u2665\u2666\u2668\u267B\u267E\u267F\u2692-\u2697\u2699\u269B\u269C\u26A0\u26A1\u26A7\u26AA\u26AB\u26B0\u26B1\u26BD\u26BE\u26C4\u26C5\u26C8\u26CE\u26CF\u26D1\u26D3\u26D4\u26E9\u26EA\u26F0-\u26F5\u26F7-\u26FA\u26FD\u2702\u2705\u2708-\u270D\u270F\u2712\u2714\u2716\u271D\u2721\u2728\u2733\u2734\u2744\u2747\u274C\u274E\u2753-\u2755\u2757\u2763\u2764\u2795-\u2797\u27A1\u27B0\u27BF\u2934\u2935\u2B05-\u2B07\u2B1B\u2B1C\u2B50\u2B55\u3030\u303D\u3297\u3299]|\uD83C[\uDC04\uDCCF\uDD70\uDD71\uDD7E\uDD7F\uDD8E\uDD91-\uDD9A\uDDE6-\uDDFF\uDE01\uDE02\uDE1A\uDE2F\uDE32-\uDE3A\uDE50\uDE51\uDF00-\uDF21\uDF24-\uDF93\uDF96\uDF97\uDF99-\uDF9B\uDF9E-\uDFF0\uDFF3-\uDFF5\uDFF7-\uDFFF]|\uD83D[\uDC00-\uDCFD\uDCFF-\uDD3D\uDD49-\uDD4E\uDD50-\uDD67\uDD6F\uDD70\uDD73-\uDD7A\uDD87\uDD8A-\uDD8D\uDD90\uDD95\uDD96\uDDA4\uDDA5\uDDA8\uDDB1\uDDB2\uDDBC\uDDC2-\uDDC4\uDDD1-\uDDD3\uDDDC-\uDDDE\uDDE1\uDDE3\uDDE8\uDDEF\uDDF3\uDDFA-\uDE4F\uDE80-\uDEC5\uDECB-\uDED2\uDED5-\uDED7\uDEE0-\uDEE5\uDEE9\uDEEB\uDEEC\uDEF0\uDEF3-\uDEFC\uDFE0-\uDFEB]|\uD83E[\uDD0C-\uDD3A\uDD3C-\uDD45\uDD47-\uDD78\uDD7A-\uDDCB\uDDCD-\uDDFF\uDE70-\uDE74\uDE78-\uDE7A\uDE80-\uDE86\uDE90-\uDEA8\uDEB0-\uDEB6\uDEC0-\uDEC2\uDED0-\uDED6])\uFE0F|(?:[\u261D\u26F9\u270A-\u270D]|\uD83C[\uDF85\uDFC2-\uDFC4\uDFC7\uDFCA-\uDFCC]|\uD83D[\uDC42\uDC43\uDC46-\uDC50\uDC66-\uDC78\uDC7C\uDC81-\uDC83\uDC85-\uDC87\uDC8F\uDC91\uDCAA\uDD74\uDD75\uDD7A\uDD90\uDD95\uDD96\uDE45-\uDE47\uDE4B-\uDE4F\uDEA3\uDEB4-\uDEB6\uDEC0\uDECC]|\uD83E[\uDD0C\uDD0F\uDD18-\uDD1F\uDD26\uDD30-\uDD39\uDD3C-\uDD3E\uDD77\uDDB5\uDDB6\uDDB8\uDDB9\uDDBB\uDDCD-\uDDCF\uDDD1-\uDDDD])/g;
      };
    },
  });

  // docs/mockups/pde-characteristics/engine.ts
  var engine_exports = {};
  __export(engine_exports, {
    entropy: () => entropy,
    failed: () => failed,
    foldProfile: () => foldProfile,
    init: () => init,
    read: () => read,
    shockCurves: () => shockCurves,
    solve: () => solve,
  });

  // text-mode-core/TextAST/index.ts
  var TextAST_exports = {};
  __export(TextAST_exports, {
    NodePath: () => NodePath,
    isExpression: () => isExpression,
    isStatement: () => isStatement,
  });
  function isExpression(n) {
    if (isStatement(n)) return false;
    switch (n.type) {
      case "Program":
      case "RegressionParameters":
      case "RegressionEntry":
      case "StyleMapping":
      case "MappingEntry":
      case "AssignmentExpression":
      case "PiecewiseBranch":
        n;
        return false;
      default:
        n;
        return true;
    }
  }
  function isStatement(n) {
    switch (n.type) {
      case "ExprStatement":
      case "Table":
      case "Image":
      case "Text":
      case "Folder":
      case "Settings":
      case "Ticker":
        n;
        return true;
      default:
        n;
        return false;
    }
  }
  var NodePath = class _NodePath {
    constructor(node, parentPath, name) {
      this.node = node;
      this.parentPath = parentPath;
      this.name = name;
    }
    get parent() {
      return this.parentPath ? this.parentPath.node : null;
    }
    withChild(node, name) {
      return new _NodePath(node, this, name);
    }
  };

  // text-mode-core/TextAST/Synthetic.ts
  var NodePath2 = class extends TextAST_exports.NodePath {};

  // text-mode-core/aug/AugLatex.ts
  function isPiecewiseBoolean(arg) {
    return arg.type === "Comparator" || arg.type === "ComparatorChain";
  }
  function isRestrictionBoolean(arg) {
    return isPiecewiseBoolean(arg) || arg.type === "Or";
  }
  function constant(value) {
    return { type: "Constant", value };
  }

  // text-mode-core/aug/augNeedsParens.ts
  var _precedence = [
    "top",
    "seq",
    "update",
    "with",
    "compare",
    "add",
    "multiply",
    "prefix",
    "power",
    "factorial",
    "index",
    "call",
    "atom",
  ];
  var _precIndices = _precedence.map((op, index) => [op, index * 10]);
  var POWERS = Object.fromEntries(_precIndices);

  // text-mode-core/up/augToAST.ts
  function ignoredID(id4) {
    return id4.startsWith("__") || /^\d+$/.test(id4);
  }

  // text-mode-core/down/staticEval.ts
  var builtinMap = {
    false: false,
    true: true,
    pi: Math.PI,
    tau: 2 * Math.PI,
    e: Math.E,
    infty: Infinity,
  };

  // text-mode-core/down/style/defaults.ts
  var ticker = {
    minStep: constant(0),
    playing: false,
  };
  var itemBase = {
    secret: false,
  };
  var nonFolderBase = {
    ...itemBase,
    pinned: false,
  };
  var columnExpressionCommon = {
    // empty color will be filled in later in the process
    color: "",
    hidden: false,
    points: {
      opacity: constant(0.9),
      size: constant(9),
      style: "POINT",
      drag: "NONE",
    },
    lines: {
      opacity: constant(0.9),
      width: constant(2.5),
      style: "SOLID",
    },
  };
  var clickable = {
    onClick: null,
    clickDescription: "",
  };
  var defaultBounds = {
    min: void 0,
    max: void 0,
  };
  var expression = {
    ...nonFolderBase,
    ...columnExpressionCommon,
    ...clickable,
    label: {
      text: "",
      size: constant(1),
      orientation: "default",
      angle: constant(0),
      outline: true,
      showOnHover: false,
      editableMode: "NONE",
    },
    errorHidden: false,
    glesmos: false,
    fill: void 0,
    logMode: false,
    fractionDisplay: false,
    slider: {
      playing: false,
      reversed: false,
      loopMode: "LOOP_FORWARD_REVERSE",
      period: 4e3,
      min: void 0,
      max: void 0,
      step: void 0,
    },
    cdf: defaultBounds,
    domain: {
      theta: defaultBounds,
      t: defaultBounds,
      u: defaultBounds,
      v: defaultBounds,
      r: defaultBounds,
      phi: defaultBounds,
    },
    // TODO vizProps
    // vizProps
  };
  var regression = {
    ...nonFolderBase,
    errorHidden: false,
    logMode: false,
  };
  var column = {
    ...columnExpressionCommon,
  };
  var image = {
    ...nonFolderBase,
    ...clickable,
    width: constant(10),
    height: constant(10),
    center: {
      type: "Seq",
      args: [constant(0), constant(0)],
      parenWrapped: true,
    },
    angle: constant(0),
    opacity: constant(1),
    foreground: false,
    draggable: false,
    url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAA1JREFUGFdjYGBg+A8AAQQBAHAgZQsAAAAASUVORK5CYII=",
    hoveredImage: "",
    depressedImage: "",
  };
  var folder = {
    ...itemBase,
    hidden: false,
    collapsed: false,
  };

  // text-mode-core/down/style/schema.ts
  var settings = {
    product: enumL(["graphing", "geometry-calculator", "graphing-3d"]),
    viewport: schemaL(
      {
        xmin: "number",
        ymin: "number",
        zmin: "number",
        xmax: "number",
        ymax: "number",
        zmax: "number",
      },
      { fillDefaults: true }
    ),
    squareAxes: "boolean",
    // empty randomSeed will be filled in later in the process
    randomSeed: "string",
    xAxisLabel: "string",
    yAxisLabel: "string",
    xAxisArrowMode: enumL(["NONE", "POSITIVE", "BOTH"]),
    yAxisArrowMode: enumL(["NONE", "POSITIVE", "BOTH"]),
    xAxisMinorSubdivisions: "number",
    yAxisMinorSubdivisions: "number",
    xAxisStep: "number",
    yAxisStep: "number",
    degreeMode: "boolean",
    complex: "boolean",
    showGrid: "boolean",
    showXAxis: "boolean",
    showYAxis: "boolean",
    xAxisNumbers: "boolean",
    yAxisNumbers: "boolean",
    polarNumbers: "boolean",
    restrictGridToFirstQuadrant: "boolean",
    polarMode: "boolean",
    lockViewport: "boolean",
    axis3D: {
      type: "number[]",
      length: 3,
    },
    speed3D: "number",
    worldRotation3D: { type: "number[]", length: 9 },
    lockRotation: "boolean",
    disableLighting: "boolean",
  };
  var base = {
    // empty ID will be filled in later in the process
    id: "string",
  };
  var itemBase2 = {
    ...base,
    secret: "boolean",
  };
  var nonFolderBase2 = {
    ...itemBase2,
    pinned: "boolean",
  };
  var columnExpressionCommon2 = {
    id: "string",
    // empty color will be filled in later in the process
    color: "color",
    hidden: "boolean",
    points: schemaL(
      {
        opacity: "expr",
        size: "expr",
        style: enumL(["POINT", "OPEN", "CROSS"]),
        drag: enumL(["NONE", "X", "Y", "XY", "AUTO"]),
      },
      { orBool: true }
    ),
    lines: schemaL(
      {
        opacity: "expr",
        width: "expr",
        style: enumL(["SOLID", "DASHED", "DOTTED"]),
      },
      { orBool: true }
    ),
  };
  var clickable2 = {
    onClick: "expr",
    clickDescription: "string",
  };
  var boundsSchema = schemaL({
    min: "expr",
    max: "expr",
  });
  var expression2 = {
    ...nonFolderBase2,
    ...columnExpressionCommon2,
    ...clickable2,
    label: schemaL({
      text: "string",
      size: "expr",
      orientation: {
        type: "enum",
        enum: [
          "default",
          "center",
          "center_auto",
          "auto_center",
          "above",
          "above_left",
          "above_right",
          "above_auto",
          "below",
          "below_left",
          "below_right",
          "below_auto",
          "left",
          "auto_left",
          "right",
          "auto_right",
        ],
      },
      angle: "expr",
      outline: "boolean",
      showOnHover: "boolean",
      editableMode: enumL(["MATH", "TEXT", "NONE"]),
    }),
    errorHidden: "boolean",
    glesmos: "boolean",
    fill: "expr",
    fractionDisplay: "boolean",
    slider: schemaL({
      playing: "boolean",
      reversed: "boolean",
      loopMode: enumL([
        "LOOP_FORWARD_REVERSE",
        "LOOP_FORWARD",
        "PLAY_ONCE",
        "PLAY_INDEFINITELY",
      ]),
      period: "number",
      min: "expr",
      max: "expr",
      step: "expr",
    }),
    domain: schemaL({
      theta: boundsSchema,
      t: boundsSchema,
      u: boundsSchema,
      v: boundsSchema,
      rho: boundsSchema,
      phi: boundsSchema,
    }),
    cdf: boundsSchema,
    // TODO vizProps
    // vizProps
  };
  var regression2 = {
    ...nonFolderBase2,
    errorHidden: "boolean",
    logMode: "boolean",
  };
  var column2 = {
    ...base,
    ...columnExpressionCommon2,
  };
  var image2 = {
    ...nonFolderBase2,
    ...clickable2,
    width: "expr",
    height: "expr",
    center: "expr",
    angle: "expr",
    opacity: "expr",
    foreground: "boolean",
    draggable: "boolean",
    url: "string",
    hoveredImage: "string",
    depressedImage: "string",
  };
  var folder2 = {
    ...itemBase2,
    hidden: "boolean",
    collapsed: "boolean",
  };
  function enumL(L2) {
    return { type: "enum", enum: L2 };
  }
  function schemaL(s, t = {}) {
    return {
      type: "schema",
      schema: s,
      fillDefaults: t.fillDefaults ?? false,
      orBool: t.orBool ?? false,
    };
  }

  // text-mode-core/down/textToAST.ts
  var moo = __toESM(require_moo());
  var punct = [
    "<",
    "<=",
    "=",
    ">=",
    ">",
    "~",
    "->",
    ",",
    ":",
    "...",
    ".",
    "'",
    "|",
    "+",
    "-",
    "*",
    "/",
    "^",
    "!",
    "d/d",
    // '% of' TODO
    "@{",
    "#{",
    "(",
    ")",
    "[",
    "]",
    "{",
    "}",
  ];
  var rules = {
    comment: /\/\/[^\n]*/,
    number: /(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/,
    punct: [...punct],
    id: {
      match: /\$\d+|[a-zA-Z][a-zA-Z0-9_]*/,
      type: moo.keywords({
        // prettier-ignore
        keyword: [
          "table",
          "image",
          "settings",
          "folder",
          "ticker",
          "for",
          "integral",
          "sum",
          "product",
          "of",
          "with",
          "cross"
        ],
      }),
    },
    string: /"(?:[^"\\]|\\.)*?"/,
    prime: /'+/,
    semi: { match: /;|[ \t\n]*\n[ \t\n]*\n[ \t\n]*/, lineBreaks: true },
    space: { match: /[ \t\n]+/, lineBreaks: true },
    invalid: { match: /[^]/, lineBreaks: true },
  };
  var _power = [
    "top",
    "meta",
    "seq",
    "rel",
    "sim",
    "updateRule",
    "for",
    "substitution",
    "derivative",
    "add",
    "mul",
    "prefix",
    "pow",
    "postfix",
    "call",
    "access",
    "member",
  ];
  var Power = Object.fromEntries(_power.map((k, i) => [k, i * 10]));
  function minus1(bp) {
    return bp - 1;
  }
  var ParseError = class extends Error {};
  function parseMain(
    ps,
    lastBindingPower,
    { isStatementTop } = { isStatementTop: false }
  ) {
    const firstToken = ps.consume();
    const initial = getInitialParselet(firstToken);
    if (!initial)
      throw ps.pushFatalError(
        `Unexpected text: '${firstToken.value}'.`,
        pos(firstToken)
      );
    let leftNode = initial(ps, firstToken);
    while (true) {
      const nextToken = ps.peek();
      const cp = consequentParselets[nextToken.value];
      if (!cp) break;
      if (cp.bindingPower <= lastBindingPower) break;
      ps.consume();
      leftNode = cp.parse(ps, leftNode, nextToken, {
        topLevelEq: isStatementTop && nextToken.value === "=",
      });
    }
    return leftNode;
  }
  function parseExpr(ps, lastBindingPower, posMsg, example) {
    const result = parseMain(ps, lastBindingPower);
    if (!isExpression(result))
      throw ps.pushFatalError(
        `Expected ${posMsg} to be an expression. Did you mean to write something like '${example}'?`,
        pos(result)
      );
    return result;
  }
  function getInitialParselet(token) {
    const tagGroup = initialParselets[token.type];
    if (typeof tagGroup === "function") return tagGroup;
    else return tagGroup?.[token.value];
  }
  var initialParselets = {
    punct: {
      "(": (ps, token) => {
        if (ps.peek().value === "d/d") {
          ps.consume();
          const variable = id(ps, ps.consumeType("id"));
          ps.consume(")");
          const expr = parseExpr(
            ps,
            Power.derivative,
            "argument of derivative",
            "(d/d x) x^2"
          );
          return {
            type: "DerivativeExpression",
            expr,
            variable,
            pos: pos(token, expr),
          };
        }
        const inner = parseMain(ps, Power.top);
        const closeParen = ps.consume(")");
        if (inner.type === "SequenceExpression") {
          return {
            ...inner,
            parenWrapped: true,
            pos: pos(token, closeParen),
          };
        }
        return {
          ...inner,
          pos: pos(token, closeParen),
        };
      },
      "|": (ps, token) => {
        const inner = parseExpr(ps, Power.top, "Argument of norm", "|x|");
        const closeAbs = ps.consume("|");
        return {
          type: "Norm",
          expr: inner,
          pos: pos(token, closeAbs),
        };
      },
      "-": (ps, token) => {
        const bp = Power.prefix;
        const expr = parseExpr(ps, bp, "Argument of negative", "-x");
        return {
          type: "PrefixExpression",
          op: "-",
          expr,
          pos: pos(token, expr),
        };
      },
      "+": (ps, token) => {
        const bp = Power.prefix;
        const expr = parseExpr(ps, bp, "Argument of positive", "+x");
        return {
          type: "PrefixExpression",
          op: "+",
          expr,
          pos: pos(token, expr),
        };
      },
      "[": parseList,
      "{": (ps, token) => {
        const branches = [];
        const next = ps.peek();
        if (next.value === "}") {
          const next2 = ps.consume();
          return finalizePiecewise(branches, pos(token, next2));
        }
        while (true) {
          const curr = parseExpr(
            ps,
            Power.seq,
            "condition of piecewise",
            "{x>3}"
          );
          const next2 = ps.consume();
          if (next2.value === "}") {
            const first = branches.length === 0;
            if (first) assertComparison(ps, curr);
            branches.push(
              first || isComparison(curr)
                ? {
                    type: "PiecewiseBranch",
                    condition: curr,
                    consequent: null,
                    pos: pos(curr),
                  }
                : {
                    type: "PiecewiseBranch",
                    condition: null,
                    consequent: curr,
                    pos: pos(curr),
                  }
            );
            return finalizePiecewise(branches, pos(token, next2));
          } else if (next2.value === ":") {
            const consequent = parseExpr(
              ps,
              Power.seq,
              "branch of piecewise",
              "{x>3:5}"
            );
            assertComparison(ps, curr);
            branches.push({
              type: "PiecewiseBranch",
              condition: curr,
              consequent,
              pos: pos(curr, consequent),
            });
            const next3 = ps.consume();
            if (next3.value === "}")
              return finalizePiecewise(branches, pos(token, next3));
            else if (next3.value !== ",")
              throw ps.pushFatalError(
                "Unexpected character in Piecewise",
                pos(next3)
              );
          } else if (next2.value === ",") {
            assertComparison(ps, curr);
            branches.push({
              type: "PiecewiseBranch",
              condition: curr,
              consequent: null,
              pos: pos(curr),
            });
          } else {
            throw ps.pushFatalError(
              "Unexpected character in Piecewise",
              pos(next2)
            );
          }
        }
      },
      "@{": parseStyleMapping,
    },
    number: (_, token) => ({
      type: "Number",
      value: parseFloat(token.value),
      pos: pos(token),
    }),
    id: (ps, token) => id(ps, token),
    string: stringParselet,
    keyword: {
      sum: repeatedOperatorParselet("sum"),
      product: repeatedOperatorParselet("product"),
      integral: repeatedOperatorParselet("integral"),
      table: (ps, token) => {
        const index = ps.nextIndex();
        const defaultID = ps.nextID();
        const open = ps.consume("{");
        const columns = parseStatements(ps).flatMap((stmt) => {
          if (stmt.type !== "ExprStatement") {
            ps.pushError(
              "Expected a valid table column. Try: x1 = [1, 2, 3]",
              stmt.pos
            );
            return [];
          } else return [stmt];
        });
        const end = ps.consume("}");
        return ps.finishStatement(
          {
            type: "Table",
            columns,
            pos: pos(token, end),
            afterOpen: pos(open).to,
          },
          { index, defaultID }
        );
      },
      folder: (ps, token) => {
        const index = ps.nextIndex();
        const defaultID = ps.nextID();
        const title = stringParselet(ps, ps.consumeType("string"));
        const open = ps.consume("{");
        const children = parseStatements(ps);
        const end = ps.consume("}");
        return ps.finishStatement(
          {
            type: "Folder",
            children,
            title: title.value,
            pos: pos(token, end),
            afterOpen: pos(open).to,
          },
          { index, defaultID }
        );
      },
      image: (ps, token) => {
        const name = stringParselet(ps, ps.consumeType("string"));
        return ps.finishStatement({
          type: "Image",
          name: name.value,
          pos: pos(token, name),
        });
      },
      settings: (ps, token) =>
        ps.finishStatement({
          type: "Settings",
          pos: pos(token),
        }),
      ticker: (ps, token) => {
        const handler = parseExpr(ps, Power.meta, "ticker handler", "a -> a+1");
        return ps.finishStatement({
          type: "Ticker",
          handler,
          pos: pos(token, handler),
        });
      },
    },
  };
  function finalizePiecewise(branches, piecewisePos) {
    if (branches.every((b) => b.consequent === null)) {
      if (branches.length === 0)
        return { type: "Restriction", condition: true, pos: piecewisePos };
      const condition = branches
        .map((b) => b.condition)
        .reduceRight((right, left) => ({
          type: "Or",
          left,
          right,
          pos: pos(left, right),
        }));
      return { type: "Restriction", condition, pos: piecewisePos };
    }
    return {
      type: "PiecewiseExpression",
      branches,
      pos: piecewisePos,
    };
  }
  function isComparisonOp(op) {
    return ["<", ">", "<=", ">=", "="].includes(op);
  }
  function assertComparison(ps, node) {
    if (!isComparison(node))
      throw ps.pushFatalError("Condition must be a comparison", node.pos);
  }
  function isComparison(node) {
    return (
      node.type === "ComparatorChain" ||
      (node.type === "BinaryExpression" && isComparisonOp(node.op))
    );
  }
  function id(ps, token) {
    return {
      type: "Identifier",
      name: normalizeID(ps, token),
      pos: pos(token),
    };
  }
  function normalizeID(ps, token) {
    const error2 = (msg) => {
      ps.pushError(msg, pos(token));
      return "error";
    };
    if (/^\$\d+$/.test(token.value)) return token.value;
    const parts = token.value.split("_");
    if (parts.length === 1) {
      const [p] = parts;
      if (
        p.length === 1 ||
        ps.cfg.commandNames.has(p) ||
        ps.cfg.operatorNames.has(p)
      )
        return p;
      return p[0] + "_" + p.slice(1);
    } else if (parts.length === 2) {
      const [main, subscript] = parts;
      if (subscript.length === 0) return error2("Cannot end with '_'");
      if (/[0-9]/.test(main))
        return error2("Digits are not allowed before '_'");
      return main + "_" + subscript;
    } else {
      return error2("Too many '_' in identifier");
    }
  }
  function parseStatements(ps, { isTop } = { isTop: false }) {
    const out = [];
    while (true) {
      let next = ps.peek();
      while (next.type === "semi") {
        ps.consume();
        next = ps.peek();
      }
      if (isTop && next.value === "}") {
        ps.pushError("Unexpected '}'", pos(next));
        ps.consume();
        continue;
      }
      if (next.value === "}" || next.type === "eof") return out;
      try {
        const stmt = parseMain(ps, Power.top, { isStatementTop: true });
        out.push(finalizeStatement(ps, stmt));
        const next2 = ps.peek();
        if (next2.value === "}" || next2.type === "eof") return out;
        ps.consumeType("semi");
      } catch (e) {
        if (!(e instanceof ParseError)) throw e;
        ps.scanToNextStatement();
      }
    }
  }
  function stringParselet(_ps, token) {
    return {
      type: "String",
      value: JSON.parse(token.value),
      pos: pos(token),
    };
  }
  function repeatedOperatorParselet(name) {
    const ex = `(${name}=(1...5) x^2)`;
    return (ps, token) => {
      const index = id(ps, ps.consumeType("id"));
      ps.consume("=");
      ps.consume("(");
      const start = parseExpr(ps, Power.top, `lower bound of ${name}`, ex);
      ps.consume("...");
      const end = parseExpr(ps, Power.top, `Upper bound of ${name}`, ex);
      ps.consume(")");
      const expr = parseExpr(ps, Power.add, `Term expression of ${name}`, ex);
      return {
        type: "RepeatedExpression",
        name,
        index,
        start,
        end,
        expr,
        pos: pos(token, expr),
      };
    };
  }
  var consequentParselets = {
    "+": binaryParselet(Power.add, "+"),
    "-": binaryParselet(Power.add, "-"),
    "*": binaryParselet(Power.mul, "*"),
    cross: binaryParselet(Power.mul, "cross"),
    "/": binaryParselet(Power.mul, "/"),
    "^": binaryParselet(Power.pow, "^", { rightAssociative: true }),
    "(": consequentParselet(Power.call, parseFunctionCall),
    "'": consequentParselet(Power.call, (ps, left) => {
      if (left.type !== "Identifier")
        throw ps.pushFatalError(
          "Cannot use prime notation on a non-identifier",
          pos(left)
        );
      let order = 1;
      while (true) {
        const next = ps.consume();
        if (next.value === "'") order++;
        else if (next.value === "(") {
          const expr = parseFunctionCall(ps, left);
          return {
            type: "PrimeExpression",
            expr,
            order,
            pos: pos(left, expr),
          };
        } else {
          throw ps.pushFatalError("Expected '('", pos(next));
        }
      }
    }),
    "!": consequentParselet(Power.postfix, (ps, left, token) => {
      assertLeftIsExpression(ps, left, token, "x!");
      return {
        type: "PostfixExpression",
        op: "factorial",
        expr: left,
        pos: pos(left, token),
      };
    }),
    ".": consequentParselet(Power.member, (ps, left, token) => {
      assertLeftIsExpression(ps, left, token, "(2,3).x");
      const right = parseMain(ps, Power.member);
      if (right.type !== "Identifier")
        throw ps.pushFatalError(
          `Member access name must be an identifier but got ${right.type}`,
          pos(token)
        );
      return {
        type: "MemberExpression",
        object: left,
        property: right,
        pos: pos(left, right),
      };
    }),
    "[": consequentParselet(Power.access, (ps, left, token) => {
      assertLeftIsExpression(ps, left, token, "L[L>5]");
      const right = parseList(ps, token);
      return {
        type: "ListAccessExpression",
        expr: left,
        index:
          right.type === "ListExpression" && right.values.length === 1
            ? right.values[0]
            : right,
        pos: pos(left, right),
      };
    }),
    "<": compareOpParselet("<"),
    "<=": compareOpParselet("<="),
    "=": compareOpParselet("="),
    ">=": compareOpParselet(">="),
    ">": compareOpParselet(">"),
    "->": consequentParselet(Power.updateRule, (ps, left) => {
      if (left.type !== "Identifier")
        throw ps.pushFatalError(
          `Left side of update rule must be Identifier, but got ${left.type}`,
          pos(left)
        );
      const right = parseExpr(
        ps,
        Power.updateRule,
        "right side of action update rule",
        "a -> a+1"
      );
      return {
        type: "UpdateRule",
        variable: left,
        expr: right,
        pos: pos(left, right),
      };
    }),
    ",": consequentParselet(Power.seq, (ps, left, token) => {
      const ex = "a -> a+b, b -> a";
      assertLeftIsExpression(ps, left, token, ex);
      if (ps.peek().value === "...") return left;
      const right = parseExpr(ps, minus1(Power.seq), "right side of ','", ex);
      return {
        type: "SequenceExpression",
        left,
        right,
        pos: pos(left, right),
        parenWrapped: false,
      };
    }),
    "@{": consequentParselet(Power.meta, (ps, left, token) => {
      const stmt = finalizeStatement(ps, left);
      const style = parseStyleMapping(ps, token);
      const stmt2 = {
        ...stmt,
        id: getIDOverride(ps, style) ?? stmt.id,
        style,
        pos: pos(stmt, style),
      };
      delete ps.mapIDstmt[stmt.id];
      ps.mapIDstmt[stmt2.id] = stmt2;
      return stmt2;
    }),
    "~": consequentParselet(Power.sim, (ps, left, token) => {
      const ex = "y1 ~ m * x1 + b";
      assertLeftIsExpression(ps, left, token, ex);
      const right = parseExpr(ps, Power.sim, "Right side of '~", ex);
      return {
        type: "BinaryExpression",
        op: "~",
        left,
        right,
        pos: pos(left, right),
      };
    }),
    "#{": consequentParselet(Power.meta, (ps, left, token) => {
      if (!isStatement(left)) left = finalizeStatement(ps, left);
      if (
        left.type !== "ExprStatement" ||
        left.expr.type !== "BinaryExpression" ||
        left.expr.op !== "~"
      )
        throw ps.pushFatalError(
          "Regression Parameters '#{' must be preceded by a regression of the form `LHS ~ RHS`",
          pos(token)
        );
      const seq = parseBareSeq(ps, "y1 ~ m * x1 + b #{ m = 1.5, b = 2.3 }");
      const end = ps.consume("}");
      const entries = seq.map((expr) => {
        if (
          expr.type !== "BinaryExpression" ||
          expr.op !== "=" ||
          expr.left.type !== "Identifier"
        )
          throw ps.pushFatalError(
            "Regression mapping entry must be of the form 'name = 123'",
            pos(expr)
          );
        return {
          type: "RegressionEntry",
          variable: expr.left,
          value: expr.right,
          pos: pos(expr),
        };
      });
      const parameters = {
        type: "RegressionParameters",
        entries,
        pos: pos(token, end),
      };
      return {
        ...left,
        parameters,
        pos: pos(left, parameters),
      };
    }),
    with: consequentParselet(Power.substitution, (ps, left, token) => {
      assertLeftIsExpression(ps, left, token, "f(x) with a=3");
      const assignments = parseBareSeq(ps, "f(x) with a=3,b=[1...5]").map(
        (item) => {
          if (
            item.type !== "BinaryExpression" ||
            item.op !== "=" ||
            item.left.type !== "Identifier"
          )
            throw ps.pushFatalError(
              "Substitution must set variable = identifier",
              pos(item)
            );
          return {
            type: "AssignmentExpression",
            variable: item.left,
            expr: item.right,
            pos: item.pos,
          };
        }
      );
      return {
        type: "Substitution",
        body: left,
        assignments,
        pos: pos(left, assignments[assignments.length - 1]),
      };
    }),
    for: consequentParselet(Power.for, (ps, left, token) => {
      assertLeftIsExpression(ps, left, token, "(a,a^2) for 1<a<2");
      const assignments = [];
      const parameters = [];
      let last = null;
      for (const item of parseBareSeq(ps, "[a+b for a=[0,5,10],b=[1...5]]")) {
        if (
          item.type === "BinaryExpression" &&
          item.op === "=" &&
          item.left.type === "Identifier"
        ) {
          last = {
            type: "AssignmentExpression",
            variable: item.left,
            expr: item.right,
            pos: item.pos,
          };
          assignments.push(last);
        } else if (
          item.type === "ComparatorChain" &&
          item.symbols.length === 2 &&
          item.symbols.every((s) => s === "<" || s === "<=") &&
          item.args[1].type === "Identifier"
        ) {
          [, , last] = item.args;
          parameters.push({
            identifier: item.args[1],
            open: [item.symbols[0] === "<", item.symbols[1] === "<"],
            bounds: [item.args[0], item.args[2]],
          });
        } else {
          throw ps.pushFatalError(
            "List comprehension must set variable = identifier",
            pos(item)
          );
        }
      }
      if (last === null)
        throw ps.pushFatalError(
          "Missing an assignment after 'for'",
          pos(token)
        );
      return {
        type: "ListComprehension",
        expr: left,
        assignments,
        parameters,
        bracketWrapped: false,
        pos: pos(left, last),
      };
    }),
    "...": void 0,
    "]": void 0,
    "{": void 0,
    "}": void 0,
    ":": void 0,
    "d/d": void 0,
    ")": void 0,
    "|": void 0,
  };
  function parseList(ps, token) {
    const startValues = parseBareSeq(ps, "[1,2,3]");
    const next = ps.consume();
    if (next.value === "...") {
      if (ps.peek().value === ",") ps.consume();
      const endValues = parseBareSeq(ps, "[1,11,...,81,91]");
      const t = ps.consume("]");
      return {
        type: "RangeExpression",
        startValues,
        endValues,
        pos: pos(token, t),
      };
    } else if (next.value === "]") {
      const listcomps = startValues.filter(
        (e) => e.type === "ListComprehension"
      );
      if (listcomps.length > 0) {
        const [inner] = startValues;
        if (listcomps.length > 1)
          throw ps.pushFatalError(
            "List comprehension can only have one 'for'",
            pos(startValues[1])
          );
        if (inner.type !== "ListComprehension")
          throw ps.pushFatalError(
            "Expected exactly one expression before 'for'",
            pos(next)
          );
        if (!inner.bracketWrapped) {
          return {
            ...inner,
            bracketWrapped: true,
          };
        }
      }
      return {
        type: "ListExpression",
        values: startValues,
        pos: pos(token, next),
      };
    } else {
      throw ps.pushFatalError("Expected ']'", pos(next));
    }
  }
  function getIDOverride(ps, style) {
    let cnt = 0;
    let id4;
    for (const {
      property: { value: key },
      expr,
    } of style.entries) {
      if (key === "id") {
        cnt++;
        if (cnt > 1) {
          ps.pushError("Duplicate id field", expr.pos);
        } else if (expr.type === "String") {
          if (ignoredID(expr.value)) {
            if (expr.value.startsWith("__"))
              ps.pushError(`Specified id must not start with '__'`, expr.pos);
            else
              ps.pushError(
                `Specified id must include a character other than a digit`,
                expr.pos
              );
          } else {
            id4 = expr.value;
          }
        } else {
          ps.pushError(
            `Expected id to be a string, but got ${expr.type}`,
            expr.pos
          );
        }
      }
    }
    if (cnt === 1) return id4;
  }
  function parseStyleMapping(ps, token) {
    const entries = [];
    while (true) {
      if (ps.peek().value === "}") {
        const close = ps.consume();
        return {
          type: "StyleMapping",
          entries,
          pos: pos(token, close),
        };
      }
      const key = ps.consumeType(["id", "keyword"]);
      ps.consume(":");
      const expr = parseMain(ps, Power.seq);
      if (!isExpression(expr) && expr.type !== "StyleMapping")
        throw ps.pushFatalError(
          "Expected value on the right of ':'",
          pos(expr)
        );
      entries.push({
        type: "MappingEntry",
        property: {
          type: "String",
          value: key.value,
          pos: pos(key),
        },
        expr,
        pos: pos(key, expr),
      });
      if (ps.peek().value !== "}") ps.consume(",");
    }
  }
  function finalizeStatement(ps, expr) {
    if (isStatement(expr)) return expr;
    else if (isExpression(expr)) return exprToStatement(ps, expr);
    else
      throw ps.pushFatalError(
        `I don't know how to finalize '${expr.type}'`,
        pos(expr)
      );
  }
  function exprToStatement(ps, expr) {
    if (expr.type === "String")
      return ps.finishStatement({
        type: "Text",
        text: expr.value,
        pos: expr.pos,
      });
    let residualVariable;
    if (
      expr.type === "BinaryExpression" &&
      expr.op === "=" &&
      expr.right.type === "BinaryExpression" &&
      expr.right.op === "~"
    ) {
      const { left } = expr;
      if (left.type !== "Identifier") {
        throw ps.pushFatalError(
          `Residual variable must be identifier, but got ${left.type}`,
          pos(left)
        );
      }
      expr = expr.right;
      residualVariable = left;
    }
    const isRegression = expr.type === "BinaryExpression" && expr.op === "~";
    return ps.finishStatement({
      type: "ExprStatement",
      expr,
      pos:
        isRegression && residualVariable
          ? pos(residualVariable, expr)
          : pos(expr),
      parameters: void 0,
      residualVariable: isRegression ? residualVariable : void 0,
    });
  }
  function parseBareSeq(ps, example) {
    const out = [];
    while (true) {
      const peek = ps.peek();
      if (peek.value === "]" || peek.value === "...") break;
      const item = parseExpr(ps, Power.seq, `item in sequence`, example);
      out.push(item);
      const next = ps.peek();
      if (next.value !== ",") break;
      ps.consume();
    }
    return out;
  }
  function parseFunctionCall(ps, left) {
    const args = ps.peek().value === ")" ? [] : parseBareSeq(ps, "f(x,y)");
    const next = ps.consume(")");
    if (left.type !== "Identifier" && left.type !== "MemberExpression")
      throw ps.pushFatalError("Function call must be an identifier", pos(left));
    return {
      type: "CallExpression",
      callee: left,
      arguments: args,
      pos: pos(left, next),
    };
  }
  function extendComparison(ps, left, op, opToken, right) {
    if (left.type === "ComparatorChain") {
      const leftSymbol = left.symbols.at(-1);
      if (relopDir(leftSymbol) !== relopDir(op)) {
        throw ps.pushFatalError(
          `Cannot chain ${leftSymbol} with ${op}`,
          pos(opToken)
        );
      }
      return {
        type: "ComparatorChain",
        args: [...left.args, right],
        symbols: [...left.symbols, op],
        pos: pos(left, right),
      };
    } else if (left.type === "BinaryExpression" && isComparisonOp(left.op)) {
      if (relopDir(left.op) !== relopDir(op)) {
        throw ps.pushFatalError(
          `Cannot chain ${left.op} with ${op}`,
          pos(opToken)
        );
      }
      return {
        type: "ComparatorChain",
        args: [left.left, left.right, right],
        symbols: [left.op, op],
        pos: pos(left, right),
      };
    } else {
      return {
        type: "BinaryExpression",
        left,
        right,
        op,
        pos: pos(left, right),
      };
    }
  }
  function compareOpParselet(op) {
    return consequentParselet(Power.rel, (ps, left, token, opts) => {
      const ex = `y ${op} x`;
      assertLeftIsExpression(ps, left, token, ex);
      const rightPrec = opts.topLevelEq ? minus1(Power.seq) : Power.rel;
      const right = parseExpr(ps, rightPrec, "right side of comparison", ex);
      return extendComparison(ps, left, op, token, right);
    });
  }
  function relopDir(symbol) {
    return symbol === "=" ? 0 : symbol.startsWith("<") ? 1 : -1;
  }
  function consequentParselet(bindingPower, parse2) {
    return { bindingPower, parse: parse2 };
  }
  function binaryParselet(bp, op, { rightAssociative } = {}) {
    return consequentParselet(bp, (ps, left, token) => {
      const ex = op === "cross" ? `v ${op} u` : `2 ${op} x`;
      assertLeftIsExpression(ps, left, token, ex);
      const right = parseExpr(
        ps,
        (rightAssociative ?? false) ? minus1(bp) : bp,
        `right side of ${op}`,
        ex
      );
      return {
        type: "BinaryExpression",
        op,
        left,
        right,
        pos: pos(left, right),
      };
    });
  }
  function assertLeftIsExpression(ps, node, posToken, example) {
    if (!isExpression(node))
      throw ps.pushFatalError(
        `Unexpected '${posToken.value}'. Did you mean to precede it by an expression, such as '${example}'?`,
        pos(posToken)
      );
  }
  function pos(start, end = start) {
    return {
      from: "pos" in start ? start.pos.from : start.offset,
      to: "pos" in end ? end.pos.to : end.offset + end.text.length,
    };
  }

  // parsing/parsenode.ts
  function evalMaybeRational(x) {
    if (typeof x === "number") {
      return x;
    } else {
      return x.n / x.d;
    }
  }

  // text-mode-core/aug/rawToAug.ts
  function parseLatex(cfg2, str) {
    if (str === "") return { type: "Constant", value: NaN };
    const res = cfg2.parseDesmosLatex(str);
    return childNodeToTree(res);
  }
  function parseRootLatex(cfg2, str) {
    const parsed = cfg2.parseDesmosLatex(str);
    switch (parsed.type) {
      case "Equation":
        return {
          type: "Equation",
          left: childNodeToTree(parsed._lhs),
          right: childNodeToTree(parsed._rhs),
        };
      case "Assignment":
        return {
          type: "Assignment",
          left: parseIdentifier(parsed._symbol),
          right: childNodeToTree(parsed._expression),
        };
      case "FunctionDefinition":
        return {
          type: "FunctionDefinition",
          symbol: parseIdentifier(parsed._symbol),
          argSymbols: parsed._argSymbols.map(parseIdentifier),
          definition: childNodeToTree(parsed._expression),
        };
      case "Stats":
      case "BoxPlot":
      case "DotPlot":
      case "Histogram":
      case "IndependentTTest":
      case "TTest":
        return {
          type: "Visualization",
          callee: {
            type: "Identifier",
            symbol: vizSymbol[parsed.type],
          },
          args: parsed.args.map(childNodeToTree),
        };
      case "Regression":
        return {
          type: "Regression",
          left: childNodeToTree(parsed._lhs),
          right: childNodeToTree(parsed._rhs),
        };
      default:
        return childNodeToTree(parsed);
    }
  }
  var vizSymbol = {
    Stats: "stats",
    BoxPlot: "boxplot",
    DotPlot: "dotplot",
    Histogram: "histogram",
    IndependentTTest: "IndependentTTest",
    TTest: "TTest",
  };
  function postfixBaseToTree(node) {
    const tree = childNodeToTree(node);
    if (node.type === "Paren" && tree.type === "FunctionCall")
      return { ...tree, parenWrapped: true };
    return tree;
  }
  function childNodeToTree(node) {
    switch (node.type) {
      case "Constant":
      case "MixedNumber":
        if (typeof node._constantValue === "boolean") {
          throw Error(
            "Constant value is boolean, but expected rational or number"
          );
        }
        return {
          type: "Constant",
          value: evalMaybeRational(node._constantValue),
        };
      case "Identifier":
        return parseIdentifier(node._symbol);
      case "Norm":
        return {
          type: "Norm",
          arg: childNodeToTree(node.args[0]),
        };
      case "FunctionCall":
        if (node._symbol === "factorial" && node.args.length === 1)
          return { type: "Factorial", arg: postfixBaseToTree(node.args[0]) };
        return {
          type: "FunctionCall",
          callee: parseIdentifier(node._symbol),
          args: node.args.map(childNodeToTree),
        };
      case "SeededFunctionCall":
        return {
          type: "FunctionCall",
          callee: parseIdentifier(node._symbol),
          // exclude the seed
          args: node.args
            .filter((e) => e.type !== "ExtendSeed")
            .map((e) => childNodeToTree(e)),
        };
      case "Seed":
      case "ExtendSeed":
        throw Error(`Programming error: ${node.type} encountered`);
      case "FunctionExponent":
        return {
          type: "BinaryOperator",
          name: "Exponent",
          left: {
            type: "FunctionCall",
            callee: nodeToIdentifier(node.args[0]),
            args: [childNodeToTree(node.args[1])],
          },
          right: childNodeToTree(node.args[2]),
        };
      case "FunctionFactorial":
        return {
          type: "Factorial",
          arg: {
            type: "FunctionCall",
            callee: nodeToIdentifier(node.args[0]),
            args: [childNodeToTree(node.args[1])],
          },
        };
      case "Integral":
        return {
          type: "Integral",
          differential: nodeToIdentifier(node.args[0]),
          start: childNodeToTree(node.args[1]),
          end: childNodeToTree(node.args[2]),
          integrand: childNodeToTree(node.args[3]),
        };
      case "Derivative":
        return {
          type: "Derivative",
          arg: childNodeToTree(node.args[0]),
          variable: parseIdentifier(node._symbol),
        };
      case "Prime": {
        const primeArg = childNodeToTree(node.args[0]);
        if (primeArg.type !== "FunctionCall") {
          throw Error("Expected function call as argument of prime");
        }
        return {
          type: "Prime",
          arg: primeArg,
          order: node.order,
        };
      }
      case "List":
        return {
          type: "List",
          args: node.args.map(childNodeToTree),
        };
      case "Matrix":
        return {
          type: "Matrix",
          rows: node.args.map((row) => row.args.map(childNodeToTree)),
        };
      case "MatrixRow":
        throw Error("Programming error: MatrixRow outside a Matrix");
      case "Range":
        return {
          type: "Range",
          start: node.args[0].args.map(childNodeToTree),
          end: node.args[1].args.map(childNodeToTree),
        };
      case "ListAccess":
        return {
          type: "ListAccess",
          list: childNodeToTree(node.args[0]),
          index: childNodeToTree(node.args[1]),
        };
      case "DotAccess": {
        const prop = childNodeToTree(node.args[1]);
        if (prop.type !== "Identifier" && prop.type !== "FunctionCall") {
          throw Error(
            "Dot access property is not an identifier or function call"
          );
        }
        return {
          type: "DotAccess",
          object: childNodeToTree(node.args[0]),
          property: prop,
        };
      }
      case "NamedCoordinateAccess": {
        return {
          type: "OrderedPairAccess",
          point: childNodeToTree(node.args[0]),
          index: node.symbol,
        };
      }
      case "BareSeq":
      case "ParenSeq":
        return {
          type: "Seq",
          parenWrapped: node.type === "ParenSeq",
          args: node.args.map(childNodeToTree),
        };
      case "Paren":
        return childNodeToTree(node.args[0]);
      case "UpdateRule":
        return {
          type: "UpdateRule",
          variable: parseIdentifier(node._symbol),
          expression: childNodeToTree(node._expression),
        };
      case "ListComprehension":
        return {
          type: "ListComprehension",
          expr: childNodeToTree(node.args[1]),
          assignments: node.args.slice(2).map(assignmentExprToTree),
          parameters: node.parameters.map(
            ({ identifier, open, bounds: [min2, max2] }) => ({
              identifier: parseIdentifier(identifier._symbol),
              open,
              bounds: [childNodeToTree(min2), childNodeToTree(max2)],
            })
          ),
          bracketWrapped: node.shouldCoerceToList,
        };
      case "Substitution":
        return {
          type: "Substitution",
          body: childNodeToTree(node.args[0]),
          assignments: node.args.slice(1).map(assignmentExprToTree),
        };
      case "Piecewise": {
        const [conditionNode] = node.args;
        const condition =
          conditionNode.type === "Constant" &&
          conditionNode._constantValue === true
            ? true
            : childNodeToTree(conditionNode);
        if (condition !== true && !isPiecewiseBoolean(condition)) {
          throw Error(
            "Expected condition of Piecewise to be a Comparator, DoubleInequality, or true"
          );
        }
        return {
          type: "Piecewise",
          condition,
          consequent: childNodeToTree(node.args[1]),
          alternate: childNodeToTree(node.args[2]),
        };
      }
      case "Restriction": {
        const [conditionNode] = node.args;
        const condition =
          conditionNode.type === "Constant" &&
          conditionNode._constantValue === true
            ? true
            : childNodeToTree(conditionNode);
        if (condition !== true && !isRestrictionBoolean(condition)) {
          throw Error(
            "Expected condition of Restriction to be a Comparator, DoubleInequality, Or, or true"
          );
        }
        return { type: "Restriction", condition };
      }
      case "Or": {
        const left = childNodeToTree(node.args[0]);
        const right = childNodeToTree(node.args[1]);
        if (!isRestrictionBoolean(left) || !isRestrictionBoolean(right))
          throw new Error("Expected 'Or' to combine two syntactical booelans.");
        return { type: "Or", left, right };
      }
      case "Product":
      case "Sum":
        return {
          type: "RepeatedOperator",
          name: node.type,
          index: nodeToIdentifier(node._index),
          start: childNodeToTree(node.args[1]),
          end: childNodeToTree(node.args[2]),
          expression: childNodeToTree(node.args[3]),
        };
      case "Add":
      case "Subtract":
      case "Multiply":
      case "DotMultiply":
      case "CrossMultiply":
      case "Divide":
      case "Exponent":
        return {
          type: "BinaryOperator",
          name: node.type === "DotMultiply" ? "Multiply" : node.type,
          left:
            node.type === "Exponent"
              ? postfixBaseToTree(node.args[0])
              : childNodeToTree(node.args[0]),
          right: childNodeToTree(node.args[1]),
        };
      case "Positive":
        return {
          type: "Positive",
          arg: childNodeToTree(node.args[0]),
        };
      case "Negative":
        return {
          type: "Negative",
          arg: childNodeToTree(node.args[0]),
        };
      case "ComparatorChain":
        return {
          type: "ComparatorChain",
          args: node.args.map(childNodeToTree),
          symbols: node.symbols,
        };
      case "Comparator['<']":
      case "Comparator['<=']":
      case "Comparator['=']":
      case "Comparator['>=']":
      case "Comparator['>']":
      case "Greater":
      case "Less":
      case "GreaterEqual":
      case "LessEqual":
      case "Equal":
        return {
          type: "Comparator",
          operator: node.operator,
          left: childNodeToTree(node.args[0]),
          right: childNodeToTree(node.args[1]),
        };
      case "CallAssignment":
        return {
          type: "Comparator",
          operator: "=",
          left: childNodeToTree(node._lhs),
          right: childNodeToTree(node._rhs),
        };
      case "Error":
        throw new Error("Parsing threw an error");
      case "Equation":
      case "Assignment":
      case "FunctionDefinition":
      case "Stats":
      case "AssignmentExpression":
      case "Ans":
      case "DotPlot":
      case "BoxPlot":
      case "Histogram":
      case "IndependentTTest":
      case "TTest":
      case "Regression":
      case "RGBColor":
      case "Image":
      case "Ticker":
      case "SolvedEquation":
      case "Slider":
      case "OptimizedRegression":
      case "IRExpression":
      case "Table":
      case "TableColumn":
        throw new Error(
          `Programming Error: Expected parsenode ${node.type} to not be created`
        );
      default:
        node;
        throw new Error(`Programming Error: Unexpected raw node ${node.type}`);
    }
  }
  function assignmentExprToTree(node) {
    if (node.type !== "AssignmentExpression")
      throw Error(
        "Programming Error: expected AssignmentExpression in list comprehension"
      );
    return {
      type: "AssignmentExpression",
      variable: nodeToIdentifier(node.args[0]),
      expression: childNodeToTree(node.args[1]),
    };
  }
  function nodeToIdentifier(node) {
    if (node.type !== "Identifier") {
      throw Error("Expected identifier");
    }
    return parseIdentifier(node._symbol);
  }
  function parseIdentifier(str) {
    return {
      type: "Identifier",
      symbol: str,
    };
  }

  // prettier-doc/builders.ts
  var builders_exports = {};
  __export(builders_exports, {
    addAlignmentToDoc: () => addAlignmentToDoc,
    align: () => align,
    breakParent: () => breakParent,
    conditionalGroup: () => conditionalGroup,
    cursor: () => cursor,
    dedent: () => dedent,
    dedentToRoot: () => dedentToRoot,
    fill: () => fill,
    group: () => group,
    hardline: () => hardline,
    hardlineWithoutBreakParent: () => hardlineWithoutBreakParent,
    ifBreak: () => ifBreak,
    indent: () => indent,
    indentIfBreak: () => indentIfBreak,
    join: () => join,
    label: () => label,
    line: () => line,
    lineSuffix: () => lineSuffix,
    lineSuffixBoundary: () => lineSuffixBoundary,
    literalline: () => literalline,
    literallineWithoutBreakParent: () => literallineWithoutBreakParent,
    markAsRoot: () => markAsRoot,
    softline: () => softline,
    trim: () => trim,
  });
  function indent(contents) {
    return { type: "indent" /* Indent */, contents };
  }
  function align(widthOrString, contents) {
    return { type: "align" /* Align */, contents, n: widthOrString };
  }
  function group(contents, opts = {}) {
    return {
      type: "group" /* Group */,
      id: opts.id,
      contents,
      break: Boolean(opts.shouldBreak),
      expandedStates: opts.expandedStates,
    };
  }
  function dedentToRoot(contents) {
    return align(Number.NEGATIVE_INFINITY, contents);
  }
  function markAsRoot(contents) {
    return align({ type: "root" }, contents);
  }
  function dedent(contents) {
    return align(-1, contents);
  }
  function conditionalGroup(states, opts) {
    return group(states[0], { ...opts, expandedStates: states });
  }
  function fill(parts) {
    return { type: "fill" /* Fill */, parts };
  }
  function ifBreak(breakContents, flatContents = "", opts = {}) {
    return {
      type: "if-break" /* IfBreak */,
      breakContents,
      flatContents,
      groupId: opts.groupId,
    };
  }
  function indentIfBreak(contents, opts) {
    return {
      type: "indent-if-break" /* IndentIfBreak */,
      contents,
      groupId: opts.groupId,
      negate: opts.negate,
    };
  }
  function lineSuffix(contents) {
    return { type: "line-suffix" /* LineSuffix */, contents };
  }
  var lineSuffixBoundary = {
    type: "line-suffix-boundary" /* LineSuffixBoundary */,
  };
  var breakParent = { type: "break-parent" /* BreakParent */ };
  var trim = { type: "trim" /* Trim */ };
  var hardlineWithoutBreakParent = { type: "line" /* Line */, hard: true };
  var literallineWithoutBreakParent = {
    type: "line" /* Line */,
    hard: true,
    literal: true,
  };
  var line = { type: "line" /* Line */ };
  var softline = { type: "line" /* Line */, soft: true };
  var hardline = [hardlineWithoutBreakParent, breakParent];
  var literalline = [literallineWithoutBreakParent, breakParent];
  var cursor = {
    type: "cursor" /* Cursor */,
  };
  function join(separator, docs) {
    const parts = [];
    for (let i = 0; i < docs.length; i++) {
      if (i !== 0) {
        parts.push(separator);
      }
      parts.push(docs[i]);
    }
    return parts;
  }
  function addAlignmentToDoc(doc, size, tabWidth) {
    let aligned = doc;
    if (size > 0) {
      for (let i = 0; i < Math.floor(size / tabWidth); ++i) {
        aligned = indent(aligned);
      }
      aligned = align(size % tabWidth, aligned);
      aligned = align(Number.NEGATIVE_INFINITY, aligned);
    }
    return aligned;
  }
  function label(label2, contents) {
    return label2
      ? { type: "label" /* Label */, label: label2, contents }
      : contents;
  }

  // node_modules/string-width/node_modules/ansi-regex/index.js
  function ansiRegex({ onlyFirst = false } = {}) {
    const ST = "(?:\\u0007|\\u001B\\u005C|\\u009C)";
    const pattern = [
      `[\\u001B\\u009B][[\\]()#;?]*(?:(?:(?:(?:;[-a-zA-Z\\d\\/#&.:=?%@~_]+)*|[a-zA-Z\\d]+(?:;[-a-zA-Z\\d\\/#&.:=?%@~_]*)*)?${ST})`,
      "(?:(?:\\d{1,4}(?:;\\d{0,4})*)?[\\dA-PR-TZcf-nq-uy=><~]))",
    ].join("|");
    return new RegExp(pattern, onlyFirst ? void 0 : "g");
  }

  // node_modules/string-width/node_modules/strip-ansi/index.js
  var regex = ansiRegex();

  // node_modules/string-width/index.js
  var import_eastasianwidth = __toESM(require_eastasianwidth(), 1);
  var import_emoji_regex = __toESM(require_emoji_regex(), 1);

  // prettier-doc/printer.ts
  var MODE_BREAK = Symbol("MODE_BREAK");
  var MODE_FLAT = Symbol("MODE_FLAT");
  var CURSOR_PLACEHOLDER = Symbol("cursor");

  // text-mode-core/up/needsParens.ts
  var PRECEDENCE = new Map(
    [
      ["<", ">", "<=", ">=", "="],
      ["~"],
      ["+", "-"],
      ["*", "cross", "/"],
      ["^"],
    ].flatMap((operators, index) => operators.map((op) => [op, index]))
  );

  // text-mode-core/up/astToText.ts
  var {
    group: group2,
    indent: indent2,
    join: join2,
    ifBreak: ifBreak2,
  } = builders_exports;
  function startsOrEndsWithWord(dir) {
    function fn(doc) {
      if (!doc) return false;
      if (typeof doc === "string")
        return /[a-zA-Z0-9_]/.test(dir === 0 ? doc[0] : doc[doc.length - 1]);
      if (Array.isArray(doc)) return fn(doc.at(dir));
      switch (doc.type) {
        case "fill" /* Fill */:
          return fn(doc.parts.at(dir));
        case "if-break" /* IfBreak */:
          return fn(doc.flatContents) || fn(doc.breakContents);
        case "group" /* Group */:
          if (doc.expandedStates) {
            return doc.expandedStates.some((d) => fn(d));
          } else {
            return fn(doc.contents);
          }
        case "align" /* Align */:
        case "indent" /* Indent */:
        case "label" /* Label */:
        case "line-suffix" /* LineSuffix */:
          return fn(doc.contents);
        case "indent-if-break" /* IndentIfBreak */:
        case "cursor" /* Cursor */:
        case "trim" /* Trim */:
        case "line-suffix-boundary" /* LineSuffixBoundary */:
        case "line" /* Line */:
        case "break-parent" /* BreakParent */:
          return false;
        default:
          doc;
          throw new Error(`Invalid doc type: ${doc?.type}.`);
      }
    }
    return fn;
  }
  var startsWithWord = startsOrEndsWithWord(0);
  var endsWithWord = startsOrEndsWithWord(-1);

  // text-mode-core/aug/augBuilders.ts
  var augBuilders_exports = {};
  __export(augBuilders_exports, {
    arrayOf: () => arrayOf,
    assignmentExpr: () => assignmentExpr,
    bareSeq: () => bareSeq,
    bareSeqOf: () => bareSeqOf,
    binop: () => binop,
    comparator: () => comparator,
    factorial: () => factorial,
    functionCall: () => functionCall,
    id: () => id2,
    list: () => list,
    listAccess: () => listAccess,
    listOf: () => listOf,
    negative: () => negative,
    number: () => number,
    positive: () => positive,
    range: () => range,
    rangeOf: () => rangeOf,
    substitution: () => substitution,
    updateRule: () => updateRule,
    wrappedSeq: () => wrappedSeq,
    wrappedSeqOf: () => wrappedSeqOf,
  });
  function number(x) {
    return {
      type: "Constant",
      value: x,
    };
  }
  function id2(name) {
    return {
      type: "Identifier",
      symbol: name,
    };
  }
  function binop(op, left, right) {
    return {
      type: "BinaryOperator",
      name: op,
      left,
      right,
    };
  }
  function comparator(op, left, right) {
    return {
      type: "Comparator",
      operator: op,
      left,
      right,
    };
  }
  function list(...children) {
    return {
      type: "List",
      args: children,
    };
  }
  function listOf(mapper, ...children) {
    return list(...children.map(mapper));
  }
  function arrayOf(mapper, ...children) {
    return children.map(mapper);
  }
  function assignmentExpr(variable, expression3) {
    return {
      type: "AssignmentExpression",
      variable,
      expression: expression3,
    };
  }
  function substitution(body, ...assignments) {
    return { type: "Substitution", body, assignments };
  }
  function updateRule(variable, expression3) {
    return {
      type: "UpdateRule",
      variable,
      expression: expression3,
    };
  }
  function functionCall(callee, ...args) {
    return {
      type: "FunctionCall",
      callee: typeof callee === "string" ? id2(callee) : callee,
      args,
    };
  }
  function negative(arg) {
    return {
      type: "Negative",
      arg,
    };
  }
  function positive(arg) {
    return {
      type: "Positive",
      arg,
    };
  }
  function factorial(arg) {
    return {
      type: "Factorial",
      arg,
    };
  }
  function listAccess(list2, index) {
    return {
      type: "ListAccess",
      list: list2,
      index,
    };
  }
  function range(start, end) {
    return {
      type: "Range",
      start,
      end,
    };
  }
  function rangeOf(start, end) {
    return range(start.map(number), end.map(number));
  }
  function bareSeq(...args) {
    return {
      type: "Seq",
      parenWrapped: false,
      args,
    };
  }
  function bareSeqOf(mapper, ...args) {
    return bareSeq(...args.map(mapper));
  }
  function wrappedSeq(...args) {
    return {
      type: "Seq",
      parenWrapped: true,
      args,
    };
  }
  function wrappedSeqOf(mapper, ...args) {
    return wrappedSeq(...args.map(mapper));
  }

  // text-mode-core/TextModeConfig.ts
  function buildConfigFromGlobals(Desmos, calc) {
    const config3 = calc.controller.getMathquillConfig({});
    return buildConfig({
      operatorNames: config3.autoOperatorNames,
      commandNames: config3.autoCommands,
      colors: calc?.colors,
      parseDesmosLatex: Desmos.Private.Parser.parse,
    });
  }
  function buildConfig(config3) {
    const operatorNames = split(config3.operatorNames ?? defaultOperatorNames);
    for (const extra of extraOperatorNames) operatorNames.add(extra);
    return {
      operatorNames,
      commandNames: split(config3.commandNames ?? defaultCommandNames),
      colors: config3.colors ?? defaultColors,
      parseDesmosLatex: function (s) {
        if (!config3.parseDesmosLatex)
          throw new Error(
            "Test Error: trying to parse LaTeX from Desmos, but the config does not define `parseDesmosLatex`."
          );
        return config3.parseDesmosLatex(s, {
          allowDt: true,
          allowIndex: true,
          allowIntervalComprehensions: true,
        });
      },
    };
  }
  var extraOperatorNames = [
    // fragile
    "polyGamma",
    "argmin",
    "argmax",
    "uniquePerm",
    "rtxsqpone",
    "rtxsqmone",
    "hypot",
    // required for logbase to be good
    "logbase",
    // true and false have many exceptions
    "true",
    "false",
    // index and dt have many exceptions
    "index",
    "dt",
  ];
  function split(s) {
    return new Set(s.split(" ").map((e) => e.split("|")[0]));
  }
  var defaultOperatorNames =
    "exp ln log total length mean median quantile quartile nCr nPr stats stdev stddev stdDev stdevp stddevp stdDevP mad var varp variance cov covp corr spearman lcm mcm gcd mcd gcf mod ceil floor round abs min max sign signum sgn sin cos tan csc sec cot sinh cosh tanh csch sech coth arcsin arccos arctan arccsc arcsec arccot arcsinh arccosh arctanh arccsch arcsech arccoth arsinh arcosh artanh arcsch arsech arcoth polygon distance midpoint sort shuffle join unique erf TTest ttest TScore tscore iTTest ittest IndependentTTest TScore Tscore tscore normaldist tdist poissondist binomialdist uniformdist pdf cdf random inverseCdf inversecdf histogram dotplot boxplot pdf cdf rgb hsv for width height with det inv transpose rref trace";
  var defaultCommandNames =
    "alpha beta sqrt theta phi pi tau nthroot cbrt sum prod integral percent infinity infty cross ans frac";
  var defaultColors = {
    RED: "#c74440",
    BLUE: "#2d70b3",
    GREEN: "#348543",
    ORANGE: "#fa7e19",
    PURPLE: "#6042a6",
    BLACK: "#000000",
  };

  // src/symbolic/tree.ts
  var {
    number: number2,
    binop: binop2,
    functionCall: functionCall2,
    id: id3,
    negative: negative2,
  } = augBuilders_exports;
  var add = (a, b) => binop2("Add", a, b);
  var subtract = (a, b) => binop2("Subtract", a, b);
  var multiply = (a, b) => binop2("Multiply", a, b);
  var divide = (a, b) => binop2("Divide", a, b);
  var power = (a, b) => binop2("Exponent", a, b);
  var call = (name, arg) => functionCall2(id3(name), arg);
  function visit(node, callback) {
    callback(node);
    forEachChild(node, (child) => {
      visit(child, callback);
    });
  }
  function forEachChild(node, on) {
    for (const key in node) {
      const value = node[key];
      if (typeof value !== "object" || value === null) continue;
      if (Array.isArray(value)) {
        for (const child of value) if (isNode(child)) on(child);
      } else if (isNode(value)) {
        on(value);
      }
    }
  }
  function isNode(value) {
    return (
      typeof value === "object" &&
      value !== null &&
      typeof value.type === "string"
    );
  }
  function dependsOn(node, variable) {
    if (node.type === "Identifier") return node.symbol === variable;
    let found = false;
    forEachChild(node, (child) => {
      if (!found && dependsOn(child, variable)) found = true;
    });
    return found;
  }
  function sameTree(a, b) {
    return deepEqual(a, b);
  }
  function isBracketMark(node, key) {
    return key === "parenWrapped" && node.type === "FunctionCall";
  }
  function deepEqual(a, b) {
    if (a === b) return true;
    if (
      typeof a !== "object" ||
      typeof b !== "object" ||
      a === null ||
      b === null
    ) {
      return false;
    }
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
        return false;
      for (let i = 0; i < a.length; i += 1) {
        if (!deepEqual(a[i], b[i])) return false;
      }
      return true;
    }
    const left = a;
    const right = b;
    let keys = 0;
    for (const key in left) {
      if (isBracketMark(left, key)) continue;
      keys += 1;
      if (!deepEqual(left[key], right[key])) return false;
    }
    let otherKeys = 0;
    for (const key in right) {
      if (isBracketMark(right, key)) continue;
      otherKeys += 1;
    }
    return keys === otherKeys;
  }
  function quotientFactors(node, inNumerator, out) {
    if (node.type === "BinaryOperator") {
      if (node.name === "Multiply" || node.name === "CrossMultiply") {
        quotientFactors(node.left, inNumerator, out);
        quotientFactors(node.right, inNumerator, out);
        return;
      }
      if (node.name === "Divide") {
        quotientFactors(node.left, inNumerator, out);
        quotientFactors(node.right, !inNumerator, out);
        return;
      }
    }
    if (node.type === "Negative") {
      out.push({ node: number2(-1), inNumerator });
      quotientFactors(node.arg, inNumerator, out);
      return;
    }
    out.push({ node, inNumerator });
  }
  function constantValue(node) {
    if (node.type === "Constant") return node.value;
    if (node.type === "Negative") {
      const inner = constantValue(node.arg);
      return inner === void 0 ? void 0 : -inner;
    }
    return void 0;
  }
  function splitCoefficient(node) {
    if (node.type === "Constant") return [node.value, number2(1)];
    if (node.type === "Negative") {
      const [factor, rest] = splitCoefficient(node.arg);
      return [-factor, rest];
    }
    if (
      node.type === "BinaryOperator" &&
      (node.name === "Multiply" || node.name === "CrossMultiply")
    ) {
      const factor = constantValue(node.left);
      if (factor !== void 0) return [factor, node.right];
    }
    return [1, node];
  }
  function rationalOf(node) {
    if (node.type === "Constant")
      return Number.isInteger(node.value) ? { n: node.value, d: 1 } : void 0;
    if (node.type === "Negative") {
      const inner = rationalOf(node.arg);
      return inner === void 0 ? void 0 : { n: -inner.n, d: inner.d };
    }
    if (node.type === "BinaryOperator" && node.name === "Divide") {
      const top = rationalOf(node.left);
      const bottom = rationalOf(node.right);
      if (top === void 0 || bottom === void 0 || bottom.n === 0) return void 0;
      return { n: top.n * bottom.d, d: top.d * bottom.n };
    }
    return void 0;
  }
  function rationalNode(value) {
    let { n, d } = value;
    if (d < 0) {
      n = -n;
      d = -d;
    }
    const divisor = greatestCommonDivisor(Math.abs(n), d);
    if (divisor > 1) {
      n /= divisor;
      d /= divisor;
    }
    if (d === 1) return number2(n);
    return n < 0
      ? negative2(divide(number2(-n), number2(d)))
      : divide(number2(n), number2(d));
  }
  function greatestCommonDivisor(a, b) {
    while (b !== 0) [a, b] = [b, a % b];
    return a;
  }
  function replaceIdentifier(node, name, value) {
    if (node.type === "Identifier" && node.symbol === name) return value;
    return mapChildNodes(node, (child) =>
      replaceIdentifier(child, name, value)
    );
  }
  function mapChildNodes(node, on) {
    switch (node.type) {
      case "Negative":
        return negative2(on(node.arg));
      case "FunctionCall":
        return { ...node, args: node.args.map(on) };
      case "Factorial":
        return { ...node, arg: on(node.arg) };
      case "BinaryOperator":
        return node.name === "CrossMultiply"
          ? { ...node, left: on(node.left), right: on(node.right) }
          : binop2(node.name, on(node.left), on(node.right));
      case "Seq":
        return { ...node, args: node.args.map(on) };
      case "RepeatedOperator":
        return { ...node, expression: on(node.expression) };
      default:
        return node;
    }
  }

  // src/symbolic/fold.ts
  function fold(node) {
    switch (node.type) {
      case "Negative": {
        const arg = fold(node.arg);
        if (arg.type === "Constant") return number2(-arg.value);
        if (arg.type === "Negative") return arg.arg;
        if (
          arg.type === "BinaryOperator" &&
          (arg.name === "Multiply" || arg.name === "CrossMultiply")
        ) {
          const coefficient = constantValue(arg.left);
          if (coefficient !== void 0)
            return fold(binop2("Multiply", number2(-coefficient), arg.right));
        }
        return negative2(arg);
      }
      case "Factorial": {
        const arg = fold(node.arg);
        const value = constantValue(arg);
        if (
          value !== void 0 &&
          Number.isInteger(value) &&
          value >= 0 &&
          value <= 18
        ) {
          let total = 1;
          for (let i = 2; i <= value; i += 1) total *= i;
          return number2(total);
        }
        return { ...node, arg };
      }
      case "FunctionCall": {
        const args = node.args.map(fold);
        if (
          node.callee.symbol === "sqrt" &&
          args.length === 1 &&
          args[0].type === "BinaryOperator" &&
          args[0].name === "Exponent" &&
          constantValue(args[0].right) === 2
        )
          return {
            type: "FunctionCall",
            callee: id3("abs"),
            args: [args[0].left],
          };
        const folded =
          foldKnownValue(node.callee.symbol, args) ??
          foldInverse(node.callee.symbol, args) ??
          foldParity(node.callee.symbol, args);
        return folded ?? { ...node, args };
      }
      case "BinaryOperator": {
        if (node.name === "Exponent") {
          const base2 = fold(node.left);
          const n = constantValue(fold(node.right));
          if (
            base2.type === "BinaryOperator" &&
            base2.name === "Exponent" &&
            n !== void 0 &&
            Number.isInteger(n)
          ) {
            const a = constantValue(base2.right);
            if (a !== void 0)
              return fold(binop2("Exponent", base2.left, number2(a * n)));
          }
          if (
            base2.type === "Negative" &&
            n !== void 0 &&
            Number.isInteger(n)
          ) {
            const inner = fold(binop2("Exponent", base2.arg, number2(n)));
            return n % 2 === 0 ? inner : fold(negative2(inner));
          }
        }
        return foldBinary(node);
      }
      default:
        return node;
    }
  }
  var PARITY = {
    cos: "even",
    sec: "even",
    cosh: "even",
    sin: "odd",
    tan: "odd",
    csc: "odd",
    cot: "odd",
    sinh: "odd",
    tanh: "odd",
    arcsin: "odd",
    arctan: "odd",
  };
  function foldParity(name, args) {
    const parity = PARITY[name];
    if (parity === void 0 || args.length !== 1) return void 0;
    const [arg] = args;
    let positive2;
    if (arg.type === "Negative") positive2 = arg.arg;
    else if (arg.type === "Constant" && arg.value < 0)
      positive2 = number2(-arg.value);
    else if (
      arg.type === "BinaryOperator" &&
      (arg.name === "Multiply" || arg.name === "Divide")
    ) {
      const coefficient = constantValue(arg.left);
      if (coefficient !== void 0 && coefficient < 0)
        positive2 = fold(binop2(arg.name, number2(-coefficient), arg.right));
    }
    if (positive2 === void 0) return void 0;
    const mirrored = {
      type: "FunctionCall",
      callee: id3(name),
      args: [positive2],
    };
    return parity === "even" ? mirrored : negative2(mirrored);
  }
  function isFractionLike(node) {
    if (node.type === "Negative") return isFractionLike(node.arg);
    if (node.type !== "BinaryOperator") return false;
    if (node.name === "Divide") return true;
    return node.name === "Multiply" || node.name === "CrossMultiply"
      ? isFractionLike(node.left) || isFractionLike(node.right)
      : false;
  }
  function foldBinary(node) {
    const left = fold(node.left);
    const right = fold(node.right);
    const lc = constantValue(left);
    const rc = constantValue(right);
    if (
      (node.name === "Multiply" || node.name === "CrossMultiply") &&
      (left.type === "Negative" || right.type === "Negative")
    ) {
      const bareLeft = left.type === "Negative" ? left.arg : left;
      const bareRight = right.type === "Negative" ? right.arg : right;
      const product = fold(binop2("Multiply", bareLeft, bareRight));
      return left.type === "Negative" && right.type === "Negative"
        ? product
        : fold(negative2(product));
    }
    if (node.name === "Add" && right.type === "Negative")
      return fold(binop2("Subtract", left, right.arg));
    if (node.name === "Add" && left.type === "Negative")
      return fold(binop2("Subtract", right, left.arg));
    if (node.name === "Subtract" && right.type === "Negative")
      return fold(binop2("Add", left, right.arg));
    if (node.name === "Multiply" || node.name === "CrossMultiply") {
      const shared = foldSharedBases(binop2("Multiply", left, right));
      if (shared !== void 0) return fold(shared);
      if (left.type === "BinaryOperator" && left.name === "Divide") {
        return fold(
          binop2("Divide", binop2("Multiply", left.left, right), left.right)
        );
      }
      if (right.type === "BinaryOperator" && right.name === "Divide") {
        return fold(
          binop2("Divide", binop2("Multiply", left, right.left), right.right)
        );
      }
    }
    if (node.name === "Divide") {
      const cancelled = cancelCommonFactors(binop2("Divide", left, right));
      if (cancelled !== void 0) return fold(cancelled);
      const shared = foldSharedBases(binop2("Divide", left, right));
      if (shared !== void 0) return fold(shared);
    }
    switch (node.name) {
      case "Add":
        if (lc === 0) return right;
        if (rc === 0) return left;
        if (lc !== void 0 && rc !== void 0) return number2(lc + rc);
        break;
      case "Subtract":
        if (rc === 0) return left;
        if (lc === 0) return fold(negative2(right));
        if (lc !== void 0 && rc !== void 0) return number2(lc - rc);
        if (sameTree(left, right)) return number2(0);
        break;
    }
    if (node.name === "Add" || node.name === "Subtract") {
      const [factor, rest] = splitCoefficient(right);
      if (factor < 0 && rc === void 0) {
        const positive2 = fold(binop2("Multiply", number2(-factor), rest));
        return fold(
          binop2(node.name === "Add" ? "Subtract" : "Add", left, positive2)
        );
      }
    }
    if (
      node.name === "Add" ||
      node.name === "Subtract" ||
      node.name === "Multiply"
    ) {
      const a = rationalOf(left);
      const b = rationalOf(right);
      if (a !== void 0 && b !== void 0) {
        if (node.name === "Multiply")
          return rationalNode({ n: a.n * b.n, d: a.d * b.d });
        const sign2 = node.name === "Add" ? 1 : -1;
        return rationalNode({
          n: a.n * b.d + sign2 * b.n * a.d,
          d: a.d * b.d,
        });
      }
    }
    if (
      (node.name === "Add" || node.name === "Subtract") &&
      left.type === "BinaryOperator" &&
      (left.name === "Add" || left.name === "Subtract")
    ) {
      const outer2 = rationalOf(right);
      const trailing = rationalOf(left.right);
      if (outer2 !== void 0 && trailing !== void 0) {
        const innerSign = left.name === "Add" ? 1 : -1;
        const outerSign = node.name === "Add" ? 1 : -1;
        const total = {
          n:
            innerSign * trailing.n * outer2.d +
            outerSign * outer2.n * trailing.d,
          d: trailing.d * outer2.d,
        };
        return fold(binop2("Add", left.left, rationalNode(total)));
      }
    }
    if (
      rc !== void 0 &&
      rc < 0 &&
      (node.name === "Add" || node.name === "Subtract")
    )
      return fold(
        binop2(node.name === "Add" ? "Subtract" : "Add", left, number2(-rc))
      );
    if (
      node.name === "Add" &&
      right.type === "BinaryOperator" &&
      (right.name === "Add" || right.name === "Subtract")
    ) {
      const head = fold(binop2("Add", left, right.left));
      return fold(binop2(right.name, head, right.right));
    }
    if (
      (node.name === "Multiply" || node.name === "CrossMultiply") &&
      lc !== void 0 &&
      right.type === "BinaryOperator" &&
      (right.name === "Add" || right.name === "Subtract") &&
      (isFractionLike(right.left) || isFractionLike(right.right))
    ) {
      return fold(
        binop2(
          right.name,
          binop2("Multiply", left, right.left),
          binop2("Multiply", left, right.right)
        )
      );
    }
    if (
      node.name === "Subtract" &&
      right.type === "BinaryOperator" &&
      (right.name === "Add" || right.name === "Subtract")
    ) {
      const head = fold(binop2("Subtract", left, right.left));
      return fold(
        binop2(right.name === "Add" ? "Subtract" : "Add", head, right.right)
      );
    }
    if (node.name === "Add" || node.name === "Subtract") {
      const [leftFactor, leftRest] = splitCoefficient(left);
      const [rightFactor, rightRest] = splitCoefficient(right);
      if (sameTree(leftRest, rightRest)) {
        const combined =
          node.name === "Add"
            ? leftFactor + rightFactor
            : leftFactor - rightFactor;
        return fold(binop2("Multiply", number2(combined), leftRest));
      }
    }
    switch (node.name) {
      case "Multiply":
      case "CrossMultiply": {
        if (lc === 0 || rc === 0) return number2(0);
        if (lc === 1) return right;
        if (rc === 1) return left;
        if (lc === -1) return fold(negative2(right));
        if (rc === -1) return fold(negative2(left));
        if (lc !== void 0 && rc !== void 0) return number2(lc * rc);
        if (
          lc === void 0 &&
          right.type === "BinaryOperator" &&
          (right.name === "Multiply" || right.name === "CrossMultiply") &&
          constantValue(right.left) !== void 0
        ) {
          return fold(
            binop2(
              "Multiply",
              binop2("Multiply", right.left, left),
              right.right
            )
          );
        }
        if (
          lc !== void 0 &&
          right.type === "BinaryOperator" &&
          (right.name === "Multiply" || right.name === "CrossMultiply")
        ) {
          const inner = constantValue(right.left);
          if (inner !== void 0)
            return fold(binop2("Multiply", number2(lc * inner), right.right));
        }
        if (
          lc !== void 0 &&
          right.type === "BinaryOperator" &&
          right.name === "Divide"
        ) {
          return fold(
            binop2("Divide", binop2("Multiply", left, right.left), right.right)
          );
        }
        if (rc !== void 0 && lc === void 0)
          return fold(binop2("Multiply", right, left));
        break;
      }
      case "Divide": {
        if (lc === 0) return number2(0);
        if (rc === 1) return left;
        if (rc === -1) return fold(negative2(left));
        if (rc !== void 0 && rc < 0)
          return fold(negative2(binop2("Divide", left, number2(-rc))));
        if (lc !== void 0 && lc < 0)
          return fold(negative2(binop2("Divide", number2(-lc), right)));
        {
          const a = rationalOf(left);
          const b = rationalOf(right);
          if (a !== void 0 && b !== void 0 && b.n !== 0)
            return rationalNode({ n: a.n * b.d, d: a.d * b.n });
        }
        if (
          lc !== void 0 &&
          rc !== void 0 &&
          rc !== 0 &&
          Number.isInteger(lc / rc)
        )
          return number2(lc / rc);
        if (
          rc !== void 0 &&
          rc !== 0 &&
          left.type === "BinaryOperator" &&
          (left.name === "Multiply" || left.name === "CrossMultiply")
        ) {
          const factor = constantValue(left.left);
          if (factor !== void 0 && Number.isInteger(factor / rc))
            return fold(binop2("Multiply", number2(factor / rc), left.right));
          if (factor !== void 0 && Number.isInteger(factor)) {
            const common = greatestCommonDivisor(
              Math.abs(factor),
              Math.abs(rc)
            );
            if (common > 1) {
              const reduced = factor / common;
              const under = rc / common;
              const top =
                reduced === 1
                  ? left.right
                  : binop2("Multiply", number2(reduced), left.right);
              return fold(binop2("Divide", top, number2(under)));
            }
          }
        }
        if (left.type === "BinaryOperator" && left.name === "Divide") {
          return fold(
            binop2("Divide", left.left, binop2("Multiply", left.right, right))
          );
        }
        if (right.type === "BinaryOperator" && right.name === "Divide") {
          return fold(
            binop2("Divide", binop2("Multiply", left, right.right), right.left)
          );
        }
        if (
          rc !== void 0 &&
          rc !== 0 &&
          left.type === "BinaryOperator" &&
          (left.name === "Add" || left.name === "Subtract") &&
          (isFractionLike(left.left) || isFractionLike(left.right))
        ) {
          return fold(
            binop2(
              left.name,
              binop2("Divide", left.left, right),
              binop2("Divide", left.right, right)
            )
          );
        }
        if (left.type === "Negative")
          return fold(negative2(binop2("Divide", left.arg, right)));
        if (right.type === "Negative")
          return fold(negative2(binop2("Divide", left, right.arg)));
        break;
      }
      case "Exponent":
        if (rc === 1) return left;
        if (rc === 0) return number2(1);
        if (
          rc !== void 0 &&
          Number.isInteger(rc) &&
          left.type === "FunctionCall" &&
          left.callee.symbol === "sqrt" &&
          left.args.length === 1
        ) {
          return fold(
            binop2("Exponent", left.args[0], rationalNode({ n: rc, d: 2 }))
          );
        }
        if (
          left.type === "Identifier" &&
          left.symbol === "e" &&
          right.type === "FunctionCall" &&
          right.callee.symbol === "ln" &&
          right.args.length === 1
        ) {
          return right.args[0];
        }
        if (left.type === "Identifier" && left.symbol === "e") {
          const scaled =
            right.type === "Negative"
              ? { k: -1, inner: right.arg }
              : right.type === "BinaryOperator" &&
                  right.name === "Multiply" &&
                  rationalOf(right.left) !== void 0
                ? { k: rationalOf(right.left), inner: right.right }
                : void 0;
          const k =
            scaled === void 0
              ? void 0
              : typeof scaled.k === "number"
                ? { n: scaled.k, d: 1 }
                : scaled.k;
          if (
            scaled !== void 0 &&
            k !== void 0 &&
            scaled.inner.type === "FunctionCall" &&
            scaled.inner.callee.symbol === "ln" &&
            scaled.inner.args.length === 1
          )
            return fold(
              binop2("Exponent", scaled.inner.args[0], rationalNode(k))
            );
        }
        if (
          rc !== void 0 &&
          left.type === "BinaryOperator" &&
          left.name === "Exponent" &&
          ((left.left.type === "Identifier" && left.left.symbol === "e") ||
            (constantValue(left.left) ?? 0) > 0)
        ) {
          return fold(
            binop2("Exponent", left.left, binop2("Multiply", right, left.right))
          );
        }
        {
          const exponent = rationalOf(right);
          if (exponent !== void 0 && exponent.n === 1 && exponent.d === 2) {
            return { type: "FunctionCall", callee: id3("sqrt"), args: [left] };
          }
        }
        if (lc === 1) return number2(1);
        if (rc !== void 0 && Number.isInteger(rc) && rc < 0)
          return fold(
            binop2("Divide", number2(1), binop2("Exponent", left, number2(-rc)))
          );
        if (lc !== void 0 && rc !== void 0 && Number.isInteger(lc ** rc))
          return number2(lc ** rc);
        {
          const base2 = rationalOf(left);
          if (
            base2 !== void 0 &&
            base2.d !== 1 &&
            rc !== void 0 &&
            Number.isInteger(rc) &&
            rc > 0 &&
            rc <= 12
          )
            return rationalNode({ n: base2.n ** rc, d: base2.d ** rc });
        }
        break;
    }
    return node.name === "CrossMultiply"
      ? { ...node, left, right }
      : binop2(node.name, left, right);
  }
  function foldSharedBases(node) {
    const entries = [];
    quotientFactors(node, true, entries);
    if (entries.length < 2) return void 0;
    const powers = [];
    const others = [];
    let folded = false;
    for (const entry of entries) {
      const { node: factor, inNumerator } = entry;
      const isPower =
        factor.type === "BinaryOperator" && factor.name === "Exponent";
      const base2 = isPower ? factor.left : factor;
      const exponent = isPower ? factor.right : number2(1);
      if (base2.type === "Constant") {
        others.push(entry);
        continue;
      }
      const contribution = inNumerator ? exponent : negative2(exponent);
      const match = powers.findIndex((existing) =>
        sameTree(existing.base, base2)
      );
      if (match >= 0) {
        powers[match] = {
          base: powers[match].base,
          exponent: binop2("Add", powers[match].exponent, contribution),
        };
        folded = true;
      } else {
        powers.push({ base: base2, exponent: contribution });
      }
    }
    if (!folded) return void 0;
    let numerator = number2(1);
    let denominator = number2(1);
    for (const { base: base2, exponent } of powers)
      numerator = binop2(
        "Multiply",
        numerator,
        binop2("Exponent", base2, exponent)
      );
    for (const { node: factor, inNumerator } of others) {
      if (inNumerator) numerator = binop2("Multiply", numerator, factor);
      else denominator = binop2("Multiply", denominator, factor);
    }
    return binop2("Divide", numerator, denominator);
  }
  function cancelCommonFactors(node) {
    const entries = [];
    quotientFactors(node, true, entries);
    const numerator = entries.filter((e) => e.inNumerator).map((e) => e.node);
    const denominator = entries
      .filter((e) => !e.inNumerator)
      .map((e) => e.node);
    if (numerator.length === 0 || denominator.length === 0) return void 0;
    let cancelled = false;
    for (let i = numerator.length - 1; i >= 0; i--) {
      const match = denominator.findIndex((d) => sameTree(d, numerator[i]));
      if (match < 0) continue;
      numerator.splice(i, 1);
      denominator.splice(match, 1);
      cancelled = true;
    }
    if (!cancelled) return void 0;
    const product = (factors) =>
      factors.length === 0
        ? number2(1)
        : factors.reduce((a, b) => binop2("Multiply", a, b));
    return denominator.length === 0
      ? product(numerator)
      : binop2("Divide", product(numerator), product(denominator));
  }
  function foldInverse(name, args) {
    if (args.length !== 1) return void 0;
    const [inner] = args;
    if (
      name === "abs" &&
      inner.type === "BinaryOperator" &&
      inner.name === "Exponent" &&
      ((inner.left.type === "Identifier" && inner.left.symbol === "e") ||
        (constantValue(inner.left) ?? 0) > 0)
    )
      return inner;
    if (name === "ln" && inner.type === "BinaryOperator") {
      if (
        inner.name === "Exponent" &&
        inner.left.type === "Identifier" &&
        inner.left.symbol === "e"
      )
        return inner.right;
      if (
        inner.name === "Exponent" &&
        (constantValue(inner.left) ?? 0) > 0 &&
        constantValue(inner.right) === void 0
      )
        return fold(
          binop2("Multiply", inner.right, {
            type: "FunctionCall",
            callee: id3("ln"),
            args: [inner.left],
          })
        );
      return void 0;
    }
    if (inner.type !== "FunctionCall" || inner.args.length !== 1) return void 0;
    const [u] = inner.args;
    const square2 = () => binop2("Exponent", u, number2(2));
    const root = (radicand) =>
      fold({ type: "FunctionCall", callee: id3("sqrt"), args: [radicand] });
    const oneMinus = () => root(binop2("Subtract", number2(1), square2()));
    const onePlus = () => root(binop2("Add", square2(), number2(1)));
    const key = `${name} ${inner.callee.symbol}`;
    switch (key) {
      case "sin arcsin":
      case "cos arccos":
      case "tan arctan":
      case "sinh arcsinh":
      case "cosh arccosh":
      case "tanh arctanh":
      case "ln exp":
        return u;
      case "cos arcsin":
      case "sin arccos":
        return oneMinus();
      case "tan arcsin":
        return binop2("Divide", u, oneMinus());
      case "tan arccos":
        return binop2("Divide", oneMinus(), u);
      case "sin arctan":
        return binop2("Divide", u, onePlus());
      case "cos arctan":
        return binop2("Divide", number2(1), onePlus());
      case "cosh arcsinh":
        return onePlus();
      case "sinh arccosh":
        return root(binop2("Subtract", square2(), number2(1)));
      default:
        return void 0;
    }
  }
  function foldKnownValue(name, args) {
    if (args.length !== 1) return void 0;
    const symbol = args[0].type === "Identifier" ? args[0].symbol : void 0;
    if (name === "ln" && symbol === "e") return number2(1);
    const whole =
      name === "floor" || name === "ceil" ? rationalOf(args[0]) : void 0;
    if (whole !== void 0 && whole.d > 0)
      return number2(
        name === "floor"
          ? Math.floor(whole.n / whole.d)
          : Math.ceil(whole.n / whole.d)
      );
    let ratio = name === "sqrt" ? rationalOf(args[0]) : void 0;
    if (ratio !== void 0 && ratio.d > 1 && ratio.n > 0) {
      if (!Number.isInteger(Math.sqrt(ratio.d)))
        ratio = { n: ratio.n * ratio.d, d: ratio.d * ratio.d };
      const top = foldKnownValue("sqrt", [number2(ratio.n)]);
      const bottom = foldKnownValue("sqrt", [number2(ratio.d)]);
      if (bottom !== void 0 && bottom.type === "Constant")
        return fold(
          binop2(
            "Divide",
            top ?? {
              type: "FunctionCall",
              callee: id3("sqrt"),
              args: [number2(ratio.n)],
            },
            bottom
          )
        );
    }
    const argument = constantValue(args[0]);
    if (name === "log" && argument === 10) return number2(1);
    if (argument === void 0) return void 0;
    switch (name) {
      case "sin":
      case "tan":
      case "sinh":
      case "tanh":
        return argument === 0 ? number2(0) : void 0;
      case "cos":
      case "cosh":
        return argument === 0 ? number2(1) : void 0;
      case "exp":
        return argument === 0 ? number2(1) : void 0;
      case "ln":
        return argument === 1 ? number2(0) : void 0;
      case "log":
        return argument === 1 ? number2(0) : void 0;
      case "abs":
        return number2(Math.abs(argument));
      case "sign":
        return number2(Math.sign(argument));
      case "sqrt": {
        if (!Number.isInteger(argument) || argument < 0) return void 0;
        const root = Math.sqrt(argument);
        if (Number.isInteger(root)) return number2(root);
        for (let factor = Math.floor(root); factor >= 2; factor -= 1) {
          const square2 = factor * factor;
          if (argument % square2 !== 0) continue;
          return binop2("Multiply", number2(factor), {
            type: "FunctionCall",
            callee: id3("sqrt"),
            args: [number2(argument / square2)],
          });
        }
        return void 0;
      }
      default:
        return void 0;
    }
  }

  // src/symbolic/differentiate.ts
  var SymbolicError = class extends Error {};
  var FUNCTION_DERIVATIVES = {
    sin: (u) => call("cos", u),
    cos: (u) => negative2(call("sin", u)),
    // `sec^2` rather than `1/cos^2`, which is the same function and is what
    // every table prints. It also matters mechanically: the integrator finds a
    // substitution by dividing the integrand by `du`, and `tan^2 sec^2` divided
    // by `sec^2` cancels while the same thing divided by `1/cos^2` does not --
    // nothing here knows that `sec` and `cos` are reciprocals.
    tan: (u) => power(call("sec", u), number2(2)),
    cot: (u) => negative2(power(call("csc", u), number2(2))),
    sec: (u) => multiply(call("sec", u), call("tan", u)),
    csc: (u) => negative2(multiply(call("csc", u), call("cot", u))),
    exp: (u) => call("exp", u),
    ln: (u) => divide(number2(1), u),
    log: (u) => divide(number2(1), multiply(u, call("ln", number2(10)))),
    sqrt: (u) => divide(number2(1), multiply(number2(2), call("sqrt", u))),
    arcsin: (u) =>
      divide(number2(1), call("sqrt", subtract(number2(1), square(u)))),
    arccos: (u) =>
      negative2(
        divide(number2(1), call("sqrt", subtract(number2(1), square(u))))
      ),
    arctan: (u) => divide(number2(1), add(number2(1), square(u))),
    sinh: (u) => call("cosh", u),
    cosh: (u) => call("sinh", u),
    tanh: (u) => divide(number2(1), power(call("cosh", u), number2(2))),
    abs: (u) => call("sign", u),
  };
  function differentiate(node, variable) {
    return fold(derivative(node, variable));
  }
  function derivative(node, variable) {
    switch (node.type) {
      case "Constant":
        return number2(0);
      case "Identifier":
        return number2(node.symbol === variable ? 1 : 0);
      case "Negative":
        return negative2(derivative(node.arg, variable));
      case "BinaryOperator":
        return binaryDerivative(node, variable);
      case "FunctionCall":
        if (
          node.callee.symbol !== variable &&
          !node.args.some((arg) => dependsOn(arg, variable))
        )
          return number2(0);
        return functionCallDerivative(node, variable);
      case "Factorial":
        if (!dependsOn(node.arg, variable)) return number2(0);
        throw new SymbolicError(
          "The derivative of a factorial of the variable needs the digamma function, which Desmos does not have."
        );
      case "RepeatedOperator":
        if (dependsOn(node.start, variable) || dependsOn(node.end, variable))
          throw new SymbolicError(
            "A sum or product whose bounds depend on the variable cannot be differentiated symbolically."
          );
        if (node.index.symbol === variable) return number2(0);
        if (node.name === "Sum")
          return {
            ...node,
            expression: fold(derivative(node.expression, variable)),
          };
        if (!dependsOn(node.expression, variable)) return number2(0);
        throw new SymbolicError(
          "A product of terms that depend on the variable cannot be differentiated symbolically."
        );
      default:
        throw new SymbolicError(
          `${describe(node)} cannot be differentiated symbolically.`
        );
    }
  }
  function binaryDerivative(node, variable) {
    const { left, right } = node;
    const dLeft = derivative(left, variable);
    const dRight = derivative(right, variable);
    switch (node.name) {
      case "Add":
        return add(dLeft, dRight);
      case "Subtract":
        return subtract(dLeft, dRight);
      case "Multiply":
      case "CrossMultiply":
        return add(multiply(dLeft, right), multiply(left, dRight));
      case "Divide":
        return divide(
          subtract(multiply(dLeft, right), multiply(left, dRight)),
          square(right)
        );
      case "Exponent":
        return exponentDerivative(left, right, dLeft, dRight, variable);
    }
  }
  function exponentDerivative(base2, exponent, dBase, dExponent, variable) {
    if (!dependsOn(exponent, variable)) {
      return multiply(
        multiply(exponent, power(base2, subtract(exponent, number2(1)))),
        dBase
      );
    }
    if (!dependsOn(base2, variable)) {
      return multiply(
        multiply(power(base2, exponent), call("ln", base2)),
        dExponent
      );
    }
    return multiply(
      power(base2, exponent),
      add(
        multiply(dExponent, call("ln", base2)),
        divide(multiply(exponent, dBase), base2)
      )
    );
  }
  function functionCallDerivative(node, variable) {
    const name = node.callee.symbol;
    if (node.args.length !== 1) {
      throw new SymbolicError(
        `${name} takes more than one argument, so it cannot be differentiated here.`
      );
    }
    const rule = FUNCTION_DERIVATIVES[name];
    if (rule === void 0) {
      throw new SymbolicError(`The derivative of ${name} is not known.`);
    }
    const [arg] = node.args;
    return multiply(rule(arg), derivative(arg, variable));
  }
  function describe(node) {
    switch (node.type) {
      case "Integral":
        return "An integral";
      case "Derivative":
      case "Prime":
        return "A derivative";
      case "List":
      case "Range":
      case "ListComprehension":
        return "A list";
      case "Piecewise":
        return "A piecewise";
      case "RepeatedOperator":
        return "A sum or product";
      default:
        return `\`${node.type}\``;
    }
  }
  function square(node) {
    return power(node, number2(2));
  }

  // src/symbolic/latex.ts
  var LEFT = "\\left";
  var ABS_OPEN = `\\operatorname{abs}${LEFT}(`;

  // src/symbolic/special.ts
  var EULER = 0.5772156649015329;
  var GL_X = [
    0.1488743389816312, 0.4333953941292472, 0.6794095682990244,
    0.8650633666889845, 0.9739065285171717,
  ];
  var GL_W = [
    0.2955242247147529, 0.2692667193099963, 0.219086362515982,
    0.1494513491505806, 0.0666713443086881,
  ];
  function integrate(g, a, b, width = 0.5) {
    if (a === b) return 0;
    const panels = Math.max(1, Math.ceil(Math.abs(b - a) / width));
    const h = (b - a) / panels;
    let total = 0;
    for (let p = 0; p < panels; p += 1) {
      const mid = a + (p + 0.5) * h;
      for (let i = 0; i < 5; i += 1) {
        const dx = (h / 2) * GL_X[i];
        total += GL_W[i] * (g(mid - dx) + g(mid + dx));
      }
    }
    return (total * h) / 2;
  }
  var removable = (f, at0) => (t) => (t === 0 ? at0 : (f(t) - f(0)) / t);
  function reciprocalGamma(z) {
    if (Number.isInteger(z) && z <= 0) return 0;
    return 1 / gamma(z);
  }
  function digamma(x) {
    if (Number.isInteger(x) && x <= 0) return NaN;
    if (x < 0.5) return digamma(1 - x) - Math.PI / Math.tan(Math.PI * x);
    let shift = 0;
    while (x < 16) {
      shift -= 1 / x;
      x += 1;
    }
    const inv = 1 / (x * x);
    return (
      shift +
      Math.log(x) -
      0.5 / x -
      inv * (1 / 12 - inv * (1 / 120 - inv * (1 / 252 - inv / 240)))
    );
  }
  var beta = (a, b) => (gamma(a) * gamma(b)) / gamma(a + b);
  function zeta(s) {
    if (s === 1) return NaN;
    if (s < 0.5) {
      if (s < 0 && Number.isInteger(s) && s % 2 === 0) return 0;
      if (s === 0) return -0.5;
      return (
        2 ** s *
        Math.PI ** (s - 1) *
        Math.sin((Math.PI * s) / 2) *
        gamma(1 - s) *
        zeta(1 - s)
      );
    }
    const N = 10;
    let total = 0;
    for (let n = 1; n < N; n += 1) total += n ** -s;
    total += N ** (1 - s) / (s - 1) + N ** -s / 2;
    const B2 = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600];
    let rising = s;
    for (let j = 0; j < B2.length; j += 1) {
      total += B2[j] * rising * N ** (-s - 2 * j - 1);
      rising *= (s + 2 * j + 1) * (s + 2 * j + 2);
    }
    return total;
  }
  function erf(x) {
    if (Math.abs(x) > 6) return Math.sign(x);
    return (
      (2 / Math.sqrt(Math.PI)) * integrate((t) => Math.exp(-t * t), 0, x, 0.25)
    );
  }
  function erfc(x) {
    if (x < -0.5) return 2 - erfc(-x);
    if (x < 0.5) return 1 - erf(x);
    if (x > 27) return 0;
    const depth = x > 3 ? 60 : 400;
    let f = 0;
    for (let n = depth; n >= 1; n -= 1) f = n / 2 / (x + f);
    return Math.exp(-x * x) / (Math.sqrt(Math.PI) * (x + f));
  }
  var erfi = (x) =>
    (2 / Math.sqrt(Math.PI)) * integrate((t) => Math.exp(t * t), 0, x, 0.25);
  var Si = (x) => integrate((t) => (t === 0 ? 1 : Math.sin(t) / t), 0, x);
  var Ci = (x) =>
    x <= 0
      ? NaN
      : EULER + Math.log(x) + integrate(removable(Math.cos, 0), 0, x);
  var Shi = (x) => integrate((t) => (t === 0 ? 1 : Math.sinh(t) / t), 0, x);
  var Chi = (x) =>
    x <= 0
      ? NaN
      : EULER + Math.log(x) + integrate(removable(Math.cosh, 0), 0, x);
  var Ei = (x) =>
    x === 0
      ? NaN
      : EULER + Math.log(Math.abs(x)) + integrate(removable(Math.exp, 1), 0, x);
  var li = (x) => (x <= 0 || x === 1 ? NaN : Ei(Math.log(x)));
  function dilog(z) {
    if (z > 1) return NaN;
    if (z === 1) return (Math.PI * Math.PI) / 6;
    if (z < -1)
      return -(Math.PI * Math.PI) / 6 - 0.5 * Math.log(-z) ** 2 - dilog(1 / z);
    if (z > 0.5)
      return (
        (Math.PI * Math.PI) / 6 - Math.log(z) * Math.log(1 - z) - dilog(1 - z)
      );
    if (z < -0.5) return -dilog(z / (z - 1)) - 0.5 * Math.log(1 - z) ** 2;
    let total = 0;
    let power2 = z;
    for (let k = 1; k < 200; k += 1) {
      total += power2 / (k * k);
      power2 *= z;
      if (Math.abs(power2) < 1e-18) break;
    }
    return total;
  }
  function fresnel(x) {
    const t = Math.abs(x);
    const sign2 = Math.sign(x);
    if (t < 1.5) {
      const p = (Math.PI / 2) * t * t;
      let c2 = 0;
      let s = 0;
      let term = t;
      for (let k = 0; k < 80; k += 1) {
        if (k > 0) term *= p / k;
        const add3 = term / (2 * k + 1);
        const sgn = k % 4 < 2 ? 1 : -1;
        if (k % 2 === 0) c2 += sgn * add3;
        else s += sgn * add3;
        if (add3 < 1e-17) break;
      }
      return [sign2 * c2, sign2 * s];
    }
    const mul2 = (a, b2) => [
      a[0] * b2[0] - a[1] * b2[1],
      a[0] * b2[1] + a[1] * b2[0],
    ];
    const inv = (b2) => {
      const d2 = b2[0] * b2[0] + b2[1] * b2[1];
      return [b2[0] / d2, -b2[1] / d2];
    };
    const pt2 = Math.PI * t * t;
    let b = [1, -pt2];
    let c = [1e300, 0];
    let d = inv(b);
    let h = d;
    let n = -1;
    for (let k = 2; k < 200; k += 1) {
      n += 2;
      const a = -n * (n + 1);
      b = [b[0] + 4, b[1]];
      d = inv([a * d[0] + b[0], a * d[1] + b[1]]);
      const ic = inv(c);
      c = [b[0] + a * ic[0], b[1] + a * ic[1]];
      const del = mul2(c, d);
      h = mul2(h, del);
      if (Math.abs(del[0] - 1) + Math.abs(del[1]) < 1e-16) break;
    }
    h = mul2([t, -t], h);
    const r = (t * t) % 4;
    const e = [Math.cos((Math.PI / 2) * r), Math.sin((Math.PI / 2) * r)];
    const eh = mul2(e, h);
    const cs = mul2([0.5, 0.5], [1 - eh[0], -eh[1]]);
    return [sign2 * cs[0], sign2 * cs[1]];
  }
  var fresnelS = (x) => fresnel(x)[1];
  var fresnelC = (x) => fresnel(x)[0];
  function besselJ(nu, x) {
    if (x === 0) return nu === 0 ? 1 : Number.isInteger(nu) || nu > 0 ? 0 : NaN;
    if (Number.isInteger(nu)) {
      const N = Math.ceil((Math.abs(nu) + Math.abs(x)) / 2) + 40;
      const h = Math.PI / N;
      let total2 = 0.5 * (1 + Math.cos(nu * Math.PI));
      for (let i = 1; i < N; i += 1)
        total2 += Math.cos(nu * i * h - x * Math.sin(i * h));
      return (total2 * h) / Math.PI;
    }
    let total = 0;
    for (let k = 0; k < 120; k += 1) {
      const term =
        ((-1) ** k * (x / 2) ** (2 * k + nu)) /
        (gamma(k + 1) * gamma(k + nu + 1));
      total += term;
      if (Math.abs(term) < 1e-18 * Math.max(1, Math.abs(total)) && k > x) break;
    }
    return total;
  }
  function lambertW(x) {
    const branch = -1 / Math.E;
    if (x < branch - 1e-16) return NaN;
    if (x === 0) return 0;
    const p = Math.sqrt(Math.max(0, 2 * (Math.E * x + 1)));
    if (p < 1e-3)
      return -1 + p - (p * p) / 3 + (11 / 72) * p ** 3 - (43 / 540) * p ** 4;
    let w = x < 1 ? x * (1 - x) : Math.log(x) - Math.log(Math.log(x) + 1);
    if (x < 0) w = -0.5;
    for (let i = 0; i < 60; i += 1) {
      const e = Math.exp(w);
      const f = w * e - x;
      const next = w - f / (e * (w + 1) - ((w + 2) * f) / (2 * w + 2));
      if (Math.abs(next - w) < 1e-15 * (1 + Math.abs(next))) return next;
      w = next;
    }
    return w;
  }
  function ellipticK(k) {
    if (Math.abs(k) >= 1) return NaN;
    let a = 1;
    let b = Math.sqrt(1 - k * k);
    for (let i = 0; i < 40 && Math.abs(a - b) > 1e-16; i += 1)
      [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
    return Math.PI / (2 * a);
  }
  function mittagLeffler(a, b, z) {
    if (z < 0 && a > 0 && a <= 2) {
      const closed = mittagLefflerOne(a, b, z);
      if (closed !== void 0) return closed;
      if (Math.abs(z) ** (1 / a) > 14) return mittagLefflerAsymptotic(a, b, z);
    }
    return mittagLefflerSeries(a, b, z);
  }
  function mittagLefflerOne(a, b, z) {
    if (a !== 1 || !Number.isInteger(b) || b < 1 || b > 8) return void 0;
    let partial = 0;
    let term = 1;
    for (let k = 0; k < b - 1; k += 1) {
      partial += term;
      term *= z / (k + 1);
    }
    return z ** (1 - b) * (Math.exp(z) - partial);
  }
  function mittagLefflerAsymptotic(a, b, z) {
    let sum2 = 0;
    let previous = Infinity;
    for (let k = 1; k <= 80; k += 1) {
      const term = -(z ** -k) * reciprocalGamma(b - a * k);
      if (term !== 0) {
        if (Math.abs(term) > previous) break;
        previous = Math.abs(term);
      }
      sum2 += term;
    }
    if (a > 1) {
      const r = Math.abs(z) ** (1 / a);
      const theta = Math.PI / a;
      sum2 +=
        (2 / a) *
        r ** (1 - b) *
        Math.exp(r * Math.cos(theta)) *
        Math.cos((1 - b) * theta + r * Math.sin(theta));
    }
    return sum2;
  }
  function lnGammaPositive(x) {
    let shift = 0;
    while (x < 15) {
      shift -= Math.log(x);
      x += 1;
    }
    return (
      shift +
      (x - 0.5) * Math.log(x) -
      x +
      0.9189385332046728 +
      1 / (12 * x) -
      1 / (360 * x ** 3) +
      1 / (1260 * x ** 5)
    );
  }
  function mittagLefflerSeries(a, b, z) {
    const lz = Math.log(Math.abs(z));
    let sum2 = 0;
    let quiet = 0;
    for (let k = 0; k < 2e3; k += 1) {
      const arg = a * k + b;
      let term;
      if (k > 0 && z === 0) term = 0;
      else if (arg > 30) {
        const sgn = z < 0 && k % 2 === 1 ? -1 : 1;
        term = sgn * Math.exp(k * lz - lnGammaPositive(arg));
      } else term = z ** k * reciprocalGamma(arg);
      sum2 += term;
      if (Math.abs(term) <= 1e-17 * Math.max(1, Math.abs(sum2))) {
        quiet += 1;
        if (quiet > 6 && k > 2 * Math.abs(z)) break;
      } else quiet = 0;
    }
    return sum2;
  }
  var L = (s) => `\\left(${s}\\right)`;
  var T = "t_{sf}";
  var U = "u_{sf}";
  var SPECIAL_FUNCTIONS = [
    {
      symbol: "Gamma",
      name: "the gamma function",
      notation: `\\Gamma${L("#1")}`,
      arity: 1,
      evaluate: gamma,
      definitions: [`\\Gamma${L("z")}=${L("z-1")}!`],
      needs: [],
    },
    {
      symbol: "Gamma_r",
      name: "1/\u0393, which is 0 at \u0393's poles",
      notation: `\\frac{1}{\\Gamma${L("#1")}}`,
      arity: 1,
      evaluate: reciprocalGamma,
      definitions: [
        `\\Gamma_{r}${L("z")}=\\left\\{z>0:\\frac{1}{${L("z-1")}!},\\frac{${L("-z")}!\\sin${L("\\pi z")}}{\\pi}\\right\\}`,
      ],
      needs: [],
    },
    {
      symbol: "Beta",
      name: "the beta function B",
      notation: `\\operatorname{Beta}${L("#1,#2")}`,
      arity: 2,
      evaluate: beta,
      definitions: [
        `\\operatorname{Beta}${L("a,b")}=\\frac{\\Gamma${L("a")}\\Gamma${L("b")}}{\\Gamma${L("a+b")}}`,
      ],
      needs: ["Gamma"],
    },
    {
      symbol: "psi",
      name: "the digamma function \u03C8 = \u0393\u2032/\u0393",
      notation: `\\psi${L("#1")}`,
      arity: 1,
      evaluate: digamma,
      definitions: [
        `\\psi${L("z")}=\\frac{d}{dz}\\ln${L("\\left|\\Gamma\\left(z\\right)\\right|")}`,
      ],
      needs: ["Gamma"],
    },
    {
      symbol: "zeta",
      name: "the Riemann zeta function",
      notation: `\\zeta${L("#1")}`,
      arity: 1,
      evaluate: zeta,
      definitions: [
        `\\zeta${L("s")}=\\sum_{n=1}^{9}n^{-s}+\\frac{10^{1-s}}{s-1}+\\frac{10^{-s}}{2}+\\frac{s\\cdot10^{-s-1}}{12}-\\frac{s${L("s+1")}${L("s+2")}10^{-s-3}}{720}+\\frac{s${L("s+1")}${L("s+2")}${L("s+3")}${L("s+4")}10^{-s-5}}{30240}-\\frac{s${L("s+1")}${L("s+2")}${L("s+3")}${L("s+4")}${L("s+5")}${L("s+6")}10^{-s-7}}{1209600}`,
      ],
      needs: [],
      domain: "s > \u22123, s \u2260 1",
    },
    {
      symbol: "erf",
      name: "the error function",
      notation: `\\operatorname{erf}${L("#1")}`,
      arity: 1,
      evaluate: erf,
      definitions: [],
      needs: [],
    },
    {
      symbol: "erfc",
      name: "the complementary error function",
      notation: `\\operatorname{erfc}${L("#1")}`,
      arity: 1,
      evaluate: erfc,
      definitions: [
        `\\operatorname{erfc}${L("z")}=1-\\operatorname{erf}${L("z")}`,
      ],
      needs: [],
    },
    {
      symbol: "erfi",
      name: "the imaginary error function",
      notation: `\\operatorname{erfi}${L("#1")}`,
      arity: 1,
      evaluate: erfi,
      definitions: [
        `\\operatorname{erfi}${L("z")}=\\frac{2}{\\sqrt{\\pi}}\\int_{0}^{z}e^{${T}^{2}}d${T}`,
      ],
      needs: [],
    },
    {
      symbol: "Si",
      name: "the sine integral",
      notation: `\\operatorname{Si}${L("#1")}`,
      arity: 1,
      evaluate: Si,
      definitions: [
        `\\operatorname{Si}${L("z")}=\\int_{0}^{z}\\frac{\\sin${L(T)}}{${T}}d${T}`,
      ],
      needs: [],
    },
    {
      symbol: "Ci",
      name: "the cosine integral",
      notation: `\\operatorname{Ci}${L("#1")}`,
      arity: 1,
      evaluate: Ci,
      definitions: [
        `\\operatorname{Ci}${L("z")}=${EULER}+\\ln${L("z")}+\\int_{0}^{z}\\frac{\\cos${L(T)}-1}{${T}}d${T}`,
      ],
      needs: [],
      domain: "z > 0",
    },
    {
      symbol: "Shi",
      name: "the hyperbolic sine integral",
      notation: `\\operatorname{Shi}${L("#1")}`,
      arity: 1,
      evaluate: Shi,
      definitions: [
        `\\operatorname{Shi}${L("z")}=\\int_{0}^{z}\\frac{\\sinh${L(T)}}{${T}}d${T}`,
      ],
      needs: [],
    },
    {
      symbol: "Chi",
      name: "the hyperbolic cosine integral",
      notation: `\\operatorname{Chi}${L("#1")}`,
      arity: 1,
      evaluate: Chi,
      definitions: [
        `\\operatorname{Chi}${L("z")}=${EULER}+\\ln${L("z")}+\\int_{0}^{z}\\frac{\\cosh${L(T)}-1}{${T}}d${T}`,
      ],
      needs: [],
      domain: "z > 0",
    },
    {
      symbol: "Ei",
      name: "the exponential integral",
      notation: `\\operatorname{Ei}${L("#1")}`,
      arity: 1,
      evaluate: Ei,
      definitions: [
        `\\operatorname{Ei}${L("z")}=${EULER}+\\ln${L("\\left|z\\right|")}+\\int_{0}^{z}\\frac{e^{${T}}-1}{${T}}d${T}`,
      ],
      needs: [],
      domain: "z \u2260 0",
    },
    {
      symbol: "li",
      name: "the logarithmic integral",
      notation: `\\operatorname{li}${L("#1")}`,
      arity: 1,
      evaluate: li,
      definitions: [
        `\\operatorname{li}${L("z")}=\\operatorname{Ei}${L("\\ln" + L("z"))}`,
      ],
      needs: ["Ei"],
      domain: "z > 0, z \u2260 1",
    },
    {
      symbol: "Li_2",
      name: "the dilogarithm",
      notation: `\\operatorname{Li}_{2}${L("#1")}`,
      arity: 1,
      evaluate: dilog,
      definitions: [
        `\\operatorname{Li}_{2}${L("z")}=-\\int_{0}^{z}\\frac{\\ln${L(`1-${T}`)}}{${T}}d${T}`,
      ],
      needs: [],
      domain: "z \u2264 1 (beyond 1 it is complex)",
    },
    {
      symbol: "FresnelS",
      name: "the Fresnel sine integral S",
      notation: `\\operatorname{FresnelS}${L("#1")}`,
      arity: 1,
      evaluate: fresnelS,
      definitions: [
        `\\operatorname{FresnelS}${L("z")}=\\int_{0}^{z}\\sin${L(`\\frac{\\pi ${T}^{2}}{2}`)}d${T}`,
      ],
      needs: [],
    },
    {
      symbol: "FresnelC",
      name: "the Fresnel cosine integral C",
      notation: `\\operatorname{FresnelC}${L("#1")}`,
      arity: 1,
      evaluate: fresnelC,
      definitions: [
        `\\operatorname{FresnelC}${L("z")}=\\int_{0}^{z}\\cos${L(`\\frac{\\pi ${T}^{2}}{2}`)}d${T}`,
      ],
      needs: [],
    },
    {
      symbol: "BesselJ",
      name: "the Bessel function of the first kind J",
      notation: `\\operatorname{BesselJ}${L("#1,#2")}`,
      arity: 2,
      evaluate: besselJ,
      definitions: [
        // Bessel's integral is J_n for whole n only, so any other order is
        // undefined rather than a finite wrong value (2026-11-24 review).
        `\\operatorname{BesselJ}${L("n,z")}=\\left\\{\\operatorname{mod}${L("n,1")}=0:\\frac{1}{\\pi}\\int_{0}^{\\pi}\\cos${L(`n${U}-z\\sin${L(U)}`)}d${U}\\right\\}`,
      ],
      needs: [],
      domain: "whole orders n (Bessel's integral); BesselJ(n, z) is J_n(z)",
    },
    {
      symbol: "W_0",
      name: "the Lambert W function, principal branch W\u2080",
      notation: `W_{0}${L("#1")}`,
      arity: 1,
      evaluate: lambertW,
      definitions: [
        `W_{0}${L("z")}=\\frac{1}{\\pi}\\int_{0}^{\\pi}\\ln${L(`1+\\frac{z\\sin${L(U)}}{${U}}e^{${U}\\cot${L(U)}}`)}d${U}`,
      ],
      needs: [],
      domain: "z \u2265 \u22121/e",
    },
    {
      symbol: "EllipticK",
      name: "the complete elliptic integral of the first kind K",
      notation: `\\operatorname{EllipticK}${L("#1")}`,
      arity: 1,
      evaluate: ellipticK,
      definitions: [
        `\\operatorname{EllipticK}${L("k")}=\\int_{0}^{\\frac{\\pi}{2}}\\frac{1}{\\sqrt{1-k^{2}\\sin^{2}${L(U)}}}d${U}`,
      ],
      needs: [],
      domain: "\u22121 < k < 1",
    },
    {
      symbol: "E_ML",
      name: "the Mittag-Leffler function E_{a,b}",
      notation: `E_{ML}${L("#1,#2,#3")}`,
      arity: 3,
      evaluate: mittagLeffler,
      definitions: [
        `E_{ML}${L("a,b,z")}=\\sum_{k=0}^{100}z^{k}\\Gamma_{r}${L("ak+b")}`,
      ],
      needs: ["Gamma_r"],
      domain: "E_ML(a, b, z) is E_{a,b}(z); |z| up to about 30",
    },
  ];
  var BY_SYMBOL = new Map(SPECIAL_FUNCTIONS.map((f) => [f.symbol, f]));
  function specialFunction(symbol) {
    return BY_SYMBOL.get(symbol);
  }
  var CALL_PATTERNS = SPECIAL_FUNCTIONS.map((f) => {
    const source = f.definitions[0] ?? f.notation;
    const head = source.slice(0, source.indexOf("\\left("));
    const literal = head.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
    return [
      f.symbol,
      new RegExp(String.raw`(?<![a-zA-Z_\\])${literal}\\left\(`),
    ];
  });

  // src/symbolic/evaluate.ts
  var FUNCTIONS = {
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    cot: (x) => 1 / Math.tan(x),
    sec: (x) => 1 / Math.cos(x),
    csc: (x) => 1 / Math.sin(x),
    arcsin: Math.asin,
    arccos: Math.acos,
    arctan: Math.atan,
    arccot: (x) => Math.PI / 2 - Math.atan(x),
    arcsec: (x) => Math.acos(1 / x),
    arccsc: (x) => Math.asin(1 / x),
    sinh: Math.sinh,
    cosh: Math.cosh,
    tanh: Math.tanh,
    // The reciprocal hyperbolics, which the derivative table emits and JavaScript
    // does not provide. Without them a correct derivative of tanh evaluates to
    // NaN and the numeric check passes by never having tested anything.
    coth: (x) => 1 / Math.tanh(x),
    sech: (x) => 1 / Math.cosh(x),
    csch: (x) => 1 / Math.sinh(x),
    arcsinh: Math.asinh,
    arccosh: Math.acosh,
    arctanh: Math.atanh,
    exp: Math.exp,
    ln: Math.log,
    log: Math.log10,
    sqrt: Math.sqrt,
    abs: Math.abs,
    sign: Math.sign,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
  };
  var LANCZOS = [
    0.9999999999998099, 676.5203681218851, -1259.1392167224028,
    771.3234287776531, -176.6150291621406, 12.507343278686905,
    -0.13857109526572012, 9984369578019572e-21, 15056327351493116e-23,
  ];
  function gamma(z) {
    if (z <= 0 && Number.isInteger(z)) return NaN;
    if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
    const w = z - 1;
    const t = w + 7.5;
    let [a] = LANCZOS;
    for (let i = 1; i < LANCZOS.length; i += 1) a += LANCZOS[i] / (w + i);
    return Math.sqrt(2 * Math.PI) * Math.pow(t, w + 0.5) * Math.exp(-t) * a;
  }
  function evaluate(node, bindings) {
    switch (node.type) {
      case "Constant":
        return node.value;
      case "Identifier": {
        if (node.symbol === "pi") return Math.PI;
        if (node.symbol === "e") return Math.E;
        return bindings[node.symbol] ?? NaN;
      }
      case "Negative":
        return -evaluate(node.arg, bindings);
      case "FunctionCall": {
        const fn = FUNCTIONS[node.callee.symbol];
        if (fn !== void 0 && node.args.length === 1)
          return fn(evaluate(node.args[0], bindings));
        const special = specialFunction(node.callee.symbol);
        if (special === void 0 || special.arity !== node.args.length)
          return NaN;
        return special.evaluate(
          ...node.args.map((arg) => evaluate(arg, bindings))
        );
      }
      case "Factorial": {
        const value = evaluate(node.arg, bindings);
        if (Number.isInteger(value)) {
          if (value < 0) return NaN;
          let total = 1;
          for (let i = 2; i <= value; i += 1) total *= i;
          return total;
        }
        return gamma(value + 1);
      }
      case "RepeatedOperator": {
        const start = Math.round(evaluate(node.start, bindings));
        const end = Math.round(evaluate(node.end, bindings));
        if (!Number.isFinite(start) || !Number.isFinite(end)) return NaN;
        const isSum = node.name === "Sum";
        let total = isSum ? 0 : 1;
        for (let i = start; i <= end; i += 1) {
          const value = evaluate(node.expression, {
            ...bindings,
            [node.index.symbol]: i,
          });
          if (isSum) total += value;
          else total *= value;
        }
        return total;
      }
      case "Piecewise": {
        const holds =
          node.condition === true || conditionHolds(node.condition, bindings);
        return evaluate(holds ? node.consequent : node.alternate, bindings);
      }
      case "BinaryOperator": {
        const left = evaluate(node.left, bindings);
        const right = evaluate(node.right, bindings);
        switch (node.name) {
          case "Add":
            return left + right;
          case "Subtract":
            return left - right;
          case "Multiply":
          case "CrossMultiply":
            return left * right;
          case "Divide":
            return left / right;
          case "Exponent":
            return Math.pow(left, right);
        }
        return NaN;
      }
      default:
        return NaN;
    }
  }
  var COMPARE = {
    "<": (a, b) => a < b,
    "<=": (a, b) => a <= b,
    "=": (a, b) => a === b,
    ">=": (a, b) => a >= b,
    ">": (a, b) => a > b,
  };
  function conditionHolds(condition, bindings) {
    const links =
      condition.type === "Comparator"
        ? [[condition.left, condition.operator, condition.right]]
        : condition.type === "ComparatorChain"
          ? condition.symbols.map((symbol, i) => [
              condition.args[i],
              symbol,
              condition.args[i + 1],
            ])
          : [];
    if (links.length === 0) return false;
    return links.every(([left, operator, right]) =>
      (COMPARE[operator] ?? (() => false))(
        evaluate(left, bindings),
        evaluate(right, bindings)
      )
    );
  }

  // node_modules/decimal.js/decimal.mjs
  var EXP_LIMIT = 9e15;
  var MAX_DIGITS = 1e9;
  var NUMERALS = "0123456789abcdef";
  var LN10 =
    "2.3025850929940456840179914546843642076011014886287729760333279009675726096773524802359972050895982983419677840422862486334095254650828067566662873690987816894829072083255546808437998948262331985283935053089653777326288461633662222876982198867465436674744042432743651550489343149393914796194044002221051017141748003688084012647080685567743216228355220114804663715659121373450747856947683463616792101806445070648000277502684916746550586856935673420670581136429224554405758925724208241314695689016758940256776311356919292033376587141660230105703089634572075440370847469940168269282808481184289314848524948644871927809676271275775397027668605952496716674183485704422507197965004714951050492214776567636938662976979522110718264549734772662425709429322582798502585509785265383207606726317164309505995087807523710333101197857547331541421808427543863591778117054309827482385045648019095610299291824318237525357709750539565187697510374970888692180205189339507238539205144634197265287286965110862571492198849978748873771345686209167058";
  var PI =
    "3.1415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679821480865132823066470938446095505822317253594081284811174502841027019385211055596446229489549303819644288109756659334461284756482337867831652712019091456485669234603486104543266482133936072602491412737245870066063155881748815209209628292540917153643678925903600113305305488204665213841469519415116094330572703657595919530921861173819326117931051185480744623799627495673518857527248912279381830119491298336733624406566430860213949463952247371907021798609437027705392171762931767523846748184676694051320005681271452635608277857713427577896091736371787214684409012249534301465495853710507922796892589235420199561121290219608640344181598136297747713099605187072113499999983729780499510597317328160963185950244594553469083026425223082533446850352619311881710100031378387528865875332083814206171776691473035982534904287554687311595628638823537875937519577818577805321712268066130019278766111959092164201989380952572010654858632789";
  var DEFAULTS = {
    // These values must be integers within the stated ranges (inclusive).
    // Most of these values can be changed at run-time using the `Decimal.config` method.
    // The maximum number of significant digits of the result of a calculation or base conversion.
    // E.g. `Decimal.config({ precision: 20 });`
    precision: 20,
    // 1 to MAX_DIGITS
    // The rounding mode used when rounding to `precision`.
    //
    // ROUND_UP         0 Away from zero.
    // ROUND_DOWN       1 Towards zero.
    // ROUND_CEIL       2 Towards +Infinity.
    // ROUND_FLOOR      3 Towards -Infinity.
    // ROUND_HALF_UP    4 Towards nearest neighbour. If equidistant, up.
    // ROUND_HALF_DOWN  5 Towards nearest neighbour. If equidistant, down.
    // ROUND_HALF_EVEN  6 Towards nearest neighbour. If equidistant, towards even neighbour.
    // ROUND_HALF_CEIL  7 Towards nearest neighbour. If equidistant, towards +Infinity.
    // ROUND_HALF_FLOOR 8 Towards nearest neighbour. If equidistant, towards -Infinity.
    //
    // E.g.
    // `Decimal.rounding = 4;`
    // `Decimal.rounding = Decimal.ROUND_HALF_UP;`
    rounding: 4,
    // 0 to 8
    // The modulo mode used when calculating the modulus: a mod n.
    // The quotient (q = a / n) is calculated according to the corresponding rounding mode.
    // The remainder (r) is calculated as: r = a - n * q.
    //
    // UP         0 The remainder is positive if the dividend is negative, else is negative.
    // DOWN       1 The remainder has the same sign as the dividend (JavaScript %).
    // FLOOR      3 The remainder has the same sign as the divisor (Python %).
    // HALF_EVEN  6 The IEEE 754 remainder function.
    // EUCLID     9 Euclidian division. q = sign(n) * floor(a / abs(n)). Always positive.
    //
    // Truncated division (1), floored division (3), the IEEE 754 remainder (6), and Euclidian
    // division (9) are commonly used for the modulus operation. The other rounding modes can also
    // be used, but they may not give useful results.
    modulo: 1,
    // 0 to 9
    // The exponent value at and beneath which `toString` returns exponential notation.
    // JavaScript numbers: -7
    toExpNeg: -7,
    // 0 to -EXP_LIMIT
    // The exponent value at and above which `toString` returns exponential notation.
    // JavaScript numbers: 21
    toExpPos: 21,
    // 0 to EXP_LIMIT
    // The minimum exponent value, beneath which underflow to zero occurs.
    // JavaScript numbers: -324  (5e-324)
    minE: -EXP_LIMIT,
    // -1 to -EXP_LIMIT
    // The maximum exponent value, above which overflow to Infinity occurs.
    // JavaScript numbers: 308  (1.7976931348623157e+308)
    maxE: EXP_LIMIT,
    // 1 to EXP_LIMIT
    // Whether to use cryptographically-secure random number generation, if available.
    crypto: false,
    // true/false
  };
  var inexact;
  var quadrant;
  var external = true;
  var decimalError = "[DecimalError] ";
  var invalidArgument = decimalError + "Invalid argument: ";
  var precisionLimitExceeded = decimalError + "Precision limit exceeded";
  var cryptoUnavailable = decimalError + "crypto unavailable";
  var tag = "[object Decimal]";
  var mathfloor = Math.floor;
  var mathpow = Math.pow;
  var isBinary = /^0b([01]+(\.[01]*)?|\.[01]+)(p[+-]?\d+)?$/i;
  var isHex = /^0x([0-9a-f]+(\.[0-9a-f]*)?|\.[0-9a-f]+)(p[+-]?\d+)?$/i;
  var isOctal = /^0o([0-7]+(\.[0-7]*)?|\.[0-7]+)(p[+-]?\d+)?$/i;
  var isDecimal = /^(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;
  var BASE = 1e7;
  var LOG_BASE = 7;
  var MAX_SAFE_INTEGER = 9007199254740991;
  var LN10_PRECISION = LN10.length - 1;
  var PI_PRECISION = PI.length - 1;
  var P = { toStringTag: tag };
  P.absoluteValue = P.abs = function () {
    var x = new this.constructor(this);
    if (x.s < 0) x.s = 1;
    return finalise(x);
  };
  P.ceil = function () {
    return finalise(new this.constructor(this), this.e + 1, 2);
  };
  P.clampedTo = P.clamp = function (min2, max2) {
    var k,
      x = this,
      Ctor = x.constructor;
    min2 = new Ctor(min2);
    max2 = new Ctor(max2);
    if (!min2.s || !max2.s) return new Ctor(NaN);
    if (min2.gt(max2)) throw Error(invalidArgument + max2);
    k = x.cmp(min2);
    return k < 0 ? min2 : x.cmp(max2) > 0 ? max2 : new Ctor(x);
  };
  P.comparedTo = P.cmp = function (y) {
    var i,
      j,
      xdL,
      ydL,
      x = this,
      xd = x.d,
      yd = (y = new x.constructor(y)).d,
      xs = x.s,
      ys = y.s;
    if (!xd || !yd) {
      return !xs || !ys
        ? NaN
        : xs !== ys
          ? xs
          : xd === yd
            ? 0
            : !xd ^ (xs < 0)
              ? 1
              : -1;
    }
    if (!xd[0] || !yd[0]) return xd[0] ? xs : yd[0] ? -ys : 0;
    if (xs !== ys) return xs;
    if (x.e !== y.e) return (x.e > y.e) ^ (xs < 0) ? 1 : -1;
    xdL = xd.length;
    ydL = yd.length;
    for (i = 0, j = xdL < ydL ? xdL : ydL; i < j; ++i) {
      if (xd[i] !== yd[i]) return (xd[i] > yd[i]) ^ (xs < 0) ? 1 : -1;
    }
    return xdL === ydL ? 0 : (xdL > ydL) ^ (xs < 0) ? 1 : -1;
  };
  P.cosine = P.cos = function () {
    var pr,
      rm,
      x = this,
      Ctor = x.constructor;
    if (!x.d) return new Ctor(NaN);
    if (!x.d[0]) return new Ctor(1);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + Math.max(x.e, x.sd()) + LOG_BASE;
    Ctor.rounding = 1;
    x = cosine(Ctor, toLessThanHalfPi(Ctor, x));
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return finalise(quadrant == 2 || quadrant == 3 ? x.neg() : x, pr, rm, true);
  };
  P.cubeRoot = P.cbrt = function () {
    var e,
      m,
      n,
      r,
      rep,
      s,
      sd,
      t,
      t3,
      t3plusx,
      x = this,
      Ctor = x.constructor;
    if (!x.isFinite() || x.isZero()) return new Ctor(x);
    external = false;
    s = x.s * mathpow(x.s * x, 1 / 3);
    if (!s || Math.abs(s) == 1 / 0) {
      n = digitsToString(x.d);
      e = x.e;
      if ((s = (e - n.length + 1) % 3)) n += s == 1 || s == -2 ? "0" : "00";
      s = mathpow(n, 1 / 3);
      e = mathfloor((e + 1) / 3) - (e % 3 == (e < 0 ? -1 : 2));
      if (s == 1 / 0) {
        n = "5e" + e;
      } else {
        n = s.toExponential();
        n = n.slice(0, n.indexOf("e") + 1) + e;
      }
      r = new Ctor(n);
      r.s = x.s;
    } else {
      r = new Ctor(s.toString());
    }
    sd = (e = Ctor.precision) + 3;
    for (;;) {
      t = r;
      t3 = t.times(t).times(t);
      t3plusx = t3.plus(x);
      r = divide2(t3plusx.plus(x).times(t), t3plusx.plus(t3), sd + 2, 1);
      if (
        digitsToString(t.d).slice(0, sd) ===
        (n = digitsToString(r.d)).slice(0, sd)
      ) {
        n = n.slice(sd - 3, sd + 1);
        if (n == "9999" || (!rep && n == "4999")) {
          if (!rep) {
            finalise(t, e + 1, 0);
            if (t.times(t).times(t).eq(x)) {
              r = t;
              break;
            }
          }
          sd += 4;
          rep = 1;
        } else {
          if (!+n || (!+n.slice(1) && n.charAt(0) == "5")) {
            finalise(r, e + 1, 1);
            m = !r.times(r).times(r).eq(x);
          }
          break;
        }
      }
    }
    external = true;
    return finalise(r, e, Ctor.rounding, m);
  };
  P.decimalPlaces = P.dp = function () {
    var w,
      d = this.d,
      n = NaN;
    if (d) {
      w = d.length - 1;
      n = (w - mathfloor(this.e / LOG_BASE)) * LOG_BASE;
      w = d[w];
      if (w) for (; w % 10 == 0; w /= 10) n--;
      if (n < 0) n = 0;
    }
    return n;
  };
  P.dividedBy = P.div = function (y) {
    return divide2(this, new this.constructor(y));
  };
  P.dividedToIntegerBy = P.divToInt = function (y) {
    var x = this,
      Ctor = x.constructor;
    return finalise(
      divide2(x, new Ctor(y), 0, 1, 1),
      Ctor.precision,
      Ctor.rounding
    );
  };
  P.equals = P.eq = function (y) {
    return this.cmp(y) === 0;
  };
  P.floor = function () {
    return finalise(new this.constructor(this), this.e + 1, 3);
  };
  P.greaterThan = P.gt = function (y) {
    return this.cmp(y) > 0;
  };
  P.greaterThanOrEqualTo = P.gte = function (y) {
    var k = this.cmp(y);
    return k == 1 || k === 0;
  };
  P.hyperbolicCosine = P.cosh = function () {
    var k,
      n,
      pr,
      rm,
      len,
      x = this,
      Ctor = x.constructor,
      one3 = new Ctor(1);
    if (!x.isFinite()) return new Ctor(x.s ? 1 / 0 : NaN);
    if (x.isZero()) return one3;
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + Math.max(x.e, x.sd()) + 4;
    Ctor.rounding = 1;
    len = x.d.length;
    if (len < 32) {
      k = Math.ceil(len / 3);
      n = (1 / tinyPow(4, k)).toString();
    } else {
      k = 16;
      n = "2.3283064365386962890625e-10";
    }
    x = taylorSeries(Ctor, 1, x.times(n), new Ctor(1), true);
    var cosh2_x,
      i = k,
      d8 = new Ctor(8);
    for (; i--; ) {
      cosh2_x = x.times(x);
      x = one3.minus(cosh2_x.times(d8.minus(cosh2_x.times(d8))));
    }
    return finalise(x, (Ctor.precision = pr), (Ctor.rounding = rm), true);
  };
  P.hyperbolicSine = P.sinh = function () {
    var k,
      pr,
      rm,
      len,
      x = this,
      Ctor = x.constructor;
    if (!x.isFinite() || x.isZero()) return new Ctor(x);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + Math.max(x.e, x.sd()) + 4;
    Ctor.rounding = 1;
    len = x.d.length;
    if (len < 3) {
      x = taylorSeries(Ctor, 2, x, x, true);
    } else {
      k = 1.4 * Math.sqrt(len);
      k = k > 16 ? 16 : k | 0;
      x = x.times(1 / tinyPow(5, k));
      x = taylorSeries(Ctor, 2, x, x, true);
      var sinh2_x,
        d5 = new Ctor(5),
        d16 = new Ctor(16),
        d20 = new Ctor(20);
      for (; k--; ) {
        sinh2_x = x.times(x);
        x = x.times(d5.plus(sinh2_x.times(d16.times(sinh2_x).plus(d20))));
      }
    }
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return finalise(x, pr, rm, true);
  };
  P.hyperbolicTangent = P.tanh = function () {
    var pr,
      rm,
      x = this,
      Ctor = x.constructor;
    if (!x.isFinite()) return new Ctor(x.s);
    if (x.isZero()) return new Ctor(x);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + 7;
    Ctor.rounding = 1;
    return divide2(
      x.sinh(),
      x.cosh(),
      (Ctor.precision = pr),
      (Ctor.rounding = rm)
    );
  };
  P.inverseCosine = P.acos = function () {
    var halfPi,
      x = this,
      Ctor = x.constructor,
      k = x.abs().cmp(1),
      pr = Ctor.precision,
      rm = Ctor.rounding;
    if (k !== -1) {
      return k === 0
        ? x.isNeg()
          ? getPi(Ctor, pr, rm)
          : new Ctor(0)
        : new Ctor(NaN);
    }
    if (x.isZero()) return getPi(Ctor, pr + 4, rm).times(0.5);
    Ctor.precision = pr + 6;
    Ctor.rounding = 1;
    x = x.asin();
    halfPi = getPi(Ctor, pr + 4, rm).times(0.5);
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return halfPi.minus(x);
  };
  P.inverseHyperbolicCosine = P.acosh = function () {
    var pr,
      rm,
      x = this,
      Ctor = x.constructor;
    if (x.lte(1)) return new Ctor(x.eq(1) ? 0 : NaN);
    if (!x.isFinite()) return new Ctor(x);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + Math.max(Math.abs(x.e), x.sd()) + 4;
    Ctor.rounding = 1;
    external = false;
    x = x.times(x).minus(1).sqrt().plus(x);
    external = true;
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return x.ln();
  };
  P.inverseHyperbolicSine = P.asinh = function () {
    var pr,
      rm,
      x = this,
      Ctor = x.constructor;
    if (!x.isFinite() || x.isZero()) return new Ctor(x);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + 2 * Math.max(Math.abs(x.e), x.sd()) + 6;
    Ctor.rounding = 1;
    external = false;
    x = x.times(x).plus(1).sqrt().plus(x);
    external = true;
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return x.ln();
  };
  P.inverseHyperbolicTangent = P.atanh = function () {
    var pr,
      rm,
      wpr,
      xsd,
      x = this,
      Ctor = x.constructor;
    if (!x.isFinite()) return new Ctor(NaN);
    if (x.e >= 0)
      return new Ctor(x.abs().eq(1) ? x.s / 0 : x.isZero() ? x : NaN);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    xsd = x.sd();
    if (Math.max(xsd, pr) < 2 * -x.e - 1)
      return finalise(new Ctor(x), pr, rm, true);
    Ctor.precision = wpr = xsd - x.e;
    x = divide2(x.plus(1), new Ctor(1).minus(x), wpr + pr, 1);
    Ctor.precision = pr + 4;
    Ctor.rounding = 1;
    x = x.ln();
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return x.times(0.5);
  };
  P.inverseSine = P.asin = function () {
    var halfPi,
      k,
      pr,
      rm,
      x = this,
      Ctor = x.constructor;
    if (x.isZero()) return new Ctor(x);
    k = x.abs().cmp(1);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    if (k !== -1) {
      if (k === 0) {
        halfPi = getPi(Ctor, pr + 4, rm).times(0.5);
        halfPi.s = x.s;
        return halfPi;
      }
      return new Ctor(NaN);
    }
    Ctor.precision = pr + 6;
    Ctor.rounding = 1;
    x = x.div(new Ctor(1).minus(x.times(x)).sqrt().plus(1)).atan();
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return x.times(2);
  };
  P.inverseTangent = P.atan = function () {
    var i,
      j,
      k,
      n,
      px,
      t,
      r,
      wpr,
      x2,
      x = this,
      Ctor = x.constructor,
      pr = Ctor.precision,
      rm = Ctor.rounding;
    if (!x.isFinite()) {
      if (!x.s) return new Ctor(NaN);
      if (pr + 4 <= PI_PRECISION) {
        r = getPi(Ctor, pr + 4, rm).times(0.5);
        r.s = x.s;
        return r;
      }
    } else if (x.isZero()) {
      return new Ctor(x);
    } else if (x.abs().eq(1) && pr + 4 <= PI_PRECISION) {
      r = getPi(Ctor, pr + 4, rm).times(0.25);
      r.s = x.s;
      return r;
    }
    Ctor.precision = wpr = pr + 10;
    Ctor.rounding = 1;
    k = Math.min(28, (wpr / LOG_BASE + 2) | 0);
    for (i = k; i; --i) x = x.div(x.times(x).plus(1).sqrt().plus(1));
    external = false;
    j = Math.ceil(wpr / LOG_BASE);
    n = 1;
    x2 = x.times(x);
    r = new Ctor(x);
    px = x;
    for (; i !== -1; ) {
      px = px.times(x2);
      t = r.minus(px.div((n += 2)));
      px = px.times(x2);
      r = t.plus(px.div((n += 2)));
      if (r.d[j] !== void 0) for (i = j; r.d[i] === t.d[i] && i--; );
    }
    if (k) r = r.times(2 << (k - 1));
    external = true;
    return finalise(r, (Ctor.precision = pr), (Ctor.rounding = rm), true);
  };
  P.isFinite = function () {
    return !!this.d;
  };
  P.isInteger = P.isInt = function () {
    return !!this.d && mathfloor(this.e / LOG_BASE) > this.d.length - 2;
  };
  P.isNaN = function () {
    return !this.s;
  };
  P.isNegative = P.isNeg = function () {
    return this.s < 0;
  };
  P.isPositive = P.isPos = function () {
    return this.s > 0;
  };
  P.isZero = function () {
    return !!this.d && this.d[0] === 0;
  };
  P.lessThan = P.lt = function (y) {
    return this.cmp(y) < 0;
  };
  P.lessThanOrEqualTo = P.lte = function (y) {
    return this.cmp(y) < 1;
  };
  P.logarithm = P.log = function (base2) {
    var isBase10,
      d,
      denominator,
      k,
      inf,
      num,
      sd,
      r,
      arg = this,
      Ctor = arg.constructor,
      pr = Ctor.precision,
      rm = Ctor.rounding,
      guard = 5;
    if (base2 == null) {
      base2 = new Ctor(10);
      isBase10 = true;
    } else {
      base2 = new Ctor(base2);
      d = base2.d;
      if (base2.s < 0 || !d || !d[0] || base2.eq(1)) return new Ctor(NaN);
      isBase10 = base2.eq(10);
    }
    d = arg.d;
    if (arg.s < 0 || !d || !d[0] || arg.eq(1)) {
      return new Ctor(d && !d[0] ? -1 / 0 : arg.s != 1 ? NaN : d ? 0 : 1 / 0);
    }
    if (isBase10) {
      if (d.length > 1) {
        inf = true;
      } else {
        for (k = d[0]; k % 10 === 0; ) k /= 10;
        inf = k !== 1;
      }
    }
    external = false;
    sd = pr + guard;
    num = naturalLogarithm(arg, sd);
    denominator = isBase10
      ? getLn10(Ctor, sd + 10)
      : naturalLogarithm(base2, sd);
    r = divide2(num, denominator, sd, 1);
    if (checkRoundingDigits(r.d, (k = pr), rm)) {
      do {
        sd += 10;
        num = naturalLogarithm(arg, sd);
        denominator = isBase10
          ? getLn10(Ctor, sd + 10)
          : naturalLogarithm(base2, sd);
        r = divide2(num, denominator, sd, 1);
        if (!inf) {
          if (+digitsToString(r.d).slice(k + 1, k + 15) + 1 == 1e14) {
            r = finalise(r, pr + 1, 0);
          }
          break;
        }
      } while (checkRoundingDigits(r.d, (k += 10), rm));
    }
    external = true;
    return finalise(r, pr, rm);
  };
  P.minus = P.sub = function (y) {
    var d,
      e,
      i,
      j,
      k,
      len,
      pr,
      rm,
      xd,
      xe,
      xLTy,
      yd,
      x = this,
      Ctor = x.constructor;
    y = new Ctor(y);
    if (!x.d || !y.d) {
      if (!x.s || !y.s) y = new Ctor(NaN);
      else if (x.d) y.s = -y.s;
      else y = new Ctor(y.d || x.s !== y.s ? x : NaN);
      return y;
    }
    if (x.s != y.s) {
      y.s = -y.s;
      return x.plus(y);
    }
    xd = x.d;
    yd = y.d;
    pr = Ctor.precision;
    rm = Ctor.rounding;
    if (!xd[0] || !yd[0]) {
      if (yd[0]) y.s = -y.s;
      else if (xd[0]) y = new Ctor(x);
      else return new Ctor(rm === 3 ? -0 : 0);
      return external ? finalise(y, pr, rm) : y;
    }
    e = mathfloor(y.e / LOG_BASE);
    xe = mathfloor(x.e / LOG_BASE);
    xd = xd.slice();
    k = xe - e;
    if (k) {
      xLTy = k < 0;
      if (xLTy) {
        d = xd;
        k = -k;
        len = yd.length;
      } else {
        d = yd;
        e = xe;
        len = xd.length;
      }
      i = Math.max(Math.ceil(pr / LOG_BASE), len) + 2;
      if (k > i) {
        k = i;
        d.length = 1;
      }
      d.reverse();
      for (i = k; i--; ) d.push(0);
      d.reverse();
    } else {
      i = xd.length;
      len = yd.length;
      xLTy = i < len;
      if (xLTy) len = i;
      for (i = 0; i < len; i++) {
        if (xd[i] != yd[i]) {
          xLTy = xd[i] < yd[i];
          break;
        }
      }
      k = 0;
    }
    if (xLTy) {
      d = xd;
      xd = yd;
      yd = d;
      y.s = -y.s;
    }
    len = xd.length;
    for (i = yd.length - len; i > 0; --i) xd[len++] = 0;
    for (i = yd.length; i > k; ) {
      if (xd[--i] < yd[i]) {
        for (j = i; j && xd[--j] === 0; ) xd[j] = BASE - 1;
        --xd[j];
        xd[i] += BASE;
      }
      xd[i] -= yd[i];
    }
    for (; xd[--len] === 0; ) xd.pop();
    for (; xd[0] === 0; xd.shift()) --e;
    if (!xd[0]) return new Ctor(rm === 3 ? -0 : 0);
    y.d = xd;
    y.e = getBase10Exponent(xd, e);
    return external ? finalise(y, pr, rm) : y;
  };
  P.modulo = P.mod = function (y) {
    var q,
      x = this,
      Ctor = x.constructor;
    y = new Ctor(y);
    if (!x.d || !y.s || (y.d && !y.d[0])) return new Ctor(NaN);
    if (!y.d || (x.d && !x.d[0])) {
      return finalise(new Ctor(x), Ctor.precision, Ctor.rounding);
    }
    external = false;
    if (Ctor.modulo == 9) {
      q = divide2(x, y.abs(), 0, 3, 1);
      q.s *= y.s;
    } else {
      q = divide2(x, y, 0, Ctor.modulo, 1);
    }
    q = q.times(y);
    external = true;
    return x.minus(q);
  };
  P.naturalExponential = P.exp = function () {
    return naturalExponential(this);
  };
  P.naturalLogarithm = P.ln = function () {
    return naturalLogarithm(this);
  };
  P.negated = P.neg = function () {
    var x = new this.constructor(this);
    x.s = -x.s;
    return finalise(x);
  };
  P.plus = P.add = function (y) {
    var carry,
      d,
      e,
      i,
      k,
      len,
      pr,
      rm,
      xd,
      yd,
      x = this,
      Ctor = x.constructor;
    y = new Ctor(y);
    if (!x.d || !y.d) {
      if (!x.s || !y.s) y = new Ctor(NaN);
      else if (!x.d) y = new Ctor(y.d || x.s === y.s ? x : NaN);
      return y;
    }
    if (x.s != y.s) {
      y.s = -y.s;
      return x.minus(y);
    }
    xd = x.d;
    yd = y.d;
    pr = Ctor.precision;
    rm = Ctor.rounding;
    if (!xd[0] || !yd[0]) {
      if (!yd[0]) y = new Ctor(x);
      return external ? finalise(y, pr, rm) : y;
    }
    k = mathfloor(x.e / LOG_BASE);
    e = mathfloor(y.e / LOG_BASE);
    xd = xd.slice();
    i = k - e;
    if (i) {
      if (i < 0) {
        d = xd;
        i = -i;
        len = yd.length;
      } else {
        d = yd;
        e = k;
        len = xd.length;
      }
      k = Math.ceil(pr / LOG_BASE);
      len = k > len ? k + 1 : len + 1;
      if (i > len) {
        i = len;
        d.length = 1;
      }
      d.reverse();
      for (; i--; ) d.push(0);
      d.reverse();
    }
    len = xd.length;
    i = yd.length;
    if (len - i < 0) {
      i = len;
      d = yd;
      yd = xd;
      xd = d;
    }
    for (carry = 0; i; ) {
      carry = ((xd[--i] = xd[i] + yd[i] + carry) / BASE) | 0;
      xd[i] %= BASE;
    }
    if (carry) {
      xd.unshift(carry);
      ++e;
    }
    for (len = xd.length; xd[--len] == 0; ) xd.pop();
    y.d = xd;
    y.e = getBase10Exponent(xd, e);
    return external ? finalise(y, pr, rm) : y;
  };
  P.precision = P.sd = function (z) {
    var k,
      x = this;
    if (z !== void 0 && z !== !!z && z !== 1 && z !== 0)
      throw Error(invalidArgument + z);
    if (x.d) {
      k = getPrecision(x.d);
      if (z && x.e + 1 > k) k = x.e + 1;
    } else {
      k = NaN;
    }
    return k;
  };
  P.round = function () {
    var x = this,
      Ctor = x.constructor;
    return finalise(new Ctor(x), x.e + 1, Ctor.rounding);
  };
  P.sine = P.sin = function () {
    var pr,
      rm,
      x = this,
      Ctor = x.constructor;
    if (!x.isFinite()) return new Ctor(NaN);
    if (x.isZero()) return new Ctor(x);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + Math.max(x.e, x.sd()) + LOG_BASE;
    Ctor.rounding = 1;
    x = sine(Ctor, toLessThanHalfPi(Ctor, x));
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return finalise(quadrant > 2 ? x.neg() : x, pr, rm, true);
  };
  P.squareRoot = P.sqrt = function () {
    var m,
      n,
      sd,
      r,
      rep,
      t,
      x = this,
      d = x.d,
      e = x.e,
      s = x.s,
      Ctor = x.constructor;
    if (s !== 1 || !d || !d[0]) {
      return new Ctor(!s || (s < 0 && (!d || d[0])) ? NaN : d ? x : 1 / 0);
    }
    external = false;
    s = Math.sqrt(+x);
    if (s == 0 || s == 1 / 0) {
      n = digitsToString(d);
      if ((n.length + e) % 2 == 0) n += "0";
      s = Math.sqrt(n);
      e = mathfloor((e + 1) / 2) - (e < 0 || e % 2);
      if (s == 1 / 0) {
        n = "5e" + e;
      } else {
        n = s.toExponential();
        n = n.slice(0, n.indexOf("e") + 1) + e;
      }
      r = new Ctor(n);
    } else {
      r = new Ctor(s.toString());
    }
    sd = (e = Ctor.precision) + 3;
    for (;;) {
      t = r;
      r = t.plus(divide2(x, t, sd + 2, 1)).times(0.5);
      if (
        digitsToString(t.d).slice(0, sd) ===
        (n = digitsToString(r.d)).slice(0, sd)
      ) {
        n = n.slice(sd - 3, sd + 1);
        if (n == "9999" || (!rep && n == "4999")) {
          if (!rep) {
            finalise(t, e + 1, 0);
            if (t.times(t).eq(x)) {
              r = t;
              break;
            }
          }
          sd += 4;
          rep = 1;
        } else {
          if (!+n || (!+n.slice(1) && n.charAt(0) == "5")) {
            finalise(r, e + 1, 1);
            m = !r.times(r).eq(x);
          }
          break;
        }
      }
    }
    external = true;
    return finalise(r, e, Ctor.rounding, m);
  };
  P.tangent = P.tan = function () {
    var pr,
      rm,
      x = this,
      Ctor = x.constructor;
    if (!x.isFinite()) return new Ctor(NaN);
    if (x.isZero()) return new Ctor(x);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + 10;
    Ctor.rounding = 1;
    x = x.sin();
    x.s = 1;
    x = divide2(x, new Ctor(1).minus(x.times(x)).sqrt(), pr + 10, 0);
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return finalise(quadrant == 2 || quadrant == 4 ? x.neg() : x, pr, rm, true);
  };
  P.times = P.mul = function (y) {
    var carry,
      e,
      i,
      k,
      r,
      rL,
      t,
      xdL,
      ydL,
      x = this,
      Ctor = x.constructor,
      xd = x.d,
      yd = (y = new Ctor(y)).d;
    y.s *= x.s;
    if (!xd || !xd[0] || !yd || !yd[0]) {
      return new Ctor(
        !y.s || (xd && !xd[0] && !yd) || (yd && !yd[0] && !xd)
          ? NaN
          : !xd || !yd
            ? y.s / 0
            : y.s * 0
      );
    }
    e = mathfloor(x.e / LOG_BASE) + mathfloor(y.e / LOG_BASE);
    xdL = xd.length;
    ydL = yd.length;
    if (xdL < ydL) {
      r = xd;
      xd = yd;
      yd = r;
      rL = xdL;
      xdL = ydL;
      ydL = rL;
    }
    r = [];
    rL = xdL + ydL;
    for (i = rL; i--; ) r.push(0);
    for (i = ydL; --i >= 0; ) {
      carry = 0;
      for (k = xdL + i; k > i; ) {
        t = r[k] + yd[i] * xd[k - i - 1] + carry;
        r[k--] = t % BASE | 0;
        carry = (t / BASE) | 0;
      }
      r[k] = (r[k] + carry) % BASE | 0;
    }
    for (; !r[--rL]; ) r.pop();
    if (carry) ++e;
    else r.shift();
    y.d = r;
    y.e = getBase10Exponent(r, e);
    return external ? finalise(y, Ctor.precision, Ctor.rounding) : y;
  };
  P.toBinary = function (sd, rm) {
    return toStringBinary(this, 2, sd, rm);
  };
  P.toDecimalPlaces = P.toDP = function (dp, rm) {
    var x = this,
      Ctor = x.constructor;
    x = new Ctor(x);
    if (dp === void 0) return x;
    checkInt32(dp, 0, MAX_DIGITS);
    if (rm === void 0) rm = Ctor.rounding;
    else checkInt32(rm, 0, 8);
    return finalise(x, dp + x.e + 1, rm);
  };
  P.toExponential = function (dp, rm) {
    var str,
      x = this,
      Ctor = x.constructor;
    if (dp === void 0) {
      str = finiteToString(x, true);
    } else {
      checkInt32(dp, 0, MAX_DIGITS);
      if (rm === void 0) rm = Ctor.rounding;
      else checkInt32(rm, 0, 8);
      x = finalise(new Ctor(x), dp + 1, rm);
      str = finiteToString(x, true, dp + 1);
    }
    return x.isNeg() && !x.isZero() ? "-" + str : str;
  };
  P.toFixed = function (dp, rm) {
    var str,
      y,
      x = this,
      Ctor = x.constructor;
    if (dp === void 0) {
      str = finiteToString(x);
    } else {
      checkInt32(dp, 0, MAX_DIGITS);
      if (rm === void 0) rm = Ctor.rounding;
      else checkInt32(rm, 0, 8);
      y = finalise(new Ctor(x), dp + x.e + 1, rm);
      str = finiteToString(y, false, dp + y.e + 1);
    }
    return x.isNeg() && !x.isZero() ? "-" + str : str;
  };
  P.toFraction = function (maxD) {
    var d,
      d0,
      d1,
      d2,
      e,
      k,
      n,
      n0,
      n1,
      pr,
      q,
      r,
      x = this,
      xd = x.d,
      Ctor = x.constructor;
    if (!xd) return new Ctor(x);
    n1 = d0 = new Ctor(1);
    d1 = n0 = new Ctor(0);
    d = new Ctor(d1);
    e = d.e = getPrecision(xd) - x.e - 1;
    k = e % LOG_BASE;
    d.d[0] = mathpow(10, k < 0 ? LOG_BASE + k : k);
    if (maxD == null) {
      maxD = e > 0 ? d : n1;
    } else {
      n = new Ctor(maxD);
      if (!n.isInt() || n.lt(n1)) throw Error(invalidArgument + n);
      maxD = n.gt(d) ? (e > 0 ? d : n1) : n;
    }
    external = false;
    n = new Ctor(digitsToString(xd));
    pr = Ctor.precision;
    Ctor.precision = e = xd.length * LOG_BASE * 2;
    for (;;) {
      q = divide2(n, d, 0, 1, 1);
      d2 = d0.plus(q.times(d1));
      if (d2.cmp(maxD) == 1) break;
      d0 = d1;
      d1 = d2;
      d2 = n1;
      n1 = n0.plus(q.times(d2));
      n0 = d2;
      d2 = d;
      d = n.minus(q.times(d2));
      n = d2;
    }
    d2 = divide2(maxD.minus(d0), d1, 0, 1, 1);
    n0 = n0.plus(d2.times(n1));
    d0 = d0.plus(d2.times(d1));
    n0.s = n1.s = x.s;
    r =
      divide2(n1, d1, e, 1)
        .minus(x)
        .abs()
        .cmp(divide2(n0, d0, e, 1).minus(x).abs()) < 1
        ? [n1, d1]
        : [n0, d0];
    Ctor.precision = pr;
    external = true;
    return r;
  };
  P.toHexadecimal = P.toHex = function (sd, rm) {
    return toStringBinary(this, 16, sd, rm);
  };
  P.toNearest = function (y, rm) {
    var x = this,
      Ctor = x.constructor;
    x = new Ctor(x);
    if (y == null) {
      if (!x.d) return x;
      y = new Ctor(1);
      rm = Ctor.rounding;
    } else {
      y = new Ctor(y);
      if (rm === void 0) {
        rm = Ctor.rounding;
      } else {
        checkInt32(rm, 0, 8);
      }
      if (!x.d) return y.s ? x : y;
      if (!y.d) {
        if (y.s) y.s = x.s;
        return y;
      }
    }
    if (y.d[0]) {
      external = false;
      x = divide2(x, y, 0, rm, 1).times(y);
      external = true;
      finalise(x);
    } else {
      y.s = x.s;
      x = y;
    }
    return x;
  };
  P.toNumber = function () {
    return +this;
  };
  P.toOctal = function (sd, rm) {
    return toStringBinary(this, 8, sd, rm);
  };
  P.toPower = P.pow = function (y) {
    var e,
      k,
      pr,
      r,
      rm,
      s,
      x = this,
      Ctor = x.constructor,
      yn = +(y = new Ctor(y));
    if (!x.d || !y.d || !x.d[0] || !y.d[0]) return new Ctor(mathpow(+x, yn));
    x = new Ctor(x);
    if (x.eq(1)) return x;
    pr = Ctor.precision;
    rm = Ctor.rounding;
    if (y.eq(1)) return finalise(x, pr, rm);
    e = mathfloor(y.e / LOG_BASE);
    if (e >= y.d.length - 1 && (k = yn < 0 ? -yn : yn) <= MAX_SAFE_INTEGER) {
      r = intPow(Ctor, x, k, pr);
      return y.s < 0 ? new Ctor(1).div(r) : finalise(r, pr, rm);
    }
    s = x.s;
    if (s < 0) {
      if (e < y.d.length - 1) return new Ctor(NaN);
      if ((y.d[e] & 1) == 0) s = 1;
      if (x.e == 0 && x.d[0] == 1 && x.d.length == 1) {
        x.s = s;
        return x;
      }
    }
    k = mathpow(+x, yn);
    e =
      k == 0 || !isFinite(k)
        ? mathfloor(
            yn * (Math.log("0." + digitsToString(x.d)) / Math.LN10 + x.e + 1)
          )
        : new Ctor(k + "").e;
    if (e > Ctor.maxE + 1 || e < Ctor.minE - 1)
      return new Ctor(e > 0 ? s / 0 : 0);
    external = false;
    Ctor.rounding = x.s = 1;
    k = Math.min(12, (e + "").length);
    r = naturalExponential(y.times(naturalLogarithm(x, pr + k)), pr);
    if (r.d) {
      r = finalise(r, pr + 5, 1);
      if (checkRoundingDigits(r.d, pr, rm)) {
        e = pr + 10;
        r = finalise(
          naturalExponential(y.times(naturalLogarithm(x, e + k)), e),
          e + 5,
          1
        );
        if (+digitsToString(r.d).slice(pr + 1, pr + 15) + 1 == 1e14) {
          r = finalise(r, pr + 1, 0);
        }
      }
    }
    r.s = s;
    external = true;
    Ctor.rounding = rm;
    return finalise(r, pr, rm);
  };
  P.toPrecision = function (sd, rm) {
    var str,
      x = this,
      Ctor = x.constructor;
    if (sd === void 0) {
      str = finiteToString(x, x.e <= Ctor.toExpNeg || x.e >= Ctor.toExpPos);
    } else {
      checkInt32(sd, 1, MAX_DIGITS);
      if (rm === void 0) rm = Ctor.rounding;
      else checkInt32(rm, 0, 8);
      x = finalise(new Ctor(x), sd, rm);
      str = finiteToString(x, sd <= x.e || x.e <= Ctor.toExpNeg, sd);
    }
    return x.isNeg() && !x.isZero() ? "-" + str : str;
  };
  P.toSignificantDigits = P.toSD = function (sd, rm) {
    var x = this,
      Ctor = x.constructor;
    if (sd === void 0) {
      sd = Ctor.precision;
      rm = Ctor.rounding;
    } else {
      checkInt32(sd, 1, MAX_DIGITS);
      if (rm === void 0) rm = Ctor.rounding;
      else checkInt32(rm, 0, 8);
    }
    return finalise(new Ctor(x), sd, rm);
  };
  P.toString = function () {
    var x = this,
      Ctor = x.constructor,
      str = finiteToString(x, x.e <= Ctor.toExpNeg || x.e >= Ctor.toExpPos);
    return x.isNeg() && !x.isZero() ? "-" + str : str;
  };
  P.truncated = P.trunc = function () {
    return finalise(new this.constructor(this), this.e + 1, 1);
  };
  P.valueOf = P.toJSON = function () {
    var x = this,
      Ctor = x.constructor,
      str = finiteToString(x, x.e <= Ctor.toExpNeg || x.e >= Ctor.toExpPos);
    return x.isNeg() ? "-" + str : str;
  };
  function digitsToString(d) {
    var i,
      k,
      ws,
      indexOfLastWord = d.length - 1,
      str = "",
      w = d[0];
    if (indexOfLastWord > 0) {
      str += w;
      for (i = 1; i < indexOfLastWord; i++) {
        ws = d[i] + "";
        k = LOG_BASE - ws.length;
        if (k) str += getZeroString(k);
        str += ws;
      }
      w = d[i];
      ws = w + "";
      k = LOG_BASE - ws.length;
      if (k) str += getZeroString(k);
    } else if (w === 0) {
      return "0";
    }
    for (; w % 10 === 0; ) w /= 10;
    return str + w;
  }
  function checkInt32(i, min2, max2) {
    if (i !== ~~i || i < min2 || i > max2) {
      throw Error(invalidArgument + i);
    }
  }
  function checkRoundingDigits(d, i, rm, repeating) {
    var di, k, r, rd;
    for (k = d[0]; k >= 10; k /= 10) --i;
    if (--i < 0) {
      i += LOG_BASE;
      di = 0;
    } else {
      di = Math.ceil((i + 1) / LOG_BASE);
      i %= LOG_BASE;
    }
    k = mathpow(10, LOG_BASE - i);
    rd = d[di] % k | 0;
    if (repeating == null) {
      if (i < 3) {
        if (i == 0) rd = (rd / 100) | 0;
        else if (i == 1) rd = (rd / 10) | 0;
        r =
          (rm < 4 && rd == 99999) ||
          (rm > 3 && rd == 49999) ||
          rd == 5e4 ||
          rd == 0;
      } else {
        r =
          (((rm < 4 && rd + 1 == k) || (rm > 3 && rd + 1 == k / 2)) &&
            ((d[di + 1] / k / 100) | 0) == mathpow(10, i - 2) - 1) ||
          ((rd == k / 2 || rd == 0) && ((d[di + 1] / k / 100) | 0) == 0);
      }
    } else {
      if (i < 4) {
        if (i == 0) rd = (rd / 1e3) | 0;
        else if (i == 1) rd = (rd / 100) | 0;
        else if (i == 2) rd = (rd / 10) | 0;
        r =
          ((repeating || rm < 4) && rd == 9999) ||
          (!repeating && rm > 3 && rd == 4999);
      } else {
        r =
          (((repeating || rm < 4) && rd + 1 == k) ||
            (!repeating && rm > 3 && rd + 1 == k / 2)) &&
          ((d[di + 1] / k / 1e3) | 0) == mathpow(10, i - 3) - 1;
      }
    }
    return r;
  }
  function convertBase(str, baseIn, baseOut) {
    var j,
      arr = [0],
      arrL,
      i = 0,
      strL = str.length;
    for (; i < strL; ) {
      for (arrL = arr.length; arrL--; ) arr[arrL] *= baseIn;
      arr[0] += NUMERALS.indexOf(str.charAt(i++));
      for (j = 0; j < arr.length; j++) {
        if (arr[j] > baseOut - 1) {
          if (arr[j + 1] === void 0) arr[j + 1] = 0;
          arr[j + 1] += (arr[j] / baseOut) | 0;
          arr[j] %= baseOut;
        }
      }
    }
    return arr.reverse();
  }
  function cosine(Ctor, x) {
    var k, len, y;
    if (x.isZero()) return x;
    len = x.d.length;
    if (len < 32) {
      k = Math.ceil(len / 3);
      y = (1 / tinyPow(4, k)).toString();
    } else {
      k = 16;
      y = "2.3283064365386962890625e-10";
    }
    Ctor.precision += k;
    x = taylorSeries(Ctor, 1, x.times(y), new Ctor(1));
    for (var i = k; i--; ) {
      var cos2x = x.times(x);
      x = cos2x.times(cos2x).minus(cos2x).times(8).plus(1);
    }
    Ctor.precision -= k;
    return x;
  }
  var divide2 = /* @__PURE__ */ (function () {
    function multiplyInteger(x, k, base2) {
      var temp,
        carry = 0,
        i = x.length;
      for (x = x.slice(); i--; ) {
        temp = x[i] * k + carry;
        x[i] = temp % base2 | 0;
        carry = (temp / base2) | 0;
      }
      if (carry) x.unshift(carry);
      return x;
    }
    function compare(a, b, aL, bL) {
      var i, r;
      if (aL != bL) {
        r = aL > bL ? 1 : -1;
      } else {
        for (i = r = 0; i < aL; i++) {
          if (a[i] != b[i]) {
            r = a[i] > b[i] ? 1 : -1;
            break;
          }
        }
      }
      return r;
    }
    function subtract2(a, b, aL, base2) {
      var i = 0;
      for (; aL--; ) {
        a[aL] -= i;
        i = a[aL] < b[aL] ? 1 : 0;
        a[aL] = i * base2 + a[aL] - b[aL];
      }
      for (; !a[0] && a.length > 1; ) a.shift();
    }
    return function (x, y, pr, rm, dp, base2) {
      var cmp,
        e,
        i,
        k,
        logBase,
        more,
        prod,
        prodL,
        q,
        qd,
        rem,
        remL,
        rem0,
        sd,
        t,
        xi,
        xL,
        yd0,
        yL,
        yz,
        Ctor = x.constructor,
        sign2 = x.s == y.s ? 1 : -1,
        xd = x.d,
        yd = y.d;
      if (!xd || !xd[0] || !yd || !yd[0]) {
        return new Ctor(
          // Return NaN if either NaN, or both Infinity or 0.
          !x.s || !y.s || (xd ? yd && xd[0] == yd[0] : !yd)
            ? NaN
            : // Return ±0 if x is 0 or y is ±Infinity, or return ±Infinity as y is 0.
              (xd && xd[0] == 0) || !yd
              ? sign2 * 0
              : sign2 / 0
        );
      }
      if (base2) {
        logBase = 1;
        e = x.e - y.e;
      } else {
        base2 = BASE;
        logBase = LOG_BASE;
        e = mathfloor(x.e / logBase) - mathfloor(y.e / logBase);
      }
      yL = yd.length;
      xL = xd.length;
      q = new Ctor(sign2);
      qd = q.d = [];
      for (i = 0; yd[i] == (xd[i] || 0); i++);
      if (yd[i] > (xd[i] || 0)) e--;
      if (pr == null) {
        sd = pr = Ctor.precision;
        rm = Ctor.rounding;
      } else if (dp) {
        sd = pr + (x.e - y.e) + 1;
      } else {
        sd = pr;
      }
      if (sd < 0) {
        qd.push(1);
        more = true;
      } else {
        sd = (sd / logBase + 2) | 0;
        i = 0;
        if (yL == 1) {
          k = 0;
          yd = yd[0];
          sd++;
          for (; (i < xL || k) && sd--; i++) {
            t = k * base2 + (xd[i] || 0);
            qd[i] = (t / yd) | 0;
            k = t % yd | 0;
          }
          more = k || i < xL;
        } else {
          k = (base2 / (yd[0] + 1)) | 0;
          if (k > 1) {
            yd = multiplyInteger(yd, k, base2);
            xd = multiplyInteger(xd, k, base2);
            yL = yd.length;
            xL = xd.length;
          }
          xi = yL;
          rem = xd.slice(0, yL);
          remL = rem.length;
          for (; remL < yL; ) rem[remL++] = 0;
          yz = yd.slice();
          yz.unshift(0);
          yd0 = yd[0];
          if (yd[1] >= base2 / 2) ++yd0;
          do {
            k = 0;
            cmp = compare(yd, rem, yL, remL);
            if (cmp < 0) {
              rem0 = rem[0];
              if (yL != remL) rem0 = rem0 * base2 + (rem[1] || 0);
              k = (rem0 / yd0) | 0;
              if (k > 1) {
                if (k >= base2) k = base2 - 1;
                prod = multiplyInteger(yd, k, base2);
                prodL = prod.length;
                remL = rem.length;
                cmp = compare(prod, rem, prodL, remL);
                if (cmp == 1) {
                  k--;
                  subtract2(prod, yL < prodL ? yz : yd, prodL, base2);
                }
              } else {
                if (k == 0) cmp = k = 1;
                prod = yd.slice();
              }
              prodL = prod.length;
              if (prodL < remL) prod.unshift(0);
              subtract2(rem, prod, remL, base2);
              if (cmp == -1) {
                remL = rem.length;
                cmp = compare(yd, rem, yL, remL);
                if (cmp < 1) {
                  k++;
                  subtract2(rem, yL < remL ? yz : yd, remL, base2);
                }
              }
              remL = rem.length;
            } else if (cmp === 0) {
              k++;
              rem = [0];
            }
            qd[i++] = k;
            if (cmp && rem[0]) {
              rem[remL++] = xd[xi] || 0;
            } else {
              rem = [xd[xi]];
              remL = 1;
            }
          } while ((xi++ < xL || rem[0] !== void 0) && sd--);
          more = rem[0] !== void 0;
        }
        if (!qd[0]) qd.shift();
      }
      if (logBase == 1) {
        q.e = e;
        inexact = more;
      } else {
        for (i = 1, k = qd[0]; k >= 10; k /= 10) i++;
        q.e = i + e * logBase - 1;
        finalise(q, dp ? pr + q.e + 1 : pr, rm, more);
      }
      return q;
    };
  })();
  function finalise(x, sd, rm, isTruncated) {
    var digits,
      i,
      j,
      k,
      rd,
      roundUp,
      w,
      xd,
      xdi,
      Ctor = x.constructor;
    out: if (sd != null) {
      xd = x.d;
      if (!xd) return x;
      for (digits = 1, k = xd[0]; k >= 10; k /= 10) digits++;
      i = sd - digits;
      if (i < 0) {
        i += LOG_BASE;
        j = sd;
        w = xd[(xdi = 0)];
        rd = (w / mathpow(10, digits - j - 1)) % 10 | 0;
      } else {
        xdi = Math.ceil((i + 1) / LOG_BASE);
        k = xd.length;
        if (xdi >= k) {
          if (isTruncated) {
            for (; k++ <= xdi; ) xd.push(0);
            w = rd = 0;
            digits = 1;
            i %= LOG_BASE;
            j = i - LOG_BASE + 1;
          } else {
            break out;
          }
        } else {
          w = k = xd[xdi];
          for (digits = 1; k >= 10; k /= 10) digits++;
          i %= LOG_BASE;
          j = i - LOG_BASE + digits;
          rd = j < 0 ? 0 : (w / mathpow(10, digits - j - 1)) % 10 | 0;
        }
      }
      isTruncated =
        isTruncated ||
        sd < 0 ||
        xd[xdi + 1] !== void 0 ||
        (j < 0 ? w : w % mathpow(10, digits - j - 1));
      roundUp =
        rm < 4
          ? (rd || isTruncated) && (rm == 0 || rm == (x.s < 0 ? 3 : 2))
          : rd > 5 ||
            (rd == 5 &&
              (rm == 4 ||
                isTruncated ||
                (rm == 6 && // Check whether the digit to the left of the rounding digit is odd.
                  (i > 0
                    ? j > 0
                      ? w / mathpow(10, digits - j)
                      : 0
                    : xd[xdi - 1]) %
                    10 &
                    1) ||
                rm == (x.s < 0 ? 8 : 7)));
      if (sd < 1 || !xd[0]) {
        xd.length = 0;
        if (roundUp) {
          sd -= x.e + 1;
          xd[0] = mathpow(10, (LOG_BASE - (sd % LOG_BASE)) % LOG_BASE);
          x.e = -sd || 0;
        } else {
          xd[0] = x.e = 0;
        }
        return x;
      }
      if (i == 0) {
        xd.length = xdi;
        k = 1;
        xdi--;
      } else {
        xd.length = xdi + 1;
        k = mathpow(10, LOG_BASE - i);
        xd[xdi] =
          j > 0 ? ((w / mathpow(10, digits - j)) % mathpow(10, j) | 0) * k : 0;
      }
      if (roundUp) {
        for (;;) {
          if (xdi == 0) {
            for (i = 1, j = xd[0]; j >= 10; j /= 10) i++;
            j = xd[0] += k;
            for (k = 1; j >= 10; j /= 10) k++;
            if (i != k) {
              x.e++;
              if (xd[0] == BASE) xd[0] = 1;
            }
            break;
          } else {
            xd[xdi] += k;
            if (xd[xdi] != BASE) break;
            xd[xdi--] = 0;
            k = 1;
          }
        }
      }
      for (i = xd.length; xd[--i] === 0; ) xd.pop();
    }
    if (external) {
      if (x.e > Ctor.maxE) {
        x.d = null;
        x.e = NaN;
      } else if (x.e < Ctor.minE) {
        x.e = 0;
        x.d = [0];
      }
    }
    return x;
  }
  function finiteToString(x, isExp, sd) {
    if (!x.isFinite()) return nonFiniteToString(x);
    var k,
      e = x.e,
      str = digitsToString(x.d),
      len = str.length;
    if (isExp) {
      if (sd && (k = sd - len) > 0) {
        str = str.charAt(0) + "." + str.slice(1) + getZeroString(k);
      } else if (len > 1) {
        str = str.charAt(0) + "." + str.slice(1);
      }
      str = str + (x.e < 0 ? "e" : "e+") + x.e;
    } else if (e < 0) {
      str = "0." + getZeroString(-e - 1) + str;
      if (sd && (k = sd - len) > 0) str += getZeroString(k);
    } else if (e >= len) {
      str += getZeroString(e + 1 - len);
      if (sd && (k = sd - e - 1) > 0) str = str + "." + getZeroString(k);
    } else {
      if ((k = e + 1) < len) str = str.slice(0, k) + "." + str.slice(k);
      if (sd && (k = sd - len) > 0) {
        if (e + 1 === len) str += ".";
        str += getZeroString(k);
      }
    }
    return str;
  }
  function getBase10Exponent(digits, e) {
    var w = digits[0];
    for (e *= LOG_BASE; w >= 10; w /= 10) e++;
    return e;
  }
  function getLn10(Ctor, sd, pr) {
    if (sd > LN10_PRECISION) {
      external = true;
      if (pr) Ctor.precision = pr;
      throw Error(precisionLimitExceeded);
    }
    return finalise(new Ctor(LN10), sd, 1, true);
  }
  function getPi(Ctor, sd, rm) {
    if (sd > PI_PRECISION) throw Error(precisionLimitExceeded);
    return finalise(new Ctor(PI), sd, rm, true);
  }
  function getPrecision(digits) {
    var w = digits.length - 1,
      len = w * LOG_BASE + 1;
    w = digits[w];
    if (w) {
      for (; w % 10 == 0; w /= 10) len--;
      for (w = digits[0]; w >= 10; w /= 10) len++;
    }
    return len;
  }
  function getZeroString(k) {
    var zs = "";
    for (; k--; ) zs += "0";
    return zs;
  }
  function intPow(Ctor, x, n, pr) {
    var isTruncated,
      r = new Ctor(1),
      k = Math.ceil(pr / LOG_BASE + 4);
    external = false;
    for (;;) {
      if (n % 2) {
        r = r.times(x);
        if (truncate(r.d, k)) isTruncated = true;
      }
      n = mathfloor(n / 2);
      if (n === 0) {
        n = r.d.length - 1;
        if (isTruncated && r.d[n] === 0) ++r.d[n];
        break;
      }
      x = x.times(x);
      truncate(x.d, k);
    }
    external = true;
    return r;
  }
  function isOdd(n) {
    return n.d[n.d.length - 1] & 1;
  }
  function maxOrMin(Ctor, args, ltgt) {
    var y,
      x = new Ctor(args[0]),
      i = 0;
    for (; ++i < args.length; ) {
      y = new Ctor(args[i]);
      if (!y.s) {
        x = y;
        break;
      } else if (x[ltgt](y)) {
        x = y;
      }
    }
    return x;
  }
  function naturalExponential(x, sd) {
    var denominator,
      guard,
      j,
      pow2,
      sum2,
      t,
      wpr,
      rep = 0,
      i = 0,
      k = 0,
      Ctor = x.constructor,
      rm = Ctor.rounding,
      pr = Ctor.precision;
    if (!x.d || !x.d[0] || x.e > 17) {
      return new Ctor(
        x.d
          ? !x.d[0]
            ? 1
            : x.s < 0
              ? 0
              : 1 / 0
          : x.s
            ? x.s < 0
              ? 0
              : x
            : 0 / 0
      );
    }
    if (sd == null) {
      external = false;
      wpr = pr;
    } else {
      wpr = sd;
    }
    t = new Ctor(0.03125);
    while (x.e > -2) {
      x = x.times(t);
      k += 5;
    }
    guard = ((Math.log(mathpow(2, k)) / Math.LN10) * 2 + 5) | 0;
    wpr += guard;
    denominator = pow2 = sum2 = new Ctor(1);
    Ctor.precision = wpr;
    for (;;) {
      pow2 = finalise(pow2.times(x), wpr, 1);
      denominator = denominator.times(++i);
      t = sum2.plus(divide2(pow2, denominator, wpr, 1));
      if (
        digitsToString(t.d).slice(0, wpr) ===
        digitsToString(sum2.d).slice(0, wpr)
      ) {
        j = k;
        while (j--) sum2 = finalise(sum2.times(sum2), wpr, 1);
        if (sd == null) {
          if (rep < 3 && checkRoundingDigits(sum2.d, wpr - guard, rm, rep)) {
            Ctor.precision = wpr += 10;
            denominator = pow2 = t = new Ctor(1);
            i = 0;
            rep++;
          } else {
            return finalise(sum2, (Ctor.precision = pr), rm, (external = true));
          }
        } else {
          Ctor.precision = pr;
          return sum2;
        }
      }
      sum2 = t;
    }
  }
  function naturalLogarithm(y, sd) {
    var c,
      c0,
      denominator,
      e,
      numerator,
      rep,
      sum2,
      t,
      wpr,
      x1,
      x2,
      n = 1,
      guard = 10,
      x = y,
      xd = x.d,
      Ctor = x.constructor,
      rm = Ctor.rounding,
      pr = Ctor.precision;
    if (x.s < 0 || !xd || !xd[0] || (!x.e && xd[0] == 1 && xd.length == 1)) {
      return new Ctor(xd && !xd[0] ? -1 / 0 : x.s != 1 ? NaN : xd ? 0 : x);
    }
    if (sd == null) {
      external = false;
      wpr = pr;
    } else {
      wpr = sd;
    }
    Ctor.precision = wpr += guard;
    c = digitsToString(xd);
    c0 = c.charAt(0);
    if (Math.abs((e = x.e)) < 15e14) {
      while ((c0 < 7 && c0 != 1) || (c0 == 1 && c.charAt(1) > 3)) {
        x = x.times(y);
        c = digitsToString(x.d);
        c0 = c.charAt(0);
        n++;
      }
      e = x.e;
      if (c0 > 1) {
        x = new Ctor("0." + c);
        e++;
      } else {
        x = new Ctor(c0 + "." + c.slice(1));
      }
    } else {
      t = getLn10(Ctor, wpr + 2, pr).times(e + "");
      x = naturalLogarithm(new Ctor(c0 + "." + c.slice(1)), wpr - guard).plus(
        t
      );
      Ctor.precision = pr;
      return sd == null ? finalise(x, pr, rm, (external = true)) : x;
    }
    x1 = x;
    sum2 = numerator = x = divide2(x.minus(1), x.plus(1), wpr, 1);
    x2 = finalise(x.times(x), wpr, 1);
    denominator = 3;
    for (;;) {
      numerator = finalise(numerator.times(x2), wpr, 1);
      t = sum2.plus(divide2(numerator, new Ctor(denominator), wpr, 1));
      if (
        digitsToString(t.d).slice(0, wpr) ===
        digitsToString(sum2.d).slice(0, wpr)
      ) {
        sum2 = sum2.times(2);
        if (e !== 0) sum2 = sum2.plus(getLn10(Ctor, wpr + 2, pr).times(e + ""));
        sum2 = divide2(sum2, new Ctor(n), wpr, 1);
        if (sd == null) {
          if (checkRoundingDigits(sum2.d, wpr - guard, rm, rep)) {
            Ctor.precision = wpr += guard;
            t = numerator = x = divide2(x1.minus(1), x1.plus(1), wpr, 1);
            x2 = finalise(x.times(x), wpr, 1);
            denominator = rep = 1;
          } else {
            return finalise(sum2, (Ctor.precision = pr), rm, (external = true));
          }
        } else {
          Ctor.precision = pr;
          return sum2;
        }
      }
      sum2 = t;
      denominator += 2;
    }
  }
  function nonFiniteToString(x) {
    return String((x.s * x.s) / 0);
  }
  function parseDecimal(x, str) {
    var e, i, len;
    if ((e = str.indexOf(".")) > -1) str = str.replace(".", "");
    if ((i = str.search(/e/i)) > 0) {
      if (e < 0) e = i;
      e += +str.slice(i + 1);
      str = str.substring(0, i);
    } else if (e < 0) {
      e = str.length;
    }
    for (i = 0; str.charCodeAt(i) === 48; i++);
    for (len = str.length; str.charCodeAt(len - 1) === 48; --len);
    str = str.slice(i, len);
    if (str) {
      len -= i;
      x.e = e = e - i - 1;
      x.d = [];
      i = (e + 1) % LOG_BASE;
      if (e < 0) i += LOG_BASE;
      if (i < len) {
        if (i) x.d.push(+str.slice(0, i));
        for (len -= LOG_BASE; i < len; )
          x.d.push(+str.slice(i, (i += LOG_BASE)));
        str = str.slice(i);
        i = LOG_BASE - str.length;
      } else {
        i -= len;
      }
      for (; i--; ) str += "0";
      x.d.push(+str);
      if (external) {
        if (x.e > x.constructor.maxE) {
          x.d = null;
          x.e = NaN;
        } else if (x.e < x.constructor.minE) {
          x.e = 0;
          x.d = [0];
        }
      }
    } else {
      x.e = 0;
      x.d = [0];
    }
    return x;
  }
  function parseOther(x, str) {
    var base2, Ctor, divisor, i, isFloat, len, p, xd, xe;
    if (str.indexOf("_") > -1) {
      str = str.replace(/(\d)_(?=\d)/g, "$1");
      if (isDecimal.test(str)) return parseDecimal(x, str);
    } else if (str === "Infinity" || str === "NaN") {
      if (!+str) x.s = NaN;
      x.e = NaN;
      x.d = null;
      return x;
    }
    if (isHex.test(str)) {
      base2 = 16;
      str = str.toLowerCase();
    } else if (isBinary.test(str)) {
      base2 = 2;
    } else if (isOctal.test(str)) {
      base2 = 8;
    } else {
      throw Error(invalidArgument + str);
    }
    i = str.search(/p/i);
    if (i > 0) {
      p = +str.slice(i + 1);
      str = str.substring(2, i);
    } else {
      str = str.slice(2);
    }
    i = str.indexOf(".");
    isFloat = i >= 0;
    Ctor = x.constructor;
    if (isFloat) {
      str = str.replace(".", "");
      len = str.length;
      i = len - i;
      divisor = intPow(Ctor, new Ctor(base2), i, i * 2);
    }
    xd = convertBase(str, base2, BASE);
    xe = xd.length - 1;
    for (i = xe; xd[i] === 0; --i) xd.pop();
    if (i < 0) return new Ctor(x.s * 0);
    x.e = getBase10Exponent(xd, xe);
    x.d = xd;
    external = false;
    if (isFloat) x = divide2(x, divisor, len * 4);
    if (p) x = x.times(Math.abs(p) < 54 ? mathpow(2, p) : Decimal.pow(2, p));
    external = true;
    return x;
  }
  function sine(Ctor, x) {
    var k,
      len = x.d.length;
    if (len < 3) {
      return x.isZero() ? x : taylorSeries(Ctor, 2, x, x);
    }
    k = 1.4 * Math.sqrt(len);
    k = k > 16 ? 16 : k | 0;
    x = x.times(1 / tinyPow(5, k));
    x = taylorSeries(Ctor, 2, x, x);
    var sin2_x,
      d5 = new Ctor(5),
      d16 = new Ctor(16),
      d20 = new Ctor(20);
    for (; k--; ) {
      sin2_x = x.times(x);
      x = x.times(d5.plus(sin2_x.times(d16.times(sin2_x).minus(d20))));
    }
    return x;
  }
  function taylorSeries(Ctor, n, x, y, isHyperbolic) {
    var j,
      t,
      u,
      x2,
      i = 1,
      pr = Ctor.precision,
      k = Math.ceil(pr / LOG_BASE);
    external = false;
    x2 = x.times(x);
    u = new Ctor(y);
    for (;;) {
      t = divide2(u.times(x2), new Ctor(n++ * n++), pr, 1);
      u = isHyperbolic ? y.plus(t) : y.minus(t);
      y = divide2(t.times(x2), new Ctor(n++ * n++), pr, 1);
      t = u.plus(y);
      if (t.d[k] !== void 0) {
        for (j = k; t.d[j] === u.d[j] && j--; );
        if (j == -1) break;
      }
      j = u;
      u = y;
      y = t;
      t = j;
      i++;
    }
    external = true;
    t.d.length = k + 1;
    return t;
  }
  function tinyPow(b, e) {
    var n = b;
    while (--e) n *= b;
    return n;
  }
  function toLessThanHalfPi(Ctor, x) {
    var t,
      isNeg = x.s < 0,
      pi = getPi(Ctor, Ctor.precision, 1),
      halfPi = pi.times(0.5);
    x = x.abs();
    if (x.lte(halfPi)) {
      quadrant = isNeg ? 4 : 1;
      return x;
    }
    t = x.divToInt(pi);
    if (t.isZero()) {
      quadrant = isNeg ? 3 : 2;
    } else {
      x = x.minus(t.times(pi));
      if (x.lte(halfPi)) {
        quadrant = isOdd(t) ? (isNeg ? 2 : 3) : isNeg ? 4 : 1;
        return x;
      }
      quadrant = isOdd(t) ? (isNeg ? 1 : 4) : isNeg ? 3 : 2;
    }
    return x.minus(pi).abs();
  }
  function toStringBinary(x, baseOut, sd, rm) {
    var base2,
      e,
      i,
      k,
      len,
      roundUp,
      str,
      xd,
      y,
      Ctor = x.constructor,
      isExp = sd !== void 0;
    if (isExp) {
      checkInt32(sd, 1, MAX_DIGITS);
      if (rm === void 0) rm = Ctor.rounding;
      else checkInt32(rm, 0, 8);
    } else {
      sd = Ctor.precision;
      rm = Ctor.rounding;
    }
    if (!x.isFinite()) {
      str = nonFiniteToString(x);
    } else {
      str = finiteToString(x);
      i = str.indexOf(".");
      if (isExp) {
        base2 = 2;
        if (baseOut == 16) {
          sd = sd * 4 - 3;
        } else if (baseOut == 8) {
          sd = sd * 3 - 2;
        }
      } else {
        base2 = baseOut;
      }
      if (i >= 0) {
        str = str.replace(".", "");
        y = new Ctor(1);
        y.e = str.length - i;
        y.d = convertBase(finiteToString(y), 10, base2);
        y.e = y.d.length;
      }
      xd = convertBase(str, 10, base2);
      e = len = xd.length;
      for (; xd[--len] == 0; ) xd.pop();
      if (!xd[0]) {
        str = isExp ? "0p+0" : "0";
      } else {
        if (i < 0) {
          e--;
        } else {
          x = new Ctor(x);
          x.d = xd;
          x.e = e;
          x = divide2(x, y, sd, rm, 0, base2);
          xd = x.d;
          e = x.e;
          roundUp = inexact;
        }
        i = xd[sd];
        k = base2 / 2;
        roundUp = roundUp || xd[sd + 1] !== void 0;
        roundUp =
          rm < 4
            ? (i !== void 0 || roundUp) &&
              (rm === 0 || rm === (x.s < 0 ? 3 : 2))
            : i > k ||
              (i === k &&
                (rm === 4 ||
                  roundUp ||
                  (rm === 6 && xd[sd - 1] & 1) ||
                  rm === (x.s < 0 ? 8 : 7)));
        xd.length = sd;
        if (roundUp) {
          for (; ++xd[--sd] > base2 - 1; ) {
            xd[sd] = 0;
            if (!sd) {
              ++e;
              xd.unshift(1);
            }
          }
        }
        for (len = xd.length; !xd[len - 1]; --len);
        for (i = 0, str = ""; i < len; i++) str += NUMERALS.charAt(xd[i]);
        if (isExp) {
          if (len > 1) {
            if (baseOut == 16 || baseOut == 8) {
              i = baseOut == 16 ? 4 : 3;
              for (--len; len % i; len++) str += "0";
              xd = convertBase(str, base2, baseOut);
              for (len = xd.length; !xd[len - 1]; --len);
              for (i = 1, str = "1."; i < len; i++)
                str += NUMERALS.charAt(xd[i]);
            } else {
              str = str.charAt(0) + "." + str.slice(1);
            }
          }
          str = str + (e < 0 ? "p" : "p+") + e;
        } else if (e < 0) {
          for (; ++e; ) str = "0" + str;
          str = "0." + str;
        } else {
          if (++e > len) for (e -= len; e--; ) str += "0";
          else if (e < len) str = str.slice(0, e) + "." + str.slice(e);
        }
      }
      str =
        (baseOut == 16
          ? "0x"
          : baseOut == 2
            ? "0b"
            : baseOut == 8
              ? "0o"
              : "") + str;
    }
    return x.s < 0 ? "-" + str : str;
  }
  function truncate(arr, len) {
    if (arr.length > len) {
      arr.length = len;
      return true;
    }
  }
  function abs(x) {
    return new this(x).abs();
  }
  function acos(x) {
    return new this(x).acos();
  }
  function acosh(x) {
    return new this(x).acosh();
  }
  function add2(x, y) {
    return new this(x).plus(y);
  }
  function asin(x) {
    return new this(x).asin();
  }
  function asinh(x) {
    return new this(x).asinh();
  }
  function atan(x) {
    return new this(x).atan();
  }
  function atanh(x) {
    return new this(x).atanh();
  }
  function atan2(y, x) {
    y = new this(y);
    x = new this(x);
    var r,
      pr = this.precision,
      rm = this.rounding,
      wpr = pr + 4;
    if (!y.s || !x.s) {
      r = new this(NaN);
    } else if (!y.d && !x.d) {
      r = getPi(this, wpr, 1).times(x.s > 0 ? 0.25 : 0.75);
      r.s = y.s;
    } else if (!x.d || y.isZero()) {
      r = x.s < 0 ? getPi(this, pr, rm) : new this(0);
      r.s = y.s;
    } else if (!y.d || x.isZero()) {
      r = getPi(this, wpr, 1).times(0.5);
      r.s = y.s;
    } else if (x.s < 0) {
      this.precision = wpr;
      this.rounding = 1;
      r = this.atan(divide2(y, x, wpr, 1));
      x = getPi(this, wpr, 1);
      this.precision = pr;
      this.rounding = rm;
      r = y.s < 0 ? r.minus(x) : r.plus(x);
    } else {
      r = this.atan(divide2(y, x, wpr, 1));
    }
    return r;
  }
  function cbrt(x) {
    return new this(x).cbrt();
  }
  function ceil(x) {
    return finalise((x = new this(x)), x.e + 1, 2);
  }
  function clamp(x, min2, max2) {
    return new this(x).clamp(min2, max2);
  }
  function config(obj) {
    if (!obj || typeof obj !== "object")
      throw Error(decimalError + "Object expected");
    var i,
      p,
      v,
      useDefaults = obj.defaults === true,
      ps = [
        "precision",
        1,
        MAX_DIGITS,
        "rounding",
        0,
        8,
        "toExpNeg",
        -EXP_LIMIT,
        0,
        "toExpPos",
        0,
        EXP_LIMIT,
        "maxE",
        0,
        EXP_LIMIT,
        "minE",
        -EXP_LIMIT,
        0,
        "modulo",
        0,
        9,
      ];
    for (i = 0; i < ps.length; i += 3) {
      if (((p = ps[i]), useDefaults)) this[p] = DEFAULTS[p];
      if ((v = obj[p]) !== void 0) {
        if (mathfloor(v) === v && v >= ps[i + 1] && v <= ps[i + 2]) this[p] = v;
        else throw Error(invalidArgument + p + ": " + v);
      }
    }
    if (((p = "crypto"), useDefaults)) this[p] = DEFAULTS[p];
    if ((v = obj[p]) !== void 0) {
      if (v === true || v === false || v === 0 || v === 1) {
        if (v) {
          if (
            typeof crypto != "undefined" &&
            crypto &&
            (crypto.getRandomValues || crypto.randomBytes)
          ) {
            this[p] = true;
          } else {
            throw Error(cryptoUnavailable);
          }
        } else {
          this[p] = false;
        }
      } else {
        throw Error(invalidArgument + p + ": " + v);
      }
    }
    return this;
  }
  function cos(x) {
    return new this(x).cos();
  }
  function cosh(x) {
    return new this(x).cosh();
  }
  function clone(obj) {
    var i, p, ps;
    function Decimal2(v) {
      var e,
        i2,
        t,
        x = this;
      if (!(x instanceof Decimal2)) return new Decimal2(v);
      x.constructor = Decimal2;
      if (isDecimalInstance(v)) {
        x.s = v.s;
        if (external) {
          if (!v.d || v.e > Decimal2.maxE) {
            x.e = NaN;
            x.d = null;
          } else if (v.e < Decimal2.minE) {
            x.e = 0;
            x.d = [0];
          } else {
            x.e = v.e;
            x.d = v.d.slice();
          }
        } else {
          x.e = v.e;
          x.d = v.d ? v.d.slice() : v.d;
        }
        return;
      }
      t = typeof v;
      if (t === "number") {
        if (v === 0) {
          x.s = 1 / v < 0 ? -1 : 1;
          x.e = 0;
          x.d = [0];
          return;
        }
        if (v < 0) {
          v = -v;
          x.s = -1;
        } else {
          x.s = 1;
        }
        if (v === ~~v && v < 1e7) {
          for (e = 0, i2 = v; i2 >= 10; i2 /= 10) e++;
          if (external) {
            if (e > Decimal2.maxE) {
              x.e = NaN;
              x.d = null;
            } else if (e < Decimal2.minE) {
              x.e = 0;
              x.d = [0];
            } else {
              x.e = e;
              x.d = [v];
            }
          } else {
            x.e = e;
            x.d = [v];
          }
          return;
        } else if (v * 0 !== 0) {
          if (!v) x.s = NaN;
          x.e = NaN;
          x.d = null;
          return;
        }
        return parseDecimal(x, v.toString());
      } else if (t !== "string") {
        throw Error(invalidArgument + v);
      }
      if ((i2 = v.charCodeAt(0)) === 45) {
        v = v.slice(1);
        x.s = -1;
      } else {
        if (i2 === 43) v = v.slice(1);
        x.s = 1;
      }
      return isDecimal.test(v) ? parseDecimal(x, v) : parseOther(x, v);
    }
    Decimal2.prototype = P;
    Decimal2.ROUND_UP = 0;
    Decimal2.ROUND_DOWN = 1;
    Decimal2.ROUND_CEIL = 2;
    Decimal2.ROUND_FLOOR = 3;
    Decimal2.ROUND_HALF_UP = 4;
    Decimal2.ROUND_HALF_DOWN = 5;
    Decimal2.ROUND_HALF_EVEN = 6;
    Decimal2.ROUND_HALF_CEIL = 7;
    Decimal2.ROUND_HALF_FLOOR = 8;
    Decimal2.EUCLID = 9;
    Decimal2.config = Decimal2.set = config;
    Decimal2.clone = clone;
    Decimal2.isDecimal = isDecimalInstance;
    Decimal2.abs = abs;
    Decimal2.acos = acos;
    Decimal2.acosh = acosh;
    Decimal2.add = add2;
    Decimal2.asin = asin;
    Decimal2.asinh = asinh;
    Decimal2.atan = atan;
    Decimal2.atanh = atanh;
    Decimal2.atan2 = atan2;
    Decimal2.cbrt = cbrt;
    Decimal2.ceil = ceil;
    Decimal2.clamp = clamp;
    Decimal2.cos = cos;
    Decimal2.cosh = cosh;
    Decimal2.div = div;
    Decimal2.exp = exp;
    Decimal2.floor = floor;
    Decimal2.hypot = hypot;
    Decimal2.ln = ln;
    Decimal2.log = log;
    Decimal2.log10 = log10;
    Decimal2.log2 = log2;
    Decimal2.max = max;
    Decimal2.min = min;
    Decimal2.mod = mod;
    Decimal2.mul = mul;
    Decimal2.pow = pow;
    Decimal2.random = random;
    Decimal2.round = round;
    Decimal2.sign = sign;
    Decimal2.sin = sin;
    Decimal2.sinh = sinh;
    Decimal2.sqrt = sqrt;
    Decimal2.sub = sub;
    Decimal2.sum = sum;
    Decimal2.tan = tan;
    Decimal2.tanh = tanh;
    Decimal2.trunc = trunc;
    if (obj === void 0) obj = {};
    if (obj) {
      if (obj.defaults !== true) {
        ps = [
          "precision",
          "rounding",
          "toExpNeg",
          "toExpPos",
          "maxE",
          "minE",
          "modulo",
          "crypto",
        ];
        for (i = 0; i < ps.length; )
          if (!obj.hasOwnProperty((p = ps[i++]))) obj[p] = this[p];
      }
    }
    Decimal2.config(obj);
    return Decimal2;
  }
  function div(x, y) {
    return new this(x).div(y);
  }
  function exp(x) {
    return new this(x).exp();
  }
  function floor(x) {
    return finalise((x = new this(x)), x.e + 1, 3);
  }
  function hypot() {
    var i,
      n,
      t = new this(0);
    external = false;
    for (i = 0; i < arguments.length; ) {
      n = new this(arguments[i++]);
      if (!n.d) {
        if (n.s) {
          external = true;
          return new this(1 / 0);
        }
        t = n;
      } else if (t.d) {
        t = t.plus(n.times(n));
      }
    }
    external = true;
    return t.sqrt();
  }
  function isDecimalInstance(obj) {
    return obj instanceof Decimal || (obj && obj.toStringTag === tag) || false;
  }
  function ln(x) {
    return new this(x).ln();
  }
  function log(x, y) {
    return new this(x).log(y);
  }
  function log2(x) {
    return new this(x).log(2);
  }
  function log10(x) {
    return new this(x).log(10);
  }
  function max() {
    return maxOrMin(this, arguments, "lt");
  }
  function min() {
    return maxOrMin(this, arguments, "gt");
  }
  function mod(x, y) {
    return new this(x).mod(y);
  }
  function mul(x, y) {
    return new this(x).mul(y);
  }
  function pow(x, y) {
    return new this(x).pow(y);
  }
  function random(sd) {
    var d,
      e,
      k,
      n,
      i = 0,
      r = new this(1),
      rd = [];
    if (sd === void 0) sd = this.precision;
    else checkInt32(sd, 1, MAX_DIGITS);
    k = Math.ceil(sd / LOG_BASE);
    if (!this.crypto) {
      for (; i < k; ) rd[i++] = (Math.random() * 1e7) | 0;
    } else if (crypto.getRandomValues) {
      d = crypto.getRandomValues(new Uint32Array(k));
      for (; i < k; ) {
        n = d[i];
        if (n >= 429e7) {
          d[i] = crypto.getRandomValues(new Uint32Array(1))[0];
        } else {
          rd[i++] = n % 1e7;
        }
      }
    } else if (crypto.randomBytes) {
      d = crypto.randomBytes((k *= 4));
      for (; i < k; ) {
        n =
          d[i] + (d[i + 1] << 8) + (d[i + 2] << 16) + ((d[i + 3] & 127) << 24);
        if (n >= 214e7) {
          crypto.randomBytes(4).copy(d, i);
        } else {
          rd.push(n % 1e7);
          i += 4;
        }
      }
      i = k / 4;
    } else {
      throw Error(cryptoUnavailable);
    }
    k = rd[--i];
    sd %= LOG_BASE;
    if (k && sd) {
      n = mathpow(10, LOG_BASE - sd);
      rd[i] = ((k / n) | 0) * n;
    }
    for (; rd[i] === 0; i--) rd.pop();
    if (i < 0) {
      e = 0;
      rd = [0];
    } else {
      e = -1;
      for (; rd[0] === 0; e -= LOG_BASE) rd.shift();
      for (k = 1, n = rd[0]; n >= 10; n /= 10) k++;
      if (k < LOG_BASE) e -= LOG_BASE - k;
    }
    r.e = e;
    r.d = rd;
    return r;
  }
  function round(x) {
    return finalise((x = new this(x)), x.e + 1, this.rounding);
  }
  function sign(x) {
    x = new this(x);
    return x.d ? (x.d[0] ? x.s : 0 * x.s) : x.s || NaN;
  }
  function sin(x) {
    return new this(x).sin();
  }
  function sinh(x) {
    return new this(x).sinh();
  }
  function sqrt(x) {
    return new this(x).sqrt();
  }
  function sub(x, y) {
    return new this(x).sub(y);
  }
  function sum() {
    var i = 0,
      args = arguments,
      x = new this(args[i]);
    external = false;
    for (; x.s && ++i < args.length; ) x = x.plus(args[i]);
    external = true;
    return finalise(x, this.precision, this.rounding);
  }
  function tan(x) {
    return new this(x).tan();
  }
  function tanh(x) {
    return new this(x).tanh();
  }
  function trunc(x) {
    return finalise((x = new this(x)), x.e + 1, 1);
  }
  P[Symbol.for("nodejs.util.inspect.custom")] = P.toString;
  P[Symbol.toStringTag] = "Decimal";
  var Decimal = (P.constructor = clone(DEFAULTS));
  LN10 = new Decimal(LN10);
  PI = new Decimal(PI);

  // src/plugins/ode-fields/equation.ts
  var one = () => 1;
  function expandDefinitions(
    node,
    definitions,
    locals,
    stack = [],
    budget = { left: 2e3 }
  ) {
    if (--budget.left < 0) throw Error("Expanded equation is too large.");
    function expand2(n) {
      return expandDefinitions(n, definitions, locals, stack, budget);
    }
    function definition(name, args) {
      const def = definitions.get(name);
      if (!def || locals.has(name)) return void 0;
      if (stack.includes(name)) throw Error(`Circular definition: ${name}.`);
      if (def.args.length !== args.length)
        throw Error(`Wrong number of arguments for ${name}.`);
      let body = expandDefinitions(
        def.body,
        definitions,
        new Set(def.args),
        [...stack, name],
        budget
      );
      compileNumber(body, new Set(def.args), false, []);
      def.args.forEach((name2, i) => {
        body = replaceIdentifier(body, name2, {
          type: "Identifier",
          symbol: `dsmarg_${i}_${stack.length}`,
        });
      });
      args.forEach((arg, i) => {
        body = replaceIdentifier(body, `dsmarg_${i}_${stack.length}`, arg);
      });
      return body;
    }
    switch (node.type) {
      case "Identifier":
        return definition(node.symbol, []) ?? node;
      case "Constant":
        return node;
      case "FunctionCall": {
        const args = node.args.map(expand2);
        const def = definitions.get(node.callee.symbol);
        if (
          args.length === 1 &&
          (locals.has(node.callee.symbol) || def?.args.length === 0)
        ) {
          return {
            type: "BinaryOperator",
            name: "Multiply",
            left: expand2(node.callee),
            right: args[0],
          };
        }
        return definition(node.callee.symbol, args) ?? { ...node, args };
      }
      case "Derivative":
        return expand2(differentiate(expand2(node.arg), node.variable.symbol));
      case "Prime": {
        const def = definitions.get(node.arg.callee.symbol);
        if (!def || def.args.length !== 1)
          throw Error(
            "An ordinary function derivative needs a function definition."
          );
        let body = expandDefinitions(
          def.body,
          definitions,
          new Set(def.args),
          stack,
          budget
        );
        compileNumber(body, new Set(def.args), false, []);
        for (let i = 0; i < node.order; i++)
          body = differentiate(body, def.args[0]);
        return expand2(replaceIdentifier(body, def.args[0], node.arg.args[0]));
      }
      case "BinaryOperator":
      case "Comparator":
      case "Or": {
        const result = {
          ...node,
          left: expand2(node.left),
          right: expand2(node.right),
        };
        return result;
      }
      case "Negative":
      case "Positive":
      case "Norm":
      case "Factorial":
        return { ...node, arg: expand2(node.arg) };
      case "Piecewise": {
        const result = {
          ...node,
          condition: node.condition === true ? true : expand2(node.condition),
          consequent: expand2(node.consequent),
          alternate: expand2(node.alternate),
        };
        return result;
      }
      case "Restriction": {
        const result = {
          ...node,
          condition: node.condition === true ? true : expand2(node.condition),
        };
        return result;
      }
      case "ComparatorChain":
        return { ...node, args: node.args.map(expand2) };
      default:
        throw Error(`The ODE evaluator does not support ${node.type} yet.`);
    }
  }
  function realRoot(u, n) {
    if (u < 0 && Number.isInteger(n) && Math.abs(n) % 2 === 1)
      return -((-u) ** (1 / n));
    return u ** (1 / n);
  }
  function integerRatio(n) {
    if (n.type === "Negative") {
      const r = integerRatio(n.arg);
      return r && [-r[0], r[1]];
    }
    if (
      n.type === "BinaryOperator" &&
      n.name === "Divide" &&
      n.left.type === "Constant" &&
      n.right.type === "Constant" &&
      Number.isInteger(n.left.value) &&
      Number.isInteger(n.right.value) &&
      n.right.value !== 0
    )
      return n.right.value < 0
        ? [-n.left.value, -n.right.value]
        : [n.left.value, n.right.value];
    return void 0;
  }
  function compileNumber(n, locals, degreeMode, denominators) {
    const compile2 = (n2) =>
      compileNumber(n2, locals, degreeMode, denominators);
    switch (n.type) {
      case "Constant":
        return () => n.value;
      case "Identifier": {
        if (n.symbol === "pi") return () => Math.PI;
        if (n.symbol === "e") return () => Math.E;
        if (!locals.has(n.symbol))
          throw Error(`Define ${n.symbol} in an expression row first.`);
        return (env) => env[n.symbol];
      }
      case "Negative": {
        const a = compile2(n.arg);
        return (e) => -a(e);
      }
      case "Positive":
        return compile2(n.arg);
      case "Norm": {
        const a = compile2(n.arg);
        return (e) => Math.abs(a(e));
      }
      case "FunctionCall": {
        const args = n.args.map(compile2);
        const name = n.callee.symbol;
        const fn = FUNCTIONS[name];
        const special = specialFunction(name);
        if (fn && args.length === 1) {
          const factor =
            degreeMode &&
            ["sin", "cos", "tan", "sec", "csc", "cot"].includes(name)
              ? Math.PI / 180
              : 1;
          const output =
            degreeMode &&
            [
              "arcsin",
              "arccos",
              "arctan",
              "arcsec",
              "arccsc",
              "arccot",
            ].includes(name)
              ? 180 / Math.PI
              : 1;
          return (e) => output * fn(factor * args[0](e));
        }
        if (special && special.arity === args.length)
          return (e) => special.evaluate(...args.map((a) => a(e)));
        if (name === "nthroot" && args.length === 2) {
          const [u, n2] = args;
          return (e) => realRoot(u(e), n2(e));
        }
        if (name === "logbase" && args.length === 2) {
          const [u, base2] = args;
          return (e) => Math.log(u(e)) / Math.log(base2(e));
        }
        throw Error(`Unsupported function in ODE: ${name}.`);
      }
      case "Factorial": {
        const a = compile2(n.arg);
        return (e) =>
          evaluate(
            { type: "Factorial", arg: { type: "Constant", value: a(e) } },
            {}
          );
      }
      case "BinaryOperator": {
        const a = compile2(n.left);
        const b = compile2(n.right);
        switch (n.name) {
          case "Add":
            return (e) => a(e) + b(e);
          case "Subtract":
            return (e) => a(e) - b(e);
          case "Multiply":
          case "CrossMultiply":
            return (e) => a(e) * b(e);
          case "Divide":
            denominators.push(b);
            return (e) => a(e) / b(e);
          case "Exponent": {
            const ratio = integerRatio(n.right);
            if (ratio && ratio[1] % 2 !== 0 && ratio[1] !== 1) {
              const [p, q] = ratio;
              return (e) => realRoot(a(e), q) ** p;
            }
            return (e) => a(e) ** b(e);
          }
        }
        break;
      }
      case "Comparator": {
        const a = compile2(n.left);
        const b = compile2(n.right);
        return (e) =>
          Number(
            n.operator === "<"
              ? a(e) < b(e)
              : n.operator === "<="
                ? a(e) <= b(e)
                : n.operator === ">"
                  ? a(e) > b(e)
                  : n.operator === ">="
                    ? a(e) >= b(e)
                    : a(e) === b(e)
          );
      }
      case "ComparatorChain": {
        const comparisons = n.symbols.map((operator, i) =>
          compile2({
            type: "Comparator",
            operator,
            left: n.args[i],
            right: n.args[i + 1],
          })
        );
        return (e) => Number(comparisons.every((f) => f(e) === 1));
      }
      case "Or": {
        const a = compile2(n.left);
        const b = compile2(n.right);
        return (e) => Number(a(e) === 1 || b(e) === 1);
      }
      case "Piecewise": {
        const c = n.condition === true ? one : compile2(n.condition);
        const a = compile2(n.consequent);
        const b = compile2(n.alternate);
        return (e) => (c(e) === 1 ? a(e) : b(e));
      }
      case "Restriction": {
        const c = n.condition === true ? one : compile2(n.condition);
        return (e) => (c(e) === 1 ? 1 : NaN);
      }
    }
    throw Error(`The ODE evaluator does not support ${n.type} yet.`);
  }
  function compileExpression(
    latex,
    cfg2,
    variables,
    definitions = /* @__PURE__ */ new Map(),
    degreeMode = false
  ) {
    const locals = new Set(variables);
    const node = expandDefinitions(
      parseLatex(cfg2, latex),
      definitions,
      locals
    );
    return compileNumber(node, locals, degreeMode, []);
  }
  function identifiersOf(latex, cfg2) {
    const names = /* @__PURE__ */ new Set();
    visit(parseLatex(cfg2, latex), (node) => {
      if (node.type === "Identifier") names.add(node.symbol);
    });
    return names;
  }
  function constantOf(latex, cfg2, definitions) {
    const value = compileNumber(
      expandDefinitions(
        parseLatex(cfg2, latex),
        definitions,
        /* @__PURE__ */ new Set()
      ),
      /* @__PURE__ */ new Set(),
      false,
      []
    )({});
    if (!Number.isFinite(value))
      throw Error("Starting values must evaluate to finite numbers.");
    return value;
  }

  // src/plugins/ode-fields/integrator.ts
  var A = [
    [],
    [1 / 5],
    [3 / 40, 9 / 40],
    [44 / 45, -56 / 15, 32 / 9],
    [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
    [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
    [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
  ];
  var C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
  var [, , , , , , B] = A;
  var E = [
    35 / 384 - 5179 / 57600,
    0,
    500 / 1113 - 7571 / 16695,
    125 / 192 - 393 / 640,
    -2187 / 6784 + 92097 / 339200,
    11 / 84 - 187 / 2100,
    -1 / 40,
  ];
  function traceExplicit(f, x0, initial, target, opts) {
    const deadline =
      opts.maxMilliseconds === void 0
        ? Infinity
        : performance.now() + opts.maxMilliseconds;
    const points = [{ x: x0, state: [...initial] }];
    let evaluations = 0;
    let x = x0;
    let state = [...initial];
    const finish = (reason) => ({
      points,
      reason,
      evaluations,
    });
    if (![x0, target, ...initial].every(Number.isFinite))
      return finish("domain");
    if (!(opts.maxStep > 0 && opts.atol > 0 && opts.rtol > 0))
      return finish("domain");
    const direction = Math.sign(target - x0);
    if (!direction) return finish("complete");
    let h = direction * Math.min(opts.maxStep / 4, Math.abs(target - x0));
    let guards = opts.guard?.(x, state);
    if (guards?.some((g) => !Number.isFinite(g) || g === 0))
      return finish("domain");
    for (let attempt = 0; attempt < (opts.maxSteps ?? 12e3); attempt++) {
      if (deadline !== Infinity && performance.now() >= deadline)
        return finish("time-limit");
      h = direction * Math.min(Math.abs(h), Math.abs(target - x), opts.maxStep);
      if (
        x + h === x ||
        Math.abs(h) < 32 * Number.EPSILON * Math.max(1, Math.abs(x))
      )
        return finish("step-underflow");
      const k = [];
      let invalid = false;
      for (let stage = 0; stage < 7; stage++) {
        const y = state.map(
          (v, j) =>
            v + h * A[stage].reduce((sum2, a, i) => sum2 + a * k[i][j], 0)
        );
        const values = f(x + C[stage] * h, y);
        evaluations++;
        if (values.length !== state.length || !values.every(Number.isFinite)) {
          invalid = true;
          break;
        }
        k.push(values);
      }
      if (invalid) {
        h /= 4;
        if (Math.abs(h) < 1e-12 * Math.max(1, Math.abs(x)))
          return finish("domain");
        continue;
      }
      const next = state.map(
        (v, j) => v + h * B.reduce((sum2, b, i) => sum2 + b * k[i][j], 0)
      );
      const error2 = Math.max(
        ...state.map(
          (v, j) =>
            Math.abs(h * E.reduce((sum2, e, i) => sum2 + e * k[i][j], 0)) /
            (opts.atol + opts.rtol * Math.max(Math.abs(v), Math.abs(next[j])))
        )
      );
      if (!Number.isFinite(error2)) return finish("domain");
      const nextGuards = opts.guard?.(x + h, next);
      if (
        nextGuards?.some(
          (g, i) =>
            !Number.isFinite(g) ||
            g === 0 ||
            Math.sign(g) !== Math.sign(guards[i])
        )
      ) {
        h /= 2;
        if (Math.abs(h) < 1e-10 * Math.max(1, Math.abs(x)))
          return finish("domain");
        continue;
      }
      if (error2 <= 1) {
        x += h;
        state = next;
        guards = nextGuards;
        if (state.some((v) => Math.abs(v) > (opts.maxMagnitude ?? 1e8)))
          return finish("growth-limit");
        points.push({ x, state: [...state] });
        const stopped = opts.accepted?.(x, state);
        if (stopped) return finish(stopped);
        if (direction * (target - x) <= 0) return finish("complete");
      }
      h *= Math.min(5, Math.max(0.1, error2 === 0 ? 5 : 0.9 * error2 ** -0.2));
    }
    return finish("step-limit");
  }
  function solveLinear(matrix, rhs) {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i]]);
    for (let j = 0; j < n; j++) {
      let pivot = j;
      for (let i = j + 1; i < n; i++)
        if (Math.abs(a[i][j]) > Math.abs(a[pivot][j])) pivot = i;
      if (!Number.isFinite(a[pivot][j]) || Math.abs(a[pivot][j]) < 1e-15)
        return void 0;
      [a[pivot], a[j]] = [a[j], a[pivot]];
      const scale = a[j][j];
      for (let k = j; k <= n; k++) a[j][k] /= scale;
      for (let i = 0; i < n; i++)
        if (i !== j) {
          const factor = a[i][j];
          for (let k = j; k <= n; k++) a[i][k] -= factor * a[j][k];
        }
    }
    return a.map((row) => row[n]);
  }
  function traceStiff(f, x0, initial, target, opts) {
    const deadline =
      opts.maxMilliseconds === void 0
        ? Infinity
        : performance.now() + opts.maxMilliseconds;
    let evaluations = 0;
    let x = x0;
    let state = [...initial];
    const points = [{ x, state: [...state] }];
    const direction = Math.sign(target - x0);
    const gamma2 = 1 - 1 / Math.sqrt(2);
    const finish = (reason) => ({
      points,
      evaluations,
      reason,
    });
    if (
      ![x0, target, ...initial].every(Number.isFinite) ||
      !(opts.maxStep > 0 && opts.rtol > 0 && opts.atol > 0)
    )
      return finish("domain");
    if (!direction) return finish("complete");
    let h = direction * Math.min(opts.maxStep / 4, Math.abs(target - x0));
    let guards = opts.guard?.(x, state);
    if (guards?.some((g) => !Number.isFinite(g) || g === 0))
      return finish("domain");
    const evaluate2 = (x2, y) => {
      evaluations++;
      return f(x2, y);
    };
    function stage(t, base2, step2) {
      let z = [...base2];
      for (let iteration = 0; iteration < 12; iteration++) {
        const values = evaluate2(t, z);
        if (values.length !== base2.length || !values.every(Number.isFinite))
          return void 0;
        const residual = z.map(
          (v, i) => v - base2[i] - gamma2 * step2 * values[i]
        );
        if (
          Math.max(
            ...residual.map(
              (v, i) =>
                Math.abs(v) /
                (opts.atol +
                  opts.rtol * Math.max(Math.abs(z[i]), Math.abs(base2[i])))
            )
          ) < 0.05
        )
          return z;
        const matrix = z.map(() => z.map(() => 0));
        for (let j = 0; j < z.length; j++) {
          const delta = Math.sqrt(Number.EPSILON) * Math.max(1, Math.abs(z[j]));
          const perturbed = [...z];
          perturbed[j] += delta;
          const next = evaluate2(t, perturbed);
          for (let i = 0; i < z.length; i++)
            matrix[i][j] =
              (i === j ? 1 : 0) -
              (gamma2 * step2 * (next[i] - values[i])) / delta;
        }
        const correction = solveLinear(
          matrix,
          residual.map((v) => -v)
        );
        if (!correction?.every(Number.isFinite)) return void 0;
        z = z.map((v, i) => v + correction[i]);
      }
      return void 0;
    }
    function step(t, y, h2) {
      const first = stage(t + gamma2 * h2, y, h2);
      if (!first) return void 0;
      const k = evaluate2(t + gamma2 * h2, first);
      return stage(
        t + h2,
        y.map((v, i) => v + h2 * (1 - gamma2) * k[i]),
        h2
      );
    }
    for (let attempt = 0; attempt < (opts.maxSteps ?? 12e3); attempt++) {
      if (deadline !== Infinity && performance.now() >= deadline)
        return finish("time-limit");
      h = direction * Math.min(Math.abs(h), opts.maxStep, Math.abs(target - x));
      if (
        x + h === x ||
        Math.abs(h) < 32 * Number.EPSILON * Math.max(1, Math.abs(x))
      )
        return finish("step-underflow");
      const coarse = step(x, state, h);
      const half = step(x, state, h / 2);
      const fine = half && step(x + h / 2, half, h / 2);
      if (!coarse || !fine?.every(Number.isFinite)) {
        h /= 4;
        continue;
      }
      const error2 = Math.max(
        ...fine.map(
          (v, i) =>
            Math.abs(v - coarse[i]) /
            (3 *
              (opts.atol +
                opts.rtol * Math.max(Math.abs(v), Math.abs(state[i]))))
        )
      );
      const nextGuards = opts.guard?.(x + h, fine);
      if (
        nextGuards?.some(
          (g, i) =>
            !Number.isFinite(g) ||
            g === 0 ||
            Math.sign(g) !== Math.sign(guards[i])
        )
      ) {
        h /= 2;
        continue;
      }
      if (error2 <= 1) {
        x += h;
        state = fine;
        guards = nextGuards;
        if (state.some((v) => Math.abs(v) > (opts.maxMagnitude ?? 1e8)))
          return finish("growth-limit");
        points.push({ x, state: [...state] });
        if (direction * (target - x) <= 0) return finish("complete");
      }
      h *= Math.min(
        3,
        Math.max(0.1, error2 === 0 ? 3 : 0.85 * error2 ** (-1 / 3))
      );
    }
    return finish("step-limit");
  }
  function traceIVP(f, x0, initial, target, opts) {
    if (opts.method === "stiff")
      return traceStiff(f, x0, initial, target, opts);
    const started = performance.now();
    const explicit = traceExplicit(f, x0, initial, target, {
      ...opts,
      maxMilliseconds:
        opts.maxMilliseconds === void 0 || opts.method === "explicit"
          ? opts.maxMilliseconds
          : opts.maxMilliseconds / 2,
    });
    if (
      opts.method === "explicit" ||
      !["step-limit", "step-underflow", "time-limit"].includes(explicit.reason)
    )
      return explicit;
    const stiff = traceStiff(f, x0, initial, target, {
      ...opts,
      maxMilliseconds:
        opts.maxMilliseconds === void 0
          ? void 0
          : Math.max(0, opts.maxMilliseconds - (performance.now() - started)),
    });
    return stiff.reason === "complete" ||
      Math.abs(stiff.points.at(-1).x - x0) >
        Math.abs(explicit.points.at(-1).x - x0)
      ? { ...stiff, evaluations: explicit.evaluations + stiff.evaluations }
      : { ...explicit, evaluations: explicit.evaluations + stiff.evaluations };
  }

  // src/plugins/ode-fields/starts.ts
  var OPEN = "\\left\\{";
  var CLOSE = "\\right\\}";
  var COMPARES = /[<>=]|\\(?:leq?|geq?|neq?)(?![a-zA-Z])/;
  function topLevelParts(latex) {
    const parts = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < latex.length; i++) {
      if (latex.startsWith("\\left", i)) {
        depth++;
        i += 5;
        if (latex[i] === "\\") i++;
        continue;
      }
      if (latex.startsWith("\\right", i)) {
        depth--;
        i += 6;
        if (latex[i] === "\\") i++;
        continue;
      }
      const c = latex[i];
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === "," && depth === 0) {
        parts.push(latex.slice(from, i));
        from = i + 1;
      }
    }
    parts.push(latex.slice(from));
    return parts.map((p) => p.trim());
  }
  function matchingOpen(latex) {
    let depth = 0;
    for (let i = latex.length - CLOSE.length; i >= 0; i--) {
      if (latex.startsWith(CLOSE, i)) depth++;
      else if (latex.startsWith(OPEN, i)) {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }
  var POINT = /^\\left\((.*)\\right\)$/;
  function outer(latex) {
    let out = "";
    let depth = 0;
    for (let i = 0; i < latex.length; i++) {
      if (latex.startsWith("\\left", i) && !/[a-z]/.test(latex[i + 5] ?? "")) {
        depth++;
        i += 5;
        continue;
      }
      if (latex.startsWith("\\right", i)) {
        depth--;
        i += 6;
        continue;
      }
      if (!depth) out += latex[i];
    }
    return out;
  }
  function splitStarts(source) {
    let latex = source.trimEnd();
    const starts = [];
    while (latex.endsWith(CLOSE)) {
      const open = matchingOpen(latex);
      if (open <= 0) break;
      const inside = latex.slice(open + OPEN.length, -CLOSE.length);
      const parts = topLevelParts(inside);
      if (!parts.length || parts.some((p) => !p || COMPARES.test(outer(p))))
        break;
      const points = parts.map((p) => {
        const m = POINT.exec(p);
        return m ? topLevelParts(m[1]) : void 0;
      });
      const group3 = points.every((p) => p && p.length > 1) ? points : [parts];
      starts.unshift(...group3);
      latex = latex.slice(0, open).trimEnd();
    }
    return { latex, starts };
  }

  // src/plugins/ode-fields/characteristics.ts
  var failed = (r) => !!r && typeof r === "object" && "error" in r;
  function sides(latex) {
    let depth = 0;
    for (let i = 0; i < latex.length; i++) {
      if (latex.startsWith("\\left", i)) {
        depth++;
        i += 4;
      } else if (latex.startsWith("\\right", i)) {
        depth--;
        i += 5;
      } else if (latex[i] === "{") depth++;
      else if (latex[i] === "}") depth--;
      else if (latex[i] === "=" && depth === 0)
        return [latex.slice(0, i), latex.slice(i + 1)];
    }
    return void 0;
  }
  var PARTIAL = /^([a-zA-Z]+)_([a-zA-Z])$/;
  var PROBES = [
    [0.31, 0.73, 0.23],
    [-1.13, 0.41, 0.91],
    [2.07, 1.53, -0.61],
    [0.57, -0.83, 1.71],
  ];
  function readPDE(source, cfg2, definitions = /* @__PURE__ */ new Map()) {
    const { latex, starts } = splitStarts(source.trim());
    const split2 = sides(latex);
    if (!split2) return { error: "Not an equation." };
    let ids;
    try {
      ids = /* @__PURE__ */ new Set([
        ...identifiersOf(split2[0], cfg2),
        ...identifiersOf(split2[1], cfg2),
      ]);
    } catch (e) {
      return { error: e.message };
    }
    const partials = [...ids]
      .map((s) => PARTIAL.exec(s))
      .filter((m) => !!m && !definitions.has(m[0]));
    if (!partials.length) return { error: "No partial derivative like u_x." };
    const [[, unknown]] = partials;
    if (partials.some((m) => m[1] !== unknown))
      return { error: "One unknown at a time: u_x and u_t, not u_x and w_t." };
    const vars = [...new Set(partials.map((m) => m[2]))];
    if (vars.length !== 2)
      return {
        error: `A first-order PDE needs both partial derivatives, like ${unknown}_x and ${unknown}_t.`,
      };
    const v = vars.includes("t") ? "t" : vars.includes("y") ? "y" : vars[1];
    const h = vars.find((n) => n !== v);
    const p = `${unknown}_${h}`;
    const q = `${unknown}_${v}`;
    let F;
    try {
      F = compileExpression(
        String.raw`\left(${split2[0]}\right)-\left(${split2[1]}\right)`,
        cfg2,
        [h, v, unknown, p, q],
        definitions
      );
    } catch (e) {
      return { error: e.message };
    }
    const env = {};
    const at = (H, V, U2, P2, Q) => {
      env[h] = H;
      env[v] = V;
      env[unknown] = U2;
      env[p] = P2;
      env[q] = Q;
      return F(env);
    };
    let checked = 0;
    for (const [H, V, U2] of PROBES) {
      const f00 = at(H, V, U2, 0, 0);
      const a = at(H, V, U2, 1, 0) - f00;
      const b = at(H, V, U2, 0, 1) - f00;
      const f = at(H, V, U2, 2, -3);
      const g = at(H, V, U2, -1.5, 0.5);
      if (![f00, a, b, f, g].every(Number.isFinite)) continue;
      checked++;
      const tol = 1e-9 * (1 + Math.abs(f00) + Math.abs(a) + Math.abs(b));
      if (
        Math.abs(f - (f00 + 2 * a - 3 * b)) > 6 * tol ||
        Math.abs(g - (f00 - 1.5 * a + 0.5 * b)) > 6 * tol
      )
        return {
          error: `${p} and ${q} must appear to the first power, as in a ${p} + b ${q} = c. Fully nonlinear equations such as ${p}\xB2 + ${q}\xB2 = 1 come later.`,
        };
    }
    if (!checked)
      return { error: "The equation is undefined at every test point." };
    const abc = (H, V, U2) => {
      const f00 = at(H, V, U2, 0, 0);
      return [at(H, V, U2, 1, 0) - f00, at(H, V, U2, 0, 1) - f00, -f00];
    };
    const close = (x, y) =>
      Math.abs(x - y) <= 1e-9 * (1 + Math.abs(x) + Math.abs(y));
    let quasi = false;
    let affine = true;
    let conservation = true;
    const [H0, V0] = [PROBES[0][0], PROBES[0][1]];
    for (const [H, V, U2] of PROBES) {
      const [a0, b0, c0] = abc(H, V, U2);
      const [a1, b1, c1] = abc(H, V, U2 + 0.37);
      const [, , c2] = abc(H, V, U2 + 0.74);
      if (!close(a0, a1) || !close(b0, b1)) quasi = true;
      if (!close(c1 - c0, c2 - c1)) affine = false;
      const [a2, b2] = abc(H0, V0, U2);
      if (!close(c0 / b0, 0) || !close(a0 / b0, a2 / b2)) conservation = false;
    }
    const speed = conservation
      ? (U2) => {
          const [a, b] = abc(H0, V0, U2);
          return a / b;
        }
      : void 0;
    if (starts.length > 1 || (starts[0] && starts[0].length !== 1))
      return {
        error: `Type the data on ${v} = 0 as one function of ${h}: {e^{-${h}^2}}.`,
      };
    return {
      unknown,
      names: [h, v],
      abc,
      kind: quasi ? "quasilinear" : affine ? "linear" : "semilinear",
      speed,
      latex,
      inline: starts[0]?.[0],
    };
  }
  function inlineData(
    pde,
    latex,
    cfg2,
    definitions = /* @__PURE__ */ new Map()
  ) {
    try {
      return {
        fixed: 1,
        at: 0,
        g: one2(
          compileExpression(latex, cfg2, [pde.names[0]], definitions),
          pde.names[0]
        ),
        latex,
      };
    } catch (e) {
      return { error: e.message };
    }
  }
  var one2 = (f, name) => (s) => f({ [name]: s });
  var DATA = /^\\?([a-zA-Z]+)\\left\((.+)\\right\)=(.+)$/;
  function readData(latex, pde, cfg2, definitions = /* @__PURE__ */ new Map()) {
    const m = DATA.exec(latex.trim());
    if (!m || m[1] !== pde.unknown) return void 0;
    const args = topLevelParts(m[2]);
    if (args.length !== 2) return void 0;
    const [h, v] = pde.names;
    try {
      if (args[0] === h && args[1] !== v)
        return {
          fixed: 1,
          at: constantOf(args[1], cfg2, definitions),
          g: one2(compileExpression(m[3], cfg2, [h], definitions), h),
          latex: m[3],
        };
      if (args[1] === v && args[0] !== h)
        return {
          fixed: 0,
          at: constantOf(args[0], cfg2, definitions),
          g: one2(compileExpression(m[3], cfg2, [v], definitions), v),
          latex: m[3],
        };
    } catch (e) {
      return { error: e.message };
    }
    return {
      error: `Give ${pde.unknown} on a line: ${pde.unknown}(${h}, 0) = \u2026 or ${pde.unknown}(0, ${v}) = \u2026.`,
    };
  }
  var SAMPLES_PER_VIEW = 100;
  function sizes(view) {
    return { W: view.right - view.left, H: view.top - view.bottom };
  }
  function feetRange(data, view) {
    const { W, H } = sizes(view);
    return data.fixed === 1
      ? [view.left - W, view.right + W]
      : [view.bottom - H, view.top + H];
  }
  function startOf(data, foot) {
    return data.fixed === 1
      ? { h: foot, v: data.at, u: data.g(foot) }
      : { h: data.at, v: foot, u: data.g(foot) };
  }
  function field(pde, view) {
    const { W, H } = sizes(view);
    return (h, v, u) => {
      const [a, b, c] = pde.abc(h, v, u);
      const n = Math.hypot(a / W, b / H);
      return [a / n, b / n, c / n];
    };
  }
  function characteristic(pde, data, foot, view, reach = 4) {
    const { W, H } = sizes(view);
    const start = startOf(data, foot);
    if (!Number.isFinite(start.u)) return void 0;
    const [a, b] = pde.abc(start.h, start.v, start.u);
    const across = data.fixed === 1 ? b / H : a / W;
    const n = Math.hypot(a / W, b / H);
    if (!(n > 0) || Math.abs(across / n) < 1e-9) return void 0;
    const f = field(pde, view);
    const orient = Math.sign(across);
    const region = {
      left: view.left - W,
      right: view.right + W,
      bottom: view.bottom - H / 4,
      top: view.top + H / 4,
    };
    const step = 1 / SAMPLES_PER_VIEW;
    const still = (h, v, u) => {
      const [a2, b2] = pde.abc(h, v, u);
      return Math.hypot(a2 / W, b2 / H) < 1e-6 * n ? -1 : 1;
    };
    const run = (dir) => {
      const trace = traceIVP(
        (_s, [h, v, u]) => {
          const d = f(h, v, u);
          return [orient * d[0], orient * d[1], orient * d[2]];
        },
        0,
        [start.h, start.v, start.u],
        dir * reach,
        {
          rtol: 1e-9,
          atol: 1e-11,
          // Five samples a step: the Hermite resampling below is accurate to
          // 1e-8 across it, and the trace is five times cheaper.
          maxStep: 5 * step,
          maxSteps: 2e3,
          maxMilliseconds: 30,
          method: "explicit",
          guard: (_s, [h, v, u]) => [
            h - region.left,
            region.right - h,
            v - region.bottom,
            region.top - v,
            Number.isFinite(u) ? still(h, v, u) : -1,
          ],
        }
      );
      const out = [];
      const pts = trace.points;
      const slope = pts.map((p) => {
        const d = f(p.state[0], p.state[1], p.state[2]);
        return [orient * d[0], orient * d[1], orient * d[2]];
      });
      let k = 1;
      for (let j = 0; ; j++) {
        const s = dir * j * step;
        while (k < pts.length && dir * pts[k].x < dir * s) k++;
        if (k >= pts.length) break;
        const p0 = pts[k - 1];
        const p1 = pts[k];
        const span = p1.x - p0.x;
        const w = span === 0 ? 0 : (s - p0.x) / span;
        const at = (i) =>
          hermite(
            p0.state[i],
            slope[k - 1][i],
            p1.state[i],
            slope[k][i],
            w,
            span
          );
        out.push({ h: at(0), v: at(1), u: at(2) });
      }
      if (!out.length) out.push(start);
      return out;
    };
    const forward = run(1);
    const backward = run(-1);
    return {
      foot,
      points: [...backward.slice(1).reverse(), ...forward],
      origin: backward.length - 1,
      orient,
    };
  }
  function hermite(p0, d0, p1, d1, w, span) {
    const w2 = w * w;
    const w3 = w2 * w;
    return (
      (2 * w3 - 3 * w2 + 1) * p0 +
      (w3 - 2 * w2 + w) * span * d0 +
      (-2 * w3 + 3 * w2) * p1 +
      (w3 - w2) * span * d1
    );
  }
  function foldOf(pde, data, foot, view, reach = 4) {
    const { W, H } = sizes(view);
    const start = startOf(data, foot);
    const e = 1e-6 * (data.fixed === 1 ? W : H);
    const dg = (data.g(foot + e) - data.g(foot - e)) / (2 * e);
    if (!Number.isFinite(start.u) || !Number.isFinite(dg)) return void 0;
    const f = field(pde, view);
    const [a0, b0] = pde.abc(start.h, start.v, start.u);
    const orient = Math.sign(data.fixed === 1 ? b0 : a0);
    if (!orient) return void 0;
    const su = Math.max(1, Math.abs(start.u));
    const rhs = (_s, y) => {
      const [h, v, u, dh, dv, du] = y;
      const d = f(h, v, u);
      const norm = Math.hypot(dh / W, dv / H, du / su) || 1;
      const k = 1e-6 / norm;
      const fp = f(h + k * dh, v + k * dv, u + k * du);
      const fm = f(h - k * dh, v - k * dv, u - k * du);
      return [
        orient * d[0],
        orient * d[1],
        orient * d[2],
        (orient * (fp[0] - fm[0])) / (2 * k),
        (orient * (fp[1] - fm[1])) / (2 * k),
        (orient * (fp[2] - fm[2])) / (2 * k),
      ];
    };
    const initial =
      data.fixed === 1
        ? [start.h, start.v, start.u, 1, 0, dg]
        : [start.h, start.v, start.u, 0, 1, dg];
    const J = (y) => {
      const d = f(y[0], y[1], y[2]);
      return orient * ((y[3] / W) * (d[1] / H) - (y[4] / H) * (d[0] / W));
    };
    const sign0 = Math.sign(J(initial)) || 1;
    let found;
    let last = initial;
    traceIVP(rhs, 0, initial, reach, {
      rtol: 1e-10,
      atol: 1e-12,
      maxStep: 1 / SAMPLES_PER_VIEW,
      maxSteps: 8e3,
      maxMilliseconds: 200,
      method: "explicit",
      guard: (_s, y) => [
        y[0] - (view.left - W),
        view.right + W - y[0],
        y[1] - (view.bottom - H),
        view.top + H - y[1],
      ],
      accepted: (_s, y) => {
        const j0 = sign0 * J(last);
        const j1 = sign0 * J(y);
        if (j1 <= 0 && j0 > 0) {
          const w = j0 / (j0 - j1);
          found = {
            h: last[0] + w * (y[0] - last[0]),
            v: last[1] + w * (y[1] - last[1]),
            foot,
          };
          return "complete";
        }
        last = [...y];
        return void 0;
      },
    });
    return found;
  }
  function solve(pde, data, view, spacing = 1 / 60) {
    const { W, H } = sizes(view);
    const [from, to] = feetRange(data, view);
    const unit = data.fixed === 1 ? W : H;
    const chars = [];
    for (let s = from; s <= to + 1e-12; s += spacing * unit) {
      const c = characteristic(pde, data, s, view);
      if (c) chars.push(c);
    }
    const solution = {
      pde,
      data,
      view,
      chars,
      step: 1 / SAMPLES_PER_VIEW,
      folds: [],
    };
    if (!chars.length) {
      solution.error = `The data line ${data.fixed === 1 ? pde.names[1] : pde.names[0]} = ${data.at} runs along the characteristics there, so it cannot carry ${pde.unknown} off it.`;
      return solution;
    }
    for (let i = 0; i + 1 < chars.length; i++) {
      const A2 = chars[i];
      const B2 = chars[i + 1];
      let sign0 = 0;
      for (let j = 1; ; j++) {
        const ia = A2.origin + j;
        const ib = B2.origin + j;
        if (ia + 1 >= A2.points.length || ib >= B2.points.length) break;
        const p = A2.points[ia];
        const q = B2.points[ib];
        const t0 = A2.points[ia - 1];
        const t1 = A2.points[ia + 1];
        const cross =
          ((q.h - p.h) / W) * ((t1.v - t0.v) / H) -
          ((q.v - p.v) / H) * ((t1.h - t0.h) / W);
        if (!sign0) {
          sign0 = Math.sign(cross);
          continue;
        }
        if (Math.sign(cross) === -sign0) {
          solution.folds.push({
            h: (p.h + q.h) / 2,
            v: (p.v + q.v) / 2,
            foot: (A2.foot + B2.foot) / 2,
            steps: j,
            between: [A2.foot, B2.foot],
          });
          break;
        }
      }
    }
    solution.breaking = firstFold(solution);
    return solution;
  }
  function earlier(data, a, b) {
    const da =
      data.fixed === 1 ? Math.abs(a.v - data.at) : Math.abs(a.h - data.at);
    const db =
      data.fixed === 1 ? Math.abs(b.v - data.at) : Math.abs(b.h - data.at);
    return da <= db;
  }
  function firstFold(sol) {
    const { data, pde, view } = sol;
    if (!sol.folds.length) return void 0;
    const best = sol.folds.reduce((a, b) => (earlier(data, a, b) ? a : b));
    const unit =
      data.fixed === 1 ? view.right - view.left : view.top - view.bottom;
    if (best.between) {
      let [a, b] = best.between;
      for (let k = 0; k < 60 && b - a > 1e-12 * unit; k++) {
        const mid = (a + b) / 2;
        if (
          Math.abs(data.g(mid) - data.g(a)) >= Math.abs(data.g(b) - data.g(mid))
        )
          b = mid;
        else a = mid;
      }
      const jump = (a + b) / 2;
      const e = 1e-9 * unit;
      const size = Math.abs(data.g(jump + e) - data.g(jump - e));
      const scale = Math.abs(data.g(best.between[1]) - data.g(best.between[0]));
      if (size > 0.5 * scale && size > 1e-9)
        return data.fixed === 1
          ? { h: jump, v: data.at, foot: jump, atOnce: true }
          : { h: data.at, v: jump, foot: jump, atOnce: true };
    }
    const spacing =
      sol.chars.length > 1 ? sol.chars[1].foot - sol.chars[0].foot : unit / 60;
    let lo = best.foot - 2 * spacing;
    let hi = best.foot + 2 * spacing;
    const distance = (foot) => {
      const f = foldOf(pde, data, foot, view);
      if (!f) return Infinity;
      return data.fixed === 1
        ? Math.abs(f.v - data.at)
        : Math.abs(f.h - data.at);
    };
    const r = (Math.sqrt(5) - 1) / 2;
    let x1 = hi - r * (hi - lo);
    let x2 = lo + r * (hi - lo);
    let f1 = distance(x1);
    let f2 = distance(x2);
    for (let k = 0; k < 40 && hi - lo > 1e-9 * unit; k++) {
      if (f1 < f2) {
        hi = x2;
        x2 = x1;
        f2 = f1;
        x1 = hi - r * (hi - lo);
        f1 = distance(x1);
      } else {
        lo = x1;
        x1 = x2;
        f1 = f2;
        x2 = lo + r * (hi - lo);
        f2 = distance(x2);
      }
    }
    const refined = foldOf(pde, data, (lo + hi) / 2, view);
    if (!refined) return best;
    return earlier(data, refined, best) ||
      Math.abs(
        (data.fixed === 1 ? refined.v - best.v : refined.h - best.h) /
          (data.fixed === 1 ? view.top - view.bottom : unit)
      ) < 0.05
      ? refined
      : best;
  }
  function foldProfile(sol, T2) {
    const pieces = [];
    let piece = [];
    const f = field(sol.pde, sol.view);
    for (const c of sol.chars) {
      let hit;
      const pts = c.points;
      for (let j = 1; j < pts.length; j++) {
        const p = pts[j - 1];
        const q = pts[j];
        if ((p.v - T2) * (q.v - T2) <= 0 && p.v !== q.v) {
          const dp = f(p.h, p.v, p.u).map((x) => c.orient * x);
          const dq = f(q.h, q.v, q.u).map((x) => c.orient * x);
          const s = sol.step;
          const at = (i, w2) =>
            hermite(
              [p.h, p.v, p.u][i],
              dp[i],
              [q.h, q.v, q.u][i],
              dq[i],
              w2,
              s
            );
          let w = (T2 - p.v) / (q.v - p.v);
          for (let it = 0; it < 8; it++) {
            const e = 1e-6;
            const slope = (at(1, w + e) - at(1, w - e)) / (2 * e);
            if (!(Math.abs(slope) > 1e-14)) break;
            w = Math.max(0, Math.min(1, w - (at(1, w) - T2) / slope));
          }
          hit = { h: at(0, w), v: T2, u: at(2, w) };
          break;
        }
      }
      if (hit) piece.push(hit);
      else if (piece.length) {
        pieces.push(piece);
        piece = [];
      }
    }
    if (piece.length) pieces.push(piece);
    return pieces;
  }
  function entropy(pde, data, view) {
    const s = pde.speed;
    if (!s)
      return {
        error: "Shocks are drawn for conservation laws u_t + f(u)_x = 0 only.",
      };
    if (data.fixed !== 1)
      return {
        error: `Shocks need the data on a line ${pde.names[1]} = constant.`,
      };
    const { W } = sizes(view);
    const n = 3e3;
    const y0 = view.left - 3 * W;
    const y1 = view.right + 3 * W;
    const dy = (y1 - y0) / (n - 1);
    const ys = Float64Array.from({ length: n }, (_, i) => y0 + i * dy);
    const gs = ys.map((y) => data.g(y));
    if (!gs.every(Number.isFinite))
      return { error: "The data must be defined along the whole line." };
    let m = Infinity;
    let M = -Infinity;
    for (const g of gs) {
      m = Math.min(m, g);
      M = Math.max(M, g);
    }
    if (M - m < 1e-12) M = m + 1e-12;
    const K = 2001;
    const ws = Float64Array.from(
      { length: K },
      (_, i) => m + ((M - m) * i) / (K - 1)
    );
    const ss = ws.map(s);
    if (!ss.every(Number.isFinite))
      return {
        error: "The speed f'(u) must be defined for every value of the data.",
      };
    let rising = 0;
    let falling = 0;
    for (let i = 1; i < K; i++) {
      const d = ss[i] - ss[i - 1];
      if (d > 1e-13 * (1 + Math.abs(ss[i]))) rising++;
      else if (d < -1e-13 * (1 + Math.abs(ss[i]))) falling++;
    }
    if (rising && falling)
      return {
        error:
          "This flux bends both ways over the data's values (an inflection point), so shocks need the convex-hull rule, which is not built yet. Showing the fold.",
      };
    const sign2 = falling ? -1 : 1;
    const Wv = sign2 > 0 ? ws : ws.map((w) => -w).reverse();
    const Sv = sign2 > 0 ? ss : Float64Array.from(ss).reverse();
    const Fv = new Float64Array(K);
    for (let i = 1; i < K; i++)
      Fv[i] = Fv[i - 1] + ((Sv[i] + Sv[i - 1]) / 2) * (Wv[i] - Wv[i - 1]);
    const [smin] = Sv;
    const smax = Sv[K - 1];
    const wOf = (q) => {
      if (q <= smin) return 0;
      if (q >= smax) return K - 1;
      let lo = 0;
      let hi = K - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (Sv[mid] <= q) lo = mid;
        else hi = mid;
      }
      const span = Sv[hi] - Sv[lo];
      return lo + (span > 0 ? (q - Sv[lo]) / span : 0);
    };
    const lerp = (arr, x) => {
      const i = Math.min(K - 2, Math.floor(x));
      const f = x - i;
      return arr[i] + f * (arr[i + 1] - arr[i]);
    };
    const L2 = (q) => {
      const x = wOf(q);
      return q * lerp(Wv, x) - lerp(Fv, x);
    };
    const wAt = (q) => lerp(Wv, wOf(q));
    const tol = 1e-13 * (1 + Math.abs(m) + Math.abs(M)) * W;
    const simpson = (a, b, fa, fm, fb) => ((b - a) / 6) * (fa + 4 * fm + fb);
    const adapt = (a, b, fa, fm, fb, whole, depth) => {
      const c = (a + b) / 2;
      const fl = data.g((a + c) / 2);
      const fr = data.g((c + b) / 2);
      const left = simpson(a, c, fa, fl, fm);
      const right = simpson(c, b, fm, fr, fb);
      if (depth <= 0 || Math.abs(left + right - whole) <= 15 * tol)
        return left + right + (left + right - whole) / 15;
      return (
        adapt(a, c, fa, fl, fm, left, depth - 1) +
        adapt(c, b, fm, fr, fb, right, depth - 1)
      );
    };
    const integral = (a, b) => {
      if (b === a) return 0;
      const fa = data.g(a);
      const fb = data.g(b);
      const fm = data.g((a + b) / 2);
      return adapt(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), 48);
    };
    const G = new Float64Array(n);
    for (let i = 1; i < n; i++)
      G[i] = G[i - 1] + sign2 * integral(ys[i - 1], ys[i]);
    const v0 = data.at;
    const cost = (h, tau, i) => G[i] + tau * L2((h - ys[i]) / tau);
    const argmin = (h, tau, lo, hi) => {
      const from = Math.max(lo, Math.floor((h - tau * smax - y0) / dy) - 1);
      const to = Math.min(hi, Math.ceil((h - tau * smin - y0) / dy) + 1);
      let best = Math.max(0, Math.min(n - 1, from));
      let bestCost = Infinity;
      for (let i = Math.max(0, from); i <= Math.min(n - 1, to); i++) {
        const c = cost(h, tau, i);
        if (c < bestCost) {
          bestCost = c;
          best = i;
        }
      }
      return best;
    };
    const Gat = (y) => {
      const i = Math.max(0, Math.min(n - 2, Math.floor((y - y0) / dy)));
      return G[i] + sign2 * integral(ys[i], y);
    };
    const refine = (h, tau, i, from = 0, to = n - 1) => {
      const c = (y2) => Gat(y2) + tau * L2((h - y2) / tau);
      let lo = ys[Math.max(from, i - 1)];
      let hi = ys[Math.min(to, i + 1)];
      if (!(hi > lo)) return { y: ys[i], cost: c(ys[i]) };
      const r = (Math.sqrt(5) - 1) / 2;
      let x1 = hi - r * (hi - lo);
      let x2 = lo + r * (hi - lo);
      let f1 = c(x1);
      let f2 = c(x2);
      for (let k = 0; k < 40 && hi - lo > 1e-12 * W; k++) {
        if (f1 < f2) {
          hi = x2;
          x2 = x1;
          f2 = f1;
          x1 = hi - r * (hi - lo);
          f1 = c(x1);
        } else {
          lo = x1;
          x1 = x2;
          f1 = f2;
          x2 = lo + r * (hi - lo);
          f2 = c(x2);
        }
      }
      const y = (lo + hi) / 2;
      return { y, cost: c(y) };
    };
    const value = (h, tau, foot) => {
      const miss = (y) => y + tau * s(data.g(y)) - h;
      if (Math.abs(miss(foot)) < 4 * dy + 1e-9 * W) {
        let y = foot;
        for (let k = 0; k < 20; k++) {
          const r = miss(y);
          if (Math.abs(r) <= 1e-10 * (W + Math.abs(h))) break;
          const e = 1e-7 * W;
          const d = (miss(y + e) - miss(y - e)) / (2 * e);
          if (!(Math.abs(d) > 1e-12)) break;
          const next = y - r / d;
          if (!(Math.abs(next - foot) < 3 * dy)) break;
          y = next;
        }
        if (Math.abs(miss(y)) <= 1e-9 * (W + Math.abs(h)))
          return { u: data.g(y), fan: false };
      }
      return { u: sign2 * wAt((h - foot) / tau), fan: true };
    };
    const at = (h, v) => {
      const tau = v - v0;
      if (tau <= 0) return { u: data.g(h), foot: h };
      const { y } = refine(h, tau, argmin(h, tau, 0, n - 1));
      return { u: value(h, tau, y).u, foot: y };
    };
    const sweep = (T2, hs) => {
      const tau = T2 - v0;
      const idx = new Array(hs.length);
      if (tau <= 0) return { idx, tau };
      const solve2 = (a, b, lo, hi) => {
        if (a > b) return;
        const mid = (a + b) >> 1;
        idx[mid] = argmin(hs[mid], tau, lo, hi);
        solve2(a, mid - 1, lo, idx[mid]);
        solve2(mid + 1, b, idx[mid], hi);
      };
      solve2(0, hs.length - 1, 0, n - 1);
      return { idx, tau };
    };
    const profile = (T2, hs, precise = true) => {
      const { idx, tau } = sweep(T2, hs);
      if (tau <= 0)
        return {
          u: hs.map(data.g),
          foot: hs.slice(),
          fan: hs.map(() => false),
        };
      const foot = hs.map((h, k) =>
        precise ? refine(h, tau, idx[k]).y : ys[idx[k]]
      );
      const values = hs.map((h, k) => value(h, tau, foot[k]));
      return {
        u: values.map((x) => x.u),
        foot,
        fan: values.map((x) => x.fan),
      };
    };
    const shocksAt = (T2, hs) => {
      const { idx, tau } = sweep(T2, hs);
      const out = [];
      if (tau <= 0) return out;
      for (let k = 1; k < hs.length; k++) {
        const allowed = (hs[k] - hs[k - 1]) / dy + 3;
        if (idx[k] - idx[k - 1] <= allowed) continue;
        const ia = idx[k - 1];
        const ib = idx[k];
        const split2 = (ia + ib) >> 1;
        const branches = (h2) => {
          const l = argmin(h2, tau, Math.max(0, ia - 3), split2);
          const r = argmin(h2, tau, split2, Math.min(n - 1, ib + 3));
          return {
            left: refine(h2, tau, l, Math.max(0, ia - 3), split2),
            right: refine(h2, tau, r, split2, Math.min(n - 1, ib + 3)),
          };
        };
        let a = hs[k - 1];
        let b = hs[k];
        for (let it = 0; it < 50 && b - a > 1e-12 * W; it++) {
          const mid = (a + b) / 2;
          const { left: left2, right: right2 } = branches(mid);
          if (left2.cost <= right2.cost) a = mid;
          else b = mid;
        }
        const h = (a + b) / 2;
        const { left, right } = branches(h);
        const uL = value(h, tau, left.y).u;
        const uR = value(h, tau, right.y).u;
        if (Math.abs(uL - uR) > 1e-3 * (M - m))
          out.push({ h, left: uL, right: uR });
      }
      return out;
    };
    return { at, profile, shocksAt, flux: sign2 > 0 ? "convex" : "concave" };
  }
  function shockCurves(ent, data, view, breaking, levels = 120, columns = 400) {
    const { W } = sizes(view);
    const hs = Array.from(
      { length: columns },
      (_, i) => view.left - 0.2 * W + (1.4 * W * i) / (columns - 1)
    );
    const v0 = Math.max(data.at, view.bottom);
    const curves = [];
    let open = [];
    for (let l = 1; l <= levels; l++) {
      const T2 = v0 + ((view.top - v0) * l) / levels;
      if (T2 <= data.at) continue;
      const found = ent.shocksAt(T2, hs);
      const next = [];
      for (const s of found) {
        const p = { h: s.h, v: T2 };
        let best = -1;
        let dist = 0.05 * W;
        open.forEach((c, i) => {
          const d = Math.abs(c.at(-1).h - s.h);
          if (d < dist) {
            dist = d;
            best = i;
          }
        });
        if (best >= 0) {
          const [c] = open.splice(best, 1);
          c.push(p);
          next.push(c);
        } else {
          const c = [p];
          curves.push(c);
          next.push(c);
        }
      }
      open = next;
    }
    const dv = (view.top - v0) / levels;
    const kept = curves.filter((c) => c.length > 1);
    for (const c of kept) {
      const [p0, p1] = c;
      if (p0.v <= v0 + 1.5 * dv) {
        const slope = (p1.h - p0.h) / (p1.v - p0.v);
        c.unshift({ h: p0.h - (p0.v - v0) * slope, v: v0 });
      } else if (
        breaking &&
        Math.abs(p0.h - breaking.h) < 0.05 * W &&
        p0.v - breaking.v < 3 * dv &&
        p0.v >= breaking.v
      )
        c.unshift({ h: breaking.h, v: breaking.v });
    }
    return kept;
  }

  // docs/mockups/pde-characteristics/engine.ts
  var cfg;
  function init(desmos, calc) {
    cfg = buildConfigFromGlobals(desmos, calc);
  }
  var config2 = () => {
    if (!cfg) throw Error("Call init first.");
    return cfg;
  };
  var PARTIAL2 = /^[a-zA-Z]+_[a-zA-Z]$/;
  function read(latexes) {
    const rows = latexes.map(() => ({ kind: "" }));
    const definitions = /* @__PURE__ */ new Map();
    latexes.forEach((latex, i) => {
      if (!latex.trim()) return;
      try {
        const node = parseRootLatex(config2(), latex);
        if (node.type === "Assignment" && !PARTIAL2.test(node.left.symbol)) {
          definitions.set(node.left.symbol, { args: [], body: node.right });
          rows[i].kind = "slider";
        } else if (node.type === "FunctionDefinition") {
          definitions.set(node.symbol.symbol, {
            args: node.argSymbols.map((a) => a.symbol),
            body: node.definition,
          });
          rows[i].kind = "function";
        }
      } catch {}
    });
    let pde;
    let pdeRow = -1;
    let firstError;
    latexes.forEach((latex, i) => {
      if (pde || rows[i].kind || !latex.includes("_")) return;
      const r = readPDE(latex, config2(), definitions);
      if (failed(r)) {
        if (!/No partial derivative|Not an equation/.test(r.error)) {
          rows[i] = { kind: "PDE", error: r.error };
          firstError ??= r.error;
        }
        return;
      }
      pde = r;
      pdeRow = i;
      rows[i].kind = `PDE, ${r.kind}`;
    });
    if (!pde)
      return {
        rows,
        error:
          firstError ??
          "Type a first-order PDE such as u_t + u u_x = 0 in a row.",
      };
    let data;
    if (pde.inline !== void 0) {
      const d = inlineData(pde, pde.inline, config2(), definitions);
      if (failed(d)) rows[pdeRow].error = d.error;
      else {
        data = d;
        rows[pdeRow].kind += `, data on ${pde.names[1]} = 0`;
      }
    }
    latexes.forEach((latex, i) => {
      if (i === pdeRow || rows[i].kind || !latex.trim()) return;
      const d = readData(latex, pde, config2(), definitions);
      if (!d) {
        rows[i] = { kind: "other", error: "Not read as part of the PDE." };
        return;
      }
      if (failed(d)) {
        rows[i] = { kind: "data", error: d.error };
        return;
      }
      if (data) {
        rows[i] = { kind: "data", error: "The PDE already has its data." };
        return;
      }
      data = d;
      rows[i].kind =
        `data on ${d.fixed === 1 ? pde.names[1] : pde.names[0]} = ${d.at}`;
    });
    if (!data)
      return {
        pde,
        rows,
        error: `Give ${pde.unknown} on a line: type {g(${pde.names[0]})} after the equation, or a row ${pde.unknown}(${pde.names[0]}, 0) = g(${pde.names[0]}).`,
      };
    return { pde, data, rows };
  }
  return __toCommonJS(engine_exports);
})();
