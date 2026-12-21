"use strict";
var MenuEngine = (() => {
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
        var len2 = 0;
        for (var i = 0; i < characters.length; i++) {
          len2 = len2 + this.characterLength(characters[i]);
        }
        return len2;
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

  // docs/mockups/function-menu/engine.ts
  var engine_exports = {};
  __export(engine_exports, {
    MENU: () => MENU,
    defineAll: () => defineAll,
    extension: () => extension,
    install: () => install,
    keysOf: () => keysOf,
    previewRange: () => previewRange,
    samples: () => samples,
    textbookAt: () => textbookAt,
    toTextbook: () => toTextbook,
    upright: () => upright,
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
  var _precIndices = _precedence.map((op2, index) => [op2, index * 10]);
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
  function enumL(L4) {
    return { type: "enum", enum: L4 };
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
  function isComparisonOp(op2) {
    return ["<", ">", "<=", ">=", "="].includes(op2);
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
  function extendComparison(ps, left, op2, opToken, right) {
    if (left.type === "ComparatorChain") {
      const leftSymbol = left.symbols.at(-1);
      if (relopDir(leftSymbol) !== relopDir(op2)) {
        throw ps.pushFatalError(
          `Cannot chain ${leftSymbol} with ${op2}`,
          pos(opToken)
        );
      }
      return {
        type: "ComparatorChain",
        args: [...left.args, right],
        symbols: [...left.symbols, op2],
        pos: pos(left, right),
      };
    } else if (left.type === "BinaryExpression" && isComparisonOp(left.op)) {
      if (relopDir(left.op) !== relopDir(op2)) {
        throw ps.pushFatalError(
          `Cannot chain ${left.op} with ${op2}`,
          pos(opToken)
        );
      }
      return {
        type: "ComparatorChain",
        args: [left.left, left.right, right],
        symbols: [left.op, op2],
        pos: pos(left, right),
      };
    } else {
      return {
        type: "BinaryExpression",
        left,
        right,
        op: op2,
        pos: pos(left, right),
      };
    }
  }
  function compareOpParselet(op2) {
    return consequentParselet(Power.rel, (ps, left, token, opts) => {
      const ex = `y ${op2} x`;
      assertLeftIsExpression(ps, left, token, ex);
      const rightPrec = opts.topLevelEq ? minus1(Power.seq) : Power.rel;
      const right = parseExpr(ps, rightPrec, "right side of comparison", ex);
      return extendComparison(ps, left, op2, token, right);
    });
  }
  function relopDir(symbol) {
    return symbol === "=" ? 0 : symbol.startsWith("<") ? 1 : -1;
  }
  function consequentParselet(bindingPower, parse2) {
    return { bindingPower, parse: parse2 };
  }
  function binaryParselet(bp, op2, { rightAssociative } = {}) {
    return consequentParselet(bp, (ps, left, token) => {
      const ex = op2 === "cross" ? `v ${op2} u` : `2 ${op2} x`;
      assertLeftIsExpression(ps, left, token, ex);
      const right = parseExpr(
        ps,
        (rightAssociative ?? false) ? minus1(bp) : bp,
        `right side of ${op2}`,
        ex
      );
      return {
        type: "BinaryExpression",
        op: op2,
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
    ].flatMap((operators, index) => operators.map((op2) => [op2, index]))
  );

  // text-mode-core/up/astToText.ts
  var {
    group: group2,
    indent: indent2,
    join: join2,
    ifBreak: ifBreak2,
  } = builders_exports;
  function startsOrEndsWithWord(dir) {
    function fn2(doc) {
      if (!doc) return false;
      if (typeof doc === "string")
        return /[a-zA-Z0-9_]/.test(dir === 0 ? doc[0] : doc[doc.length - 1]);
      if (Array.isArray(doc)) return fn2(doc.at(dir));
      switch (doc.type) {
        case "fill" /* Fill */:
          return fn2(doc.parts.at(dir));
        case "if-break" /* IfBreak */:
          return fn2(doc.flatContents) || fn2(doc.breakContents);
        case "group" /* Group */:
          if (doc.expandedStates) {
            return doc.expandedStates.some((d) => fn2(d));
          } else {
            return fn2(doc.contents);
          }
        case "align" /* Align */:
        case "indent" /* Indent */:
        case "label" /* Label */:
        case "line-suffix" /* LineSuffix */:
          return fn2(doc.contents);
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
    return fn2;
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
  function binop(op2, left, right) {
    return {
      type: "BinaryOperator",
      name: op2,
      left,
      right,
    };
  }
  function comparator(op2, left, right) {
    return {
      type: "Comparator",
      operator: op2,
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
  function listAccess(list3, index) {
    return {
      type: "ListAccess",
      list: list3,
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

  // src/symbolic/tree.ts
  var {
    number: number2,
    binop: binop2,
    functionCall: functionCall2,
    id: id3,
    negative: negative2,
  } = augBuilders_exports;

  // src/symbolic/familyDerivatives.ts
  var one = number2(1);
  var two = number2(2);

  // src/symbolic/latex.ts
  var LEFT = "\\left";
  var ABS_OPEN = `\\operatorname{abs}${LEFT}(`;

  // src/symbolic/hypergeometric.ts
  var EPS = 1e-16;
  function rgamma(x) {
    if (x <= 0 && Number.isInteger(x)) return 0;
    return 1 / gamma(x);
  }
  function stopsAt(a) {
    let n;
    for (const v of a)
      if (v <= 0 && Number.isInteger(v))
        n = n === void 0 ? -v : Math.min(n, -v);
    return n;
  }
  function hypSeries(a, b, z, limit = 2e4) {
    const last = stopsAt(a);
    let term = 1;
    let sum3 = 1;
    let biggest = 1;
    let quiet = 0;
    for (let k = 0; k < (last ?? limit); k += 1) {
      let ratio = z / (k + 1);
      for (const v of a) ratio *= v + k;
      for (const v of b) {
        if (v + k === 0) return void 0;
        ratio /= v + k;
      }
      term *= ratio;
      sum3 += term;
      biggest = Math.max(biggest, Math.abs(term));
      if (!Number.isFinite(sum3)) return void 0;
      if (Math.abs(term) <= EPS * Math.abs(sum3)) {
        quiet += 1;
        if (quiet >= 3 && Math.abs(ratio) < 1) break;
      } else quiet = 0;
      if (k === limit - 1 && last === void 0) return void 0;
    }
    return { value: sum3, loss: biggest / Math.max(Math.abs(sum3), 1e-300) };
  }
  function kappaNu(a, b) {
    const p = a.length;
    const q2 = b.length;
    const kappa2 = q2 - p + 1;
    const nu2 =
      a.reduce((s, v) => s + v, 0) -
      b.reduce((s, v) => s + v, 0) +
      (q2 - p) / 2;
    return { kappa: kappa2, nu: nu2 };
  }
  function pochhammer(x, n) {
    let out = 1;
    for (let i = 0; i < n; i += 1) out *= x + i;
    return out;
  }
  function expansionCoefficients(a, b, count) {
    const { kappa: kappa2, nu: nu2 } = kappaNu(a, b);
    const bb = [...b, 1];
    const weights = bb.map((bj, j) => {
      let w = 1;
      for (const al of a) w *= al - bj;
      for (const [l, bl] of bb.entries()) if (l !== j) w /= bl - bj;
      return w;
    });
    const e = (k, m) =>
      bb.reduce(
        (s, bj, j) =>
          s +
          pochhammer(1 - nu2 - kappa2 * bj + m, kappa2 + k - m) * weights[j],
        0
      );
    const c = [1];
    for (let k = 1; k < count; k += 1) {
      let s = 0;
      for (let m = 0; m < k; m += 1) s += c[m] * e(k, m);
      c.push(-s / (k * kappa2 ** kappa2));
    }
    return c;
  }
  function algebraicPart(a, b, x, converges = false) {
    let total2 = 0;
    for (const [m, am] of a.entries()) {
      let t = gamma(am) * x ** -am;
      for (const [l, al] of a.entries()) if (l !== m) t *= gamma(al - am);
      for (const bl of b) t *= rgamma(bl - am);
      let sum3 = t;
      let previous = Math.abs(t);
      for (let k = 1; k < (converges ? 1e5 : 60); k += 1) {
        let ratio = -(am + k - 1) / (k * x);
        for (const [l, al] of a.entries()) if (l !== m) ratio /= al - am - k;
        for (const bl of b) ratio *= bl - am - k;
        t *= ratio;
        if (!converges && Math.abs(t) > previous) break;
        sum3 += t;
        if (Math.abs(t) <= EPS * Math.abs(sum3) && k > 2) break;
        previous = Math.abs(t);
      }
      total2 += sum3;
    }
    return total2;
  }
  function oscillatingPart(a, b, x, terms = 30) {
    const p = a.length;
    const q2 = b.length;
    const { kappa: kappa2, nu: nu2 } = kappaNu(a, b);
    const c = expansionCoefficients(a, b, terms);
    const R2 = kappa2 * x ** (1 / kappa2);
    const theta = -Math.PI / kappa2;
    const scale =
      2 *
      (2 * Math.PI) ** ((p - q2) / 2) *
      kappa2 ** (-nu2 - 0.5) *
      Math.exp(R2 * Math.cos(theta));
    let sum3 = 0;
    let previous = Infinity;
    for (let k = 0; k < terms; k += 1) {
      const t = c[k] * R2 ** (nu2 - k);
      if (Math.abs(t) > previous) break;
      previous = Math.abs(t);
      sum3 += t * Math.cos(R2 * Math.sin(theta) + (nu2 - k) * theta);
    }
    return scale * sum3;
  }
  function gammaRatio(a, b) {
    let r = 1;
    for (const v of a) r *= gamma(v);
    for (const v of b) r *= rgamma(v);
    return r;
  }
  function doublePole(a) {
    for (let i = 0; i < a.length; i += 1)
      for (let j = i + 1; j < a.length; j += 1) {
        const d = a[i] - a[j];
        if (Math.abs(d - Math.round(d)) <= 1e-9 * Math.max(1, Math.abs(d)))
          return true;
      }
    return false;
  }
  function negativeAsymptotic(a, b, x) {
    const p = a.length;
    const q2 = b.length;
    let sum3 = p > 0 ? algebraicPart(a, b, x) : 0;
    if (p < q2) sum3 += oscillatingPart(a, b, x);
    return sum3 / gammaRatio(a, b);
  }
  var LOSS_LIMIT = 1e6;
  function hypergeometric(a, b, z) {
    const p = a.length;
    const q2 = b.length;
    if (b.some((v) => v <= 0 && Number.isInteger(v)))
      return { value: NaN, method: "series" };
    if (stopsAt(a) !== void 0) {
      const s2 = hypSeries(a, b, z);
      return { value: s2 ? s2.value : NaN, method: "polynomial" };
    }
    if (p > q2 + 1) return { value: z === 0 ? 1 : NaN, method: "series" };
    if (p === q2 + 1) {
      if (Math.abs(z) < 1) {
        const s2 = hypSeries(a, b, z, 2e5);
        return { value: s2 ? s2.value : NaN, method: "series" };
      }
      if (z <= -1 && !doublePole(a))
        return {
          value: algebraicPart(a, b, -z, true) / gammaRatio(a, b),
          method: "asymptotic",
        };
      return { value: NaN, method: "series" };
    }
    const s = hypSeries(a, b, z);
    if (s && (s.loss < LOSS_LIMIT || z > 0))
      return { value: s.value, method: "series" };
    if (z < 0 && !(p >= q2 - 1 && p > 1 && doublePole(a)))
      return { value: negativeAsymptotic(a, b, -z), method: "asymptotic" };
    return { value: s ? s.value : NaN, method: "series" };
  }
  function hyp(a, b, z) {
    return hypergeometric(a, b, z).value;
  }

  // src/symbolic/hypergeometricDesmos.ts
  var L = (s) => `\\left(${s}\\right)`;
  var total = (s) => `\\operatorname{total}${L(s)}`;
  var len = (s) => `\\operatorname{length}${L(s)}`;
  var abs = (s) => `\\left|${s}\\right|`;
  var list2 = (s) => `\\left[${s}\\right]`;
  var DESMOS_SERIES_TERMS = 1e3;
  var H_TERMS = 40;
  var H_CONVERGENT_TERMS = 2e3;
  var E_TERMS = 12;
  var A = "a_{hy}";
  var B = "b_{hy}";
  var Z = "z_{hy}";
  var X = "x_{hy}";
  var K = "k_{hy}";
  var M = "m_{hy}";
  var J = "j_{hy}";
  var I = "i_{hy}";
  var V = "v_{hy}";
  var R = "r_{hy}";
  var N = "n_{hy}";
  var kappa = L(`${len(B)}-${len(A)}+1`);
  var nu = L(`${total(A)}-${total(B)}+\\frac{${len(B)}-${len(A)}}{2}`);
  function hypergeometricHelpers() {
    const s = `s_{hyp}${L(X)}=\\left\\{${X}<100:\\ln${L(abs(`${L(`${X}-1`)}!`))},${L(`${X}-\\frac{1}{2}`)}\\ln${L(X)}-${X}+0.9189385332046728+\\frac{1}{12${X}}-\\frac{1}{360${X}^{3}}+\\frac{1}{1260${X}^{5}}\\right\\}`;
    const l = `l_{hyp}${L(X)}=\\left\\{${X}<\\frac{1}{2}:\\ln${L(`\\frac{\\pi}{${abs(`\\sin${L(`\\pi ${X}`)}`)}}`)}-s_{hyp}${L(`1-${X}`)},s_{hyp}${L(X)}\\right\\}`;
    const n = `n_{hyp}${L(X)}=\\left\\{${X}>0:0,\\operatorname{mod}${L(`\\operatorname{ceil}${L(`-${X}`)},2`)}\\right\\}`;
    const P2 = `P_{hyp}${L(V)}=\\left\\{${total(`\\left\\{${V}=0:1,0\\right\\}`)}>0:0,${L("-1")}^{${total(`\\left\\{${V}<0:1,0\\right\\}`)}}e^{${total(`\\ln${L(abs(V))}`)}}\\right\\}`;
    const G = `G_{hyp}${L(`${A},${B}`)}=${L("-1")}^{${total(`n_{hyp}${L(A)}`)}+${total(`n_{hyp}${L(B)}`)}}e^{${total(`l_{hyp}${L(A)}`)}-${total(`l_{hyp}${L(B)}`)}}`;
    const sumOver = (f) =>
      `${total(f(`${A}+${K}`))}-${total(f(A))}-${total(f(`${B}+${K}`))}+${total(f(B))}`;
    const Y = `Y_{hyp}${L(`${A},${B}`)}=${list2(`${sumOver((v) => `l_{hyp}${L(v)}`)}-s_{hyp}${L(`${K}+1`)}\\operatorname{for}${K}=${list2(`0...${DESMOS_SERIES_TERMS}`)}`)}`;
    const y = `y_{hyp}${L(`${A},${B}`)}=${list2(`${L("-1")}^{${sumOver((v) => `n_{hyp}${L(v)}`)}}\\operatorname{for}${K}=${list2(`0...${DESMOS_SERIES_TERMS}`)}`)}`;
    const n1 = list2(`1...${N}+1`);
    const ks = list2(`0...${N}`);
    const series = `T_{hyp}${L(`${A},${B},${Z},${N}`)}=y_{hyp}${L(`${A},${B}`)}${n1}${L("-1")}^{${ks}\\left\\{${Z}<0:1,0\\right\\}}e^{Y_{hyp}${L(`${A},${B}`)}${n1}+${ks}\\ln${L(abs(Z))}}`;
    const others = `${A}${list2(`\\left\\{${list2(`1...${len(A)}`)}=${M}:0,1\\right\\}=1`)}`;
    const am = `${A}${list2(M)}`;
    const u = `u_{hyp}${L(`${A},${B},${M},${K}`)}=l_{hyp}${L(`${am}+${K}`)}-s_{hyp}${L(`${K}+1`)}+${total(`l_{hyp}${L(`${others}-${am}-${K}`)}`)}-${total(`l_{hyp}${L(`${B}-${am}-${K}`)}`)}`;
    const o = `o_{hyp}${L(`${A},${B},${M},${K}`)}=${K}+n_{hyp}${L(`${am}+${K}`)}+${total(`n_{hyp}${L(`${others}-${am}-${K}`)}`)}+${total(`n_{hyp}${L(`${B}-${am}-${K}`)}`)}`;
    const KH = `\\left\\{${len(A)}=${len(B)}+1:${H_CONVERGENT_TERMS},${H_TERMS}\\right\\}`;
    const mk = `\\operatorname{floor}${L(`\\frac{${I}}{${KH}}`)}+1,\\operatorname{mod}${L(`${I},${KH}`)}`;
    const every = `\\operatorname{for}${I}=${list2(`0...${len(A)}${KH}-1`)}`;
    const h = `h_{hyp}${L(`${A},${B}`)}=${list2(`u_{hyp}${L(`${A},${B},${mk}`)}${every}`)}`;
    const g = `g_{hyp}${L(`${A},${B}`)}=${list2(`${L("-1")}^{o_{hyp}${L(`${A},${B},${mk}`)}}${every}`)}`;
    const slice = list2(`${L(`${M}-1`)}${KH}+1...${M}${KH}`);
    const r = `r_{hyp}${L(`${A},${B},${X},${M}`)}=g_{hyp}${L(`${A},${B}`)}${slice}e^{h_{hyp}${L(`${A},${B}`)}${slice}-${L(`${am}+${list2(`0...${KH}-1`)}`)}\\ln${L(X)}}`;
    const idx = list2(`0...${len(V)}-1`);
    const q2 = `q_{hyp}${L(V)}=${total(`${V}${list2(`${idx}\\le ${idx}${list2(`${abs(V)}=\\min${L(abs(V))}`)}${list2("1")}`)}`)}`;
    const H = `H_{hyp}${L(`${A},${B},${X}`)}=\\left\\{${len(A)}=0:0,${total(list2(`q_{hyp}${L(`r_{hyp}${L(`${A},${B},${X},${M}`)}`)}\\operatorname{for}${M}=${list2(`1...${len(A)}`)}`))}\\right\\}`;
    const Hc = `C_{hyp}${L(`${A},${B},${X}`)}=\\left\\{${len(A)}=0:0,${total(list2(`${total(`r_{hyp}${L(`${A},${B},${X},${M}`)}`)}\\operatorname{for}${M}=${list2(`1...${len(A)}`)}`))}\\right\\}`;
    const bb = `\\operatorname{join}${L(`${B},1`)}`;
    const bj = `${bb}${list2(J)}`;
    const poch = (x, count) =>
      // Bracketed: Desmos's ∏ runs on over whatever follows it.
      L(`\\prod_{${I}=0}^{${count}-1}${L(`${x}+${I}`)}`);
    const e = `e_{hyp}${L(`${A},${B},${K},${M}`)}=${total(list2(`${poch(`1-${nu}-${kappa}${bj}+${M}`, `${kappa}+${K}-${M}`)}\\frac{P_{hyp}${L(`${A}-${bj}`)}}{P_{hyp}${L(`${bb}${list2(`\\left\\{${list2(`1...${len(bb)}`)}=${J}:0,1\\right\\}=1`)}-${bj}`)}}\\operatorname{for}${J}=${list2(`1...${len(bb)}`)}`))}`;
    const c = `D_{hyp}${L(`${A},${B},${V},${K}`)}=\\operatorname{join}${L(`${V},-\\frac{${total(`${V}\\cdot${list2(`e_{hyp}${L(`${A},${B},${K},${M}`)}\\operatorname{for}${M}=${list2(`0...${K}-1`)}`)}`)}}{${K}${kappa}^{${kappa}}}`)}`;
    let chain = list2("1");
    for (let k = 1; k < E_TERMS; k += 1)
      chain = `D_{hyp}${L(`${A},${B},${chain},${k}`)}`;
    const theta = `\\frac{-\\pi}{${kappa}}`;
    const Rx = `${kappa}${X}^{\\frac{1}{${kappa}}}`;
    const w = `w_{hyp}${L(`${A},${B},${R},${V}`)}=${total(`${V}${list2(`${idx}\\le ${idx}${list2(`${abs(`${V}${R}^{-${idx}}`)}=\\min${L(abs(`${V}${R}^{-${idx}}`))}`)}${list2("1")}`)}${R}^{${nu}-${idx}}\\cos${L(`${R}\\sin${L(theta)}+${L(`${nu}-${idx}`)}${theta}`)}`)}`;
    const E = `E_{hyp}${L(`${A},${B},${X}`)}=2${L("2\\pi")}^{\\frac{${len(A)}-${len(B)}}{2}}${kappa}^{-${nu}-\\frac{1}{2}}e^{${Rx}\\cos${L(theta)}}w_{hyp}${L(`${A},${B},${Rx},${chain}`)}`;
    const hopeless = `${kappa}\\max${L(`0,-${Z}`)}^{\\frac{1}{${kappa}}}\\left\\{${kappa}=1:1,1-\\cos${L(`\\frac{\\pi}{${kappa}}`)}\\right\\}>30`;
    const far = `\\left\\{${hopeless}:1,${Z}<0:\\left\\{\\max${L(abs(V))}<10^{6}${abs(total(V))}:0,1\\right\\},0\\right\\}`;
    const S = `S_{hyp}${L(`${A},${B},${Z},${V}`)}=\\left\\{${len(A)}=${len(B)}+1:\\left\\{${abs(Z)}<1:${total(V)},${Z}<-1:\\frac{C_{hyp}${L(`${A},${B},-${Z}`)}}{G_{hyp}${L(`${A},${B}`)}}\\right\\},${far}=0:${total(V)},\\frac{H_{hyp}${L(`${A},${B},-${Z}`)}+\\left\\{${len(A)}<${len(B)}:E_{hyp}${L(`${A},${B},-${Z}`)},0\\right\\}}{G_{hyp}${L(`${A},${B}`)}}\\right\\}`;
    const terms = `\\left\\{${len(A)}=${len(B)}+1:\\left\\{${abs(Z)}<1:${DESMOS_SERIES_TERMS},0\\right\\},${hopeless}:0,\\min${L(`${DESMOS_SERIES_TERMS},\\operatorname{ceil}${L(`4${abs(Z)}^{\\frac{1}{${kappa}}}`)}+40`)}\\right\\}`;
    const F = `F_{hyp}${L(`${A},${B},${Z}`)}=\\left\\{${Z}=0:1,${len(A)}>${len(B)}+1:0/0,S_{hyp}${L(`${A},${B},${Z},T_{hyp}${L(`${A},${B},${Z},${terms}`)}`)}\\right\\}`;
    return [
      s,
      l,
      n,
      P2,
      G,
      Y,
      y,
      series,
      u,
      o,
      h,
      g,
      r,
      q2,
      H,
      Hc,
      e,
      c,
      w,
      E,
      S,
      F,
    ];
  }
  function hypergeometricWrapper(p, q2) {
    const as = Array.from({ length: p }, (_, i) => `a_{${i + 1}}`);
    const bs = Array.from({ length: q2 }, (_, i) => `b_{${i + 1}}`);
    const params = [...as, ...bs, "z"].join(",");
    return `\\operatorname{hyp}_{${p}${q2}}${L(params)}=F_{hyp}${L(`${list2(as.join(","))},${list2(bs.join(","))},z`)}`;
  }

  // src/symbolic/subscriptFamilies.ts
  var EULER = 0.5772156649015329;
  var GAMMA_LATEX = "0.5772156649015329";
  var L2 = (s) => `\\left(${s}\\right)`;
  var B2 = (s) => `\\left[${s}\\right]`;
  var op = (name) => `\\operatorname{${name}}`;
  var fn = (name, ...args) => `${op(name)}${L2(args.join(","))}`;
  var K2 = "k_{sf}";
  var J2 = "j_{sf}";
  var T = "t_{sf}";
  var at = (list3, i) => `${list3}${B2(i)}`;
  function num(v) {
    if (v === 0) return "0";
    const [mantissa, exponent] = v.toExponential(16).split("e");
    const e = Number(exponent);
    if (e >= -6 && e <= 15) return String(Number(v.toPrecision(17)));
    return `${Number(mantissa)}\\cdot10^{${e}}`;
  }
  var listOf2 = (values) => B2(values.map(num).join(","));
  function factorial2(n) {
    let p = 1;
    for (let i = 2; i <= n; i++) p *= i;
    return p;
  }
  var HARMONIC = [0];
  for (let k = 1; k <= 200; k++) HARMONIC.push(HARMONIC[k - 1] + 1 / k);
  var H_LIST = "H_{sfh}";
  function hankel(nu2, count) {
    const out = [1];
    for (let k = 1; k < count; k++)
      out.push((out[k - 1] * (4 * nu2 * nu2 - (2 * k - 1) ** 2)) / (8 * k));
    return out;
  }
  var HANKEL0 = hankel(0, 16);
  var HANKEL1 = hankel(1, 16);
  var A0_LIST = "A_{sfz}";
  var A1_LIST = "A_{sfo}";
  var BERNOULLI = (() => {
    const b = [1];
    for (let m = 1; m <= 60; m++) {
      let total2 = 0;
      let binom = 1;
      for (let k = 0; k < m; k++) {
        total2 += binom * b[k];
        binom = (binom * (m + 1 - k)) / (k + 1);
      }
      b.push(-total2 / (m + 1));
    }
    return b;
  })();
  var EM = [1, 2, 3, 4, 5, 6].map((j) => BERNOULLI[2 * j] / factorial2(2 * j));
  var ZETA_FROM = -40;
  var ZETA_VALUES = [];
  for (let j = ZETA_FROM; j <= 80; j++) {
    if (j === 1) ZETA_VALUES.push(0);
    else if (j <= 0)
      ZETA_VALUES.push(j === 0 ? -0.5 : -BERNOULLI[1 - j] / (1 - j));
    else ZETA_VALUES.push(hurwitzZeta(j, 1));
  }
  var Z_LIST = "Z_{sfz}";
  var EM_LIST = "C_{sfe}";
  var CRVZ = (() => {
    const n = 40;
    let d = (3 + Math.sqrt(8)) ** n;
    d = (d + 1 / d) / 2;
    let b = -1;
    let c = -d;
    const w = [];
    for (let k = 0; k < n; k++) {
      c = b - c;
      w.push(c / d);
      b = ((k + n) * (k - n) * b) / ((k + 0.5) * (k + 1));
    }
    return w;
  })();
  var W_LIST = "W_{sfw}";
  var AIRY_U = (() => {
    const u = [1];
    for (let k = 1; k <= 16; k++)
      u.push(
        (u[k - 1] * (6 * k - 5) * (6 * k - 3) * (6 * k - 1)) /
          ((2 * k - 1) * 216 * k)
      );
    return u;
  })();
  var U_LIST = "U_{sfa}";
  var BERN_LIST = "N_{sfb}";
  var E_LIST = "N_{sfeu}";
  var AIRY_C1 = 0.3550280538878172;
  var AIRY_C2 = 0.2588194037928068;
  var TABLES = [
    `${H_LIST}=${listOf2(HARMONIC)}`,
    `${A0_LIST}=${listOf2(HANKEL0)}`,
    `${A1_LIST}=${listOf2(HANKEL1)}`,
    `${Z_LIST}=${listOf2(ZETA_VALUES)}`,
    `${EM_LIST}=${listOf2(EM)}`,
    `${W_LIST}=${listOf2(CRVZ)}`,
    `${U_LIST}=${listOf2(AIRY_U)}`,
    `${BERN_LIST}=${listOf2(BERNOULLI)}`,
  ];
  var isWhole = (n) => Number.isInteger(n);
  function besselY01(n, x) {
    if (x <= 0) return NaN;
    if (x > 20) {
      const a = n === 0 ? HANKEL0 : HANKEL1;
      const chi = x - (n * Math.PI) / 2 - Math.PI / 4;
      let total3 = 0;
      for (let k = 0; k < a.length; k++)
        total3 += (a[k] / x ** k) * Math.sin(chi + (k * Math.PI) / 2);
      return Math.sqrt(2 / (Math.PI * x)) * total3;
    }
    const q2 = (x * x) / 4;
    if (n === 0) {
      let total3 = 0;
      let term2 = 1;
      for (let k = 1; k <= 60; k++) {
        term2 *= -q2 / (k * k);
        total3 -= HARMONIC[k] * term2;
      }
      return (
        (2 / Math.PI) * ((Math.log(x / 2) + EULER) * besselJ(0, x) + total3)
      );
    }
    let total2 = 0;
    let term = x / 2;
    for (let k = 0; k <= 60; k++) {
      if (k > 0) term *= -q2 / (k * (k + 1));
      total2 += (2 * HARMONIC[k] + 1 / (k + 1) - 2 * EULER) * term;
    }
    return (
      (2 / Math.PI) * Math.log(x / 2) * besselJ(1, x) -
      2 / (Math.PI * x) -
      total2 / Math.PI
    );
  }
  function besselY(n, x) {
    if (x <= 0) return NaN;
    if (!isWhole(n))
      return (
        (besselJ(n, x) * Math.cos(n * Math.PI) - besselJ(-n, x)) /
        Math.sin(n * Math.PI)
      );
    const m = Math.abs(n);
    const sign2 = n < 0 && m % 2 === 1 ? -1 : 1;
    let a = besselY01(0, x);
    if (m === 0) return a;
    let b = besselY01(1, x);
    for (let k = 1; k < m; k++) [a, b] = [b, ((2 * k) / x) * b - a];
    return sign2 * b;
  }
  function besselK01(n, x) {
    if (x <= 0) return NaN;
    if (x > 20) {
      const a = n === 0 ? HANKEL0 : HANKEL1;
      let total3 = 0;
      for (let k = 0; k < a.length; k++) total3 += a[k] / x ** k;
      return Math.sqrt(Math.PI / (2 * x)) * Math.exp(-x) * total3;
    }
    if (x > 2) {
      const top = Math.acosh(1 + 40 / x);
      const steps = 400;
      const h = top / steps;
      let total3 = 0;
      for (let i = 0; i <= steps; i++) {
        const t = i * h;
        const f = Math.exp(-x * Math.cosh(t)) * Math.cosh(n * t);
        total3 += i === 0 || i === steps ? f / 2 : f;
      }
      return total3 * h;
    }
    const q2 = (x * x) / 4;
    if (n === 0) {
      let total3 = 0;
      let term2 = 1;
      for (let k = 1; k <= 40; k++) {
        term2 *= q2 / (k * k);
        total3 += HARMONIC[k] * term2;
      }
      return -(Math.log(x / 2) + EULER) * besselI(0, x) + total3;
    }
    let total2 = 0;
    let term = 1;
    for (let k = 0; k <= 40; k++) {
      if (k > 0) term *= q2 / (k * (k + 1));
      total2 += (2 * HARMONIC[k] + 1 / (k + 1) - 2 * EULER) * term;
    }
    return 1 / x + Math.log(x / 2) * besselI(1, x) - (x / 4) * total2;
  }
  function besselK(n, x) {
    if (x <= 0) return NaN;
    if (!isWhole(n))
      return (
        (Math.PI * (besselI(-n, x) - besselI(n, x))) /
        (2 * Math.sin(n * Math.PI))
      );
    const m = Math.abs(n);
    let a = besselK01(0, x);
    if (m === 0) return a;
    let b = besselK01(1, x);
    for (let k = 1; k < m; k++) [a, b] = [b, a + ((2 * k) / x) * b];
    return b;
  }
  var sphericalA = (n, k) =>
    factorial2(n + k) / (factorial2(k) * factorial2(n - k) * 2 ** k);
  function sphericalSeries(n, x, sign2) {
    let total2 = 0;
    for (let k = 0; k <= 40; k++)
      total2 +=
        (sign2 ** k * x ** (n + 2 * k) * 2 ** n * factorial2(n + k)) /
        (factorial2(k) * factorial2(2 * n + 2 * k + 1));
    return total2;
  }
  function sphericalJ(n, x) {
    if (!isWhole(n) || n < 0) return NaN;
    if (Math.abs(x) <= n) return sphericalSeries(n, x, -1);
    const phi = x - ((n + 1) * Math.PI) / 2;
    let total2 = 0;
    for (let k = 0; k <= n; k++)
      total2 += (sphericalA(n, k) / x ** k) * Math.cos(phi + (k * Math.PI) / 2);
    return total2 / x;
  }
  function sphericalY(n, x) {
    if (!isWhole(n) || n < 0 || x === 0) return NaN;
    const phi = x - ((n + 1) * Math.PI) / 2;
    let total2 = 0;
    for (let k = 0; k <= n; k++)
      total2 += (sphericalA(n, k) / x ** k) * Math.sin(phi + (k * Math.PI) / 2);
    return total2 / x;
  }
  function sphericalI(n, x) {
    if (!isWhole(n) || n < 0) return NaN;
    if (Math.abs(x) <= n + 20) return sphericalSeries(n, x, 1);
    let up = 0;
    let down = 0;
    for (let k = 0; k <= n; k++) {
      up += ((-1) ** k * sphericalA(n, k)) / x ** k;
      down += sphericalA(n, k) / x ** k;
    }
    return (Math.exp(x) * up - (-1) ** n * Math.exp(-x) * down) / (2 * x);
  }
  function sphericalK(n, x) {
    if (!isWhole(n) || n < 0 || x <= 0) return NaN;
    let total2 = 0;
    for (let k = 0; k <= n; k++) total2 += sphericalA(n, k) / x ** (k + 1);
    return (Math.PI / 2) * Math.exp(-x) * total2;
  }
  function recur(n, f0, f1, step2) {
    if (n === 0) return f0;
    let [a, b] = [f0, f1];
    for (let k = 2; k <= n; k++) [a, b] = [b, step2(k, b, a)];
    return b;
  }
  function legendreP(n, x) {
    if (!isWhole(n)) return NaN;
    const m = n < 0 ? -n - 1 : n;
    return recur(
      m,
      1,
      x,
      (k, p, q2) => ((2 * k - 1) * x * p - (k - 1) * q2) / k
    );
  }
  function legendreQ(n, x) {
    if (!isWhole(n) || n < 0 || Math.abs(x) >= 1) return NaN;
    const q0 = Math.atanh(x);
    return recur(
      n,
      q0,
      x * q0 - 1,
      (k, p, q2) => ((2 * k - 1) * x * p - (k - 1) * q2) / k
    );
  }
  function associatedLegendre(n, m, x) {
    if (!isWhole(n) || !isWhole(m)) return NaN;
    if (n < 0) n = -n - 1;
    if (m < 0) {
      const k = -m;
      if (k > n) return 0;
      return (
        (((-1) ** k * factorial2(n - k)) / factorial2(n + k)) *
        associatedLegendre(n, k, x)
      );
    }
    if (m > n) return 0;
    const pmm =
      (-1) ** m *
      (factorial2(2 * m) / (2 ** m * factorial2(m))) *
      (1 - x * x) ** (m / 2);
    let a = 0;
    let b = pmm;
    for (let k = m + 1; k <= n; k++)
      [a, b] = [b, ((2 * k - 1) * x * b - (k + m - 1) * a) / (k - m)];
    return b;
  }
  function jacobiP(n, a, b, x) {
    if (!isWhole(n) || n < 0) return NaN;
    const p1 = a + 1 + ((a + b + 2) * (x - 1)) / 2;
    return recur(n, 1, p1, (k, p, q2) => {
      const s = 2 * k + a + b;
      return (
        ((s - 1) * (s * (s - 2) * x + a * a - b * b) * p -
          2 * (k + a - 1) * (k + b - 1) * s * q2) /
        (2 * k * (k + a + b) * (s - 2))
      );
    });
  }
  function chebyshevT(n, x) {
    if (Math.abs(x) <= 1) return Math.cos(n * Math.acos(x));
    if (x > 1) return Math.cosh(n * Math.acosh(x));
    return isWhole(n) ? (-1) ** n * Math.cosh(n * Math.acosh(-x)) : NaN;
  }
  function chebyshevU(n, x) {
    if (x === 1) return n + 1;
    if (x === -1) return isWhole(n) ? (-1) ** n * (n + 1) : NaN;
    if (Math.abs(x) < 1) {
      const t = Math.acos(x);
      return Math.sin((n + 1) * t) / Math.sin(t);
    }
    if (x > 1) {
      const t = Math.acosh(x);
      return Math.sinh((n + 1) * t) / Math.sinh(t);
    }
    return isWhole(n) ? (-1) ** n * chebyshevU(n, -x) : NaN;
  }
  function hermiteHe(n, x) {
    if (!isWhole(n) || n < 0) return NaN;
    return recur(n, 1, x, (k, p, q2) => x * p - (k - 1) * q2);
  }
  var parabolicD = (n, x) => Math.exp((-x * x) / 4) * hermiteHe(n, x);
  function polyLog(s, x) {
    if (!isWhole(s) || s < 1) return NaN;
    return polylog(s, x);
  }
  function inverseTangentIntegral(s, x) {
    if (Math.abs(x) > 1) return NaN;
    const y = Math.abs(x);
    let total2 = 0;
    for (let k = 0; k < CRVZ.length; k++)
      total2 += (CRVZ[k] * y ** (2 * k + 1)) / (2 * k + 1) ** s;
    return Math.sign(x) * total2;
  }
  var legendreChi = (s, x) =>
    Math.abs(x) > 1 ? NaN : (polyLog(s, x) - polyLog(s, -x)) / 2;
  function hurwitzZeta(s, a) {
    if (s === 1) return NaN;
    const N2 = Math.max(0, Math.ceil(15 - a));
    let total2 = 0;
    for (let k = 0; k < N2; k++) total2 += (a + k) ** -s;
    const b = a + N2;
    total2 += b ** (1 - s) / (s - 1) + b ** -s / 2;
    for (let j = 1; j <= 6; j++) {
      let rising = 1;
      for (let i = 0; i <= 2 * j - 2; i++) rising *= s + i;
      total2 += EM[j - 1] * rising * b ** (1 - s - 2 * j);
    }
    return total2;
  }
  function polygamma(n, x) {
    if (!isWhole(n) || n < 0) return NaN;
    if (n === 0) return digamma(x);
    return (-1) ** (n + 1) * factorial2(n) * hurwitzZeta(n + 1, x);
  }
  function halley(w, x) {
    const e = Math.exp(w);
    const f = w * e - x;
    return w - f / (e * (w + 1) - ((w + 2) * f) / (2 * w + 2));
  }
  function lambertWm1(x) {
    if (x < -1 / Math.E - 1e-16 || x >= 0) return NaN;
    if (Math.abs(x + 1 / Math.E) < 1e-16) return -1;
    const p = -Math.sqrt(2 * (Math.E * x + 1));
    let w =
      x < -0.25
        ? -1 + p - (p * p) / 3 + (11 / 72) * p ** 3
        : Math.log(-x) - Math.log(-Math.log(-x));
    for (let i = 0; i < 6; i++) w = halley(w, x);
    return w;
  }
  function lambertWBranch(k, x) {
    if (k === 0) return lambertW(x);
    if (k === -1) return lambertWm1(x);
    return NaN;
  }
  function jacobiTheta(n, z, q2) {
    if (Math.abs(q2) >= 1) return NaN;
    let total2 = 0;
    switch (n) {
      case 1:
        if (q2 < 0) return NaN;
        for (let k = 0; k <= 40; k++)
          total2 +=
            (-1) ** k * q2 ** ((k + 0.5) ** 2) * Math.sin((2 * k + 1) * z);
        return 2 * total2;
      case 2:
        if (q2 < 0) return NaN;
        for (let k = 0; k <= 40; k++)
          total2 += q2 ** ((k + 0.5) ** 2) * Math.cos((2 * k + 1) * z);
        return 2 * total2;
      case 3:
        for (let k = 1; k <= 40; k++)
          total2 += q2 ** (k * k) * Math.cos(2 * k * z);
        return 1 + 2 * total2;
      case 4:
        for (let k = 1; k <= 40; k++)
          total2 += (-1) ** k * q2 ** (k * k) * Math.cos(2 * k * z);
        return 1 + 2 * total2;
      default:
        return NaN;
    }
  }
  function agm(a, b) {
    for (let i = 0; i < 12; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
    return (a + b) / 2;
  }
  var ellipticKm = (m) => Math.PI / (2 * agm(1, Math.sqrt(1 - m)));
  function jacobiElliptic(which, u, m) {
    if (m < 0 || m > 1) return NaN;
    if (m === 0)
      return which === "sn" ? Math.sin(u) : which === "cn" ? Math.cos(u) : 1;
    if (m === 1) return which === "sn" ? Math.tanh(u) : 1 / Math.cosh(u);
    const k = ellipticKm(m);
    const q2 = Math.exp((-Math.PI * ellipticKm(1 - m)) / k);
    const z = (Math.PI * u) / (2 * k);
    const th2 = (n, w) => jacobiTheta(n, w, q2);
    if (which === "sn")
      return ((th2(3, 0) / th2(2, 0)) * th2(1, z)) / th2(4, z);
    if (which === "cn")
      return ((th2(4, 0) / th2(2, 0)) * th2(2, z)) / th2(4, z);
    return ((th2(4, 0) / th2(3, 0)) * th2(3, z)) / th2(4, z);
  }
  var jacobiSn = (u, m) => jacobiElliptic("sn", u, m);
  var jacobiCn = (u, m) => jacobiElliptic("cn", u, m);
  var jacobiDn = (u, m) => jacobiElliptic("dn", u, m);
  function airySeries(x) {
    let f = 0;
    let g = 0;
    let pf = 1;
    let pg = 1;
    for (let k = 0; k <= 56; k++) {
      if (k > 0) {
        pf *= 3 * k - 2;
        pg *= 3 * k - 1;
      }
      f += (pf * x ** (3 * k)) / factorial2(3 * k);
      g += (pg * x ** (3 * k + 1)) / factorial2(3 * k + 1);
    }
    return [f, g];
  }
  function airyAsymptotic(x, which) {
    if (x > 0) {
      const zeta33 = (2 / 3) * x ** 1.5;
      let total3 = 0;
      for (let k = 0; k <= 12; k++)
        total3 += ((which === "Ai" ? (-1) ** k : 1) * AIRY_U[k]) / zeta33 ** k;
      return which === "Ai"
        ? (Math.exp(-zeta33) / (2 * Math.sqrt(Math.PI) * x ** 0.25)) * total3
        : (Math.exp(zeta33) / (Math.sqrt(Math.PI) * x ** 0.25)) * total3;
    }
    const y = -x;
    const zeta32 = (2 / 3) * y ** 1.5;
    const phi = zeta32 + Math.PI / 4;
    let total2 = 0;
    for (let k = 0; k <= 12; k++) {
      const angle = phi - (k * Math.PI) / 2;
      total2 +=
        (AIRY_U[k] / zeta32 ** k) *
        (which === "Ai" ? Math.sin(angle) : Math.cos(angle));
    }
    return total2 / (Math.sqrt(Math.PI) * y ** 0.25);
  }
  function airyAi(x) {
    if (x < -8 || x > 9) return airyAsymptotic(x, "Ai");
    if (x <= 4) {
      const [f, g] = airySeries(x);
      return AIRY_C1 * f - AIRY_C2 * g;
    }
    const zeta32 = (2 / 3) * x ** 1.5;
    const steps = 2e3;
    const top = 8;
    const h = top / steps;
    let total2 = 0;
    for (let i = 0; i <= steps; i++) {
      const t = i * h;
      const f = Math.exp(-Math.sqrt(x) * t * t) * Math.cos(t ** 3 / 3);
      total2 += (i === 0 || i === steps ? 1 : i % 2 ? 4 : 2) * f;
    }
    return ((Math.exp(-zeta32) / Math.PI) * (total2 * h)) / 3;
  }
  function airyBi(x) {
    if (x < -8 || x > 12) return airyAsymptotic(x, "Bi");
    const [f, g] = airySeries(x);
    return Math.sqrt(3) * (AIRY_C1 * f + AIRY_C2 * g);
  }
  function derivative(f, x) {
    const h = 1e-3 * Math.max(1, Math.abs(x));
    const d = (k) => (f(x + k) - f(x - k)) / (2 * k);
    return (4 * d(h / 2) - d(h)) / 3;
  }
  var PHI = (1 + Math.sqrt(5)) / 2;
  var fibonacci = (n) =>
    (PHI ** n - Math.cos(Math.PI * n) * PHI ** -n) / Math.sqrt(5);
  function pochhammer2(x, n) {
    if (n === 0) return 1;
    if (isWhole(n) && n > 0) {
      let p = 1;
      for (let j = 0; j < n; j++) p *= x + j;
      return p;
    }
    return gamma(x + n) / gamma(x);
  }
  function hermiteH(n, x) {
    if (!isWhole(n) || n < 0) return NaN;
    return recur(n, 1, 2 * x, (k, a, b) => 2 * x * a - 2 * (k - 1) * b);
  }
  function laguerreL(n, a, x) {
    if (!isWhole(n) || n < 0) return NaN;
    return recur(
      n,
      1,
      1 + a - x,
      (k, p, q2) => ((2 * k - 1 + a - x) * p - (k - 1 + a) * q2) / k
    );
  }
  function gegenbauerC(n, a, x) {
    if (!isWhole(n) || n < 0) return NaN;
    return recur(
      n,
      1,
      2 * a * x,
      (k, p, q2) => (2 * x * (k - 1 + a) * p - (k + 2 * a - 2) * q2) / k
    );
  }
  function bernoulliB(n, x) {
    if (!isWhole(n) || n < 0 || n > 60) return NaN;
    let total2 = 0;
    let binom = 1;
    for (let k = 0; k <= n; k++) {
      total2 += binom * BERNOULLI[k] * x ** (n - k);
      binom = (binom * (n - k)) / (k + 1);
    }
    return total2;
  }
  var bernoulliNumber = (n) =>
    isWhole(n) && n >= 0 && n <= 60 ? BERNOULLI[n] : NaN;
  var EULER_NUMBERS = (() => {
    const e = [1];
    for (let m = 1; m <= 60; m++) {
      if (m % 2) {
        e.push(0);
        continue;
      }
      let total2 = 0;
      let binom = 1;
      for (let k = 0; k < m; k++) {
        if (k % 2 === 0) total2 += binom * e[k];
        binom = (binom * (m - k)) / (k + 1);
      }
      e.push(-total2);
    }
    return e;
  })();
  var eulerNumber = (n) =>
    isWhole(n) && n >= 0 && n <= 60 ? EULER_NUMBERS[n] : NaN;
  function catalan(n) {
    if (isWhole(n) && n >= 0) {
      let c = 1;
      for (let k = 0; k < n; k++) c = (c * 2 * (2 * k + 1)) / (k + 2);
      return Math.round(c);
    }
    return gamma(2 * n + 1) / (gamma(n + 1) * gamma(n + 2));
  }
  function harmonic(n) {
    if (isWhole(n) && n >= 0) {
      let h = 0;
      for (let k = 1; k <= n; k++) h += 1 / k;
      return h;
    }
    return digamma(n + 1) + 0.5772156649015329;
  }
  var lucas = (n) => {
    const v = PHI ** n + Math.cos(Math.PI * n) * PHI ** -n;
    return isWhole(n) ? Math.round(v) : v;
  };
  function expIntE(n, x) {
    if (!isWhole(n) || n < 0 || x < 0) return NaN;
    if (n === 0) return x > 0 ? Math.exp(-x) / x : NaN;
    if (x === 0) return n > 1 ? 1 / (n - 1) : NaN;
    const EPS2 = 1e-16;
    if (x > 1) {
      let b = x + n;
      let c = 1 / 1e-300;
      let d = 1 / b;
      let h = d;
      for (let i = 1; i <= 500; i++) {
        const a = -i * (n - 1 + i);
        b += 2;
        d = 1 / (a * d + b);
        c = b + a / c;
        const del = c * d;
        h *= del;
        if (Math.abs(del - 1) < EPS2) break;
      }
      return h * Math.exp(-x);
    }
    let ans = n - 1 !== 0 ? 1 / (n - 1) : -Math.log(x) - 0.5772156649015329;
    let fact2 = 1;
    for (let i = 1; i <= 500; i++) {
      fact2 *= -x / i;
      let del;
      if (i !== n - 1) del = -fact2 / (i - n + 1);
      else {
        let psi = -0.5772156649015329;
        for (let ii = 1; ii <= n - 1; ii++) psi += 1 / ii;
        del = fact2 * (-Math.log(x) + psi);
      }
      ans += del;
      if (Math.abs(del) < Math.abs(ans) * EPS2) break;
    }
    return ans;
  }
  function struve(nu2, x, modified) {
    if (nu2 <= -0.5 || x < 0) return NaN;
    if (x === 0) return 0;
    const half = Math.PI / 4;
    const h = 1 / (16 * (1 + x / 8));
    let total2 = 0;
    for (let t = -4.5; t <= 4.5; t += h) {
      const u = (Math.PI / 2) * Math.sinh(t);
      const cosh2 = Math.cosh(u);
      const y = Math.tanh(u);
      const w = ((Math.PI / 2) * Math.cosh(t)) / (cosh2 * cosh2);
      const theta = half * (1 + y);
      const c = Math.sin(half * (1 - y));
      const f =
        (modified ? Math.sinh : Math.sin)(x * Math.sin(theta)) *
        (c > 0 ? c ** (2 * nu2) : 0);
      total2 += w * f;
    }
    return (
      ((2 * (x / 2) ** nu2) / (Math.sqrt(Math.PI) * gamma(nu2 + 0.5))) *
      (half * h * total2)
    );
  }
  var struveH = (nu2, x) => struve(nu2, x, false);
  var struveL = (nu2, x) => struve(nu2, x, true);
  var sum = (from, to, body, k = K2) =>
    L2(`\\sum_{${k}=${from}}^{${to}}${L2(body)}`);
  var prod = (from, to, body, k = J2) =>
    L2(`\\prod_{${k}=${from}}^{${to}}${L2(body)}`);
  var pw = (...cases) => `\\left\\{${cases.join(",")}\\right\\}`;
  var whole = (n) => `\\operatorname{mod}${L2(`${n},1`)}=0`;
  var fact = (s) => `${L2(s)}!`;
  var frac = (a, b) => `\\frac{${a}}{${b}}`;
  function pairRecursion(name, params, start, first, stepNext) {
    const p = params.join(",");
    const v = "v_{sf}";
    const zero = params.join("+");
    const point = (pair) =>
      `\\left(${pair.slice(6, -7)}\\right)+0\\left(${zero},${zero}\\right)`;
    return [
      `${op(`${name}s`)}${L2(`${v},n,${p}`)}=${L2(`${v}.y,${stepNext}`)}`,
      `${op(`${name}r`)}${L2(`n,${p}`)}=${pw(
        // ≤, not =: Desmos evaluates every branch of a piecewise, so a branch
        // not taken (order 0, or ½) must still end.
        `n\\le ${start}:${point(first)}`,
        fn(`${name}s`, fn(`${name}r`, `n-1`, ...params), "n", ...params)
      )}`,
    ];
  }
  var prev = `.y`;
  var V2 = "v_{sf}.y";
  var V1 = "v_{sf}.x";
  var J0S = sum(
    "0",
    "60",
    frac(
      `\\left(-1\\right)^{${K2}}${L2("\\frac{x^{2}}{4}")}^{${K2}}`,
      `${fact(K2)}^{2}`
    )
  );
  var J1S = sum(
    "0",
    "60",
    frac(
      `\\left(-1\\right)^{${K2}}${L2("\\frac{x}{2}")}^{2${K2}+1}`,
      `${fact(K2)}${fact(`${K2}+1`)}`
    )
  );
  var I0S = sum(
    "0",
    "40",
    frac(`${L2("\\frac{x^{2}}{4}")}^{${K2}}`, `${fact(K2)}^{2}`)
  );
  var I1S = sum(
    "0",
    "40",
    frac(`${L2("\\frac{x}{2}")}^{2${K2}+1}`, `${fact(K2)}${fact(`${K2}+1`)}`)
  );
  var hankelSum = (list3, trig, phase) =>
    sum(
      "0",
      "15",
      `${at(list3, `${K2}+1`)}x^{-${K2}}${trig}${L2(`${phase}+\\frac{${K2}\\pi}{2}`)}`
    );
  var psiPair = `2${at(H_LIST, `${K2}+1`)}+\\frac{1}{${K2}+1}-2\\cdot${GAMMA_LATEX}`;
  var besselYDefinitions = [
    `${op("BesselYz")}${L2("x")}=${pw(
      `x\\le20:\\frac{2}{\\pi}${L2(`\\ln${L2("\\frac{x}{2}")}+${GAMMA_LATEX}`)}${L2(J0S)}+\\frac{2}{\\pi}${sum("1", "60", `\\left(-1\\right)^{${K2}+1}${at(H_LIST, `${K2}+1`)}${frac(`${L2("\\frac{x^{2}}{4}")}^{${K2}}`, `${fact(K2)}^{2}`)}`)}`,
      `\\sqrt{\\frac{2}{\\pi x}}${hankelSum(A0_LIST, "\\sin", "x-\\frac{\\pi}{4}")}`
    )}`,
    `${op("BesselYo")}${L2("x")}=${pw(
      `x\\le20:\\frac{2}{\\pi}\\ln${L2("\\frac{x}{2}")}${L2(J1S)}-\\frac{2}{\\pi x}-\\frac{1}{\\pi}${sum("0", "60", `${L2(psiPair)}${frac(`\\left(-1\\right)^{${K2}}${L2("\\frac{x}{2}")}^{2${K2}+1}`, `${fact(K2)}${fact(`${K2}+1`)}`)}`)}`,
      `\\sqrt{\\frac{2}{\\pi x}}${hankelSum(A1_LIST, "\\sin", "x-\\frac{3\\pi}{4}")}`
    )}`,
    ...pairRecursion(
      "BesselY",
      ["x"],
      "1",
      B2(`${fn("BesselYz", "x")},${fn("BesselYo", "x")}`),
      `\\frac{2\\left(n-1\\right)}{x}${V2}-${V1}`
    ),
    `${op("BesselY")}${L2("n,x")}=${pw(
      `${whole("n")}:${pw(
        `x>0:\\cos${L2("\\pi\\min\\left(n,0\\right)")}${pw(
          `n=0:${fn("BesselYz", "x")}`,
          `${fn("BesselYr", "\\left|n\\right|", "x")}${prev}`
        )}`
      )}`,
      // Any other order: Y_ν = (J_ν cos νπ − J_{−ν})/sin νπ.
      `x>0:${frac(`${fn("BesselJ", "n", "x")}\\cos${L2("n\\pi")}-${fn("BesselJ", "-n", "x")}`, `\\sin${L2("n\\pi")}`)}`
    )}`,
  ];
  var besselKDefinitions = [
    `${op("BesselKz")}${L2("x")}=${pw(
      `x\\le2:-${L2(`\\ln${L2("\\frac{x}{2}")}+${GAMMA_LATEX}`)}${L2(I0S)}+${sum("1", "40", `${at(H_LIST, `${K2}+1`)}${frac(`${L2("\\frac{x^{2}}{4}")}^{${K2}}`, `${fact(K2)}^{2}`)}`)}`,
      `x\\le20:\\int_{0}^{\\operatorname{arccosh}${L2("1+\\frac{40}{x}")}}e^{-x\\cosh${L2(T)}}d${T}`,
      `\\sqrt{\\frac{\\pi}{2x}}e^{-x}${sum("0", "15", `${at(A0_LIST, `${K2}+1`)}x^{-${K2}}`)}`
    )}`,
    `${op("BesselKo")}${L2("x")}=${pw(
      `x\\le2:\\frac{1}{x}+\\ln${L2("\\frac{x}{2}")}${L2(I1S)}-\\frac{x}{4}${sum("0", "40", `${L2(psiPair)}${frac(`${L2("\\frac{x^{2}}{4}")}^{${K2}}`, `${fact(K2)}${fact(`${K2}+1`)}`)}`)}`,
      `x\\le20:\\int_{0}^{\\operatorname{arccosh}${L2("1+\\frac{40}{x}")}}e^{-x\\cosh${L2(T)}}\\cosh${L2(T)}d${T}`,
      `\\sqrt{\\frac{\\pi}{2x}}e^{-x}${sum("0", "15", `${at(A1_LIST, `${K2}+1`)}x^{-${K2}}`)}`
    )}`,
    ...pairRecursion(
      "BesselK",
      ["x"],
      "1",
      B2(`${fn("BesselKz", "x")},${fn("BesselKo", "x")}`),
      `${V1}+\\frac{2\\left(n-1\\right)}{x}${V2}`
    ),
    `${op("BesselK")}${L2("n,x")}=${pw(
      `${whole("n")}:${pw(
        `x>0:${pw(
          `n=0:${fn("BesselKz", "x")}`,
          `${fn("BesselKr", "\\left|n\\right|", "x")}${prev}`
        )}`
      )}`,
      // Any other order: K_ν = π(I_{−ν} − I_ν)/(2 sin νπ).
      `x>0:${frac(`\\pi${L2(`${fn("BesselI", "-n", "x")}-${fn("BesselI", "n", "x")}`)}`, `2\\sin${L2("n\\pi")}`)}`
    )}`,
  ];
  var sphA = frac(fact(`n+${K2}`), `${fact(K2)}${fact(`n-${K2}`)}2^{${K2}}`);
  var sphSeries = (sign2) =>
    sum(
      "0",
      "40",
      frac(
        `${sign2}x^{n+2${K2}}2^{n}${fact(`n+${K2}`)}`,
        `${fact(K2)}${fact(`2n+2${K2}+1`)}`
      )
    );
  var sphPhase = `x-\\frac{\\left(n+1\\right)\\pi}{2}+\\frac{${K2}\\pi}{2}`;
  var sphericalDefinitions = {
    SphJ: [
      `${op("SphJ")}${L2("n,x")}=${pw(
        `${whole("n")}:${pw(
          `n\\ge0:${pw(
            `\\left|x\\right|\\le n:${sphSeries(`\\left(-1\\right)^{${K2}}`)}`,
            `\\frac{1}{x}${sum("0", "n", `${sphA}x^{-${K2}}\\cos${L2(sphPhase)}`)}`
          )}`
        )}`
      )}`,
    ],
    SphY: [
      `${op("SphY")}${L2("n,x")}=${pw(
        `${whole("n")}:${pw(
          `n\\ge0:\\frac{1}{x}${sum("0", "n", `${sphA}x^{-${K2}}\\sin${L2(sphPhase)}`)}`
        )}`
      )}`,
    ],
    SphI: [
      `${op("SphI")}${L2("n,x")}=${pw(
        `${whole("n")}:${pw(
          `n\\ge0:${pw(
            `\\left|x\\right|\\le n+20:${sphSeries("")}`,
            `\\frac{1}{2x}${L2(`e^{x}${sum("0", "n", `\\left(-1\\right)^{${K2}}${sphA}x^{-${K2}}`)}-\\left(-1\\right)^{n}e^{-x}${sum("0", "n", `${sphA}x^{-${K2}}`)}`)}`
          )}`
        )}`
      )}`,
    ],
    SphK: [
      `${op("SphK")}${L2("n,x")}=${pw(
        `${whole("n")}:${pw(
          `n\\ge0:${pw(`x>0:\\frac{\\pi}{2}e^{-x}${sum("0", "n", `${sphA}x^{-${K2}-1}`)}`)}`
        )}`
      )}`,
    ],
  };
  var legendreStep = `\\frac{\\left(2n-1\\right)x${V2}-\\left(n-1\\right)${V1}}{n}`;
  var legendreDefinitions = [
    ...pairRecursion("LegendreP", ["x"], "0", B2("0,1"), legendreStep),
    `${op("LegendreP")}${L2("n,x")}=${pw(
      `${whole("n")}:${fn("LegendrePr", "\\max\\left(n,-n-1\\right)", "x")}${prev}`
    )}`,
  ];
  var legendreQDefinitions = [
    ...pairRecursion(
      "LegendreQ",
      ["x"],
      "1",
      B2(
        `\\operatorname{arctanh}${L2("x")},x\\operatorname{arctanh}${L2("x")}-1`
      ),
      legendreStep
    ),
    `${op("LegendreQ")}${L2("n,x")}=${pw(
      `${whole("n")}:${pw(
        `\\left|x\\right|<1:${pw(
          `n=0:\\operatorname{arctanh}${L2("x")}`,
          `n>0:${fn("LegendreQr", "n", "x")}${prev}`
        )}`
      )}`
    )}`,
  ];
  var assocStep = `\\frac{\\left(2n-1\\right)x${V2}-\\left(n+m-1\\right)${V1}}{n-m}`;
  var assocDefinitions = [
    ...pairRecursion(
      "AssocP",
      ["m", "x"],
      "m",
      B2(
        `0,\\left(-1\\right)^{m}\\frac{${fact("2m")}}{2^{m}${fact("m")}}${L2("1-x^{2}")}^{\\frac{m}{2}}`
      ),
      assocStep
    ),
    `${op("AssocPp")}${L2("n,m,x")}=${pw(`m>n:0`, `${fn("AssocPr", "n", "m", "x")}${prev}`)}`,
    `${op("AssocLegendre")}${L2("n,m,x")}=${pw(
      `${whole("n")}:${pw(
        `${whole("m")}:${pw(
          `n<0:${fn("AssocLegendre", "-n-1", "m", "x")}`,
          `m<0:${pw(`-m>n:0`, `\\left(-1\\right)^{m}\\frac{${fact("n+m")}}{${fact("n-m")}}${fn("AssocPp", "n", "-m", "x")}`)}`,
          fn("AssocPp", "n", "m", "x")
        )}`
      )}`
    )}`,
  ];
  var jacobiStep = (() => {
    const s = "\\left(2n+a+b\\right)";
    return `\\frac{\\left(2n+a+b-1\\right)\\left(${s}\\left(2n+a+b-2\\right)x+a^{2}-b^{2}\\right)${V2}-2\\left(n+a-1\\right)\\left(n+b-1\\right)${s}${V1}}{2n\\left(n+a+b\\right)\\left(2n+a+b-2\\right)}`;
  })();
  var jacobiDefinitions = [
    ...pairRecursion(
      "JacobiP",
      ["a", "b", "x"],
      "1",
      B2(`1,a+1+\\frac{\\left(a+b+2\\right)\\left(x-1\\right)}{2}`),
      jacobiStep
    ),
    `${op("JacobiP")}${L2("n,a,b,x")}=${pw(
      `${whole("n")}:${pw(`n=0:1`, `n>0:${fn("JacobiPr", "n", "a", "b", "x")}${prev}`)}`
    )}`,
  ];
  var hermiteDefinitions = [
    ...pairRecursion(
      "HermiteHe",
      ["x"],
      "0",
      B2("0,1"),
      `x${V2}-\\left(n-1\\right)${V1}`
    ),
    `${op("HermiteHe")}${L2("n,x")}=${pw(
      `${whole("n")}:${pw(`n\\ge0:${fn("HermiteHer", "n", "x")}${prev}`)}`
    )}`,
  ];
  var polyLogDefinitions = [
    `${op("PolyLogp")}${L2("s,w")}=${pw(
      `\\left|w\\right|\\le0.5:${sum("1", "60", `\\frac{w^{${K2}}}{${K2}^{s}}`)}`,
      `w=1:${at(Z_LIST, `s+${1 - ZETA_FROM}`)}`,
      `${sum("0", "30", `${pw(`${K2}=s-1:0`, at(Z_LIST, `s-${K2}+${1 - ZETA_FROM}`))}\\frac{${L2(`\\ln${L2("w")}`)}^{${K2}}}{${fact(K2)}}`)}+\\frac{${L2(`\\ln${L2("w")}`)}^{s-1}}{${fact("s-1")}}${L2(`${at(H_LIST, "s")}-\\ln${L2(`-\\ln${L2("w")}`)}`)}`
    )}`,
    `${op("PolyLog")}${L2("s,x")}=${pw(
      `${whole("s")}:${pw(
        `s=1:-\\ln${L2("1-x")}`,
        `s\\ge2:${pw(
          `x<-0.5:2^{1-s}${fn("PolyLogp", "s", "x^{2}")}-${fn("PolyLogp", "s", "-x")}`,
          `x\\le1:${fn("PolyLogp", "s", "x")}`
        )}`
      )}`
    )}`,
  ];
  var tiDefinitions = [
    `${op("InvTanInt")}${L2("s,x")}=${pw(
      `\\left|x\\right|\\le1:\\operatorname{sign}${L2("x")}${sum("0", "39", `${at(W_LIST, `${K2}+1`)}\\frac{\\left|x\\right|^{2${K2}+1}}{${L2(`2${K2}+1`)}^{s}}`)}`
    )}`,
  ];
  var chiDefinitions = [
    `${op("LegendreChi")}${L2("s,x")}=${pw(
      `\\left|x\\right|\\le1:\\frac{${fn("PolyLog", "s", "x")}-${fn("PolyLog", "s", "-x")}}{2}`
    )}`,
  ];
  var hurwitzDefinitions = [
    `${op("HurwitzZs")}${L2("s,a,N")}=${sum("0", "N-1", `${L2(`a+${K2}`)}^{-s}`)}+\\frac{${L2("a+N")}^{1-s}}{s-1}+\\frac{${L2("a+N")}^{-s}}{2}+${sum("1", "6", `${at(EM_LIST, K2)}${prod("0", `2${K2}-2`, `s+${J2}`)}${L2("a+N")}^{1-s-2${K2}}`)}`,
    `${op("HurwitzZeta")}${L2("s,a")}=${fn("HurwitzZs", "s", "a", `\\max${L2(`0,\\operatorname{ceil}${L2("15-a")}`)}`)}`,
  ];
  var polygammaDefinitions = [
    `${op("Polygamma")}${L2("n,x")}=${pw(
      `n=0:\\psi${L2("x")}`,
      `${whole("n")}:${pw(`n>0:\\left(-1\\right)^{n+1}${fact("n")}${fn("HurwitzZeta", "n+1", "x")}`)}`
    )}`,
  ];
  var halleyLatex = `w-\\frac{we^{w}-x}{e^{w}\\left(w+1\\right)-\\frac{\\left(w+2\\right)\\left(we^{w}-x\\right)}{2w+2}}`;
  var lambertDefinitions = [
    `${op("LambertWh")}${L2("w,x")}=${halleyLatex}`,
    (() => {
      const p = "\\sqrt{2\\left(ex+1\\right)}";
      let w = pw(
        `x<-0.25:-1-${p}-\\frac{2\\left(ex+1\\right)}{3}-\\frac{11}{72}${L2(p)}^{3}`,
        `\\ln${L2("-x")}-\\ln${L2(`-\\ln${L2("-x")}`)}`
      );
      for (let i = 0; i < 6; i++) w = fn("LambertWh", w, "x");
      return `${op("LambertWm")}${L2("x")}=${pw(
        `x=-\\frac{1}{e}:-1`,
        `-\\frac{1}{e}<x<0:${w}`
      )}`;
    })(),
    `${op("LambertW")}${L2("k,x")}=${pw(`k=0:W_{0}${L2("x")}`, `k=-1:${fn("LambertWm", "x")}`)}`,
  ];
  var thetaDefinitions = [
    `${op("JacobiTheta")}${L2("n,z,q")}=${pw(
      `n=1:2${sum("0", "40", `\\left(-1\\right)^{${K2}}q^{${L2(`${K2}+0.5`)}^{2}}\\sin${L2(`${L2(`2${K2}+1`)}z`)}`)}`,
      `n=2:2${sum("0", "40", `q^{${L2(`${K2}+0.5`)}^{2}}\\cos${L2(`${L2(`2${K2}+1`)}z`)}`)}`,
      `n=3:1+2${sum("1", "40", `q^{${K2}^{2}}\\cos${L2(`2${K2}z`)}`)}`,
      `n=4:1+2${sum("1", "40", `\\left(-1\\right)^{${K2}}q^{${K2}^{2}}\\cos${L2(`2${K2}z`)}`)}`
    )}`,
  ];
  var ellipticHelpers = [
    `${op("AGMr")}${L2("a,b,j")}=${pw(`j=0:\\frac{a+b}{2}`, fn("AGMr", "\\frac{a+b}{2}", "\\sqrt{ab}", "j-1"))}`,
    `${op("EllK")}${L2("m")}=\\frac{\\pi}{2${fn("AGMr", "1", "\\sqrt{1-m}", "12")}}`,
    `${op("EllQ")}${L2("m")}=e^{-\\frac{\\pi${fn("EllK", "1-m")}}{${fn("EllK", "m")}}}`,
  ];
  var th = (n, z) => fn("JacobiTheta", String(n), z, fn("EllQ", "m"));
  var zArg = `\\frac{\\pi u}{2${fn("EllK", "m")}}`;
  var jacobiEllipticDefinitions = {
    sn: [
      `${op("sn")}${L2("u,m")}=${pw(
        `m=0:\\sin${L2("u")}`,
        `m=1:\\tanh${L2("u")}`,
        `0<m<1:\\frac{${th(3, "0")}${th(1, zArg)}}{${th(2, "0")}${th(4, zArg)}}`
      )}`,
    ],
    cn: [
      `${op("cn")}${L2("u,m")}=${pw(
        `m=0:\\cos${L2("u")}`,
        `m=1:\\frac{1}{\\cosh${L2("u")}}`,
        `0<m<1:\\frac{${th(4, "0")}${th(2, zArg)}}{${th(2, "0")}${th(4, zArg)}}`
      )}`,
    ],
    dn: [
      `${op("dn")}${L2("u,m")}=${pw(
        `m=0:1`,
        `m=1:\\frac{1}{\\cosh${L2("u")}}`,
        `0<m<1:\\frac{${th(4, "0")}${th(3, zArg)}}{${th(3, "0")}${th(4, zArg)}}`
      )}`,
    ],
  };
  var airyF = sum(
    "0",
    "56",
    frac(`${prod("0", `${K2}-1`, `3${J2}+1`)}x^{3${K2}}`, fact(`3${K2}`))
  );
  var airyG = sum(
    "0",
    "56",
    frac(`${prod("0", `${K2}-1`, `3${J2}+2`)}x^{3${K2}+1}`, fact(`3${K2}+1`))
  );
  var zeta3 = (x) => `\\frac{2}{3}${x}^{\\frac{3}{2}}`;
  var airyNegative = (trig) =>
    `\\frac{1}{\\sqrt{\\pi}${L2("-x")}^{\\frac{1}{4}}}${sum("0", "12", `\\frac{${at(U_LIST, `${K2}+1`)}}{${L2(zeta3(L2("-x")))}^{${K2}}}${trig}${L2(`${zeta3(L2("-x"))}+\\frac{\\pi}{4}-\\frac{${K2}\\pi}{2}`)}`)}`;
  var airyDefinitions = {
    Ai: [
      `${op("Ai")}${L2("x")}=${pw(
        `x<-8:${airyNegative("\\sin")}`,
        `x\\le4:${num(AIRY_C1)}${L2(airyF)}-${num(AIRY_C2)}${L2(airyG)}`,
        `x\\le9:\\frac{e^{-${zeta3("x")}}}{\\pi}\\int_{0}^{8}e^{-\\sqrt{x}${T}^{2}}\\cos${L2(`\\frac{${T}^{3}}{3}`)}d${T}`,
        `\\frac{e^{-${zeta3("x")}}}{2\\sqrt{\\pi}x^{\\frac{1}{4}}}${sum("0", "12", `\\frac{\\left(-1\\right)^{${K2}}${at(U_LIST, `${K2}+1`)}}{${L2(zeta3("x"))}^{${K2}}}`)}`
      )}`,
    ],
    Bi: [
      `${op("Bi")}${L2("x")}=${pw(
        `x<-8:${airyNegative("\\cos")}`,
        `x\\le12:\\sqrt{3}${L2(`${num(AIRY_C1)}${L2(airyF)}+${num(AIRY_C2)}${L2(airyG)}`)}`,
        `\\frac{e^{${zeta3("x")}}}{\\sqrt{\\pi}x^{\\frac{1}{4}}}${sum("0", "12", `\\frac{${at(U_LIST, `${K2}+1`)}}{${L2(zeta3("x"))}^{${K2}}}`)}`
      )}`,
    ],
  };
  var sharedLetterDefinitions = {
    HermiteH: [
      ...pairRecursion(
        "HermiteH",
        ["x"],
        "0",
        B2("0,1"),
        `2x${V2}-2\\left(n-1\\right)${V1}`
      ),
      `${op("HermiteH")}${L2("n,x")}=${pw(
        `${whole("n")}:${pw(`n\\ge0:${fn("HermiteHr", "n", "x")}${prev}`)}`
      )}`,
    ],
    LaguerreL: [
      ...pairRecursion(
        "LaguerreL",
        ["a", "x"],
        "0",
        B2("0,1"),
        `\\frac{\\left(2n-1+a-x\\right)${V2}-\\left(n-1+a\\right)${V1}}{n}`
      ),
      `${op("LaguerreL")}${L2("n,a,x")}=${pw(
        `${whole("n")}:${pw(`n\\ge0:${fn("LaguerreLr", "n", "a", "x")}${prev}`)}`
      )}`,
    ],
    GegenbauerC: [
      ...pairRecursion(
        "GegenbauerC",
        ["a", "x"],
        "0",
        B2("0,1"),
        `\\frac{2x\\left(n-1+a\\right)${V2}-\\left(n+2a-2\\right)${V1}}{n}`
      ),
      `${op("GegenbauerC")}${L2("n,a,x")}=${pw(
        `${whole("n")}:${pw(`n\\ge0:${fn("GegenbauerCr", "n", "a", "x")}${prev}`)}`
      )}`,
    ],
    BernoulliB: [
      `${op("BernoulliB")}${L2("n,x")}=${pw(
        `${whole("n")}:${pw(
          `0\\le n\\le60:${sum("0", "n", `\\operatorname{nCr}${L2(`n,${K2}`)}${at(BERN_LIST, `${K2}+1`)}x^{n-${K2}}`)}`
        )}`
      )}`,
    ],
    BernoulliNum: [
      `${op("BernoulliNum")}${L2("n")}=${pw(
        `${whole("n")}:${pw(`0\\le n\\le60:${at(BERN_LIST, "n+1")}`)}`
      )}`,
    ],
    EulerNum: [
      `${E_LIST}=${listOf2(EULER_NUMBERS)}`,
      `${op("EulerNum")}${L2("n")}=${pw(
        `${whole("n")}:${pw(`0\\le n\\le60:${at(E_LIST, "n+1")}`)}`
      )}`,
    ],
    Catalan: [
      `${op("Catalan")}${L2("n")}=${pw(
        `${whole("n")}:\\operatorname{round}${L2(frac(fact("2n"), `${fact("n")}${fact("n+1")}`))}`,
        frac(fact("2n"), `${fact("n")}${fact("n+1")}`)
      )}`,
    ],
    Harmonic: [
      `${op("Harmonic")}${L2("n")}=${pw(
        `${whole("n")}:${pw(`n\\ge0:${sum("1", "n", `\\frac{1}{${K2}}`)}`)}`,
        `\\psi${L2("n+1")}+${GAMMA_LATEX}`
      )}`,
    ],
    Lucas: [
      `${op("Lucas")}${L2("n")}=${pw(`${whole("n")}:\\operatorname{round}${L2(fn("Lucasb", "n"))}`, fn("Lucasb", "n"))}`,
      `${op("Lucasb")}${L2("n")}=${L2("\\frac{1+\\sqrt{5}}{2}")}^{n}+\\cos${L2("\\pi n")}${L2("\\frac{1+\\sqrt{5}}{2}")}^{-n}`,
    ],
    // Eₙ(x) = ∫₁^∞ e^{−xt}t^{−n}dt, with t = 1/u so the bounds are finite.
    ExpIntE: [
      `${op("ExpIntE")}${L2("n,x")}=${pw(
        `${whole("n")}:${pw(
          `x>0:${pw(`n=0:\\frac{e^{-x}}{x}`, `\\int_{0}^{1}e^{-\\frac{x}{${T}}}${T}^{n-2}d${T}`)}`,
          `x=0:${pw(`n>1:\\frac{1}{n-1}`)}`
        )}`
      )}`,
    ],
    StruveH: [
      `${op("StruveH")}${L2("v,x")}=${pw(
        `v>-\\frac{1}{2}:${pw(
          `x\\ge0:\\frac{2${L2("\\frac{x}{2}")}^{v}}{\\sqrt{\\pi}${fact("v-\\frac{1}{2}")}}\\int_{0}^{\\frac{\\pi}{2}}\\sin${L2(`x\\sin${L2(T)}`)}${L2(`\\cos${L2(T)}`)}^{2v}d${T}`
        )}`
      )}`,
    ],
    StruveL: [
      `${op("StruveL")}${L2("v,x")}=${pw(
        `v>-\\frac{1}{2}:${pw(
          `x\\ge0:\\frac{2${L2("\\frac{x}{2}")}^{v}}{\\sqrt{\\pi}${fact("v-\\frac{1}{2}")}}\\int_{0}^{\\frac{\\pi}{2}}\\sinh${L2(`x\\sin${L2(T)}`)}${L2(`\\cos${L2(T)}`)}^{2v}d${T}`
        )}`
      )}`,
    ],
  };
  var entry = (
    symbol,
    name,
    notation,
    arity,
    evaluate2,
    definitions,
    needs = [],
    domain
  ) => ({
    symbol,
    name,
    notation,
    arity,
    evaluate: evaluate2,
    // The function's own row first: specialFunctionsIn finds a call by it.
    definitions: [
      ...definitions.filter((d) => d.startsWith(`${op(symbol)}\\left(`)),
      ...definitions.filter((d) => !d.startsWith(`${op(symbol)}\\left(`)),
    ],
    needs,
    ...(domain ? { domain } : {}),
    ...(SAMPLES[symbol] ? { sample: SAMPLES[symbol] } : {}),
  });
  var SAMPLES = {
    SphJ: [2, 1.4],
    SphY: [2, 1.4],
    SphI: [2, 1.4],
    SphK: [2, 1.4],
    LegendreP: [3, 0.4],
    LegendreQ: [3, 0.4],
    AssocLegendre: [3, 1, 0.4],
    JacobiP: [3, 0.5, 1.5, 0.4],
    HermiteHe: [3, 0.4],
    ParabolicD: [3, 0.4],
    PolyLog: [3, 0.4],
    InvTanInt: [3, 0.4],
    LegendreChi: [3, 0.4],
    Polygamma: [2, 1.4],
    LambertW: [-1, -0.2],
    JacobiTheta: [3, 0.4, 0.3],
    sn: [0.4, 0.6],
    cn: [0.4, 0.6],
    dn: [0.4, 0.6],
    HermiteH: [3, 0.4],
    LaguerreL: [3, 0.5, 0.4],
    GegenbauerC: [3, 0.5, 0.4],
    BernoulliB: [3, 0.4],
    BernoulliNum: [4],
    EulerNum: [4],
    ExpIntE: [2, 1.4],
  };
  var TABLE_SYMBOL = "SubscriptTables";
  var SUBSCRIPT_FAMILIES = [
    entry(
      TABLE_SYMBOL,
      "tables for the subscripted families",
      "",
      0,
      () => NaN,
      TABLES
    ),
    entry(
      "BesselY",
      "the Bessel function of the second kind Y",
      "Y_{#1}\\left(#2\\right)",
      2,
      besselY,
      besselYDefinitions,
      [TABLE_SYMBOL],
      "whole orders, x > 0"
    ),
    entry(
      "BesselK",
      "the modified Bessel function of the second kind K",
      "K_{#1}\\left(#2\\right)",
      2,
      besselK,
      besselKDefinitions,
      [TABLE_SYMBOL],
      "whole orders, x > 0"
    ),
    entry(
      "SphJ",
      "the spherical Bessel function j",
      "j_{#1}\\left(#2\\right)",
      2,
      sphericalJ,
      sphericalDefinitions.SphJ,
      [],
      "whole n \u2265 0"
    ),
    entry(
      "SphY",
      "the spherical Bessel function y",
      "y_{#1}\\left(#2\\right)",
      2,
      sphericalY,
      sphericalDefinitions.SphY,
      [],
      "whole n \u2265 0"
    ),
    entry(
      "SphI",
      "the modified spherical Bessel function i",
      "i_{#1}\\left(#2\\right)",
      2,
      sphericalI,
      sphericalDefinitions.SphI,
      [],
      "whole n \u2265 0"
    ),
    entry(
      "SphK",
      "the modified spherical Bessel function k = \u221A(\u03C0/2x) K_{n+\xBD}",
      "k_{#1}\\left(#2\\right)",
      2,
      sphericalK,
      sphericalDefinitions.SphK,
      [],
      "whole n \u2265 0, x > 0"
    ),
    entry(
      "LegendreP",
      "the Legendre polynomial P",
      "P_{#1}\\left(#2\\right)",
      2,
      legendreP,
      legendreDefinitions,
      [],
      "whole n"
    ),
    entry(
      "LegendreQ",
      "the Legendre function of the second kind Q",
      "Q_{#1}\\left(#2\\right)",
      2,
      legendreQ,
      legendreQDefinitions,
      [],
      "whole n \u2265 0, \u22121 < x < 1"
    ),
    entry(
      "AssocLegendre",
      "the associated Legendre function P^m_n, with (\u22121)^m",
      "P_{#1}^{#2}\\left(#3\\right)",
      3,
      associatedLegendre,
      assocDefinitions,
      [],
      "whole n and m, \u22121 \u2264 x \u2264 1"
    ),
    entry(
      "JacobiP",
      "the Jacobi polynomial P^(\u03B1,\u03B2)_n",
      "P_{#1}^{\\left(#2,#3\\right)}\\left(#4\\right)",
      4,
      jacobiP,
      jacobiDefinitions,
      [],
      "whole n \u2265 0"
    ),
    entry(
      "ChebyshevT",
      "the Chebyshev polynomial T",
      "T_{#1}\\left(#2\\right)",
      2,
      chebyshevT,
      [
        `${op("ChebyshevT")}${L2("n,x")}=${pw(`\\left|x\\right|\\le1:\\cos${L2(`n\\arccos${L2("x")}`)}`, `x>1:\\cosh${L2(`n\\operatorname{arccosh}${L2("x")}`)}`, `${whole("n")}:\\left(-1\\right)^{n}\\cosh${L2(`n\\operatorname{arccosh}${L2("-x")}`)}`)}`,
      ]
    ),
    entry(
      "ChebyshevU",
      "the Chebyshev polynomial U",
      "U_{#1}\\left(#2\\right)",
      2,
      chebyshevU,
      [
        `${op("ChebyshevU")}${L2("n,x")}=${pw(
          `x=1:n+1`,
          `\\left|x\\right|<1:\\frac{\\sin${L2(`${L2("n+1")}\\arccos${L2("x")}`)}}{\\sin${L2(`\\arccos${L2("x")}`)}}`,
          `x>1:\\frac{\\sinh${L2(`${L2("n+1")}\\operatorname{arccosh}${L2("x")}`)}}{\\sinh${L2(`\\operatorname{arccosh}${L2("x")}`)}}`,
          `${whole("n")}:\\left(-1\\right)^{n}${pw(`x=-1:n+1`, `\\frac{\\sinh${L2(`${L2("n+1")}\\operatorname{arccosh}${L2("-x")}`)}}{\\sinh${L2(`\\operatorname{arccosh}${L2("-x")}`)}}`)}`
        )}`,
      ]
    ),
    entry(
      "HermiteHe",
      "the probabilists' Hermite polynomial He",
      "He_{#1}\\left(#2\\right)",
      2,
      hermiteHe,
      hermiteDefinitions,
      [],
      "whole n \u2265 0"
    ),
    entry(
      "ParabolicD",
      "the parabolic cylinder function D",
      "D_{#1}\\left(#2\\right)",
      2,
      parabolicD,
      [
        `${op("ParabolicD")}${L2("n,x")}=e^{-\\frac{x^{2}}{4}}${fn("HermiteHe", "n", "x")}`,
      ],
      ["HermiteHe"],
      "whole n \u2265 0"
    ),
    entry(
      "PolyLog",
      "the polylogarithm Li of any whole order",
      "\\operatorname{Li}_{#1}\\left(#2\\right)",
      2,
      polyLog,
      polyLogDefinitions,
      [TABLE_SYMBOL],
      "whole s \u2265 1, \u22121 \u2264 x \u2264 1"
    ),
    entry(
      "InvTanInt",
      "the inverse tangent integral Ti of any order",
      "\\operatorname{Ti}_{#1}\\left(#2\\right)",
      2,
      inverseTangentIntegral,
      tiDefinitions,
      [TABLE_SYMBOL],
      "\u22121 \u2264 x \u2264 1"
    ),
    entry(
      "LegendreChi",
      "Legendre's chi function \u03C7",
      "\\chi_{#1}\\left(#2\\right)",
      2,
      legendreChi,
      chiDefinitions,
      ["PolyLog"],
      "whole s \u2265 1, \u22121 \u2264 x \u2264 1"
    ),
    entry(
      "HurwitzZeta",
      "the Hurwitz zeta function \u03B6(s, a)",
      "\\zeta\\left(#1,#2\\right)",
      2,
      hurwitzZeta,
      hurwitzDefinitions,
      [TABLE_SYMBOL],
      "s \u2260 1"
    ),
    entry(
      "Polygamma",
      "the polygamma function \u03C8^(n)",
      "\\psi^{\\left(#1\\right)}\\left(#2\\right)",
      2,
      polygamma,
      polygammaDefinitions,
      ["psi", "HurwitzZeta"],
      "whole n \u2265 0"
    ),
    entry(
      "LambertW",
      "the Lambert W function, branches W\u2080 and W\u208B\u2081",
      "W_{#1}\\left(#2\\right)",
      2,
      lambertWBranch,
      lambertDefinitions,
      ["W_0"],
      "k = 0 (x \u2265 \u22121/e) or k = \u22121 (\u22121/e \u2264 x < 0)"
    ),
    entry(
      "JacobiTheta",
      "the Jacobi theta function \u03B8",
      "\\theta_{#1}\\left(#2,#3\\right)",
      3,
      jacobiTheta,
      thetaDefinitions,
      [],
      "n = 1, 2, 3, 4 and |q| < 1"
    ),
    entry(
      "sn",
      "the Jacobi elliptic function sn",
      "\\operatorname{sn}\\left(#1,#2\\right)",
      2,
      jacobiSn,
      [...ellipticHelpers, ...jacobiEllipticDefinitions.sn],
      ["JacobiTheta"],
      "0 \u2264 m \u2264 1"
    ),
    entry(
      "cn",
      "the Jacobi elliptic function cn",
      "\\operatorname{cn}\\left(#1,#2\\right)",
      2,
      jacobiCn,
      jacobiEllipticDefinitions.cn,
      ["sn"],
      "0 \u2264 m \u2264 1"
    ),
    entry(
      "dn",
      "the Jacobi elliptic function dn",
      "\\operatorname{dn}\\left(#1,#2\\right)",
      2,
      jacobiDn,
      jacobiEllipticDefinitions.dn,
      ["sn"],
      "0 \u2264 m \u2264 1"
    ),
    entry(
      "Ai",
      "the Airy function Ai",
      "\\operatorname{Ai}\\left(#1\\right)",
      1,
      airyAi,
      airyDefinitions.Ai,
      [TABLE_SYMBOL]
    ),
    entry(
      "Bi",
      "the Airy function Bi",
      "\\operatorname{Bi}\\left(#1\\right)",
      1,
      airyBi,
      airyDefinitions.Bi,
      [TABLE_SYMBOL]
    ),
    entry(
      "Aip",
      "the derivative of the Airy function Ai",
      "\\operatorname{Ai}'\\left(#1\\right)",
      1,
      (x) => derivative(airyAi, x),
      [`${op("Aip")}${L2("x")}=\\frac{d}{dx}${fn("Ai", "x")}`],
      ["Ai"]
    ),
    entry(
      "Bip",
      "the derivative of the Airy function Bi",
      "\\operatorname{Bi}'\\left(#1\\right)",
      1,
      (x) => derivative(airyBi, x),
      [`${op("Bip")}${L2("x")}=\\frac{d}{dx}${fn("Bi", "x")}`],
      ["Bi"]
    ),
    entry("Fib", "the Fibonacci numbers F", "F_{#1}", 1, fibonacci, [
      // Binet's formula, rounded at whole n, where F is a whole number.
      `${op("Fib")}${L2("n")}=${pw(`${whole("n")}:\\operatorname{round}${L2(fn("Fibb", "n"))}`, fn("Fibb", "n"))}`,
      `${op("Fibb")}${L2("n")}=\\frac{${L2("\\frac{1+\\sqrt{5}}{2}")}^{n}-\\cos${L2("\\pi n")}${L2("\\frac{1+\\sqrt{5}}{2}")}^{-n}}{\\sqrt{5}}`,
    ]),
    entry(
      "Poch",
      "the rising factorial (x)\u2099",
      "\\left(#1\\right)_{#2}",
      2,
      pochhammer2,
      [
        `${op("Poch")}${L2("x,n")}=${pw(`n=0:1`, `${whole("n")}:${pw(`n>0:${prod("0", "n-1", `x+${J2}`)}`, `\\frac{${fact("x+n-1")}}{${fact("x-1")}}`)}`, `\\frac{${fact("x+n-1")}}{${fact("x-1")}}`)}`,
      ]
    ),
    entry(
      "HermiteH",
      "the physicists' Hermite polynomial H",
      "H_{#1}\\left(#2\\right)",
      2,
      hermiteH,
      sharedLetterDefinitions.HermiteH
    ),
    entry(
      "LaguerreL",
      "the generalised Laguerre polynomial L^\u03B1",
      "L_{#1}^{#2}\\left(#3\\right)",
      3,
      laguerreL,
      sharedLetterDefinitions.LaguerreL
    ),
    entry(
      "GegenbauerC",
      "the Gegenbauer polynomial C^(\u03B1)",
      "C_{#1}^{\\left(#2\\right)}\\left(#3\\right)",
      3,
      gegenbauerC,
      sharedLetterDefinitions.GegenbauerC
    ),
    entry(
      "BernoulliB",
      "the Bernoulli polynomial B",
      "B_{#1}\\left(#2\\right)",
      2,
      bernoulliB,
      sharedLetterDefinitions.BernoulliB,
      [TABLE_SYMBOL],
      "whole n from 0 to 60"
    ),
    entry(
      "BernoulliNum",
      "the Bernoulli numbers B (B\u2081 = \u2212\xBD)",
      "B_{#1}",
      1,
      bernoulliNumber,
      sharedLetterDefinitions.BernoulliNum,
      [TABLE_SYMBOL],
      "whole n from 0 to 60"
    ),
    entry(
      "EulerNum",
      "the Euler numbers E",
      "E_{#1}",
      1,
      eulerNumber,
      sharedLetterDefinitions.EulerNum,
      [],
      "whole n from 0 to 60"
    ),
    entry(
      "Catalan",
      "the Catalan numbers C",
      "C_{#1}",
      1,
      catalan,
      sharedLetterDefinitions.Catalan
    ),
    entry(
      "Harmonic",
      "the harmonic numbers H",
      "H_{#1}",
      1,
      harmonic,
      sharedLetterDefinitions.Harmonic,
      ["psi"]
    ),
    entry(
      "Lucas",
      "the Lucas numbers L",
      "L_{#1}",
      1,
      lucas,
      sharedLetterDefinitions.Lucas
    ),
    entry(
      "ExpIntE",
      "the generalised exponential integral E",
      "E_{#1}\\left(#2\\right)",
      2,
      expIntE,
      sharedLetterDefinitions.ExpIntE,
      [],
      "whole n, x > 0"
    ),
    entry(
      "StruveH",
      "the Struve function \u{1D407}",
      "\\operatorname{Struve}_{#1}\\left(#2\\right)",
      2,
      struveH,
      sharedLetterDefinitions.StruveH,
      [],
      "\u03BD > \u2212\xBD, x \u2265 0"
    ),
    entry(
      "StruveL",
      "the modified Struve function \u{1D40B}",
      "\\operatorname{StruveL}_{#1}\\left(#2\\right)",
      2,
      struveL,
      sharedLetterDefinitions.StruveL,
      [],
      "\u03BD > \u2212\xBD, x \u2265 0"
    ),
  ];

  // src/symbolic/familyPolynomials.ts
  var gcd = (a, b) => {
    let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
    while (y) [x, y] = [y, x % y];
    return x;
  };
  var q = (n, d = 1n) => {
    if (d < 0n) [n, d] = [-n, -d];
    const g = gcd(n, d) || 1n;
    return { n: n / g, d: d / g };
  };
  var ZERO = q(0n);
  var ONE = q(1n);

  // src/symbolic/variableSubscripts.ts
  var subscriptsOn = true;
  var deltaOn = true;
  var variableSubscriptsOn = () => subscriptsOn;
  var EMPTY = {
    names: /* @__PURE__ */ new Set(),
    sequences: /* @__PURE__ */ new Map(),
    lists: /* @__PURE__ */ new Set(),
  };
  var current = EMPTY;
  function setContext(context) {
    current = context;
  }
  var GREEK = new Set(
    "alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega".split(
      " "
    )
  );
  var SPECIAL_SUBSCRIPTED = /* @__PURE__ */ new Set([
    "\\operatorname{Li}_{2}",
    "\\operatorname{Li}_{3}",
    "\\operatorname{Li}_{4}",
    "\\operatorname{Ti}_{2}",
    "W_{0}",
    "E_{ML}",
  ]);
  var FAMILIES = {
    J: "BesselJ",
    Y: "BesselY",
    I: "BesselI",
    K: "BesselK",
    j: "SphJ",
    y: "SphY",
    i: "SphI",
    k: "SphK",
    Q: "LegendreQ",
    T: "ChebyshevT",
    U: "ChebyshevU",
    He: "HermiteHe",
    // As the catalogue and the printer write it, upright (2026-12-14 audit).
    "\\operatorname{He}": "HermiteHe",
    D: "ParabolicD",
    W: "LambertW",
    "\\operatorname{Li}": "PolyLog",
    "\\operatorname{Ti}": "InvTanInt",
    "\\chi": "LegendreChi",
    "\\theta": "JacobiTheta",
    Struve: "StruveH",
    StruveL: "StruveL",
  };
  var BARE = {
    F: "Fib",
    H: "Harmonic",
    L: "Lucas",
    E: "EulerNum",
    C: "Catalan",
    B: "BernoulliNum",
  };
  var NAMED = {
    BesselJ: { letter: "J", kind: "call", short: "J" },
    BesselY: { letter: "Y", kind: "call", short: "Y" },
    BesselI: { letter: "I", kind: "call", short: "I" },
    BesselK: { letter: "K", kind: "call", short: "K" },
    Legendre: { letter: "P", kind: "call", short: "P" },
    LegendreQ: { letter: "Q", kind: "call", short: "Q" },
    Jacobi: { letter: "P", kind: "call", short: "P" },
    ChebyshevT: { letter: "T", kind: "call", short: "T" },
    ChebyshevU: { letter: "U", kind: "call", short: "U" },
    Hermite: { letter: "H", kind: "call", short: "H" },
    HermiteHe: { letter: "He", kind: "call", short: "He" },
    Laguerre: { letter: "L", kind: "call", short: "L" },
    Gegenbauer: { letter: "C", kind: "call", short: "C" },
    ExpIntE: { letter: "E", kind: "call", short: "E" },
    Bernoulli: { letter: "B", kind: "both", short: "B" },
    Harmonic: { letter: "H", kind: "bare", short: "H" },
    Lucas: { letter: "L", kind: "bare", short: "L" },
    Euler: { letter: "E", kind: "bare", short: "E" },
    Catalan: { letter: "C", kind: "bare", short: "C" },
    Fibonacci: { letter: "F", kind: "bare", short: "F" },
    PolyLog: { letter: "\\operatorname{Li}", kind: "call", short: "Li" },
    LambertW: { letter: "W", kind: "call", short: "W" },
    Struve: { letter: "Struve", kind: "call", short: "\u{1D407}" },
    StruveL: { letter: "StruveL", kind: "call", short: "\u{1D40B}" },
  };
  var TYPED_FAMILY_NAMES = Object.keys(NAMED);
  var SHARED_CALLS = {
    H: "HermiteH",
    E: "ExpIntE",
    B: "BernoulliB",
  };
  var FAMILY_FUNCTION_NAMES = [
    .../* @__PURE__ */ new Set([
      ...Object.values(FAMILIES),
      "LegendreP",
      "AssocLegendre",
      "JacobiP",
      "Fib",
      "Poch",
      "Polygamma",
      "HurwitzZeta",
      "HermiteH",
      "LaguerreL",
      "GegenbauerC",
      "BernoulliB",
      "ExpIntE",
      "StruveH",
      "StruveL",
      ...Object.values(BARE),
    ]),
  ];
  function braceEnd(s, i) {
    let depth = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === "\\") {
        j++;
        continue;
      }
      if (s[j] === "{") depth++;
      else if (s[j] === "}" && --depth === 0) return j + 1;
    }
    return -1;
  }
  function leftEnd(s, i) {
    let depth = 0;
    for (let j = i; j < s.length; j++) {
      if (s.startsWith("\\left", j) && !/[a-zA-Z]/.test(s[j + 5] ?? "")) {
        depth++;
        j += 5;
      } else if (
        s.startsWith("\\right", j) &&
        !/[a-zA-Z]/.test(s[j + 6] ?? "")
      ) {
        depth--;
        j += 6;
        if (s[j] === "\\") while (/[a-zA-Z}]/.test(s[j + 1] ?? "")) j++;
        if (depth === 0) return j + 1;
      }
    }
    return -1;
  }
  function splitArgs(s) {
    const out = [];
    let depth = 0;
    let start = 0;
    for (let j = 0; j < s.length; j++) {
      if (s.startsWith("\\left", j)) depth++;
      else if (s.startsWith("\\right", j)) depth--;
      else if (s[j] === "{") depth++;
      else if (s[j] === "}") depth--;
      else if (s[j] === "," && depth === 0) {
        out.push(s.slice(start, j));
        start = j + 1;
      }
    }
    out.push(s.slice(start));
    return out;
  }
  function definedName(latex) {
    const m =
      /^\s*((?:\\operatorname\{[a-zA-Z]+\}|\\[a-zA-Z]+|[a-zA-Z])(?:_\{[a-zA-Z0-9]+\}|_[a-zA-Z0-9])?)(?:\\left\(|=)/.exec(
        latex
      );
    if (!m) return void 0;
    const name = m[1].replace(/_([a-zA-Z0-9])$/, "_{$1}");
    if (!latex.includes("=")) return void 0;
    return name;
  }
  function freeLetters(latex) {
    const stripped = latex
      .replace(/\\operatorname\{[a-zA-Z]+\}/g, " ")
      .replace(/_\{[^{}]*\}/g, " ")
      .replace(/\\[a-zA-Z]+/g, " ");
    return new Set(stripped.match(/[a-zA-Z]/g) ?? []);
  }
  function contextOf(rows) {
    const names = /* @__PURE__ */ new Set();
    const lists = /* @__PURE__ */ new Set();
    const definitions = [];
    for (const latex of rows) {
      const name = definedName(deltaToName(latex, EMPTY));
      if (!name) continue;
      names.add(name);
      definitions.push({ name, latex });
      const rhs = latex.slice(latex.indexOf("=") + 1).trim();
      if (!name.includes("_") && rhs.startsWith("\\left[")) lists.add(name);
    }
    const sequences = /* @__PURE__ */ new Map();
    for (const { name, latex } of definitions) {
      const m = /^(.*)_\{([a-zA-Z])\}$/.exec(name);
      if (!m) continue;
      const [, base2, index] = m;
      if ("xyz".includes(index) || names.has(base2)) continue;
      const rhs = latex.slice(latex.indexOf("=") + 1);
      if (!freeLetters(rhs).has(index) && !rhs.includes(`${base2}_{`)) continue;
      sequences.set(base2, { index, given: [] });
    }
    for (const [base2, sequence] of sequences) {
      names.delete(`${base2}_{${sequence.index}}`);
      for (const name of names) {
        const given = new RegExp(`^${escape(base2)}_\\{(\\d+)\\}$`).exec(name);
        if (given) sequence.given.push(Number(given[1]));
      }
      sequence.given.sort((a, b) => a - b);
    }
    return { names, sequences, lists };
  }
  var escape = (s) => s.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  function contextKey(context) {
    return JSON.stringify([
      [...context.names].sort((a, b) => a.localeCompare(b)),
      [...context.sequences].sort(([a], [b]) => a.localeCompare(b)),
      [...context.lists].sort((a, b) => a.localeCompare(b)),
    ]);
  }
  function mayTranslate(latex) {
    return (
      (subscriptsOn && /_\{|_[a-zA-Z0-9]|\\psi\^|\\zeta\\left\(/.test(latex)) ||
      (deltaOn && latex.includes("\\Delta"))
    );
  }
  function isSequenceDefinition(latex, context = current) {
    if (!subscriptsOn) return false;
    const m = /^(.*)_\{([a-zA-Z])\}$/.exec(definedName(latex) ?? "");
    return !!m && context.sequences.get(m[1])?.index === m[2];
  }
  function translateRow(latex, context = current) {
    let out = deltaOn ? deltaToName(latex, context) : latex;
    if (!subscriptsOn) return out;
    const name = definedName(out);
    const m = name && /^(.*)_\{([a-zA-Z])\}$/.exec(name);
    const sequence = m ? context.sequences.get(m[1]) : void 0;
    if (m && sequence && sequence.index === m[2]) {
      const [, base2, n] = m;
      const rhs = rewrite(out.slice(out.indexOf("=") + 1), context);
      const recursive = rhs.includes(`${base2}\\left(`);
      const cases = sequence.given.map((k) => `${n}=${k}:${base2}_{${k}}`);
      const last = sequence.given[sequence.given.length - 1];
      const formula =
        recursive && last !== void 0
          ? `${n}>${last}:\\left\\{\\operatorname{mod}\\left(${n},1\\right)=0:${rhs}\\right\\}`
          : rhs;
      out = `${base2}\\left(${n}\\right)=${cases.length ? `\\left\\{${[...cases, formula].join(",")}\\right\\}` : rhs}`;
      return out;
    }
    const eq = out.indexOf("=");
    if (name && eq > 0 && !name.includes("\\Delta"))
      return out.slice(0, eq + 1) + rewrite(out.slice(eq + 1), context);
    return rewrite(out, context);
  }
  function rewrite(s, context) {
    let out = "";
    let i = 0;
    while (i < s.length) {
      let name;
      let end = i;
      if (s.startsWith("\\operatorname{", i)) {
        end = s.indexOf("}", i) + 1;
        name = s.slice(i, end);
      } else if (s[i] === "\\") {
        const word = /^\\([a-zA-Z]+)/.exec(s.slice(i))?.[1] ?? "";
        end = i + 1 + word.length;
        if (word === "left" && s[end] === "(") {
          const close = leftEnd(s, i);
          if (close > 0 && s[close] === "_" && s[close + 1] === "{") {
            const subEnd = braceEnd(s, close + 1);
            const inner = s.slice(end + 1, close - 7);
            const sub2 = s.slice(close + 2, subEnd - 1);
            out += `\\operatorname{Poch}\\left(${rewrite(inner, context)},${rewrite(sub2, context)}\\right)`;
            i = subEnd;
            continue;
          }
        }
        if (GREEK.has(word)) name = s.slice(i, end);
        else {
          out += s.slice(i, end);
          i = end;
          continue;
        }
      } else if (/[a-zA-Z]/.test(s[i])) {
        const previous = out[out.length - 1] ?? "";
        if (s.startsWith("He_{", i) && !/[a-zA-Z]/.test(previous)) {
          name = "He";
          end = i + 2;
        } else {
          name = s[i];
          end = i + 1;
        }
      }
      if (name === void 0) {
        out += s[i];
        i++;
        continue;
      }
      const replaced = afterName(s, name, end, context);
      if (replaced) {
        out += replaced.text;
        i = replaced.end;
      } else {
        out += s.slice(i, end);
        i = end;
      }
    }
    return out;
  }
  function afterName(s, typedName, at2, context) {
    let name = typedName;
    let i = at2;
    let sub2;
    if (s[i] === "_") {
      if (s[i + 1] === "{") {
        const close = braceEnd(s, i + 1);
        if (close < 0) return void 0;
        sub2 = s.slice(i + 2, close - 1);
        i = close;
      } else if (/[a-zA-Z0-9]/.test(s[i + 1] ?? "")) {
        sub2 = s[i + 1];
        i += 2;
      }
    }
    let sup;
    let afterSup = i;
    if (s[i] === "^" && s[i + 1] === "{") {
      const close = braceEnd(s, i + 1);
      if (close > 0) {
        sup = s.slice(i + 2, close - 1);
        afterSup = close;
      }
    }
    const callAt = sup === void 0 ? i : afterSup;
    let args;
    let afterCall = callAt;
    if (s.startsWith("\\left(", callAt)) {
      const close = leftEnd(s, callAt);
      if (close > 0) {
        args = splitArgs(s.slice(callAt + 6, close - 7));
        afterCall = close;
      }
    }
    const r = (x) => rewrite(x, context);
    const call2 = (f, ...xs) =>
      `\\operatorname{${f}}\\left(${xs.map(r).join(",")}\\right)`;
    if (sub2 === void 0) {
      if (
        name === "\\psi" &&
        sup !== void 0 &&
        /^\\left\(.*\\right\)$/.test(sup) &&
        args?.length === 1
      )
        return {
          text: call2("Polygamma", sup.slice(6, -7), args[0]),
          end: afterCall,
        };
      if (name === "\\zeta" && sup === void 0 && args?.length === 2)
        return { text: call2("HurwitzZeta", args[0], args[1]), end: afterCall };
      return void 0;
    }
    const typed = /^\\operatorname\{([a-zA-Z]+)\}$/.exec(name)?.[1];
    const named = typed !== void 0 ? NAMED[typed] : void 0;
    const bare = args === void 0;
    if (named) {
      if (named.kind === "call" && bare) return void 0;
      if (named.kind === "bare" && !bare) return void 0;
      name = named.letter;
    } else {
      const full = `${name}_{${sub2}}`;
      if (/^[a-zA-Z0-9]+$/.test(sub2) && context.names.has(full)) return void 0;
      if (SPECIAL_SUBSCRIPTED.has(full)) return void 0;
      if (context.sequences.has(name))
        return { text: `${name}\\left(${r(sub2)}\\right)`, end: i };
      if (context.lists.has(name))
        return { text: `${name}\\left[${r(sub2)}\\right]`, end: i };
    }
    if (args === void 0) {
      if (!named && /^[a-zA-Z]{2,}$/.test(sub2)) return void 0;
      const sequence = BARE[name];
      return sequence ? { text: call2(sequence, sub2), end: i } : void 0;
    }
    const parameter = (x) => /^\\left\((.*)\\right\)$/.exec(x)?.[1] ?? x;
    if (name === "L")
      return {
        text: call2(
          "LaguerreL",
          sub2,
          sup === void 0 ? "0" : parameter(sup),
          ...args
        ),
        end: afterCall,
      };
    if (name === "C")
      return sup === void 0
        ? void 0
        : {
            text: call2("GegenbauerC", sub2, parameter(sup), ...args),
            end: afterCall,
          };
    if (name === "P") {
      if (sup === void 0)
        return { text: call2("LegendreP", sub2, ...args), end: afterCall };
      const pair = /^\\left\((.*)\\right\)$/.exec(sup);
      const ab = pair && splitArgs(pair[1]);
      if (ab?.length === 2)
        return {
          text: call2("JacobiP", sub2, ab[0], ab[1], ...args),
          end: afterCall,
        };
      return {
        text: call2("AssocLegendre", sub2, sup, ...args),
        end: afterCall,
      };
    }
    const family = FAMILIES[name] ?? SHARED_CALLS[name];
    if (!family) return void 0;
    const value = call2(family, sub2, ...args);
    if (sup === void 0) return { text: value, end: afterCall };
    return { text: `\\left(${value}\\right)^{${r(sup)}}`, end: afterCall };
  }
  function deltaToName(latex, context) {
    if (!latex.includes("\\Delta")) return latex;
    if (context.names.has("\\Delta")) return latex;
    return latex.replace(
      /\\Delta(?![a-zA-Z_])\s*(?:\\([a-zA-Z]+)|([a-zA-Z]))(?:_\{([a-zA-Z0-9]+)\})?/g,
      (whole2, greek, letter, sub2 = "") => {
        if (greek !== void 0 && !GREEK.has(greek)) return whole2;
        const letterName = greek ?? letter;
        const name = `\\Delta_{${letterName}${sub2}}`;
        if (context === EMPTY || context.names.has(name)) return name;
        const base2 = greek !== void 0 ? `\\${greek}` : letter;
        const of = (k) => `${base2}_{${sub2}${k}}`;
        for (const [last, first] of [
          ["f", "i"],
          ["2", "1"],
        ])
          if (context.names.has(of(last)) && context.names.has(of(first)))
            return `\\left(${of(last)}-${of(first)}\\right)`;
        return name;
      }
    );
  }
  var TEXTBOOK = {
    BesselJ: "J_{#1}\\left(#2\\right)",
    BesselY: "Y_{#1}\\left(#2\\right)",
    BesselI: "I_{#1}\\left(#2\\right)",
    BesselK: "K_{#1}\\left(#2\\right)",
    SphJ: "j_{#1}\\left(#2\\right)",
    SphY: "y_{#1}\\left(#2\\right)",
    SphI: "i_{#1}\\left(#2\\right)",
    SphK: "k_{#1}\\left(#2\\right)",
    LegendreP: "P_{#1}\\left(#2\\right)",
    LegendreQ: "Q_{#1}\\left(#2\\right)",
    AssocLegendre: "P_{#1}^{#2}\\left(#3\\right)",
    JacobiP: "P_{#1}^{\\left(#2,#3\\right)}\\left(#4\\right)",
    ChebyshevT: "T_{#1}\\left(#2\\right)",
    ChebyshevU: "U_{#1}\\left(#2\\right)",
    HermiteHe: "He_{#1}\\left(#2\\right)",
    ParabolicD: "D_{#1}\\left(#2\\right)",
    PolyLog: "\\operatorname{Li}_{#1}\\left(#2\\right)",
    InvTanInt: "\\operatorname{Ti}_{#1}\\left(#2\\right)",
    LegendreChi: "\\chi_{#1}\\left(#2\\right)",
    Polygamma: "\\psi^{\\left(#1\\right)}\\left(#2\\right)",
    HurwitzZeta: "\\zeta\\left(#1,#2\\right)",
    LambertW: "W_{#1}\\left(#2\\right)",
    JacobiTheta: "\\theta_{#1}\\left(#2,#3\\right)",
    Fib: "F_{#1}",
    Poch: "\\left(#1\\right)_{#2}",
    HermiteH: "H_{#1}\\left(#2\\right)",
    LaguerreL: "L_{#1}^{#2}\\left(#3\\right)",
    GegenbauerC: "C_{#1}^{\\left(#2\\right)}\\left(#3\\right)",
    BernoulliB: "B_{#1}\\left(#2\\right)",
    ExpIntE: "E_{#1}\\left(#2\\right)",
    StruveH: "\\operatorname{Struve}_{#1}\\left(#2\\right)",
    StruveL: "\\operatorname{StruveL}_{#1}\\left(#2\\right)",
    Harmonic: "H_{#1}",
    Lucas: "L_{#1}",
    EulerNum: "E_{#1}",
    Catalan: "C_{#1}",
    BernoulliNum: "B_{#1}",
  };
  function toTextbook(latex) {
    let out = latex;
    if (deltaOn)
      out = out.replace(
        /\\Delta_\{([a-zA-Z]+)([0-9]*)\}/g,
        (_, n, d) =>
          `\\Delta ${n.length > 1 && GREEK.has(n) ? `\\${n}` : n}${d ? `_{${d}}` : ""}`
      );
    if (!subscriptsOn) return out;
    for (let guard = 0; guard < 50; guard++) {
      const m = /\\operatorname\{([a-zA-Z]+)\}\\left\(/.exec(out);
      let found = false;
      let from = 0;
      let match = m;
      while (match) {
        const at2 = from + match.index;
        const template = TEXTBOOK[match[1]];
        if (template) {
          const open = at2 + match[0].length - 6;
          const close = leftEnd(out, open);
          const args = splitArgs(out.slice(open + 6, close - 7));
          if (close > 0 && template.split(/#\d/).length - 1 === args.length) {
            const text3 = template.replace(
              /#(\d)/g,
              (_, k) => args[Number(k) - 1]
            );
            out = out.slice(0, at2) + text3 + out.slice(close);
            found = true;
            break;
          }
        }
        from = at2 + match[0].length;
        match = /\\operatorname\{([a-zA-Z]+)\}\\left\(/.exec(out.slice(from));
      }
      if (!found) break;
    }
    return out.replace(/(L_\{[^{}]*\})\^\{0\}/g, "$1");
  }

  // src/symbolic/special.ts
  var EULER2 = 0.5772156649015329;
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
    let total2 = 0;
    for (let p = 0; p < panels; p += 1) {
      const mid = a + (p + 0.5) * h;
      for (let i = 0; i < 5; i += 1) {
        const dx = (h / 2) * GL_X[i];
        total2 += GL_W[i] * (g(mid - dx) + g(mid + dx));
      }
    }
    return (total2 * h) / 2;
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
    const N2 = 10;
    let total2 = 0;
    for (let n = 1; n < N2; n += 1) total2 += n ** -s;
    total2 += N2 ** (1 - s) / (s - 1) + N2 ** -s / 2;
    const B3 = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600];
    let rising = s;
    for (let j = 0; j < B3.length; j += 1) {
      total2 += B3[j] * rising * N2 ** (-s - 2 * j - 1);
      rising *= (s + 2 * j + 1) * (s + 2 * j + 2);
    }
    return total2;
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
      : EULER2 + Math.log(x) + integrate(removable(Math.cos, 0), 0, x);
  var Shi = (x) => integrate((t) => (t === 0 ? 1 : Math.sinh(t) / t), 0, x);
  var Chi = (x) =>
    x <= 0
      ? NaN
      : EULER2 + Math.log(x) + integrate(removable(Math.cosh, 0), 0, x);
  var Ei = (x) =>
    x === 0
      ? NaN
      : EULER2 +
        Math.log(Math.abs(x)) +
        integrate(removable(Math.exp, 1), 0, x);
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
    let total2 = 0;
    let power2 = z;
    for (let k = 1; k < 200; k += 1) {
      total2 += power2 / (k * k);
      power2 *= z;
      if (Math.abs(power2) < 1e-18) break;
    }
    return total2;
  }
  var BERNOULLI2 = (() => {
    const b = [1];
    for (let m = 1; m <= 40; m++) {
      let s = 0;
      let c = 1;
      for (let k = 0; k < m; k++) {
        s += c * b[k];
        c = (c * (m + 1 - k)) / (k + 1);
      }
      b.push(-s / (m + 1));
    }
    return b;
  })();
  function polylog(n, z) {
    if (!Number.isInteger(n) || n < 1) return NaN;
    if (n === 1) return z < 1 ? -Math.log(1 - z) : NaN;
    if (n === 2) return dilog(z);
    if (z > 1 || z < -1) return NaN;
    if (z === 1) return zetaWhole(n);
    if (z < -0.5) return 2 ** (1 - n) * polylog(n, z * z) - polylog(n, -z);
    if (z <= 0.5) {
      let total3 = 0;
      let power2 = z;
      for (let k = 1; k < 200; k += 1) {
        total3 += power2 / k ** n;
        power2 *= z;
        if (Math.abs(power2) < 1e-18) break;
      }
      return total3;
    }
    const mu = -Math.log(z);
    let harmonic2 = 0;
    for (let k = 1; k < n; k++) harmonic2 += 1 / k;
    let total2 = 0;
    let term = 1;
    for (let k = 0; k < 40; k++) {
      if (k === n - 1) total2 += term * (harmonic2 - Math.log(mu));
      else total2 += zetaWhole(n - k) * term;
      term *= -mu / (k + 1);
    }
    return total2;
  }
  var ZETA_ODD = {
    3: 1.2020569031595942,
    5: 1.03692775514337,
    7: 1.0083492773819227,
  };
  function zetaWhole(s) {
    if (s === 1) return NaN;
    if (s === 0) return -0.5;
    if (s < 0) return (-1) ** -s * (BERNOULLI2[1 - s] / (1 - s));
    if (s % 2 === 0 && s <= 40) {
      let factorial3 = 1;
      for (let k = 2; k <= s; k++) factorial3 *= k;
      return (
        ((-1) ** (s / 2 + 1) * BERNOULLI2[s] * (2 * Math.PI) ** s) /
        (2 * factorial3)
      );
    }
    return ZETA_ODD[s] ?? zeta(s);
  }
  function ti2(z) {
    if (z < 0) return -ti2(-z);
    if (z > 1) return ti2(1 / z) + (Math.PI / 2) * Math.log(z);
    return integrate((t) => (t === 0 ? 1 : Math.atan(t) / t), 0, z, 0.25);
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
  function besselJ(nu2, x) {
    if (x === 0)
      return nu2 === 0 ? 1 : Number.isInteger(nu2) || nu2 > 0 ? 0 : NaN;
    if (Number.isInteger(nu2)) {
      const N2 = Math.ceil((Math.abs(nu2) + Math.abs(x)) / 2) + 40;
      const h = Math.PI / N2;
      let total3 = 0.5 * (1 + Math.cos(nu2 * Math.PI));
      for (let i = 1; i < N2; i += 1)
        total3 += Math.cos(nu2 * i * h - x * Math.sin(i * h));
      return (total3 * h) / Math.PI;
    }
    let total2 = 0;
    for (let k = 0; k < 120; k += 1) {
      const term =
        ((-1) ** k * (x / 2) ** (2 * k + nu2)) /
        (gamma(k + 1) * gamma(k + nu2 + 1));
      total2 += term;
      if (Math.abs(term) < 1e-18 * Math.max(1, Math.abs(total2)) && k > x)
        break;
    }
    return total2;
  }
  function besselI(nu2, x) {
    if (x === 0)
      return nu2 === 0 ? 1 : Number.isInteger(nu2) || nu2 > 0 ? 0 : NaN;
    if (Number.isInteger(nu2)) {
      const N2 = Math.ceil(Math.abs(nu2) + 2 * Math.abs(x)) + 40;
      const h = Math.PI / N2;
      let total3 = 0.5 * (Math.exp(x) + Math.exp(-x) * Math.cos(nu2 * Math.PI));
      for (let i = 1; i < N2; i += 1)
        total3 += Math.exp(x * Math.cos(i * h)) * Math.cos(nu2 * i * h);
      return (total3 * h) / Math.PI;
    }
    let total2 = 0;
    for (let k = 0; k < 200; k += 1) {
      const term =
        (x / 2) ** (2 * k + nu2) / (gamma(k + 1) * gamma(k + nu2 + 1));
      total2 += term;
      if (Math.abs(term) < 1e-18 * Math.max(1, Math.abs(total2)) && k > x)
        break;
    }
    return total2;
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
  function lowerGammaSeries(a, x) {
    let term = 1 / a;
    let sum3 = term;
    for (let n = 1; n < 500; n++) {
      term *= x / (a + n);
      sum3 += term;
      if (Math.abs(term) < Math.abs(sum3) * 1e-16) break;
    }
    return sum3 * Math.exp(-x + a * Math.log(x));
  }
  function upperGammaFraction(a, x) {
    const tiny = 1e-300;
    let b = x + 1 - a;
    let c = 1 / tiny;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i < 500; i++) {
      const an = -i * (i - a);
      b += 2;
      d = an * d + b;
      if (Math.abs(d) < tiny) d = tiny;
      c = b + an / c;
      if (Math.abs(c) < tiny) c = tiny;
      d = 1 / d;
      const step2 = d * c;
      h *= step2;
      if (Math.abs(step2 - 1) < 1e-16) break;
    }
    return Math.exp(-x + a * Math.log(x)) * h;
  }
  function expIntegralE1(x) {
    if (x > 1) return upperGammaFraction(0, x);
    let sum3 = 0;
    let term = 1;
    for (let k = 1; k < 200; k++) {
      term *= -x / k;
      sum3 += term / k;
      if (Math.abs(term / k) < 1e-17) break;
    }
    return -0.5772156649015329 - Math.log(x) - sum3;
  }
  function upperGamma(a, x) {
    if (!(x >= 0) || !Number.isFinite(a)) return NaN;
    if (x === 0) return a > 0 ? gamma(a) : NaN;
    if (a <= 0 && Number.isInteger(a)) {
      let value = expIntegralE1(x);
      for (let k = -1; k >= a; k--) value = (value - x ** k * Math.exp(-x)) / k;
      return value;
    }
    if (a <= 0) {
      const n = Math.ceil(-a) + 1;
      let value = upperGamma(a + n, x);
      for (let k = n - 1; k >= 0; k--)
        value = (value - x ** (a + k) * Math.exp(-x)) / (a + k);
      return value;
    }
    return x < a + 1
      ? gamma(a) - lowerGammaSeries(a, x)
      : upperGammaFraction(a, x);
  }
  function lowerGamma(a, x) {
    if (!(a > 0) || !(x >= 0)) return NaN;
    if (x === 0) return 0;
    return x < a + 1
      ? lowerGammaSeries(a, x)
      : gamma(a) - upperGammaFraction(a, x);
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
    let sum3 = 0;
    let previous = Infinity;
    for (let k = 1; k <= 80; k += 1) {
      const term = -(z ** -k) * reciprocalGamma(b - a * k);
      if (term !== 0) {
        if (Math.abs(term) > previous) break;
        previous = Math.abs(term);
      }
      sum3 += term;
    }
    if (a > 1) {
      const r = Math.abs(z) ** (1 / a);
      const theta = Math.PI / a;
      sum3 +=
        (2 / a) *
        r ** (1 - b) *
        Math.exp(r * Math.cos(theta)) *
        Math.cos((1 - b) * theta + r * Math.sin(theta));
    }
    return sum3;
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
    let sum3 = 0;
    let quiet = 0;
    for (let k = 0; k < 2e3; k += 1) {
      const arg = a * k + b;
      let term;
      if (k > 0 && z === 0) term = 0;
      else if (arg > 30) {
        const sgn = z < 0 && k % 2 === 1 ? -1 : 1;
        term = sgn * Math.exp(k * lz - lnGammaPositive(arg));
      } else term = z ** k * reciprocalGamma(arg);
      sum3 += term;
      if (Math.abs(term) <= 1e-17 * Math.max(1, Math.abs(sum3))) {
        quiet += 1;
        if (quiet > 6 && k > 2 * Math.abs(z)) break;
      } else quiet = 0;
    }
    return sum3;
  }
  var L3 = (s) => `\\left(${s}\\right)`;
  var T2 = "t_{sf}";
  var U = "u_{sf}";
  var K3 = "k_{sf}";
  function desmosNumber(v) {
    if (v === 0) return "0";
    const [mantissa, exponent] = v.toExponential(16).split("e");
    const e = Number(exponent);
    return e >= -4 && e <= 4
      ? String(Number(v.toPrecision(17)))
      : `${Number(mantissa)}\\cdot10^{${e}}`;
  }
  function polylogPositiveLatex(s, w) {
    const lnw = `\\ln${L3(w)}`;
    const coefficients = [];
    let factorial3 = 1;
    for (let k = 0; k <= 20; k++) {
      if (k > 0) factorial3 *= k;
      coefficients.push(
        k === s - 1 ? "0" : desmosNumber(zetaWhole(s - k) / factorial3)
      );
    }
    let harmonic2 = 0;
    for (let k = 1; k < s; k++) harmonic2 += 1 / k;
    let sFactorial = 1;
    for (let k = 2; k < s; k++) sFactorial *= k;
    const series = `\\sum_{${K3}=1}^{40}\\frac{${L3(w)}^{${K3}}}{${K3}^{${s}}}`;
    const expansion = `\\sum_{${K3}=0}^{20}\\left[${coefficients.join(",")}\\right]\\left[${K3}+1\\right]${L3(lnw)}^{${K3}}+\\frac{${L3(lnw)}^{${s - 1}}}{${sFactorial}}\\left(${desmosNumber(harmonic2)}-\\ln${L3(`-${lnw}`)}\\right)`;
    return `\\left\\{${w}\\le0.5:${series},${w}=1:${desmosNumber(zetaWhole(s))},${expansion}\\right\\}`;
  }
  function polylogUnitLatex(s, z) {
    return `\\left\\{${z}<-0.5:2^{${1 - s}}${polylogPositiveLatex(s, `${z}^{2}`)}-${polylogPositiveLatex(s, `-${L3(z)}`)},${polylogPositiveLatex(s, z)}\\right\\}`;
  }
  function polylogDefinition(s) {
    return `\\operatorname{Li}_{${s}}${L3("z")}=${polylogUnitLatex(s, "z")}`;
  }
  function dilogDefinition() {
    const inverse = "\\frac{1}{z}";
    return `\\operatorname{Li}_{2}${L3("z")}=\\left\\{z<-1:-\\frac{\\pi^{2}}{6}-\\frac{\\left(\\ln${L3("-z")}\\right)^{2}}{2}-${polylogUnitLatex(2, inverse)},${polylogUnitLatex(2, "z")}\\right\\}`;
  }
  var HYP_HELPERS = "hyp_helpers";
  var subscriptDigits = (p, q2) => `${p}${q2}`;
  var HYPERGEOMETRIC = [
    {
      symbol: HYP_HELPERS,
      name: "the helpers of the generalized hypergeometric functions",
      notation: "",
      arity: 0,
      evaluate: () => NaN,
      definitions: hypergeometricHelpers(),
      needs: [],
    },
  ];
  for (let q2 = 0; q2 <= 3; q2++)
    for (let p = 0; p <= Math.min(3, q2 + 1); p++) {
      if (p === 0 && q2 === 0) continue;
      const pq = subscriptDigits(p, q2);
      HYPERGEOMETRIC.push({
        symbol: `hyp_${pq}`,
        name: `the generalized hypergeometric function ${p}F${q2}`,
        notation: `\\operatorname{hyp}_{${pq}}${L3(
          Array.from({ length: p + q2 + 1 }, (_, i) => `#${i + 1}`).join(",")
        )}`,
        arity: p + q2 + 1,
        evaluate: (...args) =>
          hyp(args.slice(0, p), args.slice(p, p + q2), args[p + q2]),
        definitions: [hypergeometricWrapper(p, q2)],
        needs: [HYP_HELPERS],
        domain:
          p === q2 + 1
            ? "|z| < 1, and z < \u22121 where the parameters allow"
            : void 0,
        sample: [
          ...Array.from({ length: p + q2 }, (_, i) => 0.4 + i),
          p === q2 + 1 ? -0.6 : -3.4,
        ],
      });
    }
  var SPECIAL_FUNCTIONS = [
    {
      symbol: "Gamma",
      name: "the gamma function",
      notation: `\\Gamma${L3("#1")}`,
      arity: 1,
      evaluate: gamma,
      definitions: [`\\Gamma${L3("z")}=${L3("z-1")}!`],
      needs: [],
    },
    {
      symbol: "Gamma_r",
      name: "1/\u0393, which is 0 at \u0393's poles",
      notation: `\\frac{1}{\\Gamma${L3("#1")}}`,
      arity: 1,
      evaluate: reciprocalGamma,
      definitions: [
        `\\Gamma_{r}${L3("z")}=\\left\\{z>0:\\frac{1}{${L3("z-1")}!},\\frac{${L3("-z")}!\\sin${L3("\\pi z")}}{\\pi}\\right\\}`,
      ],
      needs: [],
    },
    {
      symbol: "Beta",
      name: "the beta function \u03B2",
      notation: `\\operatorname{Beta}${L3("#1,#2")}`,
      arity: 2,
      evaluate: beta,
      definitions: [
        `\\operatorname{Beta}${L3("a,b")}=\\frac{\\Gamma${L3("a")}\\Gamma${L3("b")}}{\\Gamma${L3("a+b")}}`,
      ],
      needs: ["Gamma"],
    },
    // Typed as the textbook writes them, Γ(a, x) and γ(a, x): the row keeps
    // that, and the evaluator is handed these names (desmosNotation.ts), since
    // Γ(z) here takes one argument and γ alone is Euler's constant.
    {
      symbol: "Gamma_inc",
      name: "the upper incomplete gamma function \u0393(a, x)",
      notation: `\\Gamma${L3("#1,#2")}`,
      arity: 2,
      evaluate: upperGamma,
      definitions: [
        `\\Gamma_{inc}${L3("a,x")}=\\int_{x}^{\\infty}${T2}^{a-1}e^{-${T2}}d${T2}`,
      ],
      needs: [],
      domain: "x > 0",
    },
    {
      symbol: "gamma_inc",
      name: "the lower incomplete gamma function \u03B3(a, x)",
      notation: `\\gamma${L3("#1,#2")}`,
      arity: 2,
      evaluate: lowerGamma,
      definitions: [
        // Below a = 1, t^(a−1) is infinite at 0 and Desmos's quadrature
        // missed by 2 % at a = 0.1 (measured 2026-12-14); with u = tᵃ the
        // integrand e^(−u^(1/a))/a is bounded.
        `\\gamma_{inc}${L3("a,x")}=\\left\\{a<1:\\frac{1}{a}\\int_{0}^{x^{a}}e^{-${U}^{\\frac{1}{a}}}d${U},\\int_{0}^{x}${T2}^{a-1}e^{-${T2}}d${T2}\\right\\}`,
      ],
      needs: [],
      domain: "a > 0, x \u2265 0",
    },
    {
      symbol: "psi",
      name: "the digamma function \u03C8 = \u0393\u2032/\u0393",
      notation: `\\psi${L3("#1")}`,
      arity: 1,
      evaluate: digamma,
      definitions: [
        `\\psi${L3("z")}=\\frac{d}{dz}\\ln${L3("\\left|\\Gamma\\left(z\\right)\\right|")}`,
      ],
      needs: ["Gamma"],
    },
    {
      symbol: "zeta",
      name: "the Riemann zeta function",
      notation: `\\zeta${L3("#1")}`,
      arity: 1,
      evaluate: zeta,
      definitions: [
        `\\zeta${L3("s")}=\\sum_{n=1}^{9}n^{-s}+\\frac{10^{1-s}}{s-1}+\\frac{10^{-s}}{2}+\\frac{s\\cdot10^{-s-1}}{12}-\\frac{s${L3("s+1")}${L3("s+2")}10^{-s-3}}{720}+\\frac{s${L3("s+1")}${L3("s+2")}${L3("s+3")}${L3("s+4")}10^{-s-5}}{30240}-\\frac{s${L3("s+1")}${L3("s+2")}${L3("s+3")}${L3("s+4")}${L3("s+5")}${L3("s+6")}10^{-s-7}}{1209600}`,
      ],
      needs: [],
      domain: "s > \u22123, s \u2260 1",
    },
    {
      symbol: "erf",
      name: "the error function",
      notation: `\\operatorname{erf}${L3("#1")}`,
      arity: 1,
      evaluate: erf,
      definitions: [],
      needs: [],
    },
    {
      symbol: "erfc",
      name: "the complementary error function",
      notation: `\\operatorname{erfc}${L3("#1")}`,
      arity: 1,
      evaluate: erfc,
      definitions: [
        `\\operatorname{erfc}${L3("z")}=1-\\operatorname{erf}${L3("z")}`,
      ],
      needs: [],
    },
    {
      symbol: "erfi",
      name: "the imaginary error function",
      notation: `\\operatorname{erfi}${L3("#1")}`,
      arity: 1,
      evaluate: erfi,
      definitions: [
        `\\operatorname{erfi}${L3("z")}=\\frac{2}{\\sqrt{\\pi}}\\int_{0}^{z}e^{${T2}^{2}}d${T2}`,
      ],
      needs: [],
    },
    {
      symbol: "Si",
      name: "the sine integral",
      notation: `\\operatorname{Si}${L3("#1")}`,
      arity: 1,
      evaluate: Si,
      definitions: [
        `\\operatorname{Si}${L3("z")}=\\int_{0}^{z}\\frac{\\sin${L3(T2)}}{${T2}}d${T2}`,
      ],
      needs: [],
    },
    {
      symbol: "Ci",
      name: "the cosine integral",
      notation: `\\operatorname{Ci}${L3("#1")}`,
      arity: 1,
      evaluate: Ci,
      definitions: [
        `\\operatorname{Ci}${L3("z")}=${EULER2}+\\ln${L3("z")}+\\int_{0}^{z}\\frac{\\cos${L3(T2)}-1}{${T2}}d${T2}`,
      ],
      needs: [],
      domain: "z > 0",
    },
    {
      symbol: "Shi",
      name: "the hyperbolic sine integral",
      notation: `\\operatorname{Shi}${L3("#1")}`,
      arity: 1,
      evaluate: Shi,
      definitions: [
        `\\operatorname{Shi}${L3("z")}=\\int_{0}^{z}\\frac{\\sinh${L3(T2)}}{${T2}}d${T2}`,
      ],
      needs: [],
    },
    {
      symbol: "Chi",
      name: "the hyperbolic cosine integral",
      notation: `\\operatorname{Chi}${L3("#1")}`,
      arity: 1,
      evaluate: Chi,
      definitions: [
        `\\operatorname{Chi}${L3("z")}=${EULER2}+\\ln${L3("z")}+\\int_{0}^{z}\\frac{\\cosh${L3(T2)}-1}{${T2}}d${T2}`,
      ],
      needs: [],
      domain: "z > 0",
    },
    {
      symbol: "Ei",
      name: "the exponential integral",
      notation: `\\operatorname{Ei}${L3("#1")}`,
      arity: 1,
      evaluate: Ei,
      definitions: [
        `\\operatorname{Ei}${L3("z")}=${EULER2}+\\ln${L3("\\left|z\\right|")}+\\int_{0}^{z}\\frac{e^{${T2}}-1}{${T2}}d${T2}`,
      ],
      needs: [],
      domain: "z \u2260 0",
    },
    {
      symbol: "li",
      name: "the logarithmic integral",
      notation: `\\operatorname{li}${L3("#1")}`,
      arity: 1,
      evaluate: li,
      definitions: [
        `\\operatorname{li}${L3("z")}=\\operatorname{Ei}${L3("\\ln" + L3("z"))}`,
      ],
      needs: ["Ei"],
      domain: "z > 0, z \u2260 1",
    },
    {
      symbol: "Li_2",
      name: "the dilogarithm",
      notation: `\\operatorname{Li}_{2}${L3("#1")}`,
      arity: 1,
      evaluate: dilog,
      definitions: [dilogDefinition()],
      needs: [],
      domain: "z \u2264 1 (beyond 1 it is complex)",
    },
    {
      symbol: "Li_3",
      name: "the trilogarithm",
      notation: `\\operatorname{Li}_{3}${L3("#1")}`,
      arity: 1,
      evaluate: (z) => polylog(3, z),
      definitions: [polylogDefinition(3)],
      needs: [],
      domain: "\u22121 \u2264 z \u2264 1",
    },
    {
      symbol: "Li_4",
      name: "the polylogarithm of order 4",
      notation: `\\operatorname{Li}_{4}${L3("#1")}`,
      arity: 1,
      evaluate: (z) => polylog(4, z),
      definitions: [polylogDefinition(4)],
      needs: [],
      domain: "\u22121 \u2264 z \u2264 1",
    },
    {
      symbol: "Ti_2",
      name: "the inverse tangent integral",
      notation: `\\operatorname{Ti}_{2}${L3("#1")}`,
      arity: 1,
      evaluate: ti2,
      definitions: [
        `\\operatorname{Ti}_{2}${L3("z")}=\\int_{0}^{z}\\frac{\\arctan${L3(T2)}}{${T2}}d${T2}`,
      ],
      needs: [],
    },
    {
      symbol: "FresnelS",
      name: "the Fresnel sine integral S",
      notation: `\\operatorname{FresnelS}${L3("#1")}`,
      arity: 1,
      evaluate: fresnelS,
      definitions: [
        `\\operatorname{FresnelS}${L3("z")}=\\int_{0}^{z}\\sin${L3(`\\frac{\\pi ${T2}^{2}}{2}`)}d${T2}`,
      ],
      needs: [],
    },
    {
      symbol: "FresnelC",
      name: "the Fresnel cosine integral C",
      notation: `\\operatorname{FresnelC}${L3("#1")}`,
      arity: 1,
      evaluate: fresnelC,
      definitions: [
        `\\operatorname{FresnelC}${L3("z")}=\\int_{0}^{z}\\cos${L3(`\\frac{\\pi ${T2}^{2}}{2}`)}d${T2}`,
      ],
      needs: [],
    },
    {
      symbol: "BesselJ",
      name: "the Bessel function of the first kind J",
      notation: `\\operatorname{BesselJ}${L3("#1,#2")}`,
      arity: 2,
      evaluate: besselJ,
      definitions: [
        // Whole n: Bessel's integral. Any other order (z > 0): the power
        // series near 0, Schläfli's integral beyond, where the series would
        // cancel; the infinite bound is Desmos's own (measured 2026-12-14).
        `\\operatorname{BesselJ}${L3("n,z")}=\\left\\{\\operatorname{mod}${L3("n,1")}=0:\\frac{1}{\\pi}\\int_{0}^{\\pi}\\cos${L3(`n${U}-z\\sin${L3(U)}`)}d${U},z=0:\\left\\{n>0:0\\right\\},0<z\\le4:${L3(`\\sum_{${U}=0}^{40}\\frac{\\left(-1\\right)^{${U}}${L3("\\frac{z}{2}")}^{2${U}+n}}{${U}!${L3(`${U}+n`)}!}`)},z>4:\\frac{1}{\\pi}\\int_{0}^{\\pi}\\cos${L3(`n${U}-z\\sin${L3(U)}`)}d${U}-\\frac{\\sin${L3("n\\pi")}}{\\pi}\\int_{0}^{\\infty}e^{-z\\sinh${L3(U)}-n${U}}d${U}\\right\\}`,
      ],
      needs: [],
      domain: "any order; z > 0 for an order that is not whole",
    },
    {
      symbol: "BesselI",
      name: "the modified Bessel function of the first kind I",
      notation: `\\operatorname{BesselI}${L3("#1,#2")}`,
      arity: 2,
      evaluate: besselI,
      definitions: [
        // As for BesselJ: the integral at whole n; the series near 0 and
        // Schläfli's integral beyond for any other order, z > 0.
        `\\operatorname{BesselI}${L3("n,z")}=\\left\\{\\operatorname{mod}${L3("n,1")}=0:\\frac{1}{\\pi}\\int_{0}^{\\pi}e^{z\\cos${L3(U)}}\\cos${L3(`n${U}`)}d${U},z=0:\\left\\{n>0:0\\right\\},0<z\\le4:${L3(`\\sum_{${U}=0}^{40}\\frac{${L3("\\frac{z}{2}")}^{2${U}+n}}{${U}!${L3(`${U}+n`)}!}`)},z>4:\\frac{1}{\\pi}\\int_{0}^{\\pi}e^{z\\cos${L3(U)}}\\cos${L3(`n${U}`)}d${U}-\\frac{\\sin${L3("n\\pi")}}{\\pi}\\int_{0}^{\\infty}e^{-z\\cosh${L3(U)}-n${U}}d${U}\\right\\}`,
      ],
      needs: [],
      domain: "any order; z > 0 for an order that is not whole",
    },
    {
      symbol: "W_0",
      name: "the Lambert W function, principal branch W\u2080",
      notation: `W_{0}${L3("#1")}`,
      arity: 1,
      evaluate: lambertW,
      definitions: [
        `W_{0}${L3("z")}=\\frac{1}{\\pi}\\int_{0}^{\\pi}\\ln${L3(`1+\\frac{z\\sin${L3(U)}}{${U}}e^{${U}\\cot${L3(U)}}`)}d${U}`,
      ],
      needs: [],
      domain: "z \u2265 \u22121/e",
    },
    {
      symbol: "EllipticK",
      name: "the complete elliptic integral of the first kind K",
      notation: `\\operatorname{EllipticK}${L3("#1")}`,
      arity: 1,
      evaluate: ellipticK,
      definitions: [
        `\\operatorname{EllipticK}${L3("k")}=\\int_{0}^{\\frac{\\pi}{2}}\\frac{1}{\\sqrt{1-k^{2}\\sin^{2}${L3(U)}}}d${U}`,
      ],
      needs: [],
      domain: "\u22121 < k < 1",
    },
    {
      symbol: "E_ML",
      name: "the Mittag-Leffler function E_{a,b}",
      notation: `E_{ML}${L3("#1,#2,#3")}`,
      arity: 3,
      evaluate: mittagLeffler,
      definitions: [
        `E_{ML}${L3("a,b,z")}=\\sum_{k=0}^{100}z^{k}\\Gamma_{r}${L3("ak+b")}`,
      ],
      needs: ["Gamma_r"],
      domain: "E_ML(a, b, z) is E_{a,b}(z); |z| up to about 30",
    },
    ...HYPERGEOMETRIC,
    // J_n, P_n^m, Li_s and the rest typed with a variable subscript.
    ...SUBSCRIPT_FAMILIES,
  ];
  var BY_SYMBOL = new Map(SPECIAL_FUNCTIONS.map((f) => [f.symbol, f]));
  function definitionEntries(symbols) {
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    const add3 = (symbol) => {
      if (seen.has(symbol)) return;
      seen.add(symbol);
      const f = BY_SYMBOL.get(symbol);
      if (f === void 0) return;
      f.needs.forEach(add3);
      for (const latex of f.definitions) out.push({ symbol, latex });
    };
    for (const symbol of symbols) add3(symbol);
    return out;
  }
  var DESMOS_OPERATOR_NAMES = [
    // Not B, S, C, J, K: single letters a graph already uses for its own
    // things (C is every integration constant).
    "Beta",
    "FresnelS",
    "FresnelC",
    "BesselJ",
    "BesselI",
    "EllipticK",
    // hyp_{pq}, the generalized hypergeometric functions.
    "hyp",
    "Ei",
    "Si",
    "Ci",
    "Shi",
    "Chi",
    "li",
    "Li",
    "Ti",
    "erfc",
    "erfi",
    "Ai",
    "Bi",
    "Aip",
    "Bip",
  ];
  var SHORT_OPERATOR_NAMES = ["sn", "cn", "dn", ...TYPED_FAMILY_NAMES];
  var DESMOS_AUTO_COMMANDS = ["Gamma", "psi", "zeta", "gamma"];
  function withSpecialFunctionNames(config2) {
    const extend = (list3, names) => {
      const have = new Set((list3 ?? "").split(/\s+/).filter(Boolean));
      const missing = names.filter((n) => !have.has(n));
      return missing.length === 0
        ? list3
        : `${list3 ?? ""} ${missing.join(" ")}`.trim();
    };
    config2.autoOperatorNames = extend(config2.autoOperatorNames, [
      ...DESMOS_OPERATOR_NAMES,
      ...(variableSubscriptsOn() ? SHORT_OPERATOR_NAMES : []),
    ]);
    config2.autoCommands = extend(config2.autoCommands, DESMOS_AUTO_COMMANDS);
    return config2;
  }
  var SPECIAL_FUNCTIONS_FOLDER_ID = "dsm-special-functions";
  function definitionFolderItems(symbols) {
    const entries = definitionEntries(symbols);
    const slug = (symbol, i) =>
      `${SPECIAL_FUNCTIONS_FOLDER_ID}-${symbol.replace(/[^a-zA-Z0-9]/g, "")}-${i}`;
    const counts = /* @__PURE__ */ new Map();
    return {
      folder: {
        type: "folder",
        id: SPECIAL_FUNCTIONS_FOLDER_ID,
        title: "Special functions (Calculus Lab)",
        collapsed: true,
        secret: true,
      },
      expressions: entries.map(({ symbol, latex }) => {
        const i = counts.get(symbol) ?? 0;
        counts.set(symbol, i + 1);
        return {
          type: "expression",
          id: slug(symbol, i),
          folderId: SPECIAL_FUNCTIONS_FOLDER_ID,
          latex,
          hidden: true,
          readonly: true,
          secret: true,
        };
      }),
    };
  }
  function ensureSpecialFunctions(calc, symbols, options = {}) {
    const { folder: folder3, expressions } = definitionFolderItems(symbols);
    if (expressions.length === 0) return 0;
    const state = calc.getState();
    const list3 = state.expressions.list;
    const byId = new Map(list3.map((e) => [e.id, e]));
    const missing = expressions.filter((e) => !byId.has(e.id));
    if (options.editing) {
      if (missing.length === 0 || calc.setExpressions === void 0) return 0;
      calc.setExpressions(
        missing.map(({ folderId: _inFolder, ...loose2 }) => loose2)
      );
      return missing.length;
    }
    const loose = expressions.filter(
      (e) => byId.has(e.id) && byId.get(e.id).folderId !== folder3.id
    );
    if (missing.length === 0 && loose.length === 0 && byId.has(folder3.id))
      return 0;
    const ours = /* @__PURE__ */ new Set([
      folder3.id,
      ...expressions.map((e) => e.id),
    ]);
    state.expressions.list = [
      folder3,
      ...expressions,
      ...list3.filter((e) => !ours.has(e.id)),
    ];
    calc.setState(state, { allowUndo: true });
    return missing.length + loose.length;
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
      len2,
      x = this,
      Ctor = x.constructor,
      one2 = new Ctor(1);
    if (!x.isFinite()) return new Ctor(x.s ? 1 / 0 : NaN);
    if (x.isZero()) return one2;
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + Math.max(x.e, x.sd()) + 4;
    Ctor.rounding = 1;
    len2 = x.d.length;
    if (len2 < 32) {
      k = Math.ceil(len2 / 3);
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
      x = one2.minus(cosh2_x.times(d8.minus(cosh2_x.times(d8))));
    }
    return finalise(x, (Ctor.precision = pr), (Ctor.rounding = rm), true);
  };
  P.hyperbolicSine = P.sinh = function () {
    var k,
      pr,
      rm,
      len2,
      x = this,
      Ctor = x.constructor;
    if (!x.isFinite() || x.isZero()) return new Ctor(x);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + Math.max(x.e, x.sd()) + 4;
    Ctor.rounding = 1;
    len2 = x.d.length;
    if (len2 < 3) {
      x = taylorSeries(Ctor, 2, x, x, true);
    } else {
      k = 1.4 * Math.sqrt(len2);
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
      num2,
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
    num2 = naturalLogarithm(arg, sd);
    denominator = isBase10
      ? getLn10(Ctor, sd + 10)
      : naturalLogarithm(base2, sd);
    r = divide2(num2, denominator, sd, 1);
    if (checkRoundingDigits(r.d, (k = pr), rm)) {
      do {
        sd += 10;
        num2 = naturalLogarithm(arg, sd);
        denominator = isBase10
          ? getLn10(Ctor, sd + 10)
          : naturalLogarithm(base2, sd);
        r = divide2(num2, denominator, sd, 1);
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
      len2,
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
        len2 = yd.length;
      } else {
        d = yd;
        e = xe;
        len2 = xd.length;
      }
      i = Math.max(Math.ceil(pr / LOG_BASE), len2) + 2;
      if (k > i) {
        k = i;
        d.length = 1;
      }
      d.reverse();
      for (i = k; i--; ) d.push(0);
      d.reverse();
    } else {
      i = xd.length;
      len2 = yd.length;
      xLTy = i < len2;
      if (xLTy) len2 = i;
      for (i = 0; i < len2; i++) {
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
    len2 = xd.length;
    for (i = yd.length - len2; i > 0; --i) xd[len2++] = 0;
    for (i = yd.length; i > k; ) {
      if (xd[--i] < yd[i]) {
        for (j = i; j && xd[--j] === 0; ) xd[j] = BASE - 1;
        --xd[j];
        xd[i] += BASE;
      }
      xd[i] -= yd[i];
    }
    for (; xd[--len2] === 0; ) xd.pop();
    for (; xd[0] === 0; xd.shift()) --e;
    if (!xd[0]) return new Ctor(rm === 3 ? -0 : 0);
    y.d = xd;
    y.e = getBase10Exponent(xd, e);
    return external ? finalise(y, pr, rm) : y;
  };
  P.modulo = P.mod = function (y) {
    var q2,
      x = this,
      Ctor = x.constructor;
    y = new Ctor(y);
    if (!x.d || !y.s || (y.d && !y.d[0])) return new Ctor(NaN);
    if (!y.d || (x.d && !x.d[0])) {
      return finalise(new Ctor(x), Ctor.precision, Ctor.rounding);
    }
    external = false;
    if (Ctor.modulo == 9) {
      q2 = divide2(x, y.abs(), 0, 3, 1);
      q2.s *= y.s;
    } else {
      q2 = divide2(x, y, 0, Ctor.modulo, 1);
    }
    q2 = q2.times(y);
    external = true;
    return x.minus(q2);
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
      len2,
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
        len2 = yd.length;
      } else {
        d = yd;
        e = k;
        len2 = xd.length;
      }
      k = Math.ceil(pr / LOG_BASE);
      len2 = k > len2 ? k + 1 : len2 + 1;
      if (i > len2) {
        i = len2;
        d.length = 1;
      }
      d.reverse();
      for (; i--; ) d.push(0);
      d.reverse();
    }
    len2 = xd.length;
    i = yd.length;
    if (len2 - i < 0) {
      i = len2;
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
    for (len2 = xd.length; xd[--len2] == 0; ) xd.pop();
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
      q2,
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
      q2 = divide2(n, d, 0, 1, 1);
      d2 = d0.plus(q2.times(d1));
      if (d2.cmp(maxD) == 1) break;
      d0 = d1;
      d1 = d2;
      d2 = n1;
      n1 = n0.plus(q2.times(d2));
      n0 = d2;
      d2 = d;
      d = n.minus(q2.times(d2));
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
    var k, len2, y;
    if (x.isZero()) return x;
    len2 = x.d.length;
    if (len2 < 32) {
      k = Math.ceil(len2 / 3);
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
        prod2,
        prodL,
        q2,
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
      q2 = new Ctor(sign2);
      qd = q2.d = [];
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
                prod2 = multiplyInteger(yd, k, base2);
                prodL = prod2.length;
                remL = rem.length;
                cmp = compare(prod2, rem, prodL, remL);
                if (cmp == 1) {
                  k--;
                  subtract2(prod2, yL < prodL ? yz : yd, prodL, base2);
                }
              } else {
                if (k == 0) cmp = k = 1;
                prod2 = yd.slice();
              }
              prodL = prod2.length;
              if (prodL < remL) prod2.unshift(0);
              subtract2(rem, prod2, remL, base2);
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
        q2.e = e;
        inexact = more;
      } else {
        for (i = 1, k = qd[0]; k >= 10; k /= 10) i++;
        q2.e = i + e * logBase - 1;
        finalise(q2, dp ? pr + q2.e + 1 : pr, rm, more);
      }
      return q2;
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
      len2 = str.length;
    if (isExp) {
      if (sd && (k = sd - len2) > 0) {
        str = str.charAt(0) + "." + str.slice(1) + getZeroString(k);
      } else if (len2 > 1) {
        str = str.charAt(0) + "." + str.slice(1);
      }
      str = str + (x.e < 0 ? "e" : "e+") + x.e;
    } else if (e < 0) {
      str = "0." + getZeroString(-e - 1) + str;
      if (sd && (k = sd - len2) > 0) str += getZeroString(k);
    } else if (e >= len2) {
      str += getZeroString(e + 1 - len2);
      if (sd && (k = sd - e - 1) > 0) str = str + "." + getZeroString(k);
    } else {
      if ((k = e + 1) < len2) str = str.slice(0, k) + "." + str.slice(k);
      if (sd && (k = sd - len2) > 0) {
        if (e + 1 === len2) str += ".";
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
      len2 = w * LOG_BASE + 1;
    w = digits[w];
    if (w) {
      for (; w % 10 == 0; w /= 10) len2--;
      for (w = digits[0]; w >= 10; w /= 10) len2++;
    }
    return len2;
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
      sum3,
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
    denominator = pow2 = sum3 = new Ctor(1);
    Ctor.precision = wpr;
    for (;;) {
      pow2 = finalise(pow2.times(x), wpr, 1);
      denominator = denominator.times(++i);
      t = sum3.plus(divide2(pow2, denominator, wpr, 1));
      if (
        digitsToString(t.d).slice(0, wpr) ===
        digitsToString(sum3.d).slice(0, wpr)
      ) {
        j = k;
        while (j--) sum3 = finalise(sum3.times(sum3), wpr, 1);
        if (sd == null) {
          if (rep < 3 && checkRoundingDigits(sum3.d, wpr - guard, rm, rep)) {
            Ctor.precision = wpr += 10;
            denominator = pow2 = t = new Ctor(1);
            i = 0;
            rep++;
          } else {
            return finalise(sum3, (Ctor.precision = pr), rm, (external = true));
          }
        } else {
          Ctor.precision = pr;
          return sum3;
        }
      }
      sum3 = t;
    }
  }
  function naturalLogarithm(y, sd) {
    var c,
      c0,
      denominator,
      e,
      numerator,
      rep,
      sum3,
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
    sum3 = numerator = x = divide2(x.minus(1), x.plus(1), wpr, 1);
    x2 = finalise(x.times(x), wpr, 1);
    denominator = 3;
    for (;;) {
      numerator = finalise(numerator.times(x2), wpr, 1);
      t = sum3.plus(divide2(numerator, new Ctor(denominator), wpr, 1));
      if (
        digitsToString(t.d).slice(0, wpr) ===
        digitsToString(sum3.d).slice(0, wpr)
      ) {
        sum3 = sum3.times(2);
        if (e !== 0) sum3 = sum3.plus(getLn10(Ctor, wpr + 2, pr).times(e + ""));
        sum3 = divide2(sum3, new Ctor(n), wpr, 1);
        if (sd == null) {
          if (checkRoundingDigits(sum3.d, wpr - guard, rm, rep)) {
            Ctor.precision = wpr += guard;
            t = numerator = x = divide2(x1.minus(1), x1.plus(1), wpr, 1);
            x2 = finalise(x.times(x), wpr, 1);
            denominator = rep = 1;
          } else {
            return finalise(sum3, (Ctor.precision = pr), rm, (external = true));
          }
        } else {
          Ctor.precision = pr;
          return sum3;
        }
      }
      sum3 = t;
      denominator += 2;
    }
  }
  function nonFiniteToString(x) {
    return String((x.s * x.s) / 0);
  }
  function parseDecimal(x, str) {
    var e, i, len2;
    if ((e = str.indexOf(".")) > -1) str = str.replace(".", "");
    if ((i = str.search(/e/i)) > 0) {
      if (e < 0) e = i;
      e += +str.slice(i + 1);
      str = str.substring(0, i);
    } else if (e < 0) {
      e = str.length;
    }
    for (i = 0; str.charCodeAt(i) === 48; i++);
    for (len2 = str.length; str.charCodeAt(len2 - 1) === 48; --len2);
    str = str.slice(i, len2);
    if (str) {
      len2 -= i;
      x.e = e = e - i - 1;
      x.d = [];
      i = (e + 1) % LOG_BASE;
      if (e < 0) i += LOG_BASE;
      if (i < len2) {
        if (i) x.d.push(+str.slice(0, i));
        for (len2 -= LOG_BASE; i < len2; )
          x.d.push(+str.slice(i, (i += LOG_BASE)));
        str = str.slice(i);
        i = LOG_BASE - str.length;
      } else {
        i -= len2;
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
    var base2, Ctor, divisor, i, isFloat, len2, p, xd, xe;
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
      len2 = str.length;
      i = len2 - i;
      divisor = intPow(Ctor, new Ctor(base2), i, i * 2);
    }
    xd = convertBase(str, base2, BASE);
    xe = xd.length - 1;
    for (i = xe; xd[i] === 0; --i) xd.pop();
    if (i < 0) return new Ctor(x.s * 0);
    x.e = getBase10Exponent(xd, xe);
    x.d = xd;
    external = false;
    if (isFloat) x = divide2(x, divisor, len2 * 4);
    if (p) x = x.times(Math.abs(p) < 54 ? mathpow(2, p) : Decimal.pow(2, p));
    external = true;
    return x;
  }
  function sine(Ctor, x) {
    var k,
      len2 = x.d.length;
    if (len2 < 3) {
      return x.isZero() ? x : taylorSeries(Ctor, 2, x, x);
    }
    k = 1.4 * Math.sqrt(len2);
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
      len2,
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
      e = len2 = xd.length;
      for (; xd[--len2] == 0; ) xd.pop();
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
        for (len2 = xd.length; !xd[len2 - 1]; --len2);
        for (i = 0, str = ""; i < len2; i++) str += NUMERALS.charAt(xd[i]);
        if (isExp) {
          if (len2 > 1) {
            if (baseOut == 16 || baseOut == 8) {
              i = baseOut == 16 ? 4 : 3;
              for (--len2; len2 % i; len2++) str += "0";
              xd = convertBase(str, base2, baseOut);
              for (len2 = xd.length; !xd[len2 - 1]; --len2);
              for (i = 1, str = "1."; i < len2; i++)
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
          if (++e > len2) for (e -= len2; e--; ) str += "0";
          else if (e < len2) str = str.slice(0, e) + "." + str.slice(e);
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
  function truncate(arr, len2) {
    if (arr.length > len2) {
      arr.length = len2;
      return true;
    }
  }
  function abs2(x) {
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
    Decimal2.abs = abs2;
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
    Decimal2.sum = sum2;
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
  function sum2() {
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

  // src/symbolic/desmosNotation.ts
  var PAIRS = [
    ["\u230A", "\u230B", "floor"],
    ["\u2308", "\u2309", "ceil"],
  ];
  var TRANSPOSE = /([A-Z](?:_\{[A-Za-z0-9]+\})?)\^\{T\}/g;
  function hasNotation(latex, matrices = /* @__PURE__ */ new Set()) {
    if (/[⌊⌋⌈⌉]|\\binom|\\[Gg]amma\\left\(/.test(latex)) return true;
    return [...latex.matchAll(TRANSPOSE)].some((m) => matrices.has(m[1]));
  }
  function matrixNames(latexList) {
    const out = /* @__PURE__ */ new Set();
    for (const raw of latexList) {
      const latex = raw.trim();
      if (/^T(?:\\left\(.*\\right\))?=/.test(latex))
        return /* @__PURE__ */ new Set();
      const m = /^([A-Z](?:_\{[A-Za-z0-9]+\})?)=\\begin\{bmatrix\}/.exec(latex);
      if (m) out.add(m[1]);
    }
    return out;
  }
  function groupEnd(latex, start) {
    if (latex[start] !== "{") return -1;
    let depth = 0;
    for (let i = start; i < latex.length; i++) {
      if (latex[i] === "\\") {
        i++;
        continue;
      }
      if (latex[i] === "{") depth++;
      else if (latex[i] === "}" && --depth === 0) return i + 1;
    }
    return -1;
  }
  function binomials(latex) {
    let out = "";
    let i = 0;
    for (;;) {
      const at2 = latex.indexOf("\\binom", i);
      if (at2 < 0) return out + latex.slice(i);
      const topEnd = groupEnd(latex, at2 + 6);
      const bottomEnd = topEnd < 0 ? -1 : groupEnd(latex, topEnd);
      if (bottomEnd < 0) return out + latex.slice(i);
      const top = binomials(latex.slice(at2 + 7, topEnd - 1));
      const bottom = binomials(latex.slice(topEnd + 1, bottomEnd - 1));
      out += `${latex.slice(i, at2)}\\operatorname{nCr}\\left(${top},${bottom}\\right)`;
      i = bottomEnd;
    }
  }
  function balanced(latex, open, close) {
    let depth = 0;
    for (const c of latex) {
      if (c === open) depth++;
      else if (c === close && --depth < 0) return false;
    }
    return depth === 0;
  }
  var INCOMPLETE = /\\(Gamma|gamma)\\left\(/g;
  function incompleteGammas(latex) {
    return latex.replace(INCOMPLETE, (match, name, at2) => {
      let depth = 0;
      let commas = 0;
      for (let i = at2 + match.length; i < latex.length; i++) {
        if (latex.startsWith("\\left", i)) {
          depth++;
          i += 4;
        } else if (latex.startsWith("\\right", i)) {
          if (depth === 0) break;
          depth--;
          i += 5;
        } else if (latex[i] === "{") depth++;
        else if (latex[i] === "}") depth--;
        else if (latex[i] === "," && depth === 0) commas++;
      }
      return commas === 1 ? `\\${name}_{inc}\\left(` : match;
    });
  }
  function toDesmosNotation(latex, matrices = /* @__PURE__ */ new Set()) {
    if (!hasNotation(latex, matrices)) return latex;
    let s = incompleteGammas(binomials(latex)).replace(TRANSPOSE, (m, name) =>
      matrices.has(name)
        ? String.raw`\operatorname{transpose}\left(${name}\right)`
        : m
    );
    for (const [open, close, name] of PAIRS)
      if (s.includes(open) && balanced(s, open, close))
        s = s
          .split(open)
          .join(`\\operatorname{${name}}\\left(`)
          .split(close)
          .join("\\right)");
    return s;
  }

  // src/symbolic/notationDisplay.ts
  var HIDDEN = "dsm-notation-hidden";
  var SHAPED = "data-dsm-notation";
  var SHAPES = {
    floor: [
      "M46 0 L56 0 L56 178 L96 178 L96 186 L46 186 Z",
      "M53 0 L63 0 L63 186 L13 186 L13 178 L53 178 Z",
    ],
    ceil: [
      "M46 0 L96 0 L96 8 L56 8 L56 186 L46 186 Z",
      "M13 0 L63 0 L63 186 L53 186 L53 8 L13 8 Z",
    ],
  };
  var SHORT_NAMES = {
    sign: "sgn",
    trace: "tr",
    FresnelS: "S",
    FresnelC: "C",
    // Rafael, 2026-12-06: the Greek letter, not a Latin B. The row keeps
    // Beta, so β stays free as a variable (β = v/c) and Beta(a, b) still
    // evaluates in a graph opened without the extension.
    Beta: "\u03B2",
    EllipticK: "K",
  };
  var GLYPH = "dsm-notation-glyph";
  var GLYPH_TEXT = "data-dsm-glyph";
  function drawShort(letters, name, short) {
    const hide = hiddenFor(name, short);
    if (name.length - hide.length === short.length) {
      for (const i of hide) letters[i].classList.add(HIDDEN);
      return;
    }
    letters[0].classList.add(GLYPH);
    letters[0].setAttribute(GLYPH_TEXT, short);
    for (const l of letters.slice(1)) l.classList.add(HIDDEN);
  }
  function hiddenFor(name, short) {
    const hide = [];
    let j = 0;
    for (let i = 0; i < name.length; i++)
      if (j < short.length && name[i] === short[j]) j++;
      else hide.push(i);
    return hide;
  }
  var PRESCRIPT = "dsm-notation-prescript";
  function drawHypergeometric(letters, supsub) {
    const sub2 = supsub.querySelector(":scope > .dcg-mq-sub");
    const digits = sub2 ? [...sub2.children] : [];
    if (
      digits.length !== 2 ||
      !digits.every((d) => d.classList.contains("dcg-mq-digit")) ||
      supsub.querySelector(":scope > .dcg-mq-sup")
    )
      return;
    const p = Number(digits[0].textContent);
    const q2 = Number(digits[1].textContent);
    letters[0].classList.add(GLYPH, PRESCRIPT);
    letters[0].setAttribute(GLYPH_TEXT, String(p));
    letters[1].classList.add(GLYPH);
    letters[1].setAttribute(GLYPH_TEXT, "F");
    letters[2].classList.add(HIDDEN);
    digits[0].classList.add(HIDDEN);
    const middle = supsub.nextElementSibling?.querySelector(
      ":scope > .dcg-mq-bracket-middle"
    );
    const commas = middle
      ? [...middle.children].filter((c) => c.classList.contains("dcg-mq-comma"))
      : [];
    if (commas.length !== p + q2) return;
    for (const i of /* @__PURE__ */ new Set([p - 1, p + q2 - 1]))
      if (i >= 0) {
        commas[i].classList.add(GLYPH);
        commas[i].setAttribute(GLYPH_TEXT, ";");
      }
  }
  var PRIMED = /* @__PURE__ */ new Set(["Aip", "Bip"]);
  var INCOMPLETE_GAMMA = /* @__PURE__ */ new Set(["\u0393", "\u03B3"]);
  function drawIncompleteGamma(supsub) {
    const head = supsub.previousElementSibling;
    const sub2 = supsub.querySelector(":scope > .dcg-mq-sub");
    if (
      head &&
      INCOMPLETE_GAMMA.has(head.textContent ?? "") &&
      sub2?.textContent === "inc" &&
      !supsub.querySelector(":scope > .dcg-mq-sup") &&
      supsub.nextElementSibling?.classList.contains("dcg-mq-bracket-container")
    )
      supsub.classList.add(HIDDEN);
  }
  var isName = (el) =>
    el?.tagName === "VAR" && el.classList.contains("dcg-mq-operator-name");
  function nameBefore(container) {
    const letters = [];
    let el = container.previousElementSibling;
    while (isName(el)) {
      letters.unshift(el);
      el = el.previousElementSibling;
    }
    return letters;
  }
  function setPath(side, d) {
    const path = side?.querySelector("svg path");
    if (!path) return;
    if (d === void 0) {
      const original = path.getAttribute(`${SHAPED}-was`);
      if (original !== null) path.setAttribute("d", original);
      path.removeAttribute(`${SHAPED}-was`);
      return;
    }
    if (!path.hasAttribute(`${SHAPED}-was`))
      path.setAttribute(`${SHAPED}-was`, path.getAttribute("d") ?? "");
    path.setAttribute("d", d);
  }
  function decorate(root) {
    for (const el of root.querySelectorAll(`.${HIDDEN}`))
      el.classList.remove(HIDDEN);
    for (const el of root.querySelectorAll(`.${GLYPH}`)) {
      el.classList.remove(GLYPH, PRESCRIPT);
      el.removeAttribute(GLYPH_TEXT);
    }
    for (const supsub of root.querySelectorAll(".dcg-mq-supsub")) {
      const letters = nameBefore(supsub);
      if (letters.map((l) => l.textContent).join("") === "hyp")
        drawHypergeometric(letters, supsub);
      drawIncompleteGamma(supsub);
    }
    if (variableSubscriptsOn())
      for (const supsub of root.querySelectorAll(".dcg-mq-supsub")) {
        const letters = nameBefore(supsub);
        const name = letters.map((l) => l.textContent).join("");
        const family = Object.prototype.hasOwnProperty.call(NAMED, name)
          ? NAMED[name]
          : void 0;
        if (family && supsub.querySelector(":scope > .dcg-mq-sub"))
          drawShort(letters, name, family.short);
      }
    for (const container of root.querySelectorAll(
      ".dcg-mq-bracket-container"
    )) {
      const letters = nameBefore(container);
      const name = letters.map((l) => l.textContent).join("");
      const shape = Object.keys(SHAPES).find((n) => name === n);
      const left = container.querySelector(":scope > .dcg-mq-bracket-l");
      const right = container.querySelector(":scope > .dcg-mq-bracket-r");
      const isParen = left?.classList.contains("dcg-mq-paren");
      const short = Object.prototype.hasOwnProperty.call(SHORT_NAMES, name)
        ? SHORT_NAMES[name]
        : void 0;
      if (short !== void 0 && isParen) drawShort(letters, name, short);
      if (PRIMED.has(name) && isParen) {
        const p = letters[letters.length - 1];
        p.classList.add(GLYPH);
        p.setAttribute(GLYPH_TEXT, "\u2032");
      }
      if (shape === void 0 || !isParen) {
        if (container.hasAttribute(SHAPED)) {
          setPath(left, void 0);
          setPath(right, void 0);
          container.removeAttribute(SHAPED);
        }
        continue;
      }
      for (const l of letters) l.classList.add(HIDDEN);
      if (container.getAttribute(SHAPED) !== shape) {
        setPath(left, SHAPES[shape][0]);
        setPath(right, SHAPES[shape][1]);
        container.setAttribute(SHAPED, shape);
      }
    }
  }
  function watchNotationDisplay(root = document) {
    const style = root.createElement("style");
    style.textContent = `.${HIDDEN}{display:none!important}.${GLYPH}{position:relative;-webkit-text-fill-color:transparent}.${GLYPH}::before{content:attr(${GLYPH_TEXT});position:absolute;top:0;left:0;right:0;text-align:center;-webkit-text-fill-color:currentcolor}.${PRESCRIPT}::before{font-size:70%;top:.55em;text-align:right}`;
    root.head.append(style);
    let frame;
    const pending = /* @__PURE__ */ new Set();
    const flush = () => {
      frame = void 0;
      for (const block of pending) if (block.isConnected) decorate(block);
      pending.clear();
    };
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        const target =
          r.target instanceof Element ? r.target : r.target.parentElement;
        const block =
          target?.closest(".dcg-mq-root-block") ??
          target?.closest(".dcg-expressionlist") ??
          null;
        if (block) pending.add(block);
        else if (target) pending.add(target);
      }
      frame ??= requestAnimationFrame(flush);
    });
    observer.observe(root.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    decorate(root.body);
    return () => {
      observer.disconnect();
      if (frame !== void 0) cancelAnimationFrame(frame);
      style.remove();
      for (const el of root.querySelectorAll(`.${HIDDEN}`))
        el.classList.remove(HIDDEN);
      for (const el of root.querySelectorAll(`.${GLYPH}`)) {
        el.classList.remove(GLYPH, PRESCRIPT);
        el.removeAttribute(GLYPH_TEXT);
      }
      for (const c of root.querySelectorAll(`[${SHAPED}]`)) {
        setPath(c.querySelector(":scope > .dcg-mq-bracket-l"), void 0);
        setPath(c.querySelector(":scope > .dcg-mq-bracket-r"), void 0);
        c.removeAttribute(SHAPED);
      }
    };
  }

  // src/symbolic/operatorTyping.ts
  var OPERATOR_TRIGGERS = {
    nabla: "\u2207",
    grad: "\u2207",
    partial: "\u2202",
    del: "\u2202",
    par: "\u2202",
    // ∇· and ∇×, divergence and curl (Rafael, 2026-12-06).
    div: String.raw`∇\cdot`,
    curl: String.raw`∇\times`,
    // The transforms as their script letters; ^-1 after one is the inverse.
    laplace: "\u2112",
    fourier: "\u2131",
    // del waits for ta: delta is δ, which Desmos's own typing never makes
    // (Rafael, 2026-12-07).
    delta: String.raw`\delta`,
  };
  var KEEP_AS_LETTERS = [];
  var BRACKET_TRIGGERS = {
    nCr: "binom",
  };
  var words = () => [
    ...Object.keys(OPERATOR_TRIGGERS),
    ...Object.keys(BRACKET_TRIGGERS),
    ...KEEP_AS_LETTERS,
  ];
  var longer = (run) =>
    words().some((w) => w.length > run.length && w.startsWith(run));
  function swapFor(typed) {
    const [t] = Object.keys(OPERATOR_TRIGGERS)
      .filter((w) => typed.startsWith(w))
      .sort((a, b) => b.length - a.length);
    if (t === void 0) return void 0;
    return { typed, symbol: OPERATOR_TRIGGERS[t], rest: typed.slice(t.length) };
  }
  function step(run, key) {
    if (key === "(" && run && BRACKET_TRIGGERS[run] !== void 0)
      return { run: "", bracket: { typed: run, name: run } };
    if (!/^[a-zA-Z]$/.test(key)) {
      return { run: "", before: run ? swapFor(run) : void 0 };
    }
    if (run === null) return { run: null };
    const next = run + key;
    if (KEEP_AS_LETTERS.includes(next)) return { run: null };
    if (OPERATOR_TRIGGERS[next] !== void 0 && !longer(next))
      return { run: "", after: swapFor(next) };
    if (BRACKET_TRIGGERS[next] !== void 0 || longer(next)) return { run: next };
    return { run: null, before: run ? swapFor(run) : void 0 };
  }
  function focusedField(where) {
    const el = where ?? document.activeElement?.closest(".dcg-math-field");
    return el ? window.Desmos.MathQuill.getApiInstanceForElement(el) : null;
  }
  function applyBracket(b) {
    const field = focusedField();
    if (!field) return;
    for (const _ of b.typed) field.keystroke("Backspace");
    const symbol = BRACKET_TRIGGERS[b.name];
    if (symbol === "binom") {
      field.write(String.raw`\binom{}{}`);
      field.keystroke("Left");
      field.keystroke("Up");
    }
  }
  function apply(s, where) {
    const field = focusedField(where);
    if (!field) return;
    for (const _ of s.typed) field.keystroke("Backspace");
    field.write(s.symbol);
    if (s.rest) field.typedText(s.rest);
  }
  function watchOperatorTyping(root = document, commit) {
    let run = "";
    let where = null;
    let pending;
    let timer;
    let swapped = false;
    const settle = () => {
      clearTimeout(timer);
      const s = pending;
      pending = void 0;
      if (s) {
        apply(s);
        swapped = true;
      }
    };
    const commitField = (el) => {
      const id4 = el?.closest(".dcg-expressionitem")?.getAttribute("expr-id");
      const latex = focusedField(el)?.latex?.();
      if (commit && id4 && latex !== void 0)
        setTimeout(() => commit(id4, latex), 0);
    };
    const reset = () => {
      settle();
      const waiting = run ? swapFor(run) : void 0;
      if (waiting && where?.isConnected) {
        apply(waiting, where);
        commitField(where);
      }
      run = "";
      where = null;
    };
    const onKey = (e) => {
      settle();
      const afterSwap = swapped;
      swapped = false;
      const inField = e.target?.closest?.(".dcg-math-field");
      if (!inField || e.ctrlKey || e.metaKey || e.altKey) {
        run = "";
        return;
      }
      where = inField;
      if (e.key === "Shift") return;
      const s = step(run, e.key);
      ({ run } = s);
      if (s.bracket) {
        e.preventDefault();
        e.stopPropagation();
        applyBracket(s.bracket);
        return;
      }
      if (s.before) apply(s.before);
      if (e.key === " " && (afterSwap || s.before)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (s.after) {
        pending = s.after;
        const at2 = where;
        timer = setTimeout(() => {
          settle();
          commitField(at2);
        }, 30);
      }
    };
    root.addEventListener("keydown", onKey, true);
    root.addEventListener("pointerdown", reset, true);
    root.addEventListener("mousedown", reset, true);
    root.addEventListener("focusin", reset, true);
    root.addEventListener("focusout", reset, true);
    return () => {
      clearTimeout(timer);
      root.removeEventListener("keydown", onKey, true);
      root.removeEventListener("pointerdown", reset, true);
      root.removeEventListener("mousedown", reset, true);
      root.removeEventListener("focusin", reset, true);
      root.removeEventListener("focusout", reset, true);
    };
  }

  // src/symbolic/limitTyping.ts
  function fieldOf(el) {
    const at2 = el.closest(".dcg-math-field");
    return at2 ? window.Desmos.MathQuill.getApiInstanceForElement(at2) : null;
  }
  function limSubscript(root = document) {
    const cursor2 = root.querySelector(".dcg-mq-focused .dcg-mq-cursor");
    const sub2 = cursor2?.parentElement;
    if (!sub2?.classList.contains("dcg-mq-sub")) return void 0;
    const supsub = sub2.parentElement;
    if (!supsub?.classList.contains("dcg-mq-supsub")) return void 0;
    let name = "";
    for (
      let n = supsub.previousElementSibling;
      n?.classList.contains("dcg-mq-operator-name");
      n = n.previousElementSibling
    )
      name = (n.textContent ?? "") + name;
    return name.endsWith("lim") ? sub2 : void 0;
  }
  function partsAfterLim(root = document) {
    const cursor2 = root.querySelector(".dcg-mq-focused .dcg-mq-cursor");
    if (!cursor2) return void 0;
    let count = 0;
    for (
      let n = cursor2.previousElementSibling;
      n;
      n = n.previousElementSibling, count++
    ) {
      if (n.classList.contains("dcg-mq-binary-operator")) return void 0;
      if (
        n.classList.contains("dcg-mq-supsub") &&
        n.classList.contains("dcg-mq-after-operator-name")
      ) {
        let name = "";
        for (
          let m = n.previousElementSibling;
          m?.classList.contains("dcg-mq-operator-name");
          m = m.previousElementSibling
        )
          name = (m.textContent ?? "") + name;
        return name.endsWith("lim") && count > 0 ? count : void 0;
      }
    }
    return void 0;
  }
  function before(sub2) {
    let text3 = "";
    for (const n of sub2.children) {
      if (n.classList.contains("dcg-mq-cursor")) break;
      text3 += n.textContent ?? "";
    }
    return text3.replace(/\s/g, "");
  }
  function watchLimitTyping(root = document, commit) {
    const committed = (el, field) => {
      const id4 = el.closest(".dcg-expressionitem")?.getAttribute("expr-id");
      if (commit && id4) setTimeout(() => commit(id4, field.latex()), 0);
    };
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "/") {
        const after = partsAfterLim(root);
        if (after === void 0) return;
        const cursor2 = root.querySelector(".dcg-mq-focused .dcg-mq-cursor");
        const f = cursor2 && fieldOf(cursor2);
        if (!f) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        for (let k = 0; k < after; k++) f.keystroke("Shift-Left");
        f.typedText("/");
        committed(cursor2, f);
        return;
      }
      const sub2 = limSubscript(root);
      if (!sub2) return;
      const field = fieldOf(sub2);
      if (!field) return;
      const left = before(sub2);
      let latex;
      let erase = 0;
      if (e.key === ">" && /[-−]$/.test(left)) {
        erase = 1;
        latex = String.raw`\to `;
      } else if (e.key === "-" || e.key === "+") {
        const value = /→(.+)$/.exec(left)?.[1];
        latex = value === void 0 ? e.key : `^{${e.key}}`;
      }
      if (latex !== void 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        for (let k = 0; k < erase; k++) field.keystroke("Backspace");
        field.write(latex);
        committed(sub2, field);
        return;
      }
      if (!/^[a-zA-Z]$/.test(e.key)) return;
      setTimeout(() => {
        const now = limSubscript(root);
        if (!now) return;
        const text3 = before(now);
        const word = /(inf|pi)$/.exec(text3)?.[1];
        if (!word) return;
        const f = fieldOf(now);
        if (!f) return;
        for (const _ of word) f.keystroke("Backspace");
        f.write(word === "inf" ? String.raw`\infty ` : String.raw`\pi `);
        committed(now, f);
      }, 0);
    };
    root.addEventListener("keydown", onKey, true);
    return () => root.removeEventListener("keydown", onKey, true);
  }

  // src/symbolic/evaluatorStatements.ts
  var BLANK = {
    type: "statement",
    latex: "",
    label: "",
    color: "#000000",
    extendTo3D: false,
    pointStyle: "POINT",
    lineStyle: "SOLID",
    arrowMode: "DEFAULT",
    dragMode: "NONE",
    labelSize: "",
    labelOrientation: "default",
    suppressTextOutline: false,
    pointOutline: false,
    interactiveLabel: false,
    editableLabelMode: "NONE",
    residualVariable: "",
    regressionParameters: {},
    isLogModeRegression: false,
    showLabel: false,
    showAngleLabel: false,
    shouldGraph: false,
    slider: {
      min: "",
      max: "",
      softMin: "-10",
      softMax: "10",
      step: "",
      isPlayingOnce: false,
    },
    strictIntersection: false,
    isInConstructionsFolder: false,
    inference: {
      significance: { show: false },
      confidence: { show: false },
      chiSquare: { showTable: false, showExpected: true },
    },
    connectToNotebook: false,
    notebookTokenLatex: "",
    polarDomain: { min: "", max: "" },
    parametricDomain: { min: "", max: "" },
    parametricDomain3Du: { min: "", max: "" },
    parametricDomain3Dv: { min: "", max: "" },
    parametricDomain3Dr: { min: "", max: "" },
    parametricDomain3Dphi: { min: "", max: "" },
    cdf: {
      show: false,
      bound1: "",
      bound2: "",
      p: "",
      tails: "inner",
      compute: "p",
    },
    plotType: "pdf",
    showSummary: false,
    colorLatex: "",
    description: "",
    fillOpacity: "",
    surfaceOpacity: "",
    lineOpacity: "",
    pointOpacity: "",
    pointSize: "",
    movablePointSize: "",
    lineWidth: "",
    resolution: "",
    labelAngle: "",
    vizProps: {
      breadth: "",
      axisOffset: "",
      alignedAxis: "x",
      showBoxplotOutliers: true,
      binAlignment: "center",
      dotplotXMode: "exact",
      histogramMode: "",
    },
    clickableInfo: { enabled: false, latex: "" },
    index: 1e5,
  };
  function statementOf(id4, extra) {
    const { graph } = extra;
    return {
      ...BLANK,
      id: id4,
      latex: extra.latex,
      ...(graph
        ? {
            ...graph,
            shouldGraph: !graph.hidden,
            hidden: void 0,
          }
        : {}),
    };
  }

  // src/symbolic/hiddenDefinitions.ts
  var ID_PREFIX = "dsm-sf-hidden-";
  var HIDDEN_ID_PREFIX = ID_PREFIX;
  function library() {
    const out = /* @__PURE__ */ new Map();
    const counts = /* @__PURE__ */ new Map();
    for (const { symbol, latex } of definitionEntries(
      SPECIAL_FUNCTIONS.map((f) => f.symbol)
    )) {
      const i = counts.get(symbol) ?? 0;
      counts.set(symbol, i + 1);
      const id4 = `${ID_PREFIX}${symbol.replace(/[^a-zA-Z0-9]/g, "")}-${i}`;
      const compact = latex.replace(/\s/g, "");
      const head = compact.slice(0, compact.indexOf("\\left(") + 6);
      out.set(id4, { symbol, latex, head });
    }
    return out;
  }
  var HiddenDefinitions = class {
    constructor(evaluator, rowLatex) {
      this.evaluator = evaluator;
      this.rowLatex = rowLatex;
      this.all = library();
      /** What the evaluator holds of ours, by id. */
      this.held = /* @__PURE__ */ new Map();
      this.active = true;
      this.original = evaluator.popChangeSet;
      this.wrapped = () => {
        const change = this.original.call(evaluator);
        if (!this.active || !change) return change;
        if (!change.statements && !change.isCompleteState) return change;
        return this.withOurs(change);
      };
      evaluator.popChangeSet = this.wrapped;
      const { changed } = this.diff();
      for (const id4 of changed) evaluator.addStatement(this.held.get(id4));
    }
    /** The ids that should be held: all but those a row defines itself. */
    wanted() {
      const rows = this.rowLatex().map((l) => l.replace(/\s/g, ""));
      const theirs = /* @__PURE__ */ new Set();
      for (const entry2 of this.all.values())
        if (rows.some((r) => r.startsWith(entry2.head) && r.includes("=")))
          theirs.add(entry2.symbol);
      return new Set(
        [...this.all]
          .filter(([, e]) => !theirs.has(e.symbol))
          .map(([id4]) => id4)
      );
    }
    diff() {
      const want = this.wanted();
      const removed = [...this.held.keys()].filter((id4) => !want.has(id4));
      for (const id4 of removed) this.held.delete(id4);
      const changed = [];
      for (const id4 of want)
        if (!this.held.has(id4)) {
          this.held.set(
            id4,
            statementOf(id4, { latex: this.all.get(id4).latex })
          );
          changed.push(id4);
        }
      return { changed, removed };
    }
    withOurs(change) {
      const statements = { ...change.statements };
      const { changed, removed } = this.diff();
      for (const id4 of change.isCompleteState ? this.held.keys() : changed)
        statements[id4] = this.held.get(id4);
      if (removed.length)
        queueMicrotask(() => {
          for (const id4 of removed)
            if (!this.held.has(id4)) this.evaluator.removeStatement(id4);
        });
      return { ...change, statements };
    }
    stop() {
      this.active = false;
      for (const id4 of this.held.keys()) this.evaluator.removeStatement(id4);
      this.held.clear();
      if (this.evaluator.popChangeSet === this.wrapped)
        this.evaluator.popChangeSet = this.original;
    }
  };

  // src/symbolic/notationInstall.ts
  var owners = /* @__PURE__ */ new Set();
  var refresh = () => {};
  var installed;
  function withNotation(evaluator) {
    const all = evaluator.changeSets?.cumulativeChangeSet?.statements ?? {};
    const matrices = matrixNames(latexOf(all));
    return Object.values(all).filter(
      (s) =>
        typeof s.latex === "string" &&
        (hasNotation(s.latex, matrices) || mayTranslate(s.latex))
    );
  }
  var latexOf = (statements) =>
    Object.values(statements).flatMap((s) =>
      typeof s.latex === "string" ? [s.latex] : []
    );
  function translate(calc) {
    const evaluator = calc.controller.evaluator;
    if (typeof evaluator?.popChangeSet !== "function") return () => {};
    let active = true;
    const original = evaluator.popChangeSet;
    let lastKey = "";
    const wrapped = () => {
      const change = original.call(evaluator);
      if (!active || !change?.statements) return change;
      let statements;
      const held = evaluator.changeSets?.cumulativeChangeSet?.statements ?? {};
      const matrices = matrixNames([
        ...latexOf(held),
        ...latexOf(change.statements),
      ]);
      const context = contextOf(latexOf({ ...held, ...change.statements }));
      setContext(context);
      const key = contextKey(context);
      if (key !== lastKey) {
        const first = lastKey === "";
        lastKey = key;
        if (!first) {
          const again = Object.entries(held).filter(
            ([id4, s]) =>
              !(id4 in change.statements) &&
              typeof s.latex === "string" &&
              mayTranslate(s.latex)
          );
          if (again.length)
            queueMicrotask(() => {
              for (const [, s] of again) evaluator.addStatement(s);
            });
        }
      }
      for (const [id4, s] of Object.entries(change.statements)) {
        if (typeof s.latex !== "string") continue;
        if (id4.startsWith(HIDDEN_ID_PREFIX)) continue;
        let latex = mayTranslate(s.latex)
          ? translateRow(s.latex, context)
          : s.latex;
        if (hasNotation(latex, matrices))
          latex = toDesmosNotation(latex, matrices);
        const sequence = isSequenceDefinition(s.latex, context);
        if (latex !== s.latex || sequence) {
          statements ??= { ...change.statements };
          statements[id4] = sequence
            ? { ...s, latex, shouldGraph: false }
            : { ...s, latex };
        }
      }
      return statements ? { ...change, statements } : change;
    };
    refresh = () => {
      const held = evaluator.changeSets?.cumulativeChangeSet?.statements ?? {};
      for (const s of Object.values(held))
        if (
          typeof s.latex === "string" &&
          /_|\\Delta|\\psi|\\zeta|\\left\(/.test(s.latex)
        )
          evaluator.addStatement(s);
    };
    evaluator.popChangeSet = wrapped;
    const resend = () => {
      for (const s of withNotation(evaluator)) evaluator.addStatement(s);
    };
    resend();
    return () => {
      active = false;
      refresh = () => {};
      if (evaluator.popChangeSet === wrapped) evaluator.popChangeSet = original;
      resend();
    };
  }
  function useNotation(owner, calc) {
    owners.add(owner);
    if (installed !== void 0) return;
    const commit = (id4, latex) => {
      const row = calc.getExpressions().find((e) => e.id === id4);
      if (row && "latex" in row && row.latex !== latex)
        calc.setExpression({ id: id4, latex });
    };
    const stopTyping = watchOperatorTyping(document, commit);
    const stopLimits = watchLimitTyping(document, commit);
    const stopDrawing = watchNotationDisplay();
    const stopTranslating = translate(calc);
    installed = {
      stop: () => {
        stopTyping();
        stopLimits();
        stopDrawing();
        stopTranslating();
      },
    };
  }

  // src/symbolic/graphInstall.ts
  var owners2 = /* @__PURE__ */ new Set();
  var installed2;
  function useSpecialFunctions(owner, calc) {
    owners2.add(owner);
    if (installed2 !== void 0) return;
    const cc = calc.controller;
    const original = cc.getMathquillConfig;
    const wrapped = function (e) {
      return withSpecialFunctionNames(original.call(this, e));
    };
    cc.getMathquillConfig = wrapped;
    installed2 = { calc, original, wrapped, stop: watch(calc) };
  }
  function watch(calc) {
    const { evaluator } = calc.controller;
    const usable =
      typeof evaluator?.popChangeSet === "function" &&
      typeof evaluator.addStatement === "function" &&
      typeof evaluator.removeStatement === "function";
    const hidden = usable
      ? new HiddenDefinitions(evaluator, () =>
          calc
            .getExpressions()
            .flatMap((e) =>
              "latex" in e && typeof e.latex === "string" ? [e.latex] : []
            )
        )
      : void 0;
    let timer;
    const check = () => {
      timer = void 0;
      if (document.activeElement?.closest(".dcg-expressionitem")) return;
      if (typeof calc.getState !== "function") return;
      const state = calc.getState();
      const list3 = state.expressions.list;
      const old = (e) =>
        e.id === SPECIAL_FUNCTIONS_FOLDER_ID ||
        e.folderId === SPECIAL_FUNCTIONS_FOLDER_ID;
      if (!list3.some(old)) return;
      state.expressions.list = list3.filter((e) => !old(e));
      calc.setState(state, { allowUndo: true });
    };
    const schedule = () => {
      if (timer !== void 0) return;
      timer = setTimeout(check, 400);
    };
    const unsubscribe = calc.controller.subscribeToChanges(schedule);
    document.addEventListener("focusout", schedule);
    schedule();
    return () => {
      unsubscribe();
      document.removeEventListener("focusout", schedule);
      if (timer !== void 0) clearTimeout(timer);
      timer = void 0;
      hidden?.stop();
    };
  }

  // docs/mockups/function-menu/engine.ts
  function extension(calc) {
    useSpecialFunctions("function-menu", calc);
    useNotation("function-menu", calc);
  }
  var CATEGORIES = [
    [
      /^(Gamma|Gamma_r|Beta|Gamma_inc|gamma_inc|psi|Polygamma|Poch)$/,
      "Gamma family",
    ],
    [
      /^(zeta|HurwitzZeta|Li_\d|PolyLog|Ti_2|InvTanInt|LegendreChi)$/,
      "Zeta and polylogarithms",
    ],
    [
      /^(erf|erfc|erfi|Si|Ci|Shi|Chi|Ei|li|ExpIntE|FresnelS|FresnelC)$/,
      "Error and exponential integrals",
    ],
    [/^(Bessel|Sph|Ai|Bi|Aip|Bip|Struve)/, "Bessel, Airy and Struve"],
    [
      /^(LegendreP|LegendreQ|AssocLegendre|JacobiP|Chebyshev|Hermite|LaguerreL|GegenbauerC|BernoulliB|ParabolicD)/,
      "Orthogonal polynomials",
    ],
    [/^(EllipticK|sn|cn|dn|JacobiTheta)$/, "Elliptic functions"],
    [/^(W_0|LambertW|E_ML)$/, "Lambert W and Mittag-Leffler"],
    [
      /^(BernoulliNum|EulerNum|Catalan|Harmonic|Lucas|Fib)$/,
      "Number sequences",
    ],
  ];
  function categoryOf(symbol) {
    for (const [pattern, name] of CATEGORIES)
      if (pattern.test(symbol)) return name;
    return "Other";
  }
  function parametersOf(f) {
    const own = f.definitions.find((d) => {
      const lhs2 = d.split("=")[0];
      return /\\left\(([a-z](?:_\{[a-z]+\})?,?)+\\right\)$/.test(lhs2);
    });
    if (!own) return void 0;
    const lhs = own.split("=")[0];
    const inside = /\\left\(([^()]*)\\right\)$/.exec(lhs)?.[1];
    return inside?.split(",");
  }
  function definedName2(f, arity) {
    for (const d of f.definitions) {
      const lhs = d.split("=")[0];
      const m = /^(.*)\\left\(([^()]*)\\right\)$/.exec(lhs);
      if (m && m[2].split(",").length === arity) return m[1];
    }
    return void 0;
  }
  function keysOf(latex) {
    let s = latex
      .replace(/\\left\(/g, "(")
      .replace(/\\right\)/g, ")")
      .replace(/\\left\|/g, "|")
      .replace(/\\right\|/g, "|")
      .replace(/\\operatorname\{([^{}]*)\}/g, "$1")
      .replace(/\\mathcal\{([^{}]*)\}/g, "$1")
      .replace(/\\mathbf\{([^{}]*)\}/g, "$1");
    for (let i = 0; i < 4; i++)
      s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "$1/($2)");
    return s
      .replace(/_\{([^{}]*)\}/g, "_$1")
      .replace(/\^\{([^{}]*)\}/g, "^$1")
      .replace(/\\([a-zA-Z]+)/g, "$1")
      .replace(/\s+/g, "");
  }
  var ORDER_LETTERS = ["n", "m", "a", "b"];
  var TEXTBOOK2 = {
    BesselJ: "J_{#1}\\left(#2\\right)",
    BesselI: "I_{#1}\\left(#2\\right)",
    StruveH: "\\mathbf{H}_{#1}\\left(#2\\right)",
    StruveL: "\\mathbf{L}_{#1}\\left(#2\\right)",
  };
  var TYPED = {
    StruveH: "Struve_{#1}\\left(#2\\right)",
    StruveL: "StruveL_{#1}\\left(#2\\right)",
  };
  function upright(latex) {
    return latex.replace(
      /(?<![\\a-zA-Z{])([A-Za-z]{2,})(?=\\left\(|_|\^)/g,
      "\\operatorname{$1}"
    );
  }
  var VARY = { sn: 0, cn: 0, dn: 0, JacobiTheta: 1 };
  function entryOf(f) {
    if (f.arity === 0 || !f.notation) return void 0;
    const parameters = parametersOf(f);
    const discrete = f.notation.includes(`_{#${f.arity}}`);
    const vary = VARY[f.symbol] ?? f.arity - 1;
    const pq = /^hyp_(\d)(\d)$/.exec(f.symbol);
    const hypLetters = pq
      ? [
          ...Array.from({ length: Number(pq[1]) }, (_, i) => `a_{${i + 1}}`),
          ...Array.from({ length: Number(pq[2]) }, (_, i) => `b_{${i + 1}}`),
        ]
      : void 0;
    const letters = Array.from({ length: f.arity }, (_, i) =>
      hypLetters && i !== vary
        ? hypLetters[i]
        : i === vary
          ? discrete
            ? "n"
            : "x"
          : (parameters?.[i]?.replace(/_\{.*\}/, "") ?? ORDER_LETTERS[i])
    );
    const notation = upright(TEXTBOOK2[f.symbol] ?? f.notation);
    const fillIn = (template, args) =>
      args.reduce((s, a, i) => s.split(`#${i + 1}`).join(a), template);
    const fill2 = (args) => fillIn(notation, args);
    const textbook = fill2(letters);
    const held = Array.from({ length: f.arity }, (_, i) => i).filter(
      (i) => i !== vary
    );
    const fixed = held.map((i) => {
      const s = f.sample?.[i];
      return s !== void 0 && Number.isFinite(s) ? s : 2;
    });
    const at2 = (v) => {
      const args = fixed.map((x) => String(Number(x.toPrecision(4))));
      args.splice(vary, 0, v);
      return args;
    };
    const callee = definedName2(f, f.arity) ?? `\\operatorname{${f.symbol}}`;
    return {
      symbol: f.symbol,
      name: f.name,
      category: categoryOf(f.symbol),
      textbook,
      keys: keysOf(
        TYPED[f.symbol] ? fillIn(TYPED[f.symbol], letters) : textbook
      ),
      example: discrete
        ? `\\left(n,${callee}\\left(${at2("n").join(",")}\\right)\\right)\\operatorname{for}n=\\left[0...12\\right]`
        : `y=${callee}\\left(${at2("x").join(",")}\\right)`,
      call: `${callee}\\left(${letters.join(",")}\\right)`,
      template: notation,
      callee,
      exampleTextbook: discrete
        ? `\\left(n,${fill2(at2("n"))}\\right)`
        : `y=${fill2(at2("x"))}`,
      domain: f.domain,
      arity: f.arity,
      fixed,
      vary,
      discrete,
    };
  }
  var MENU = SPECIAL_FUNCTIONS.map(entryOf).filter((e) => e !== void 0);
  var RANGES = [
    [-6, 6],
    [0, 8],
    [-3, 1],
    [-1, 1],
    [-1 / Math.E, 0],
  ];
  function previewRange(entry2) {
    if (entry2.discrete) return [0, 12];
    let best = RANGES[0];
    let most = -1;
    for (const range2 of RANGES) {
      const finite = samples(entry2, ...range2, 60).filter(([, y]) =>
        Number.isFinite(y)
      ).length;
      if (finite > most + 15) {
        most = finite;
        best = range2;
      }
    }
    return best;
  }
  function samples(entry2, a, b, count = 240) {
    const { symbol, vary } = entry2;
    const f = SPECIAL_FUNCTIONS.find((s) => s.symbol === symbol);
    if (!f) return [];
    const out = [];
    for (let i = 0; i <= count; i++) {
      const x = a + ((b - a) * i) / count;
      let y = NaN;
      try {
        const args = [...entry2.fixed];
        args.splice(vary, 0, x);
        y = f.evaluate(...args);
      } catch {
        y = NaN;
      }
      out.push([x, y]);
    }
    return out;
  }
  function install(calc) {
    const original = calc.controller.getMathquillConfig;
    calc.controller.getMathquillConfig = function (e) {
      return withSpecialFunctionNames(original.call(this, e));
    };
    calc.setState(calc.getState());
  }
  function defineAll(calc) {
    return ensureSpecialFunctions(
      calc,
      SPECIAL_FUNCTIONS.map((f) => f.symbol)
    );
  }
  function textbookAt(entry2, values) {
    return values.reduce(
      (s, v, i) => s.split(`#${i + 1}`).join(v),
      entry2.template ?? ""
    );
  }
  return __toCommonJS(engine_exports);
})();
