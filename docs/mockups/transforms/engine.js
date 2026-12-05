"use strict";
var TransformEngine = (() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod2) => function __require() {
    return mod2 || (0, cb[__getOwnPropNames(cb)[0]])((mod2 = { exports: {} }).exports, mod2), mod2.exports;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod2, isNodeMode, target) => (target = mod2 != null ? __create(__getProtoOf(mod2)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod2 || !mod2.__esModule ? __defProp(target, "default", { value: mod2, enumerable: true }) : target,
    mod2
  ));
  var __toCommonJS = (mod2) => __copyProps(__defProp({}, "__esModule", { value: true }), mod2);

  // node_modules/moo/moo.js
  var require_moo = __commonJS({
    "node_modules/moo/moo.js"(exports, module) {
      (function(root, factory) {
        if (typeof define === "function" && define.amd) {
          define([], factory);
        } else if (typeof module === "object" && module.exports) {
          module.exports = factory();
        } else {
          root.moo = factory();
        }
      })(exports, function() {
        "use strict";
        var hasOwnProperty = Object.prototype.hasOwnProperty;
        var toString = Object.prototype.toString;
        var hasSticky = typeof new RegExp().sticky === "boolean";
        function isRegExp(o) {
          return o && toString.call(o) === "[object RegExp]";
        }
        function isObject(o) {
          return o && typeof o === "object" && !isRegExp(o) && !Array.isArray(o);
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
          if (!regexps.length)
            return "(?!)";
          var source = regexps.map(function(s) {
            return "(?:" + s + ")";
          }).join("|");
          return "(?:" + source + ")";
        }
        function regexpOrLiteral(obj) {
          if (typeof obj === "string") {
            return "(?:" + reEscape(obj) + ")";
          } else if (isRegExp(obj)) {
            if (obj.ignoreCase)
              throw new Error("RegExp /i flag not allowed");
            if (obj.global)
              throw new Error("RegExp /g flag is implied");
            if (obj.sticky)
              throw new Error("RegExp /y flag is implied");
            if (obj.multiline)
              throw new Error("RegExp /m flag is implied");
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
            rules2.forEach(function(rule) {
              if (isObject(rule)) {
                if (match.length)
                  result.push(ruleOptions(key, match));
                result.push(ruleOptions(key, rule));
                match = [];
              } else {
                match.push(rule);
              }
            });
            if (match.length)
              result.push(ruleOptions(key, match));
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
            shouldThrow: false
          };
          for (var key in obj) {
            if (hasOwnProperty.call(obj, key)) {
              options[key] = obj[key];
            }
          }
          if (typeof options.type === "string" && type !== options.type) {
            throw new Error("Type transform cannot be a string (type '" + options.type + "' for token '" + type + "')");
          }
          var match = options.match;
          options.match = Array.isArray(match) ? match : match ? [match] : [];
          options.match.sort(function(a, b) {
            return isRegExp(a) && isRegExp(b) ? 0 : isRegExp(b) ? -1 : isRegExp(a) ? 1 : b.length - a.length;
          });
          return options;
        }
        function toRules(spec) {
          return Array.isArray(spec) ? arrayToRules(spec) : objectToRules(spec);
        }
        var defaultErrorRule = ruleOptions("error", { lineBreaks: true, shouldThrow: true });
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
                  throw new Error("Multiple " + (options.fallback ? "fallback" : "error") + " rules not allowed (for token '" + options.defaultType + "')");
                } else {
                  throw new Error("fallback and error are mutually exclusive (for token '" + options.defaultType + "')");
                }
              }
              errorRule = options;
            }
            var match = options.match.slice();
            if (fastAllowed) {
              while (match.length && typeof match[0] === "string" && match[0].length === 1) {
                var word = match.shift();
                fast[word.charCodeAt(0)] = options;
              }
            }
            if (options.pop || options.push || options.next) {
              if (!hasStates) {
                throw new Error("State-switching options are not allowed in stateless lexers (for token '" + options.defaultType + "')");
              }
              if (options.fallback) {
                throw new Error("State-switching options are not allowed on fallback tokens (for token '" + options.defaultType + "')");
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
              } else if (unicodeFlag !== obj.unicode && options.fallback === false) {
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
              throw new Error("RegExp has capture groups: " + regexp + "\nUse (?: \u2026 ) instead");
            }
            if (!options.lineBreaks && regexp.test("\n")) {
              throw new Error("Rule should declare lineBreaks: " + regexp);
            }
            parts.push(reCapture(pat));
          }
          var fallbackRule = errorRule && errorRule.fallback;
          var flags = hasSticky && !fallbackRule ? "ym" : "gm";
          var suffix = hasSticky || fallbackRule ? "" : "|";
          if (unicodeFlag === true)
            flags += "u";
          var combined = new RegExp(reUnion(parts) + suffix, flags);
          return { regexp: combined, groups, fast, error: errorRule || defaultErrorRule };
        }
        function compile2(rules2) {
          var result = compileRules(toRules(rules2));
          return new Lexer({ start: result }, "start");
        }
        function checkStateGroup(g, name, map) {
          var state = g && (g.push || g.next);
          if (state && !map[state]) {
            throw new Error("Missing state '" + state + "' (in token '" + g.defaultType + "' of state '" + name + "')");
          }
          if (g && g.pop && +g.pop !== 1) {
            throw new Error("pop must be 1 (in token '" + g.defaultType + "' of state '" + name + "')");
          }
        }
        function compileStates(states, start) {
          var all = states.$all ? toRules(states.$all) : [];
          delete states.$all;
          var keys = Object.getOwnPropertyNames(states);
          if (!start)
            start = keys[0];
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
              if (!rule.include)
                continue;
              var splice = [j, 1];
              if (rule.include !== key && !included[rule.include]) {
                included[rule.include] = true;
                var newRules = ruleMap[rule.include];
                if (!newRules) {
                  throw new Error("Cannot include nonexistent state '" + rule.include + "' (in state '" + key + "')");
                }
                for (var k = 0; k < newRules.length; k++) {
                  var newRule = newRules[k];
                  if (rules2.indexOf(newRule) !== -1)
                    continue;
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
          var reverseMap = isMap ? /* @__PURE__ */ new Map() : /* @__PURE__ */ Object.create(null);
          var types = Object.getOwnPropertyNames(map);
          for (var i = 0; i < types.length; i++) {
            var tokenType = types[i];
            var item = map[tokenType];
            var keywordList = Array.isArray(item) ? item : [item];
            keywordList.forEach(function(keyword) {
              if (typeof keyword !== "string") {
                throw new Error("keyword must be string (in keyword '" + tokenType + "')");
              }
              if (isMap) {
                reverseMap.set(keyword, tokenType);
              } else {
                reverseMap[keyword] = tokenType;
              }
            });
          }
          return function(k) {
            return isMap ? reverseMap.get(k) : reverseMap[k];
          };
        }
        var Lexer = function(states, state) {
          this.startState = state;
          this.states = states;
          this.buffer = "";
          this.stack = [];
          this.reset();
        };
        Lexer.prototype.reset = function(data, info) {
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
        Lexer.prototype.save = function() {
          return {
            line: this.line,
            col: this.col,
            state: this.state,
            stack: this.stack.slice(),
            queuedToken: this.queuedToken,
            queuedText: this.queuedText,
            queuedThrow: this.queuedThrow
          };
        };
        Lexer.prototype.setState = function(state) {
          if (!state || this.state === state)
            return;
          this.state = state;
          var info = this.states[state];
          this.groups = info.groups;
          this.error = info.error;
          this.re = info.regexp;
          this.fast = info.fast;
        };
        Lexer.prototype.popState = function() {
          this.setState(this.stack.pop());
        };
        Lexer.prototype.pushState = function(state) {
          this.stack.push(this.state);
          this.setState(state);
        };
        var eat = hasSticky ? function(re, buffer) {
          return re.exec(buffer);
        } : function(re, buffer) {
          var match = re.exec(buffer);
          if (match[0].length === 0) {
            return null;
          }
          return match;
        };
        Lexer.prototype._getGroup = function(match) {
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
        Lexer.prototype.next = function() {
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
            return this._token(error2, buffer.slice(index, buffer.length), index);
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
        Lexer.prototype._token = function(group3, text3, offset) {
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
            type: typeof group3.type === "function" && group3.type(text3) || group3.defaultType,
            value: typeof group3.value === "function" ? group3.value(text3) : text3,
            text: text3,
            toString: tokenToString,
            offset,
            lineBreaks,
            line: this.line,
            col: this.col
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
          if (group3.pop)
            this.popState();
          else if (group3.push)
            this.pushState(group3.push);
          else if (group3.next)
            this.setState(group3.next);
          return token;
        };
        if (typeof Symbol !== "undefined" && Symbol.iterator) {
          var LexerIterator = function(lexer) {
            this.lexer = lexer;
          };
          LexerIterator.prototype.next = function() {
            var token = this.lexer.next();
            return { value: token, done: !token };
          };
          LexerIterator.prototype[Symbol.iterator] = function() {
            return this;
          };
          Lexer.prototype[Symbol.iterator] = function() {
            return new LexerIterator(this);
          };
        }
        Lexer.prototype.formatError = function(token, message) {
          if (token == null) {
            var text3 = this.buffer.slice(this.index);
            var token = {
              text: text3,
              offset: this.index,
              lineBreaks: text3.indexOf("\n") === -1 ? 0 : 1,
              line: this.line,
              col: this.col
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
          errorLines.push(message + " at line " + token.line + " col " + token.col + ":");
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
        Lexer.prototype.clone = function() {
          return new Lexer(this.states, this.state);
        };
        Lexer.prototype.has = function(tokenType) {
          return true;
        };
        return {
          compile: compile2,
          states: compileStates,
          error: Object.freeze({ error: true }),
          fallback: Object.freeze({ fallback: true }),
          keywords: keywordTransform
        };
      });
    }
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
      eaw.eastAsianWidth = function(character) {
        var x = character.charCodeAt(0);
        var y = character.length == 2 ? character.charCodeAt(1) : 0;
        var codePoint = x;
        if (55296 <= x && x <= 56319 && (56320 <= y && y <= 57343)) {
          x &= 1023;
          y &= 1023;
          codePoint = x << 10 | y;
          codePoint += 65536;
        }
        if (12288 == codePoint || 65281 <= codePoint && codePoint <= 65376 || 65504 <= codePoint && codePoint <= 65510) {
          return "F";
        }
        if (8361 == codePoint || 65377 <= codePoint && codePoint <= 65470 || 65474 <= codePoint && codePoint <= 65479 || 65482 <= codePoint && codePoint <= 65487 || 65490 <= codePoint && codePoint <= 65495 || 65498 <= codePoint && codePoint <= 65500 || 65512 <= codePoint && codePoint <= 65518) {
          return "H";
        }
        if (4352 <= codePoint && codePoint <= 4447 || 4515 <= codePoint && codePoint <= 4519 || 4602 <= codePoint && codePoint <= 4607 || 9001 <= codePoint && codePoint <= 9002 || 11904 <= codePoint && codePoint <= 11929 || 11931 <= codePoint && codePoint <= 12019 || 12032 <= codePoint && codePoint <= 12245 || 12272 <= codePoint && codePoint <= 12283 || 12289 <= codePoint && codePoint <= 12350 || 12353 <= codePoint && codePoint <= 12438 || 12441 <= codePoint && codePoint <= 12543 || 12549 <= codePoint && codePoint <= 12589 || 12593 <= codePoint && codePoint <= 12686 || 12688 <= codePoint && codePoint <= 12730 || 12736 <= codePoint && codePoint <= 12771 || 12784 <= codePoint && codePoint <= 12830 || 12832 <= codePoint && codePoint <= 12871 || 12880 <= codePoint && codePoint <= 13054 || 13056 <= codePoint && codePoint <= 19903 || 19968 <= codePoint && codePoint <= 42124 || 42128 <= codePoint && codePoint <= 42182 || 43360 <= codePoint && codePoint <= 43388 || 44032 <= codePoint && codePoint <= 55203 || 55216 <= codePoint && codePoint <= 55238 || 55243 <= codePoint && codePoint <= 55291 || 63744 <= codePoint && codePoint <= 64255 || 65040 <= codePoint && codePoint <= 65049 || 65072 <= codePoint && codePoint <= 65106 || 65108 <= codePoint && codePoint <= 65126 || 65128 <= codePoint && codePoint <= 65131 || 110592 <= codePoint && codePoint <= 110593 || 127488 <= codePoint && codePoint <= 127490 || 127504 <= codePoint && codePoint <= 127546 || 127552 <= codePoint && codePoint <= 127560 || 127568 <= codePoint && codePoint <= 127569 || 131072 <= codePoint && codePoint <= 194367 || 177984 <= codePoint && codePoint <= 196605 || 196608 <= codePoint && codePoint <= 262141) {
          return "W";
        }
        if (32 <= codePoint && codePoint <= 126 || 162 <= codePoint && codePoint <= 163 || 165 <= codePoint && codePoint <= 166 || 172 == codePoint || 175 == codePoint || 10214 <= codePoint && codePoint <= 10221 || 10629 <= codePoint && codePoint <= 10630) {
          return "Na";
        }
        if (161 == codePoint || 164 == codePoint || 167 <= codePoint && codePoint <= 168 || 170 == codePoint || 173 <= codePoint && codePoint <= 174 || 176 <= codePoint && codePoint <= 180 || 182 <= codePoint && codePoint <= 186 || 188 <= codePoint && codePoint <= 191 || 198 == codePoint || 208 == codePoint || 215 <= codePoint && codePoint <= 216 || 222 <= codePoint && codePoint <= 225 || 230 == codePoint || 232 <= codePoint && codePoint <= 234 || 236 <= codePoint && codePoint <= 237 || 240 == codePoint || 242 <= codePoint && codePoint <= 243 || 247 <= codePoint && codePoint <= 250 || 252 == codePoint || 254 == codePoint || 257 == codePoint || 273 == codePoint || 275 == codePoint || 283 == codePoint || 294 <= codePoint && codePoint <= 295 || 299 == codePoint || 305 <= codePoint && codePoint <= 307 || 312 == codePoint || 319 <= codePoint && codePoint <= 322 || 324 == codePoint || 328 <= codePoint && codePoint <= 331 || 333 == codePoint || 338 <= codePoint && codePoint <= 339 || 358 <= codePoint && codePoint <= 359 || 363 == codePoint || 462 == codePoint || 464 == codePoint || 466 == codePoint || 468 == codePoint || 470 == codePoint || 472 == codePoint || 474 == codePoint || 476 == codePoint || 593 == codePoint || 609 == codePoint || 708 == codePoint || 711 == codePoint || 713 <= codePoint && codePoint <= 715 || 717 == codePoint || 720 == codePoint || 728 <= codePoint && codePoint <= 731 || 733 == codePoint || 735 == codePoint || 768 <= codePoint && codePoint <= 879 || 913 <= codePoint && codePoint <= 929 || 931 <= codePoint && codePoint <= 937 || 945 <= codePoint && codePoint <= 961 || 963 <= codePoint && codePoint <= 969 || 1025 == codePoint || 1040 <= codePoint && codePoint <= 1103 || 1105 == codePoint || 8208 == codePoint || 8211 <= codePoint && codePoint <= 8214 || 8216 <= codePoint && codePoint <= 8217 || 8220 <= codePoint && codePoint <= 8221 || 8224 <= codePoint && codePoint <= 8226 || 8228 <= codePoint && codePoint <= 8231 || 8240 == codePoint || 8242 <= codePoint && codePoint <= 8243 || 8245 == codePoint || 8251 == codePoint || 8254 == codePoint || 8308 == codePoint || 8319 == codePoint || 8321 <= codePoint && codePoint <= 8324 || 8364 == codePoint || 8451 == codePoint || 8453 == codePoint || 8457 == codePoint || 8467 == codePoint || 8470 == codePoint || 8481 <= codePoint && codePoint <= 8482 || 8486 == codePoint || 8491 == codePoint || 8531 <= codePoint && codePoint <= 8532 || 8539 <= codePoint && codePoint <= 8542 || 8544 <= codePoint && codePoint <= 8555 || 8560 <= codePoint && codePoint <= 8569 || 8585 == codePoint || 8592 <= codePoint && codePoint <= 8601 || 8632 <= codePoint && codePoint <= 8633 || 8658 == codePoint || 8660 == codePoint || 8679 == codePoint || 8704 == codePoint || 8706 <= codePoint && codePoint <= 8707 || 8711 <= codePoint && codePoint <= 8712 || 8715 == codePoint || 8719 == codePoint || 8721 == codePoint || 8725 == codePoint || 8730 == codePoint || 8733 <= codePoint && codePoint <= 8736 || 8739 == codePoint || 8741 == codePoint || 8743 <= codePoint && codePoint <= 8748 || 8750 == codePoint || 8756 <= codePoint && codePoint <= 8759 || 8764 <= codePoint && codePoint <= 8765 || 8776 == codePoint || 8780 == codePoint || 8786 == codePoint || 8800 <= codePoint && codePoint <= 8801 || 8804 <= codePoint && codePoint <= 8807 || 8810 <= codePoint && codePoint <= 8811 || 8814 <= codePoint && codePoint <= 8815 || 8834 <= codePoint && codePoint <= 8835 || 8838 <= codePoint && codePoint <= 8839 || 8853 == codePoint || 8857 == codePoint || 8869 == codePoint || 8895 == codePoint || 8978 == codePoint || 9312 <= codePoint && codePoint <= 9449 || 9451 <= codePoint && codePoint <= 9547 || 9552 <= codePoint && codePoint <= 9587 || 9600 <= codePoint && codePoint <= 9615 || 9618 <= codePoint && codePoint <= 9621 || 9632 <= codePoint && codePoint <= 9633 || 9635 <= codePoint && codePoint <= 9641 || 9650 <= codePoint && codePoint <= 9651 || 9654 <= codePoint && codePoint <= 9655 || 9660 <= codePoint && codePoint <= 9661 || 9664 <= codePoint && codePoint <= 9665 || 9670 <= codePoint && codePoint <= 9672 || 9675 == codePoint || 9678 <= codePoint && codePoint <= 9681 || 9698 <= codePoint && codePoint <= 9701 || 9711 == codePoint || 9733 <= codePoint && codePoint <= 9734 || 9737 == codePoint || 9742 <= codePoint && codePoint <= 9743 || 9748 <= codePoint && codePoint <= 9749 || 9756 == codePoint || 9758 == codePoint || 9792 == codePoint || 9794 == codePoint || 9824 <= codePoint && codePoint <= 9825 || 9827 <= codePoint && codePoint <= 9829 || 9831 <= codePoint && codePoint <= 9834 || 9836 <= codePoint && codePoint <= 9837 || 9839 == codePoint || 9886 <= codePoint && codePoint <= 9887 || 9918 <= codePoint && codePoint <= 9919 || 9924 <= codePoint && codePoint <= 9933 || 9935 <= codePoint && codePoint <= 9953 || 9955 == codePoint || 9960 <= codePoint && codePoint <= 9983 || 10045 == codePoint || 10071 == codePoint || 10102 <= codePoint && codePoint <= 10111 || 11093 <= codePoint && codePoint <= 11097 || 12872 <= codePoint && codePoint <= 12879 || 57344 <= codePoint && codePoint <= 63743 || 65024 <= codePoint && codePoint <= 65039 || 65533 == codePoint || 127232 <= codePoint && codePoint <= 127242 || 127248 <= codePoint && codePoint <= 127277 || 127280 <= codePoint && codePoint <= 127337 || 127344 <= codePoint && codePoint <= 127386 || 917760 <= codePoint && codePoint <= 917999 || 983040 <= codePoint && codePoint <= 1048573 || 1048576 <= codePoint && codePoint <= 1114109) {
          return "A";
        }
        return "N";
      };
      eaw.characterLength = function(character) {
        var code = this.eastAsianWidth(character);
        if (code == "F" || code == "W" || code == "A") {
          return 2;
        } else {
          return 1;
        }
      };
      function stringToArray(string) {
        return string.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\uD800-\uDFFF]/g) || [];
      }
      eaw.length = function(string) {
        var characters = stringToArray(string);
        var len = 0;
        for (var i = 0; i < characters.length; i++) {
          len = len + this.characterLength(characters[i]);
        }
        return len;
      };
      eaw.slice = function(text3, start, end) {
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
    }
  });

  // node_modules/emoji-regex/index.js
  var require_emoji_regex = __commonJS({
    "node_modules/emoji-regex/index.js"(exports, module) {
      "use strict";
      module.exports = function() {
        return /\uD83C\uDFF4\uDB40\uDC67\uDB40\uDC62(?:\uDB40\uDC77\uDB40\uDC6C\uDB40\uDC73|\uDB40\uDC73\uDB40\uDC63\uDB40\uDC74|\uDB40\uDC65\uDB40\uDC6E\uDB40\uDC67)\uDB40\uDC7F|(?:\uD83E\uDDD1\uD83C\uDFFF\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFF\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFB-\uDFFE])|(?:\uD83E\uDDD1\uD83C\uDFFE\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFE\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFB-\uDFFD\uDFFF])|(?:\uD83E\uDDD1\uD83C\uDFFD\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFD\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])|(?:\uD83E\uDDD1\uD83C\uDFFC\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFC\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFB\uDFFD-\uDFFF])|(?:\uD83E\uDDD1\uD83C\uDFFB\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFB\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFC-\uDFFF])|\uD83D\uDC68(?:\uD83C\uDFFB(?:\u200D(?:\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFF])|\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFF]))|\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFC-\uDFFF])|[\u2695\u2696\u2708]\uFE0F|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD]))?|(?:\uD83C[\uDFFC-\uDFFF])\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFF])|\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFF]))|\u200D(?:\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83D\uDC68|(?:\uD83D[\uDC68\uDC69])\u200D(?:\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67]))|\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFF\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFE])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFE\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFD\uDFFF])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFD\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFC\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB\uDFFD-\uDFFF])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|(?:\uD83C\uDFFF\u200D[\u2695\u2696\u2708]|\uD83C\uDFFE\u200D[\u2695\u2696\u2708]|\uD83C\uDFFD\u200D[\u2695\u2696\u2708]|\uD83C\uDFFC\u200D[\u2695\u2696\u2708]|\u200D[\u2695\u2696\u2708])\uFE0F|\u200D(?:(?:\uD83D[\uDC68\uDC69])\u200D(?:\uD83D[\uDC66\uDC67])|\uD83D[\uDC66\uDC67])|\uD83C\uDFFF|\uD83C\uDFFE|\uD83C\uDFFD|\uD83C\uDFFC)?|(?:\uD83D\uDC69(?:\uD83C\uDFFB\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D(?:\uD83D[\uDC68\uDC69])|\uD83D[\uDC68\uDC69])|(?:\uD83C[\uDFFC-\uDFFF])\u200D\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D(?:\uD83D[\uDC68\uDC69])|\uD83D[\uDC68\uDC69]))|\uD83E\uDDD1(?:\uD83C[\uDFFB-\uDFFF])\u200D\uD83E\uDD1D\u200D\uD83E\uDDD1)(?:\uD83C[\uDFFB-\uDFFF])|\uD83D\uDC69\u200D\uD83D\uDC69\u200D(?:\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67]))|\uD83D\uDC69(?:\u200D(?:\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D(?:\uD83D[\uDC68\uDC69])|\uD83D[\uDC68\uDC69])|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFF\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFE\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFD\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFC\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFB\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD]))|\uD83E\uDDD1(?:\u200D(?:\uD83E\uDD1D\u200D\uD83E\uDDD1|\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFF\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFE\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFD\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFC\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFB\u200D(?:\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD]))|\uD83D\uDC69\u200D\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC69\u200D\uD83D\uDC69\u200D(?:\uD83D[\uDC66\uDC67])|\uD83D\uDC69\u200D\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67])|(?:\uD83D\uDC41\uFE0F\u200D\uD83D\uDDE8|\uD83E\uDDD1(?:\uD83C\uDFFF\u200D[\u2695\u2696\u2708]|\uD83C\uDFFE\u200D[\u2695\u2696\u2708]|\uD83C\uDFFD\u200D[\u2695\u2696\u2708]|\uD83C\uDFFC\u200D[\u2695\u2696\u2708]|\uD83C\uDFFB\u200D[\u2695\u2696\u2708]|\u200D[\u2695\u2696\u2708])|\uD83D\uDC69(?:\uD83C\uDFFF\u200D[\u2695\u2696\u2708]|\uD83C\uDFFE\u200D[\u2695\u2696\u2708]|\uD83C\uDFFD\u200D[\u2695\u2696\u2708]|\uD83C\uDFFC\u200D[\u2695\u2696\u2708]|\uD83C\uDFFB\u200D[\u2695\u2696\u2708]|\u200D[\u2695\u2696\u2708])|\uD83D\uDE36\u200D\uD83C\uDF2B|\uD83C\uDFF3\uFE0F\u200D\u26A7|\uD83D\uDC3B\u200D\u2744|(?:(?:\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC70\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD35\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD4\uDDD6-\uDDDD])(?:\uD83C[\uDFFB-\uDFFF])|\uD83D\uDC6F|\uD83E[\uDD3C\uDDDE\uDDDF])\u200D[\u2640\u2642]|(?:\u26F9|\uD83C[\uDFCB\uDFCC]|\uD83D\uDD75)(?:\uFE0F|\uD83C[\uDFFB-\uDFFF])\u200D[\u2640\u2642]|\uD83C\uDFF4\u200D\u2620|(?:\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC70\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD35\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD4\uDDD6-\uDDDD])\u200D[\u2640\u2642]|[\xA9\xAE\u203C\u2049\u2122\u2139\u2194-\u2199\u21A9\u21AA\u2328\u23CF\u23ED-\u23EF\u23F1\u23F2\u23F8-\u23FA\u24C2\u25AA\u25AB\u25B6\u25C0\u25FB\u25FC\u2600-\u2604\u260E\u2611\u2618\u2620\u2622\u2623\u2626\u262A\u262E\u262F\u2638-\u263A\u2640\u2642\u265F\u2660\u2663\u2665\u2666\u2668\u267B\u267E\u2692\u2694-\u2697\u2699\u269B\u269C\u26A0\u26A7\u26B0\u26B1\u26C8\u26CF\u26D1\u26D3\u26E9\u26F0\u26F1\u26F4\u26F7\u26F8\u2702\u2708\u2709\u270F\u2712\u2714\u2716\u271D\u2721\u2733\u2734\u2744\u2747\u2763\u27A1\u2934\u2935\u2B05-\u2B07\u3030\u303D\u3297\u3299]|\uD83C[\uDD70\uDD71\uDD7E\uDD7F\uDE02\uDE37\uDF21\uDF24-\uDF2C\uDF36\uDF7D\uDF96\uDF97\uDF99-\uDF9B\uDF9E\uDF9F\uDFCD\uDFCE\uDFD4-\uDFDF\uDFF5\uDFF7]|\uD83D[\uDC3F\uDCFD\uDD49\uDD4A\uDD6F\uDD70\uDD73\uDD76-\uDD79\uDD87\uDD8A-\uDD8D\uDDA5\uDDA8\uDDB1\uDDB2\uDDBC\uDDC2-\uDDC4\uDDD1-\uDDD3\uDDDC-\uDDDE\uDDE1\uDDE3\uDDE8\uDDEF\uDDF3\uDDFA\uDECB\uDECD-\uDECF\uDEE0-\uDEE5\uDEE9\uDEF0\uDEF3])\uFE0F|\uD83C\uDFF3\uFE0F\u200D\uD83C\uDF08|\uD83D\uDC69\u200D\uD83D\uDC67|\uD83D\uDC69\u200D\uD83D\uDC66|\uD83D\uDE35\u200D\uD83D\uDCAB|\uD83D\uDE2E\u200D\uD83D\uDCA8|\uD83D\uDC15\u200D\uD83E\uDDBA|\uD83E\uDDD1(?:\uD83C\uDFFF|\uD83C\uDFFE|\uD83C\uDFFD|\uD83C\uDFFC|\uD83C\uDFFB)?|\uD83D\uDC69(?:\uD83C\uDFFF|\uD83C\uDFFE|\uD83C\uDFFD|\uD83C\uDFFC|\uD83C\uDFFB)?|\uD83C\uDDFD\uD83C\uDDF0|\uD83C\uDDF6\uD83C\uDDE6|\uD83C\uDDF4\uD83C\uDDF2|\uD83D\uDC08\u200D\u2B1B|\u2764\uFE0F\u200D(?:\uD83D\uDD25|\uD83E\uDE79)|\uD83D\uDC41\uFE0F|\uD83C\uDFF3\uFE0F|\uD83C\uDDFF(?:\uD83C[\uDDE6\uDDF2\uDDFC])|\uD83C\uDDFE(?:\uD83C[\uDDEA\uDDF9])|\uD83C\uDDFC(?:\uD83C[\uDDEB\uDDF8])|\uD83C\uDDFB(?:\uD83C[\uDDE6\uDDE8\uDDEA\uDDEC\uDDEE\uDDF3\uDDFA])|\uD83C\uDDFA(?:\uD83C[\uDDE6\uDDEC\uDDF2\uDDF3\uDDF8\uDDFE\uDDFF])|\uD83C\uDDF9(?:\uD83C[\uDDE6\uDDE8\uDDE9\uDDEB-\uDDED\uDDEF-\uDDF4\uDDF7\uDDF9\uDDFB\uDDFC\uDDFF])|\uD83C\uDDF8(?:\uD83C[\uDDE6-\uDDEA\uDDEC-\uDDF4\uDDF7-\uDDF9\uDDFB\uDDFD-\uDDFF])|\uD83C\uDDF7(?:\uD83C[\uDDEA\uDDF4\uDDF8\uDDFA\uDDFC])|\uD83C\uDDF5(?:\uD83C[\uDDE6\uDDEA-\uDDED\uDDF0-\uDDF3\uDDF7-\uDDF9\uDDFC\uDDFE])|\uD83C\uDDF3(?:\uD83C[\uDDE6\uDDE8\uDDEA-\uDDEC\uDDEE\uDDF1\uDDF4\uDDF5\uDDF7\uDDFA\uDDFF])|\uD83C\uDDF2(?:\uD83C[\uDDE6\uDDE8-\uDDED\uDDF0-\uDDFF])|\uD83C\uDDF1(?:\uD83C[\uDDE6-\uDDE8\uDDEE\uDDF0\uDDF7-\uDDFB\uDDFE])|\uD83C\uDDF0(?:\uD83C[\uDDEA\uDDEC-\uDDEE\uDDF2\uDDF3\uDDF5\uDDF7\uDDFC\uDDFE\uDDFF])|\uD83C\uDDEF(?:\uD83C[\uDDEA\uDDF2\uDDF4\uDDF5])|\uD83C\uDDEE(?:\uD83C[\uDDE8-\uDDEA\uDDF1-\uDDF4\uDDF6-\uDDF9])|\uD83C\uDDED(?:\uD83C[\uDDF0\uDDF2\uDDF3\uDDF7\uDDF9\uDDFA])|\uD83C\uDDEC(?:\uD83C[\uDDE6\uDDE7\uDDE9-\uDDEE\uDDF1-\uDDF3\uDDF5-\uDDFA\uDDFC\uDDFE])|\uD83C\uDDEB(?:\uD83C[\uDDEE-\uDDF0\uDDF2\uDDF4\uDDF7])|\uD83C\uDDEA(?:\uD83C[\uDDE6\uDDE8\uDDEA\uDDEC\uDDED\uDDF7-\uDDFA])|\uD83C\uDDE9(?:\uD83C[\uDDEA\uDDEC\uDDEF\uDDF0\uDDF2\uDDF4\uDDFF])|\uD83C\uDDE8(?:\uD83C[\uDDE6\uDDE8\uDDE9\uDDEB-\uDDEE\uDDF0-\uDDF5\uDDF7\uDDFA-\uDDFF])|\uD83C\uDDE7(?:\uD83C[\uDDE6\uDDE7\uDDE9-\uDDEF\uDDF1-\uDDF4\uDDF6-\uDDF9\uDDFB\uDDFC\uDDFE\uDDFF])|\uD83C\uDDE6(?:\uD83C[\uDDE8-\uDDEC\uDDEE\uDDF1\uDDF2\uDDF4\uDDF6-\uDDFA\uDDFC\uDDFD\uDDFF])|[#\*0-9]\uFE0F\u20E3|\u2764\uFE0F|(?:\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC70\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD35\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD4\uDDD6-\uDDDD])(?:\uD83C[\uDFFB-\uDFFF])|(?:\u26F9|\uD83C[\uDFCB\uDFCC]|\uD83D\uDD75)(?:\uFE0F|\uD83C[\uDFFB-\uDFFF])|\uD83C\uDFF4|(?:[\u270A\u270B]|\uD83C[\uDF85\uDFC2\uDFC7]|\uD83D[\uDC42\uDC43\uDC46-\uDC50\uDC66\uDC67\uDC6B-\uDC6D\uDC72\uDC74-\uDC76\uDC78\uDC7C\uDC83\uDC85\uDC8F\uDC91\uDCAA\uDD7A\uDD95\uDD96\uDE4C\uDE4F\uDEC0\uDECC]|\uD83E[\uDD0C\uDD0F\uDD18-\uDD1C\uDD1E\uDD1F\uDD30-\uDD34\uDD36\uDD77\uDDB5\uDDB6\uDDBB\uDDD2\uDDD3\uDDD5])(?:\uD83C[\uDFFB-\uDFFF])|(?:[\u261D\u270C\u270D]|\uD83D[\uDD74\uDD90])(?:\uFE0F|\uD83C[\uDFFB-\uDFFF])|[\u270A\u270B]|\uD83C[\uDF85\uDFC2\uDFC7]|\uD83D[\uDC08\uDC15\uDC3B\uDC42\uDC43\uDC46-\uDC50\uDC66\uDC67\uDC6B-\uDC6D\uDC72\uDC74-\uDC76\uDC78\uDC7C\uDC83\uDC85\uDC8F\uDC91\uDCAA\uDD7A\uDD95\uDD96\uDE2E\uDE35\uDE36\uDE4C\uDE4F\uDEC0\uDECC]|\uD83E[\uDD0C\uDD0F\uDD18-\uDD1C\uDD1E\uDD1F\uDD30-\uDD34\uDD36\uDD77\uDDB5\uDDB6\uDDBB\uDDD2\uDDD3\uDDD5]|\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC70\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD35\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD4\uDDD6-\uDDDD]|\uD83D\uDC6F|\uD83E[\uDD3C\uDDDE\uDDDF]|[\u231A\u231B\u23E9-\u23EC\u23F0\u23F3\u25FD\u25FE\u2614\u2615\u2648-\u2653\u267F\u2693\u26A1\u26AA\u26AB\u26BD\u26BE\u26C4\u26C5\u26CE\u26D4\u26EA\u26F2\u26F3\u26F5\u26FA\u26FD\u2705\u2728\u274C\u274E\u2753-\u2755\u2757\u2795-\u2797\u27B0\u27BF\u2B1B\u2B1C\u2B50\u2B55]|\uD83C[\uDC04\uDCCF\uDD8E\uDD91-\uDD9A\uDE01\uDE1A\uDE2F\uDE32-\uDE36\uDE38-\uDE3A\uDE50\uDE51\uDF00-\uDF20\uDF2D-\uDF35\uDF37-\uDF7C\uDF7E-\uDF84\uDF86-\uDF93\uDFA0-\uDFC1\uDFC5\uDFC6\uDFC8\uDFC9\uDFCF-\uDFD3\uDFE0-\uDFF0\uDFF8-\uDFFF]|\uD83D[\uDC00-\uDC07\uDC09-\uDC14\uDC16-\uDC3A\uDC3C-\uDC3E\uDC40\uDC44\uDC45\uDC51-\uDC65\uDC6A\uDC79-\uDC7B\uDC7D-\uDC80\uDC84\uDC88-\uDC8E\uDC90\uDC92-\uDCA9\uDCAB-\uDCFC\uDCFF-\uDD3D\uDD4B-\uDD4E\uDD50-\uDD67\uDDA4\uDDFB-\uDE2D\uDE2F-\uDE34\uDE37-\uDE44\uDE48-\uDE4A\uDE80-\uDEA2\uDEA4-\uDEB3\uDEB7-\uDEBF\uDEC1-\uDEC5\uDED0-\uDED2\uDED5-\uDED7\uDEEB\uDEEC\uDEF4-\uDEFC\uDFE0-\uDFEB]|\uD83E[\uDD0D\uDD0E\uDD10-\uDD17\uDD1D\uDD20-\uDD25\uDD27-\uDD2F\uDD3A\uDD3F-\uDD45\uDD47-\uDD76\uDD78\uDD7A-\uDDB4\uDDB7\uDDBA\uDDBC-\uDDCB\uDDD0\uDDE0-\uDDFF\uDE70-\uDE74\uDE78-\uDE7A\uDE80-\uDE86\uDE90-\uDEA8\uDEB0-\uDEB6\uDEC0-\uDEC2\uDED0-\uDED6]|(?:[\u231A\u231B\u23E9-\u23EC\u23F0\u23F3\u25FD\u25FE\u2614\u2615\u2648-\u2653\u267F\u2693\u26A1\u26AA\u26AB\u26BD\u26BE\u26C4\u26C5\u26CE\u26D4\u26EA\u26F2\u26F3\u26F5\u26FA\u26FD\u2705\u270A\u270B\u2728\u274C\u274E\u2753-\u2755\u2757\u2795-\u2797\u27B0\u27BF\u2B1B\u2B1C\u2B50\u2B55]|\uD83C[\uDC04\uDCCF\uDD8E\uDD91-\uDD9A\uDDE6-\uDDFF\uDE01\uDE1A\uDE2F\uDE32-\uDE36\uDE38-\uDE3A\uDE50\uDE51\uDF00-\uDF20\uDF2D-\uDF35\uDF37-\uDF7C\uDF7E-\uDF93\uDFA0-\uDFCA\uDFCF-\uDFD3\uDFE0-\uDFF0\uDFF4\uDFF8-\uDFFF]|\uD83D[\uDC00-\uDC3E\uDC40\uDC42-\uDCFC\uDCFF-\uDD3D\uDD4B-\uDD4E\uDD50-\uDD67\uDD7A\uDD95\uDD96\uDDA4\uDDFB-\uDE4F\uDE80-\uDEC5\uDECC\uDED0-\uDED2\uDED5-\uDED7\uDEEB\uDEEC\uDEF4-\uDEFC\uDFE0-\uDFEB]|\uD83E[\uDD0C-\uDD3A\uDD3C-\uDD45\uDD47-\uDD78\uDD7A-\uDDCB\uDDCD-\uDDFF\uDE70-\uDE74\uDE78-\uDE7A\uDE80-\uDE86\uDE90-\uDEA8\uDEB0-\uDEB6\uDEC0-\uDEC2\uDED0-\uDED6])|(?:[#\*0-9\xA9\xAE\u203C\u2049\u2122\u2139\u2194-\u2199\u21A9\u21AA\u231A\u231B\u2328\u23CF\u23E9-\u23F3\u23F8-\u23FA\u24C2\u25AA\u25AB\u25B6\u25C0\u25FB-\u25FE\u2600-\u2604\u260E\u2611\u2614\u2615\u2618\u261D\u2620\u2622\u2623\u2626\u262A\u262E\u262F\u2638-\u263A\u2640\u2642\u2648-\u2653\u265F\u2660\u2663\u2665\u2666\u2668\u267B\u267E\u267F\u2692-\u2697\u2699\u269B\u269C\u26A0\u26A1\u26A7\u26AA\u26AB\u26B0\u26B1\u26BD\u26BE\u26C4\u26C5\u26C8\u26CE\u26CF\u26D1\u26D3\u26D4\u26E9\u26EA\u26F0-\u26F5\u26F7-\u26FA\u26FD\u2702\u2705\u2708-\u270D\u270F\u2712\u2714\u2716\u271D\u2721\u2728\u2733\u2734\u2744\u2747\u274C\u274E\u2753-\u2755\u2757\u2763\u2764\u2795-\u2797\u27A1\u27B0\u27BF\u2934\u2935\u2B05-\u2B07\u2B1B\u2B1C\u2B50\u2B55\u3030\u303D\u3297\u3299]|\uD83C[\uDC04\uDCCF\uDD70\uDD71\uDD7E\uDD7F\uDD8E\uDD91-\uDD9A\uDDE6-\uDDFF\uDE01\uDE02\uDE1A\uDE2F\uDE32-\uDE3A\uDE50\uDE51\uDF00-\uDF21\uDF24-\uDF93\uDF96\uDF97\uDF99-\uDF9B\uDF9E-\uDFF0\uDFF3-\uDFF5\uDFF7-\uDFFF]|\uD83D[\uDC00-\uDCFD\uDCFF-\uDD3D\uDD49-\uDD4E\uDD50-\uDD67\uDD6F\uDD70\uDD73-\uDD7A\uDD87\uDD8A-\uDD8D\uDD90\uDD95\uDD96\uDDA4\uDDA5\uDDA8\uDDB1\uDDB2\uDDBC\uDDC2-\uDDC4\uDDD1-\uDDD3\uDDDC-\uDDDE\uDDE1\uDDE3\uDDE8\uDDEF\uDDF3\uDDFA-\uDE4F\uDE80-\uDEC5\uDECB-\uDED2\uDED5-\uDED7\uDEE0-\uDEE5\uDEE9\uDEEB\uDEEC\uDEF0\uDEF3-\uDEFC\uDFE0-\uDFEB]|\uD83E[\uDD0C-\uDD3A\uDD3C-\uDD45\uDD47-\uDD78\uDD7A-\uDDCB\uDDCD-\uDDFF\uDE70-\uDE74\uDE78-\uDE7A\uDE80-\uDE86\uDE90-\uDEA8\uDEB0-\uDEB6\uDEC0-\uDEC2\uDED0-\uDED6])\uFE0F|(?:[\u261D\u26F9\u270A-\u270D]|\uD83C[\uDF85\uDFC2-\uDFC4\uDFC7\uDFCA-\uDFCC]|\uD83D[\uDC42\uDC43\uDC46-\uDC50\uDC66-\uDC78\uDC7C\uDC81-\uDC83\uDC85-\uDC87\uDC8F\uDC91\uDCAA\uDD74\uDD75\uDD7A\uDD90\uDD95\uDD96\uDE45-\uDE47\uDE4B-\uDE4F\uDEA3\uDEB4-\uDEB6\uDEC0\uDECC]|\uD83E[\uDD0C\uDD0F\uDD18-\uDD1F\uDD26\uDD30-\uDD39\uDD3C-\uDD3E\uDD77\uDDB5\uDDB6\uDDB8\uDDB9\uDDBB\uDDCD-\uDDCF\uDDD1-\uDDDD])/g;
      };
    }
  });

  // docs/mockups/transforms/engine.ts
  var engine_exports = {};
  __export(engine_exports, {
    LETTERS: () => LETTERS,
    NAMES: () => NAMES,
    TRANSFORMS: () => TRANSFORMS,
    answerRow: () => answerRow,
    chips: () => chips,
    defineSpecialFunctionsFor: () => defineSpecialFunctionsFor,
    init: () => init,
    installNames: () => installNames,
    kindOf: () => kindOf,
    namesFor: () => namesFor,
    notation: () => notation,
    read: () => read,
    readValues: () => readValues,
    rowRequest: () => rowRequest,
    run: () => run,
    transform: () => transform,
    withNames: () => withNames
  });

  // text-mode-core/TextAST/index.ts
  var TextAST_exports = {};
  __export(TextAST_exports, {
    NodePath: () => NodePath,
    isExpression: () => isExpression,
    isStatement: () => isStatement
  });
  function isExpression(n) {
    if (isStatement(n))
      return false;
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
  var NodePath2 = class extends TextAST_exports.NodePath {
  };

  // text-mode-core/aug/AugState.ts
  var AugState_exports = {};
  __export(AugState_exports, {
    Latex: () => AugLatex_exports
  });

  // text-mode-core/aug/AugLatex.ts
  var AugLatex_exports = {};
  __export(AugLatex_exports, {
    constant: () => constant,
    isConstant: () => isConstant,
    isPiecewiseBoolean: () => isPiecewiseBoolean,
    isRestrictionBoolean: () => isRestrictionBoolean
  });
  function isPiecewiseBoolean(arg) {
    return arg.type === "Comparator" || arg.type === "ComparatorChain";
  }
  function isRestrictionBoolean(arg) {
    return isPiecewiseBoolean(arg) || arg.type === "Or";
  }
  function isConstant(e, v) {
    return e && e.type === "Constant" && (e.value === v || isNaN(e.value) && isNaN(v));
  }
  function constant(value) {
    return { type: "Constant", value };
  }

  // text-mode-core/aug/augNeedsParens.ts
  function augNeedsParens(node, parent, path) {
    if (node.type === "Seq" && node.parenWrapped)
      return true;
    const nodeIsLikeSub = node.type === "Substitution";
    if (path === "before-comma" && nodeIsLikeSub)
      return true;
    if (parent === null)
      return false;
    switch (parent.type) {
      case "Integral":
        return path === "integrand" && power(node) <= POWERS.add;
      case "ListAccess":
        return path === "list" && power(node) < POWERS.power;
      case "DotAccess":
      case "OrderedPairAccess":
        return path === "object" && power(node) < POWERS.power;
      case "RepeatedOperator":
        return path === "term" && power(node) <= POWERS.add;
      case "Derivative":
        return power(node) <= POWERS.add;
      case "Comparator":
      case "ComparatorChain":
        return power(node) <= (path === "top-level-eq" ? POWERS.top : POWERS.compare);
      case "BinaryOperator":
        return binopNeedsParens(node, parent.name, path);
      case "Negative":
      case "Positive":
        if (node.type === "Constant" && node.value > 0)
          return false;
        return power(node) <= POWERS.prefix;
      case "Factorial":
        return power(node) < POWERS.power;
      case "AssignmentExpression":
        return nodeIsLikeSub;
      case "ListComprehension":
      case "Substitution":
      case "UpdateRule":
        return power(node) <= POWERS.update;
      case "FunctionCall":
      case "Seq":
      case "Prime":
      case "Visualization":
      case "List":
      case "Matrix":
      case "Piecewise":
      case "Restriction":
      case "Or":
      case "Range":
      case "Norm":
        return false;
      case "Equation":
      case "FunctionDefinition":
      case "Regression":
      case "Assignment":
        return false;
      default:
        parent.type;
        return true;
    }
  }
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
    "atom"
  ];
  var _precIndices = _precedence.map((op, index) => [op, index * 10]);
  var POWERS = Object.fromEntries(_precIndices);
  function binopNeedsParens(node, parentName, path) {
    const parentPower = path === "left" ? binopLeftPower(parentName) : binopRightPower(parentName);
    if (node.type === "BinaryOperator") {
      if (node.name === "CrossMultiply" && parentName === "Multiply" || // For clarity, always parenthesize multiplication in cross product or vice versa etc.
      node.name === "Multiply" && parentName === "CrossMultiply")
        return true;
    }
    return power(node) <= parentPower;
  }
  function binopLeftPower(name) {
    return name === "Divide" ? POWERS.top - 1 : name === "Exponent" ? POWERS.power + 1 : binopPower(name) - 1;
  }
  function binopRightPower(name) {
    return name === "Divide" || name === "Exponent" ? POWERS.top - 1 : binopPower(name);
  }
  function binopPower(name) {
    switch (name) {
      case "Exponent":
        return POWERS.power;
      case "Multiply":
      case "CrossMultiply":
        return POWERS.multiply;
      case "Divide":
        return POWERS.atom;
      case "Add":
      case "Subtract":
        return POWERS.add;
      default:
        name;
        return POWERS.top;
    }
  }
  function power(node) {
    switch (node.type) {
      case "Constant":
        return node.value < 0 ? POWERS.prefix : POWERS.atom;
      case "Identifier":
      case "List":
      case "Matrix":
      case "Range":
      case "Piecewise":
      case "Restriction":
        return POWERS.atom;
      case "ListComprehension":
        return node.bracketWrapped ? POWERS.atom : POWERS.with;
      case "Factorial":
        return POWERS.factorial;
      case "FunctionCall":
      case "Prime":
      case "Norm":
        return POWERS.call;
      case "ListAccess":
      case "DotAccess":
      case "OrderedPairAccess":
        return POWERS.index;
      case "Negative":
      case "Positive":
        return POWERS.prefix;
      case "BinaryOperator":
        return binopPower(node.name);
      case "Integral":
      case "Derivative":
      case "RepeatedOperator":
        return POWERS.multiply;
      case "UpdateRule":
        return POWERS.update;
      case "Comparator":
      case "ComparatorChain":
      case "AssignmentExpression":
        return POWERS.compare;
      case "Or":
      case "Seq":
        return POWERS.seq;
      case "Substitution":
        return POWERS.with;
      default:
        node;
        return POWERS.top;
    }
  }

  // text-mode-core/aug/augLatexToRaw.ts
  function latexTreeToString(cfg2, e) {
    switch (e.type) {
      case "Equation":
      case "Assignment":
        return childNodeToString(cfg2, e.left, e) + "=" + childNodeToString(cfg2, e.right, e, "top-level-eq");
      case "FunctionDefinition":
        return funcToString(cfg2, e.symbol, e.argSymbols, e) + "=" + childNodeToString(cfg2, e.definition, e, "top-level-eq");
      case "Visualization":
        return funcToString(cfg2, e.callee, e.args, e);
      case "Regression":
        return childNodeToString(cfg2, e.left, e) + "\\sim " + childNodeToString(cfg2, e.right, e);
      default:
        return childNodeToString(cfg2, e, null, "top");
    }
  }
  function childNodeToString(cfg2, e, parent, path) {
    const inner = childNodeToStringNoParen(cfg2, e, path);
    if (augNeedsParens(e, parent, path))
      return wrapParen(inner);
    return inner;
  }
  function childNodeToStringNoParen(cfg2, e, path) {
    switch (e.type) {
      case "Constant": {
        const res = e.value.toString();
        return res.includes("e") ? "(" + res.replace("e", "*10^{") + "})" : res;
      }
      case "Identifier":
        return identifierToString(cfg2, e);
      case "FunctionCall":
        return funcToString(cfg2, e.callee, e.args, e);
      case "Integral":
        return `\\int_{${childNodeToString(cfg2, e.start, e)}}^{${childNodeToString(cfg2, e.end, e)}}` + childNodeToString(cfg2, e.integrand, e, "integrand") + "d" + identifierToString(cfg2, e.differential);
      case "Derivative":
        return `\\frac{d}{d${identifierToString(cfg2, e.variable)}}` + childNodeToString(cfg2, e.arg, e);
      case "Prime":
        return identifierToString(cfg2, e.arg.callee) + "'".repeat(e.order) + wrapParen(bareSeq(cfg2, e.arg.args, e.arg));
      case "List":
        return wrapBracket(bareSeq(cfg2, e.args, e));
      case "Matrix":
        return "\\begin{bmatrix}" + e.rows.map(
          (row) => row.map((entry) => childNodeToString(cfg2, entry, e)).join("&")
        ).join("\\\\") + "\\end{bmatrix}";
      case "Range":
        return wrapBracket(
          bareSeq(cfg2, e.start, e, { alwaysBeforeComma: true }) + "..." + bareSeq(cfg2, e.end, e)
        );
      case "ListAccess":
        return childNodeToString(cfg2, e.list, e, "list") + (e.index.type === "Range" || e.index.type === "List" ? childNodeToString(cfg2, e.index, e) : wrapBracket(childNodeToString(cfg2, e.index, e)));
      case "DotAccess":
        return childNodeToString(cfg2, e.object, e, "object") + "." + childNodeToString(cfg2, e.property, e);
      case "OrderedPairAccess":
        return childNodeToString(cfg2, e.point, e, "object") + "." + e.index;
      case "Seq":
        return bareSeq(cfg2, e.args, e);
      case "UpdateRule":
        return identifierToString(cfg2, e.variable) + "\\to " + childNodeToString(cfg2, e.expression, e);
      case "ListComprehension": {
        const assignments = e.assignments.map(
          (f) => childNodeToString(cfg2, f, e)
        );
        const parameters = e.parameters.map(
          ({ identifier, open, bounds: [min2, max2] }) => childNodeToString(cfg2, min2, e) + (open[0] ? "<" : "\\le ") + childNodeToString(cfg2, identifier, e) + (open[1] ? "<" : "\\le ") + childNodeToString(cfg2, max2, e)
        );
        if (assignments.length + parameters.length === 0) {
          throw new Error("Programming error: empty 'for' RHS.");
        }
        const unwrapped = childNodeToString(cfg2, e.expr, e) + "\\operatorname{for}" + [...parameters, ...assignments].join(",");
        return e.bracketWrapped ? wrapBracket(unwrapped) : unwrapped;
      }
      case "Substitution":
        return childNodeToString(cfg2, e.body, e) + "\\operatorname{with}" + bareSeq(cfg2, e.assignments, e);
      case "Piecewise": {
        const piecewiseParts = [];
        let curr = e;
        while (curr.type === "Piecewise") {
          if (curr.condition === true) {
            curr = curr.consequent;
            break;
          }
          let part = childNodeToString(cfg2, curr.condition, curr);
          if (!AugState_exports.Latex.isConstant(curr.consequent, 1)) {
            part += ":" + childNodeToString(
              cfg2,
              curr.consequent,
              curr,
              beforeComma(
                curr.alternate.type === "Piecewise" || !AugState_exports.Latex.isConstant(curr.alternate, NaN)
              )
            );
          }
          piecewiseParts.push(part);
          curr = curr.alternate;
        }
        if (!AugState_exports.Latex.isConstant(curr, NaN)) {
          if (piecewiseParts.length === 0) {
            if (!AugState_exports.Latex.isConstant(curr, 1))
              throw new Error(
                "Programming error: first branch in Aug piecewise is unconditional but not 1."
              );
          } else
            piecewiseParts.push(childNodeToString(cfg2, curr, e));
        }
        return "\\left\\{" + piecewiseParts.join(",") + "\\right\\}";
      }
      case "Restriction": {
        if (e.condition === true)
          return "\\left\\{\\right\\}";
        return "\\left\\{" + childNodeToString(cfg2, e.condition, e) + "\\right\\}";
      }
      case "Or":
        return childNodeToString(cfg2, e.left, e) + "," + childNodeToString(cfg2, e.right, e);
      case "RepeatedOperator": {
        const prefix = e.name === "Product" ? "\\prod" : "\\sum";
        return prefix + `_{${identifierToString(cfg2, e.index)}=${childNodeToString(
          cfg2,
          e.start,
          e
        )}}^{${childNodeToString(cfg2, e.end, e)}}` + childNodeToString(cfg2, e.expression, e, "term");
      }
      case "BinaryOperator": {
        const binopLeft = childNodeToString(cfg2, e.left, e, "left");
        const binopRight = childNodeToString(cfg2, e.right, e, "right");
        switch (e.name) {
          case "Add":
            return binopLeft + "+" + binopRight;
          case "Subtract":
            return binopLeft + "-" + binopRight;
          case "Multiply":
            return binopLeft + "\\cdot " + binopRight;
          case "CrossMultiply":
            return binopLeft + "\\times " + binopRight;
          case "Divide":
            return `\\frac{${binopLeft}}{${binopRight}}`;
          case "Exponent":
            return binopLeft + "^{" + binopRight + "}";
          default:
            e;
            throw new Error(`Unexpected BinaryOperator ${e.name}`);
        }
      }
      case "Negative":
        return "-" + childNodeToString(cfg2, e.arg, e);
      case "Positive":
        return "+" + childNodeToString(cfg2, e.arg, e);
      case "Norm":
        return "\\left|" + childNodeToString(cfg2, e.arg, e) + "\\right|";
      case "Factorial":
        return childNodeToString(cfg2, e.arg, e, "factorial") + "!";
      case "Comparator":
        return childNodeToString(cfg2, e.left, e) + comparatorMap[e.operator] + childNodeToString(
          cfg2,
          e.right,
          e,
          path === "top" && e.operator === "=" ? "top-level-eq" : void 0
        );
      case "ComparatorChain": {
        let s = "";
        for (let i = 0; i < e.args.length; i++) {
          s += childNodeToString(cfg2, e.args[i], e);
          if (i < e.symbols.length) {
            s += comparatorMap[e.symbols[i]];
          }
        }
        return s;
      }
      case "AssignmentExpression":
        return identifierToString(cfg2, e.variable) + "=" + childNodeToString(cfg2, e.expression, e);
      default:
        e;
        throw new Error(
          `Programming Error: Unexpected Aug node ${e.type}`
        );
    }
  }
  var comparatorMap = {
    "<": "<",
    "<=": "\\le ",
    "=": "=",
    ">=": "\\ge ",
    ">": ">"
  };
  function bareSeq(cfg2, e, parent, { alwaysBeforeComma } = { alwaysBeforeComma: false }) {
    return e.map(
      (f, i) => childNodeToString(
        cfg2,
        f,
        parent,
        beforeComma(alwaysBeforeComma || i < e.length - 1)
      )
    ).join(",");
  }
  function beforeComma(beforeComma2) {
    return beforeComma2 ? "before-comma" : "last-element";
  }
  function funcToString(cfg2, callee, args, parent) {
    if (callee.symbol === "sqrt" && args.length === 1) {
      return `\\sqrt{${bareSeq(cfg2, args, parent)}}`;
    } else if (callee.symbol === "nthroot" && [1, 2].includes(args.length)) {
      if (args.length === 1)
        return `\\sqrt{${bareSeq(cfg2, args, parent)}}`;
      return `\\sqrt[${childNodeToString(cfg2, args[1], parent)}]{${bareSeq(
        cfg2,
        [...args.slice(0, 1), ...args.slice(2)],
        parent
      )}}`;
    } else if (callee.symbol === "logbase" && args.length === 2) {
      return `\\log_{${childNodeToString(cfg2, args[args.length - 1], parent)}}` + wrapParen(bareSeq(cfg2, args.slice(0, args.length - 1), parent));
    } else {
      return identifierToString(cfg2, callee) + wrapParen(bareSeq(cfg2, args, parent));
    }
  }
  function identifierToString(cfg2, id4) {
    const tokenMatch = /^\$(\d+)$/.exec(id4.symbol);
    if (tokenMatch)
      return `\\token{${tokenMatch[1]}}`;
    const symbol = id4.symbol.replace(/[{}]/g, "");
    let main = symbol;
    let subscript;
    const uIndex = symbol.indexOf("_");
    if (uIndex >= 0) {
      main = symbol.substring(0, uIndex);
      subscript = symbol.substring(uIndex + 1);
      if (!/^[a-zA-Z]+$/.test(main) || !/^[a-zA-Z0-9]+$/.test(subscript)) {
        throw new Error(`Unexpected character in ${symbol}`);
      }
    }
    const start = main.length === 1 ? main : cfg2.commandNames.has(main) ? "\\" + main : `\\operatorname{${main}}`;
    const end = subscript ? `_{${subscript}}` : "";
    return start + end;
  }
  function wrapParen(s) {
    return "\\left(" + s + "\\right)";
  }
  function wrapBracket(s) {
    return "\\left[" + s + "\\right]";
  }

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
    infty: Infinity
  };

  // text-mode-core/down/style/defaults.ts
  var ticker = {
    minStep: constant(0),
    playing: false
  };
  var itemBase = {
    secret: false
  };
  var nonFolderBase = {
    ...itemBase,
    pinned: false
  };
  var columnExpressionCommon = {
    // empty color will be filled in later in the process
    color: "",
    hidden: false,
    points: {
      opacity: constant(0.9),
      size: constant(9),
      style: "POINT",
      drag: "NONE"
    },
    lines: {
      opacity: constant(0.9),
      width: constant(2.5),
      style: "SOLID"
    }
  };
  var clickable = {
    onClick: null,
    clickDescription: ""
  };
  var defaultBounds = {
    min: void 0,
    max: void 0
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
      editableMode: "NONE"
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
      step: void 0
    },
    cdf: defaultBounds,
    domain: {
      theta: defaultBounds,
      t: defaultBounds,
      u: defaultBounds,
      v: defaultBounds,
      r: defaultBounds,
      phi: defaultBounds
    }
    // TODO vizProps
    // vizProps
  };
  var regression = {
    ...nonFolderBase,
    errorHidden: false,
    logMode: false
  };
  var column = {
    ...columnExpressionCommon
  };
  var image = {
    ...nonFolderBase,
    ...clickable,
    width: constant(10),
    height: constant(10),
    center: {
      type: "Seq",
      args: [constant(0), constant(0)],
      parenWrapped: true
    },
    angle: constant(0),
    opacity: constant(1),
    foreground: false,
    draggable: false,
    url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAA1JREFUGFdjYGBg+A8AAQQBAHAgZQsAAAAASUVORK5CYII=",
    hoveredImage: "",
    depressedImage: ""
  };
  var folder = {
    ...itemBase,
    hidden: false,
    collapsed: false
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
        zmax: "number"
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
      length: 3
    },
    speed3D: "number",
    worldRotation3D: { type: "number[]", length: 9 },
    lockRotation: "boolean",
    disableLighting: "boolean"
  };
  var base = {
    // empty ID will be filled in later in the process
    id: "string"
  };
  var itemBase2 = {
    ...base,
    secret: "boolean"
  };
  var nonFolderBase2 = {
    ...itemBase2,
    pinned: "boolean"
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
        drag: enumL(["NONE", "X", "Y", "XY", "AUTO"])
      },
      { orBool: true }
    ),
    lines: schemaL(
      {
        opacity: "expr",
        width: "expr",
        style: enumL(["SOLID", "DASHED", "DOTTED"])
      },
      { orBool: true }
    )
  };
  var clickable2 = {
    onClick: "expr",
    clickDescription: "string"
  };
  var boundsSchema = schemaL({
    min: "expr",
    max: "expr"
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
          "auto_right"
        ]
      },
      angle: "expr",
      outline: "boolean",
      showOnHover: "boolean",
      editableMode: enumL(["MATH", "TEXT", "NONE"])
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
        "PLAY_INDEFINITELY"
      ]),
      period: "number",
      min: "expr",
      max: "expr",
      step: "expr"
    }),
    domain: schemaL({
      theta: boundsSchema,
      t: boundsSchema,
      u: boundsSchema,
      v: boundsSchema,
      rho: boundsSchema,
      phi: boundsSchema
    }),
    cdf: boundsSchema
    // TODO vizProps
    // vizProps
  };
  var regression2 = {
    ...nonFolderBase2,
    errorHidden: "boolean",
    logMode: "boolean"
  };
  var column2 = {
    ...base,
    ...columnExpressionCommon2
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
    depressedImage: "string"
  };
  var folder2 = {
    ...itemBase2,
    hidden: "boolean",
    collapsed: "boolean"
  };
  function enumL(L2) {
    return { type: "enum", enum: L2 };
  }
  function schemaL(s, t = {}) {
    return {
      type: "schema",
      schema: s,
      fillDefaults: t.fillDefaults ?? false,
      orBool: t.orBool ?? false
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
    "}"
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
        ]
      })
    },
    string: /"(?:[^"\\]|\\.)*?"/,
    prime: /'+/,
    semi: { match: /;|[ \t\n]*\n[ \t\n]*\n[ \t\n]*/, lineBreaks: true },
    space: { match: /[ \t\n]+/, lineBreaks: true },
    invalid: { match: /[^]/, lineBreaks: true }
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
    "member"
  ];
  var Power = Object.fromEntries(
    _power.map((k, i) => [k, i * 10])
  );
  function minus1(bp) {
    return bp - 1;
  }
  var ParseError = class extends Error {
  };
  function parseMain(ps, lastBindingPower, { isStatementTop } = { isStatementTop: false }) {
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
      if (!cp)
        break;
      if (cp.bindingPower <= lastBindingPower)
        break;
      ps.consume();
      leftNode = cp.parse(ps, leftNode, nextToken, {
        topLevelEq: isStatementTop && nextToken.value === "="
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
    if (typeof tagGroup === "function")
      return tagGroup;
    else
      return tagGroup?.[token.value];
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
            pos: pos(token, expr)
          };
        }
        const inner = parseMain(ps, Power.top);
        const closeParen = ps.consume(")");
        if (inner.type === "SequenceExpression") {
          return {
            ...inner,
            parenWrapped: true,
            pos: pos(token, closeParen)
          };
        }
        return {
          ...inner,
          pos: pos(token, closeParen)
        };
      },
      "|": (ps, token) => {
        const inner = parseExpr(ps, Power.top, "Argument of norm", "|x|");
        const closeAbs = ps.consume("|");
        return {
          type: "Norm",
          expr: inner,
          pos: pos(token, closeAbs)
        };
      },
      "-": (ps, token) => {
        const bp = Power.prefix;
        const expr = parseExpr(ps, bp, "Argument of negative", "-x");
        return {
          type: "PrefixExpression",
          op: "-",
          expr,
          pos: pos(token, expr)
        };
      },
      "+": (ps, token) => {
        const bp = Power.prefix;
        const expr = parseExpr(ps, bp, "Argument of positive", "+x");
        return {
          type: "PrefixExpression",
          op: "+",
          expr,
          pos: pos(token, expr)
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
            if (first)
              assertComparison(ps, curr);
            branches.push(
              first || isComparison(curr) ? {
                type: "PiecewiseBranch",
                condition: curr,
                consequent: null,
                pos: pos(curr)
              } : {
                type: "PiecewiseBranch",
                condition: null,
                consequent: curr,
                pos: pos(curr)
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
              pos: pos(curr, consequent)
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
              pos: pos(curr)
            });
          } else {
            throw ps.pushFatalError(
              "Unexpected character in Piecewise",
              pos(next2)
            );
          }
        }
      },
      "@{": parseStyleMapping
    },
    number: (_, token) => ({
      type: "Number",
      value: parseFloat(token.value),
      pos: pos(token)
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
          } else
            return [stmt];
        });
        const end = ps.consume("}");
        return ps.finishStatement(
          {
            type: "Table",
            columns,
            pos: pos(token, end),
            afterOpen: pos(open).to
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
            afterOpen: pos(open).to
          },
          { index, defaultID }
        );
      },
      image: (ps, token) => {
        const name = stringParselet(ps, ps.consumeType("string"));
        return ps.finishStatement({
          type: "Image",
          name: name.value,
          pos: pos(token, name)
        });
      },
      settings: (ps, token) => ps.finishStatement({
        type: "Settings",
        pos: pos(token)
      }),
      ticker: (ps, token) => {
        const handler = parseExpr(ps, Power.meta, "ticker handler", "a -> a+1");
        return ps.finishStatement({
          type: "Ticker",
          handler,
          pos: pos(token, handler)
        });
      }
    }
  };
  function finalizePiecewise(branches, piecewisePos) {
    if (branches.every((b) => b.consequent === null)) {
      if (branches.length === 0)
        return { type: "Restriction", condition: true, pos: piecewisePos };
      const condition = branches.map((b) => b.condition).reduceRight(
        (right, left) => ({
          type: "Or",
          left,
          right,
          pos: pos(left, right)
        })
      );
      return { type: "Restriction", condition, pos: piecewisePos };
    }
    return {
      type: "PiecewiseExpression",
      branches,
      pos: piecewisePos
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
    return node.type === "ComparatorChain" || node.type === "BinaryExpression" && isComparisonOp(node.op);
  }
  function id(ps, token) {
    return {
      type: "Identifier",
      name: normalizeID(ps, token),
      pos: pos(token)
    };
  }
  function normalizeID(ps, token) {
    const error2 = (msg) => {
      ps.pushError(msg, pos(token));
      return "error";
    };
    if (/^\$\d+$/.test(token.value))
      return token.value;
    const parts = token.value.split("_");
    if (parts.length === 1) {
      const [p] = parts;
      if (p.length === 1 || ps.cfg.commandNames.has(p) || ps.cfg.operatorNames.has(p))
        return p;
      return p[0] + "_" + p.slice(1);
    } else if (parts.length === 2) {
      const [main, subscript] = parts;
      if (subscript.length === 0)
        return error2("Cannot end with '_'");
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
      if (next.value === "}" || next.type === "eof")
        return out;
      try {
        const stmt = parseMain(ps, Power.top, { isStatementTop: true });
        out.push(finalizeStatement(ps, stmt));
        const next2 = ps.peek();
        if (next2.value === "}" || next2.type === "eof")
          return out;
        ps.consumeType("semi");
      } catch (e) {
        if (!(e instanceof ParseError))
          throw e;
        ps.scanToNextStatement();
      }
    }
  }
  function stringParselet(_ps, token) {
    return {
      type: "String",
      value: JSON.parse(token.value),
      pos: pos(token)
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
        pos: pos(token, expr)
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
        if (next.value === "'")
          order++;
        else if (next.value === "(") {
          const expr = parseFunctionCall(ps, left);
          return {
            type: "PrimeExpression",
            expr,
            order,
            pos: pos(left, expr)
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
        pos: pos(left, token)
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
        pos: pos(left, right)
      };
    }),
    "[": consequentParselet(Power.access, (ps, left, token) => {
      assertLeftIsExpression(ps, left, token, "L[L>5]");
      const right = parseList(ps, token);
      return {
        type: "ListAccessExpression",
        expr: left,
        index: right.type === "ListExpression" && right.values.length === 1 ? right.values[0] : right,
        pos: pos(left, right)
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
        pos: pos(left, right)
      };
    }),
    ",": consequentParselet(Power.seq, (ps, left, token) => {
      const ex = "a -> a+b, b -> a";
      assertLeftIsExpression(ps, left, token, ex);
      if (ps.peek().value === "...")
        return left;
      const right = parseExpr(ps, minus1(Power.seq), "right side of ','", ex);
      return {
        type: "SequenceExpression",
        left,
        right,
        pos: pos(left, right),
        parenWrapped: false
      };
    }),
    "@{": consequentParselet(Power.meta, (ps, left, token) => {
      const stmt = finalizeStatement(ps, left);
      const style = parseStyleMapping(ps, token);
      const stmt2 = {
        ...stmt,
        id: getIDOverride(ps, style) ?? stmt.id,
        style,
        pos: pos(stmt, style)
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
        pos: pos(left, right)
      };
    }),
    "#{": consequentParselet(Power.meta, (ps, left, token) => {
      if (!isStatement(left))
        left = finalizeStatement(ps, left);
      if (left.type !== "ExprStatement" || left.expr.type !== "BinaryExpression" || left.expr.op !== "~")
        throw ps.pushFatalError(
          "Regression Parameters '#{' must be preceded by a regression of the form `LHS ~ RHS`",
          pos(token)
        );
      const seq = parseBareSeq(ps, "y1 ~ m * x1 + b #{ m = 1.5, b = 2.3 }");
      const end = ps.consume("}");
      const entries = seq.map((expr) => {
        if (expr.type !== "BinaryExpression" || expr.op !== "=" || expr.left.type !== "Identifier")
          throw ps.pushFatalError(
            "Regression mapping entry must be of the form 'name = 123'",
            pos(expr)
          );
        return {
          type: "RegressionEntry",
          variable: expr.left,
          value: expr.right,
          pos: pos(expr)
        };
      });
      const parameters = {
        type: "RegressionParameters",
        entries,
        pos: pos(token, end)
      };
      return {
        ...left,
        parameters,
        pos: pos(left, parameters)
      };
    }),
    with: consequentParselet(Power.substitution, (ps, left, token) => {
      assertLeftIsExpression(ps, left, token, "f(x) with a=3");
      const assignments = parseBareSeq(ps, "f(x) with a=3,b=[1...5]").map(
        (item) => {
          if (item.type !== "BinaryExpression" || item.op !== "=" || item.left.type !== "Identifier")
            throw ps.pushFatalError(
              "Substitution must set variable = identifier",
              pos(item)
            );
          return {
            type: "AssignmentExpression",
            variable: item.left,
            expr: item.right,
            pos: item.pos
          };
        }
      );
      return {
        type: "Substitution",
        body: left,
        assignments,
        pos: pos(left, assignments[assignments.length - 1])
      };
    }),
    for: consequentParselet(Power.for, (ps, left, token) => {
      assertLeftIsExpression(ps, left, token, "(a,a^2) for 1<a<2");
      const assignments = [];
      const parameters = [];
      let last = null;
      for (const item of parseBareSeq(ps, "[a+b for a=[0,5,10],b=[1...5]]")) {
        if (item.type === "BinaryExpression" && item.op === "=" && item.left.type === "Identifier") {
          last = {
            type: "AssignmentExpression",
            variable: item.left,
            expr: item.right,
            pos: item.pos
          };
          assignments.push(last);
        } else if (item.type === "ComparatorChain" && item.symbols.length === 2 && item.symbols.every((s) => s === "<" || s === "<=") && item.args[1].type === "Identifier") {
          [, , last] = item.args;
          parameters.push({
            identifier: item.args[1],
            open: [item.symbols[0] === "<", item.symbols[1] === "<"],
            bounds: [item.args[0], item.args[2]]
          });
        } else {
          throw ps.pushFatalError(
            "List comprehension must set variable = identifier",
            pos(item)
          );
        }
      }
      if (last === null)
        throw ps.pushFatalError("Missing an assignment after 'for'", pos(token));
      return {
        type: "ListComprehension",
        expr: left,
        assignments,
        parameters,
        bracketWrapped: false,
        pos: pos(left, last)
      };
    }),
    "...": void 0,
    "]": void 0,
    "{": void 0,
    "}": void 0,
    ":": void 0,
    "d/d": void 0,
    ")": void 0,
    "|": void 0
  };
  function parseList(ps, token) {
    const startValues = parseBareSeq(ps, "[1,2,3]");
    const next = ps.consume();
    if (next.value === "...") {
      if (ps.peek().value === ",")
        ps.consume();
      const endValues = parseBareSeq(ps, "[1,11,...,81,91]");
      const t = ps.consume("]");
      return {
        type: "RangeExpression",
        startValues,
        endValues,
        pos: pos(token, t)
      };
    } else if (next.value === "]") {
      const listcomps = startValues.filter((e) => e.type === "ListComprehension");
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
            bracketWrapped: true
          };
        }
      }
      return {
        type: "ListExpression",
        values: startValues,
        pos: pos(token, next)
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
      expr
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
    if (cnt === 1)
      return id4;
  }
  function parseStyleMapping(ps, token) {
    const entries = [];
    while (true) {
      if (ps.peek().value === "}") {
        const close = ps.consume();
        return {
          type: "StyleMapping",
          entries,
          pos: pos(token, close)
        };
      }
      const key = ps.consumeType(["id", "keyword"]);
      ps.consume(":");
      const expr = parseMain(ps, Power.seq);
      if (!isExpression(expr) && expr.type !== "StyleMapping")
        throw ps.pushFatalError("Expected value on the right of ':'", pos(expr));
      entries.push({
        type: "MappingEntry",
        property: {
          type: "String",
          value: key.value,
          pos: pos(key)
        },
        expr,
        pos: pos(key, expr)
      });
      if (ps.peek().value !== "}")
        ps.consume(",");
    }
  }
  function finalizeStatement(ps, expr) {
    if (isStatement(expr))
      return expr;
    else if (isExpression(expr))
      return exprToStatement(ps, expr);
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
        pos: expr.pos
      });
    let residualVariable;
    if (expr.type === "BinaryExpression" && expr.op === "=" && expr.right.type === "BinaryExpression" && expr.right.op === "~") {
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
      pos: isRegression && residualVariable ? pos(residualVariable, expr) : pos(expr),
      parameters: void 0,
      residualVariable: isRegression ? residualVariable : void 0
    });
  }
  function parseBareSeq(ps, example) {
    const out = [];
    while (true) {
      const peek = ps.peek();
      if (peek.value === "]" || peek.value === "...")
        break;
      const item = parseExpr(ps, Power.seq, `item in sequence`, example);
      out.push(item);
      const next = ps.peek();
      if (next.value !== ",")
        break;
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
      pos: pos(left, next)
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
        pos: pos(left, right)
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
        pos: pos(left, right)
      };
    } else {
      return {
        type: "BinaryExpression",
        left,
        right,
        op,
        pos: pos(left, right)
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
        rightAssociative ?? false ? minus1(bp) : bp,
        `right side of ${op}`,
        ex
      );
      return {
        type: "BinaryExpression",
        op,
        left,
        right,
        pos: pos(left, right)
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
      to: "pos" in end ? end.pos.to : end.offset + end.text.length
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
    if (str === "")
      return { type: "Constant", value: NaN };
    const res = cfg2.parseDesmosLatex(str);
    return childNodeToTree(res);
  }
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
          value: evalMaybeRational(node._constantValue)
        };
      case "Identifier":
        return parseIdentifier(node._symbol);
      case "Norm":
        return {
          type: "Norm",
          arg: childNodeToTree(node.args[0])
        };
      case "FunctionCall":
        if (node._symbol === "factorial" && node.args.length === 1)
          return { type: "Factorial", arg: postfixBaseToTree(node.args[0]) };
        return {
          type: "FunctionCall",
          callee: parseIdentifier(node._symbol),
          args: node.args.map(childNodeToTree)
        };
      case "SeededFunctionCall":
        return {
          type: "FunctionCall",
          callee: parseIdentifier(node._symbol),
          // exclude the seed
          args: node.args.filter((e) => e.type !== "ExtendSeed").map((e) => childNodeToTree(e))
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
            args: [childNodeToTree(node.args[1])]
          },
          right: childNodeToTree(node.args[2])
        };
      case "FunctionFactorial":
        return {
          type: "Factorial",
          arg: {
            type: "FunctionCall",
            callee: nodeToIdentifier(node.args[0]),
            args: [childNodeToTree(node.args[1])]
          }
        };
      case "Integral":
        return {
          type: "Integral",
          differential: nodeToIdentifier(node.args[0]),
          start: childNodeToTree(node.args[1]),
          end: childNodeToTree(node.args[2]),
          integrand: childNodeToTree(node.args[3])
        };
      case "Derivative":
        return {
          type: "Derivative",
          arg: childNodeToTree(node.args[0]),
          variable: parseIdentifier(node._symbol)
        };
      case "Prime": {
        const primeArg = childNodeToTree(node.args[0]);
        if (primeArg.type !== "FunctionCall") {
          throw Error("Expected function call as argument of prime");
        }
        return {
          type: "Prime",
          arg: primeArg,
          order: node.order
        };
      }
      case "List":
        return {
          type: "List",
          args: node.args.map(childNodeToTree)
        };
      case "Matrix":
        return {
          type: "Matrix",
          rows: node.args.map((row) => row.args.map(childNodeToTree))
        };
      case "MatrixRow":
        throw Error("Programming error: MatrixRow outside a Matrix");
      case "Range":
        return {
          type: "Range",
          start: node.args[0].args.map(childNodeToTree),
          end: node.args[1].args.map(childNodeToTree)
        };
      case "ListAccess":
        return {
          type: "ListAccess",
          list: childNodeToTree(node.args[0]),
          index: childNodeToTree(node.args[1])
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
          property: prop
        };
      }
      case "NamedCoordinateAccess": {
        return {
          type: "OrderedPairAccess",
          point: childNodeToTree(node.args[0]),
          index: node.symbol
        };
      }
      case "BareSeq":
      case "ParenSeq":
        return {
          type: "Seq",
          parenWrapped: node.type === "ParenSeq",
          args: node.args.map(childNodeToTree)
        };
      case "Paren":
        return childNodeToTree(node.args[0]);
      case "UpdateRule":
        return {
          type: "UpdateRule",
          variable: parseIdentifier(node._symbol),
          expression: childNodeToTree(node._expression)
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
              bounds: [childNodeToTree(min2), childNodeToTree(max2)]
            })
          ),
          bracketWrapped: node.shouldCoerceToList
        };
      case "Substitution":
        return {
          type: "Substitution",
          body: childNodeToTree(node.args[0]),
          assignments: node.args.slice(1).map(assignmentExprToTree)
        };
      case "Piecewise": {
        const [conditionNode] = node.args;
        const condition = conditionNode.type === "Constant" && conditionNode._constantValue === true ? true : childNodeToTree(conditionNode);
        if (condition !== true && !isPiecewiseBoolean(condition)) {
          throw Error(
            "Expected condition of Piecewise to be a Comparator, DoubleInequality, or true"
          );
        }
        return {
          type: "Piecewise",
          condition,
          consequent: childNodeToTree(node.args[1]),
          alternate: childNodeToTree(node.args[2])
        };
      }
      case "Restriction": {
        const [conditionNode] = node.args;
        const condition = conditionNode.type === "Constant" && conditionNode._constantValue === true ? true : childNodeToTree(conditionNode);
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
          expression: childNodeToTree(node.args[3])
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
          left: node.type === "Exponent" ? postfixBaseToTree(node.args[0]) : childNodeToTree(node.args[0]),
          right: childNodeToTree(node.args[1])
        };
      case "Positive":
        return {
          type: "Positive",
          arg: childNodeToTree(node.args[0])
        };
      case "Negative":
        return {
          type: "Negative",
          arg: childNodeToTree(node.args[0])
        };
      case "ComparatorChain":
        return {
          type: "ComparatorChain",
          args: node.args.map(childNodeToTree),
          symbols: node.symbols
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
          right: childNodeToTree(node.args[1])
        };
      case "CallAssignment":
        return {
          type: "Comparator",
          operator: "=",
          left: childNodeToTree(node._lhs),
          right: childNodeToTree(node._rhs)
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
        throw new Error(
          `Programming Error: Unexpected raw node ${node.type}`
        );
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
      expression: childNodeToTree(node.args[1])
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
      symbol: str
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
    trim: () => trim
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
      expandedStates: opts.expandedStates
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
      groupId: opts.groupId
    };
  }
  function indentIfBreak(contents, opts) {
    return {
      type: "indent-if-break" /* IndentIfBreak */,
      contents,
      groupId: opts.groupId,
      negate: opts.negate
    };
  }
  function lineSuffix(contents) {
    return { type: "line-suffix" /* LineSuffix */, contents };
  }
  var lineSuffixBoundary = { type: "line-suffix-boundary" /* LineSuffixBoundary */ };
  var breakParent = { type: "break-parent" /* BreakParent */ };
  var trim = { type: "trim" /* Trim */ };
  var hardlineWithoutBreakParent = { type: "line" /* Line */, hard: true };
  var literallineWithoutBreakParent = {
    type: "line" /* Line */,
    hard: true,
    literal: true
  };
  var line = { type: "line" /* Line */ };
  var softline = { type: "line" /* Line */, soft: true };
  var hardline = [hardlineWithoutBreakParent, breakParent];
  var literalline = [literallineWithoutBreakParent, breakParent];
  var cursor = {
    type: "cursor" /* Cursor */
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
    return label2 ? { type: "label" /* Label */, label: label2, contents } : contents;
  }

  // node_modules/string-width/node_modules/ansi-regex/index.js
  function ansiRegex({ onlyFirst = false } = {}) {
    const ST = "(?:\\u0007|\\u001B\\u005C|\\u009C)";
    const pattern = [
      `[\\u001B\\u009B][[\\]()#;?]*(?:(?:(?:(?:;[-a-zA-Z\\d\\/#&.:=?%@~_]+)*|[a-zA-Z\\d]+(?:;[-a-zA-Z\\d\\/#&.:=?%@~_]*)*)?${ST})`,
      "(?:(?:\\d{1,4}(?:;\\d{0,4})*)?[\\dA-PR-TZcf-nq-uy=><~]))"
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
      ["^"]
    ].flatMap((operators, index) => operators.map((op) => [op, index]))
  );

  // text-mode-core/up/astToText.ts
  var { group: group2, indent: indent2, join: join2, ifBreak: ifBreak2 } = builders_exports;
  function startsOrEndsWithWord(dir) {
    function fn(doc) {
      if (!doc)
        return false;
      if (typeof doc === "string")
        return /[a-zA-Z0-9_]/.test(dir === 0 ? doc[0] : doc[doc.length - 1]);
      if (Array.isArray(doc))
        return fn(doc.at(dir));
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
    bareSeq: () => bareSeq2,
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
    wrappedSeqOf: () => wrappedSeqOf
  });
  function number(x) {
    return {
      type: "Constant",
      value: x
    };
  }
  function id2(name) {
    return {
      type: "Identifier",
      symbol: name
    };
  }
  function binop(op, left, right) {
    return {
      type: "BinaryOperator",
      name: op,
      left,
      right
    };
  }
  function comparator(op, left, right) {
    return {
      type: "Comparator",
      operator: op,
      left,
      right
    };
  }
  function list(...children) {
    return {
      type: "List",
      args: children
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
      expression: expression3
    };
  }
  function substitution(body, ...assignments) {
    return { type: "Substitution", body, assignments };
  }
  function updateRule(variable, expression3) {
    return {
      type: "UpdateRule",
      variable,
      expression: expression3
    };
  }
  function functionCall(callee, ...args) {
    return {
      type: "FunctionCall",
      callee: typeof callee === "string" ? id2(callee) : callee,
      args
    };
  }
  function negative(arg) {
    return {
      type: "Negative",
      arg
    };
  }
  function positive(arg) {
    return {
      type: "Positive",
      arg
    };
  }
  function factorial(arg) {
    return {
      type: "Factorial",
      arg
    };
  }
  function listAccess(list2, index) {
    return {
      type: "ListAccess",
      list: list2,
      index
    };
  }
  function range(start, end) {
    return {
      type: "Range",
      start,
      end
    };
  }
  function rangeOf(start, end) {
    return range(start.map(number), end.map(number));
  }
  function bareSeq2(...args) {
    return {
      type: "Seq",
      parenWrapped: false,
      args
    };
  }
  function bareSeqOf(mapper, ...args) {
    return bareSeq2(...args.map(mapper));
  }
  function wrappedSeq(...args) {
    return {
      type: "Seq",
      parenWrapped: true,
      args
    };
  }
  function wrappedSeqOf(mapper, ...args) {
    return wrappedSeq(...args.map(mapper));
  }

  // text-mode-core/TextModeConfig.ts
  function buildConfigFromGlobals(Desmos, calc) {
    const config2 = calc.controller.getMathquillConfig({});
    return buildConfig({
      operatorNames: config2.autoOperatorNames,
      commandNames: config2.autoCommands,
      colors: calc?.colors,
      parseDesmosLatex: Desmos.Private.Parser.parse
    });
  }
  function buildConfig(config2) {
    const operatorNames = split(config2.operatorNames ?? defaultOperatorNames);
    for (const extra of extraOperatorNames)
      operatorNames.add(extra);
    return {
      operatorNames,
      commandNames: split(config2.commandNames ?? defaultCommandNames),
      colors: config2.colors ?? defaultColors,
      parseDesmosLatex: function(s) {
        if (!config2.parseDesmosLatex)
          throw new Error(
            "Test Error: trying to parse LaTeX from Desmos, but the config does not define `parseDesmosLatex`."
          );
        return config2.parseDesmosLatex(s, {
          allowDt: true,
          allowIndex: true,
          allowIntervalComprehensions: true
        });
      }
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
    "dt"
  ];
  function split(s) {
    return new Set(s.split(" ").map((e) => e.split("|")[0]));
  }
  var defaultOperatorNames = "exp ln log total length mean median quantile quartile nCr nPr stats stdev stddev stdDev stdevp stddevp stdDevP mad var varp variance cov covp corr spearman lcm mcm gcd mcd gcf mod ceil floor round abs min max sign signum sgn sin cos tan csc sec cot sinh cosh tanh csch sech coth arcsin arccos arctan arccsc arcsec arccot arcsinh arccosh arctanh arccsch arcsech arccoth arsinh arcosh artanh arcsch arsech arcoth polygon distance midpoint sort shuffle join unique erf TTest ttest TScore tscore iTTest ittest IndependentTTest TScore Tscore tscore normaldist tdist poissondist binomialdist uniformdist pdf cdf random inverseCdf inversecdf histogram dotplot boxplot pdf cdf rgb hsv for width height with det inv transpose rref trace";
  var defaultCommandNames = "alpha beta sqrt theta phi pi tau nthroot cbrt sum prod integral percent infinity infty cross ans frac";
  var defaultColors = {
    RED: "#c74440",
    BLUE: "#2d70b3",
    GREEN: "#348543",
    ORANGE: "#fa7e19",
    PURPLE: "#6042a6",
    BLACK: "#000000"
  };

  // src/symbolic/tree.ts
  var { number: number2, binop: binop2, functionCall: functionCall2, id: id3, negative: negative2 } = augBuilders_exports;
  var add = (a, b) => binop2("Add", a, b);
  var subtract = (a, b) => binop2("Subtract", a, b);
  var multiply = (a, b) => binop2("Multiply", a, b);
  var divide = (a, b) => binop2("Divide", a, b);
  var power2 = (a, b) => binop2("Exponent", a, b);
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
      if (typeof value !== "object" || value === null)
        continue;
      if (Array.isArray(value)) {
        for (const child of value)
          if (isNode(child))
            on(child);
      } else if (isNode(value)) {
        on(value);
      }
    }
  }
  function isNode(value) {
    return typeof value === "object" && value !== null && typeof value.type === "string";
  }
  function dependsOn(node, variable) {
    if (node.type === "Identifier")
      return node.symbol === variable;
    let found = false;
    forEachChild(node, (child) => {
      if (!found && dependsOn(child, variable))
        found = true;
    });
    return found;
  }
  function identifiersIn(node) {
    const names = [];
    visit(node, (child) => {
      if (child.type === "Identifier" && !names.includes(child.symbol))
        names.push(child.symbol);
    });
    return names;
  }
  function sameTree(a, b) {
    return deepEqual(a, b);
  }
  function isBracketMark(node, key) {
    return key === "parenWrapped" && node.type === "FunctionCall";
  }
  function deepEqual(a, b) {
    if (a === b)
      return true;
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
      return false;
    }
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
        return false;
      for (let i = 0; i < a.length; i += 1) {
        if (!deepEqual(a[i], b[i]))
          return false;
      }
      return true;
    }
    const left = a;
    const right = b;
    let keys = 0;
    for (const key in left) {
      if (isBracketMark(left, key))
        continue;
      keys += 1;
      if (!deepEqual(left[key], right[key]))
        return false;
    }
    let otherKeys = 0;
    for (const key in right) {
      if (isBracketMark(right, key))
        continue;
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
    if (node.type === "Constant")
      return node.value;
    if (node.type === "Negative") {
      const inner = constantValue(node.arg);
      return inner === void 0 ? void 0 : -inner;
    }
    return void 0;
  }
  function splitCoefficient(node) {
    if (node.type === "Constant")
      return [node.value, number2(1)];
    if (node.type === "Negative") {
      const [factor, rest] = splitCoefficient(node.arg);
      return [-factor, rest];
    }
    if (node.type === "BinaryOperator" && (node.name === "Multiply" || node.name === "CrossMultiply")) {
      const factor = constantValue(node.left);
      if (factor !== void 0)
        return [factor, node.right];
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
      if (top === void 0 || bottom === void 0 || bottom.n === 0)
        return void 0;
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
    if (d === 1)
      return number2(n);
    return n < 0 ? negative2(divide(number2(-n), number2(d))) : divide(number2(n), number2(d));
  }
  function greatestCommonDivisor(a, b) {
    while (b !== 0)
      [a, b] = [b, a % b];
    return a;
  }
  function replaceIdentifier(node, name, value) {
    if (node.type === "Identifier" && node.symbol === name)
      return value;
    return mapChildNodes(node, (child) => replaceIdentifier(child, name, value));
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
        return node.name === "CrossMultiply" ? { ...node, left: on(node.left), right: on(node.right) } : binop2(node.name, on(node.left), on(node.right));
      case "Seq":
        return { ...node, args: node.args.map(on) };
      case "RepeatedOperator":
        return { ...node, expression: on(node.expression) };
      default:
        return node;
    }
  }
  function normsToAbs(node) {
    if (node.type === "Norm")
      return call("abs", normsToAbs(node.arg));
    if (CONDITIONAL.has(node.type)) {
      const out = {};
      for (const [key, value] of Object.entries(node))
        out[key] = Array.isArray(value) ? value.map((v) => isChild(v) ? normsToAbs(v) : v) : isChild(value) ? normsToAbs(value) : value;
      return out;
    }
    return mapChildNodes(node, normsToAbs);
  }
  var CONDITIONAL = /* @__PURE__ */ new Set([
    "Piecewise",
    "Restriction",
    "Comparator",
    "ComparatorChain",
    "Or"
  ]);
  var isChild = (value) => value !== null && typeof value === "object" && typeof value.type === "string";

  // src/symbolic/fold.ts
  function fold(node) {
    switch (node.type) {
      case "Negative": {
        const arg = fold(node.arg);
        if (arg.type === "Constant")
          return number2(-arg.value);
        if (arg.type === "Negative")
          return arg.arg;
        if (arg.type === "BinaryOperator" && (arg.name === "Multiply" || arg.name === "CrossMultiply")) {
          const coefficient = constantValue(arg.left);
          if (coefficient !== void 0)
            return fold(binop2("Multiply", number2(-coefficient), arg.right));
        }
        return negative2(arg);
      }
      case "Factorial": {
        const arg = fold(node.arg);
        const value = constantValue(arg);
        if (value !== void 0 && Number.isInteger(value) && value >= 0 && value <= 18) {
          let total = 1;
          for (let i = 2; i <= value; i += 1)
            total *= i;
          return number2(total);
        }
        return { ...node, arg };
      }
      case "FunctionCall": {
        const args = node.args.map(fold);
        if (node.callee.symbol === "sqrt" && args.length === 1 && args[0].type === "BinaryOperator" && args[0].name === "Exponent" && constantValue(args[0].right) === 2)
          return {
            type: "FunctionCall",
            callee: id3("abs"),
            args: [args[0].left]
          };
        const folded = foldKnownValue(node.callee.symbol, args) ?? foldInverse(node.callee.symbol, args) ?? foldParity(node.callee.symbol, args);
        return folded ?? { ...node, args };
      }
      case "BinaryOperator": {
        if (node.name === "Exponent") {
          const base2 = fold(node.left);
          const n = constantValue(fold(node.right));
          if (base2.type === "BinaryOperator" && base2.name === "Exponent" && n !== void 0 && Number.isInteger(n)) {
            const a = constantValue(base2.right);
            if (a !== void 0)
              return fold(binop2("Exponent", base2.left, number2(a * n)));
          }
          if (base2.type === "Negative" && n !== void 0 && Number.isInteger(n)) {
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
    arctan: "odd"
  };
  function foldParity(name, args) {
    const parity = PARITY[name];
    if (parity === void 0 || args.length !== 1)
      return void 0;
    const [arg] = args;
    let positive2;
    if (arg.type === "Negative")
      positive2 = arg.arg;
    else if (arg.type === "Constant" && arg.value < 0)
      positive2 = number2(-arg.value);
    else if (arg.type === "BinaryOperator" && (arg.name === "Multiply" || arg.name === "Divide")) {
      const coefficient = constantValue(arg.left);
      if (coefficient !== void 0 && coefficient < 0)
        positive2 = fold(binop2(arg.name, number2(-coefficient), arg.right));
    }
    if (positive2 === void 0)
      return void 0;
    const mirrored = {
      type: "FunctionCall",
      callee: id3(name),
      args: [positive2]
    };
    return parity === "even" ? mirrored : negative2(mirrored);
  }
  function isFractionLike(node) {
    if (node.type === "Negative")
      return isFractionLike(node.arg);
    if (node.type !== "BinaryOperator")
      return false;
    if (node.name === "Divide")
      return true;
    return node.name === "Multiply" || node.name === "CrossMultiply" ? isFractionLike(node.left) || isFractionLike(node.right) : false;
  }
  function foldBinary(node) {
    const left = fold(node.left);
    const right = fold(node.right);
    const lc = constantValue(left);
    const rc = constantValue(right);
    if ((node.name === "Multiply" || node.name === "CrossMultiply") && (left.type === "Negative" || right.type === "Negative")) {
      const bareLeft = left.type === "Negative" ? left.arg : left;
      const bareRight = right.type === "Negative" ? right.arg : right;
      const product2 = fold(binop2("Multiply", bareLeft, bareRight));
      return left.type === "Negative" && right.type === "Negative" ? product2 : fold(negative2(product2));
    }
    if (node.name === "Add" && right.type === "Negative")
      return fold(binop2("Subtract", left, right.arg));
    if (node.name === "Add" && left.type === "Negative")
      return fold(binop2("Subtract", right, left.arg));
    if (node.name === "Subtract" && right.type === "Negative")
      return fold(binop2("Add", left, right.arg));
    if (node.name === "Multiply" || node.name === "CrossMultiply") {
      const shared = foldSharedBases(binop2("Multiply", left, right));
      if (shared !== void 0)
        return fold(shared);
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
      if (cancelled !== void 0)
        return fold(cancelled);
      const shared = foldSharedBases(binop2("Divide", left, right));
      if (shared !== void 0)
        return fold(shared);
    }
    switch (node.name) {
      case "Add":
        if (lc === 0)
          return right;
        if (rc === 0)
          return left;
        if (lc !== void 0 && rc !== void 0)
          return number2(lc + rc);
        break;
      case "Subtract":
        if (rc === 0)
          return left;
        if (lc === 0)
          return fold(negative2(right));
        if (lc !== void 0 && rc !== void 0)
          return number2(lc - rc);
        if (sameTree(left, right))
          return number2(0);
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
    if (node.name === "Add" || node.name === "Subtract" || node.name === "Multiply") {
      const a = rationalOf(left);
      const b = rationalOf(right);
      if (a !== void 0 && b !== void 0) {
        if (node.name === "Multiply")
          return rationalNode({ n: a.n * b.n, d: a.d * b.d });
        const sign2 = node.name === "Add" ? 1 : -1;
        return rationalNode({
          n: a.n * b.d + sign2 * b.n * a.d,
          d: a.d * b.d
        });
      }
    }
    if ((node.name === "Add" || node.name === "Subtract") && left.type === "BinaryOperator" && (left.name === "Add" || left.name === "Subtract")) {
      const outer = rationalOf(right);
      const trailing = rationalOf(left.right);
      if (outer !== void 0 && trailing !== void 0) {
        const innerSign = left.name === "Add" ? 1 : -1;
        const outerSign = node.name === "Add" ? 1 : -1;
        const total = {
          n: innerSign * trailing.n * outer.d + outerSign * outer.n * trailing.d,
          d: trailing.d * outer.d
        };
        return fold(binop2("Add", left.left, rationalNode(total)));
      }
    }
    if (rc !== void 0 && rc < 0 && (node.name === "Add" || node.name === "Subtract"))
      return fold(
        binop2(node.name === "Add" ? "Subtract" : "Add", left, number2(-rc))
      );
    if (node.name === "Add" && right.type === "BinaryOperator" && (right.name === "Add" || right.name === "Subtract")) {
      const head = fold(binop2("Add", left, right.left));
      return fold(binop2(right.name, head, right.right));
    }
    if ((node.name === "Multiply" || node.name === "CrossMultiply") && lc !== void 0 && right.type === "BinaryOperator" && (right.name === "Add" || right.name === "Subtract") && (isFractionLike(right.left) || isFractionLike(right.right))) {
      return fold(
        binop2(
          right.name,
          binop2("Multiply", left, right.left),
          binop2("Multiply", left, right.right)
        )
      );
    }
    if (node.name === "Subtract" && right.type === "BinaryOperator" && (right.name === "Add" || right.name === "Subtract")) {
      const head = fold(binop2("Subtract", left, right.left));
      return fold(
        binop2(right.name === "Add" ? "Subtract" : "Add", head, right.right)
      );
    }
    if (node.name === "Add" || node.name === "Subtract") {
      const [leftFactor, leftRest] = splitCoefficient(left);
      const [rightFactor, rightRest] = splitCoefficient(right);
      if (sameTree(leftRest, rightRest)) {
        const combined = node.name === "Add" ? leftFactor + rightFactor : leftFactor - rightFactor;
        return fold(binop2("Multiply", number2(combined), leftRest));
      }
    }
    switch (node.name) {
      case "Multiply":
      case "CrossMultiply": {
        if (lc === 0 || rc === 0)
          return number2(0);
        if (lc === 1)
          return right;
        if (rc === 1)
          return left;
        if (lc === -1)
          return fold(negative2(right));
        if (rc === -1)
          return fold(negative2(left));
        if (lc !== void 0 && rc !== void 0)
          return number2(lc * rc);
        if (lc === void 0 && right.type === "BinaryOperator" && (right.name === "Multiply" || right.name === "CrossMultiply") && constantValue(right.left) !== void 0) {
          return fold(
            binop2("Multiply", binop2("Multiply", right.left, left), right.right)
          );
        }
        if (lc !== void 0 && right.type === "BinaryOperator" && (right.name === "Multiply" || right.name === "CrossMultiply")) {
          const inner = constantValue(right.left);
          if (inner !== void 0)
            return fold(binop2("Multiply", number2(lc * inner), right.right));
        }
        if (lc !== void 0 && right.type === "BinaryOperator" && right.name === "Divide") {
          return fold(
            binop2("Divide", binop2("Multiply", left, right.left), right.right)
          );
        }
        if (rc !== void 0 && lc === void 0)
          return fold(binop2("Multiply", right, left));
        break;
      }
      case "Divide": {
        if (lc === 0)
          return number2(0);
        if (rc === 1)
          return left;
        if (rc === -1)
          return fold(negative2(left));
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
        if (lc !== void 0 && rc !== void 0 && rc !== 0 && Number.isInteger(lc / rc))
          return number2(lc / rc);
        if (rc !== void 0 && rc !== 0 && left.type === "BinaryOperator" && (left.name === "Multiply" || left.name === "CrossMultiply")) {
          const factor = constantValue(left.left);
          if (factor !== void 0 && Number.isInteger(factor / rc))
            return fold(binop2("Multiply", number2(factor / rc), left.right));
          if (factor !== void 0 && Number.isInteger(factor)) {
            const common = greatestCommonDivisor(Math.abs(factor), Math.abs(rc));
            if (common > 1) {
              const reduced = factor / common;
              const under = rc / common;
              const top = reduced === 1 ? left.right : binop2("Multiply", number2(reduced), left.right);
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
        if (rc !== void 0 && rc !== 0 && left.type === "BinaryOperator" && (left.name === "Add" || left.name === "Subtract") && (isFractionLike(left.left) || isFractionLike(left.right))) {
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
        if (rc === 1)
          return left;
        if (rc === 0)
          return number2(1);
        if (rc !== void 0 && Number.isInteger(rc) && left.type === "FunctionCall" && left.callee.symbol === "sqrt" && left.args.length === 1) {
          return fold(
            binop2("Exponent", left.args[0], rationalNode({ n: rc, d: 2 }))
          );
        }
        if (left.type === "Identifier" && left.symbol === "e" && right.type === "FunctionCall" && right.callee.symbol === "ln" && right.args.length === 1) {
          return right.args[0];
        }
        if (left.type === "Identifier" && left.symbol === "e") {
          const scaled = right.type === "Negative" ? { k: -1, inner: right.arg } : right.type === "BinaryOperator" && right.name === "Multiply" && rationalOf(right.left) !== void 0 ? { k: rationalOf(right.left), inner: right.right } : void 0;
          const k = scaled === void 0 ? void 0 : typeof scaled.k === "number" ? { n: scaled.k, d: 1 } : scaled.k;
          if (scaled !== void 0 && k !== void 0 && scaled.inner.type === "FunctionCall" && scaled.inner.callee.symbol === "ln" && scaled.inner.args.length === 1)
            return fold(binop2("Exponent", scaled.inner.args[0], rationalNode(k)));
        }
        if (rc !== void 0 && left.type === "BinaryOperator" && left.name === "Exponent" && (left.left.type === "Identifier" && left.left.symbol === "e" || (constantValue(left.left) ?? 0) > 0)) {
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
        if (lc === 1)
          return number2(1);
        if (rc !== void 0 && Number.isInteger(rc) && rc < 0)
          return fold(
            binop2("Divide", number2(1), binop2("Exponent", left, number2(-rc)))
          );
        if (lc !== void 0 && rc !== void 0 && Number.isInteger(lc ** rc))
          return number2(lc ** rc);
        {
          const base2 = rationalOf(left);
          if (base2 !== void 0 && base2.d !== 1 && rc !== void 0 && Number.isInteger(rc) && rc > 0 && rc <= 12)
            return rationalNode({ n: base2.n ** rc, d: base2.d ** rc });
        }
        break;
    }
    return node.name === "CrossMultiply" ? { ...node, left, right } : binop2(node.name, left, right);
  }
  function foldSharedBases(node) {
    const entries = [];
    quotientFactors(node, true, entries);
    if (entries.length < 2)
      return void 0;
    const powers = [];
    const others = [];
    let folded = false;
    for (const entry of entries) {
      const { node: factor, inNumerator } = entry;
      const isPower = factor.type === "BinaryOperator" && factor.name === "Exponent";
      const base2 = isPower ? factor.left : factor;
      const exponent = isPower ? factor.right : number2(1);
      if (base2.type === "Constant") {
        others.push(entry);
        continue;
      }
      const contribution = inNumerator ? exponent : negative2(exponent);
      const match = powers.findIndex((existing) => sameTree(existing.base, base2));
      if (match >= 0) {
        powers[match] = {
          base: powers[match].base,
          exponent: binop2("Add", powers[match].exponent, contribution)
        };
        folded = true;
      } else {
        powers.push({ base: base2, exponent: contribution });
      }
    }
    if (!folded)
      return void 0;
    let numerator = number2(1);
    let denominator = number2(1);
    for (const { base: base2, exponent } of powers)
      numerator = binop2("Multiply", numerator, binop2("Exponent", base2, exponent));
    for (const { node: factor, inNumerator } of others) {
      if (inNumerator)
        numerator = binop2("Multiply", numerator, factor);
      else
        denominator = binop2("Multiply", denominator, factor);
    }
    return binop2("Divide", numerator, denominator);
  }
  function cancelCommonFactors(node) {
    const entries = [];
    quotientFactors(node, true, entries);
    const numerator = entries.filter((e) => e.inNumerator).map((e) => e.node);
    const denominator = entries.filter((e) => !e.inNumerator).map((e) => e.node);
    if (numerator.length === 0 || denominator.length === 0)
      return void 0;
    let cancelled = false;
    for (let i = numerator.length - 1; i >= 0; i--) {
      const match = denominator.findIndex((d) => sameTree(d, numerator[i]));
      if (match < 0)
        continue;
      numerator.splice(i, 1);
      denominator.splice(match, 1);
      cancelled = true;
    }
    if (!cancelled)
      return void 0;
    const product2 = (factors) => factors.length === 0 ? number2(1) : factors.reduce((a, b) => binop2("Multiply", a, b));
    return denominator.length === 0 ? product2(numerator) : binop2("Divide", product2(numerator), product2(denominator));
  }
  function foldInverse(name, args) {
    if (args.length !== 1)
      return void 0;
    const [inner] = args;
    if (name === "abs" && inner.type === "BinaryOperator" && inner.name === "Exponent" && (inner.left.type === "Identifier" && inner.left.symbol === "e" || (constantValue(inner.left) ?? 0) > 0))
      return inner;
    if (name === "ln" && inner.type === "BinaryOperator") {
      if (inner.name === "Exponent" && inner.left.type === "Identifier" && inner.left.symbol === "e")
        return inner.right;
      if (inner.name === "Exponent" && (constantValue(inner.left) ?? 0) > 0 && constantValue(inner.right) === void 0)
        return fold(
          binop2("Multiply", inner.right, {
            type: "FunctionCall",
            callee: id3("ln"),
            args: [inner.left]
          })
        );
      return void 0;
    }
    if (inner.type !== "FunctionCall" || inner.args.length !== 1)
      return void 0;
    const [u] = inner.args;
    const square2 = () => binop2("Exponent", u, number2(2));
    const root = (radicand) => fold({ type: "FunctionCall", callee: id3("sqrt"), args: [radicand] });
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
    if (args.length !== 1)
      return void 0;
    const symbol = args[0].type === "Identifier" ? args[0].symbol : void 0;
    if (name === "ln" && symbol === "e")
      return number2(1);
    const whole = name === "floor" || name === "ceil" ? rationalOf(args[0]) : void 0;
    if (whole !== void 0 && whole.d > 0)
      return number2(
        name === "floor" ? Math.floor(whole.n / whole.d) : Math.ceil(whole.n / whole.d)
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
              args: [number2(ratio.n)]
            },
            bottom
          )
        );
    }
    const argument = constantValue(args[0]);
    if (name === "log" && argument === 10)
      return number2(1);
    if (argument === void 0)
      return void 0;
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
        if (!Number.isInteger(argument) || argument < 0)
          return void 0;
        const root = Math.sqrt(argument);
        if (Number.isInteger(root))
          return number2(root);
        for (let factor = Math.floor(root); factor >= 2; factor -= 1) {
          const square2 = factor * factor;
          if (argument % square2 !== 0)
            continue;
          return binop2("Multiply", number2(factor), {
            type: "FunctionCall",
            callee: id3("sqrt"),
            args: [number2(argument / square2)]
          });
        }
        return void 0;
      }
      default:
        return void 0;
    }
  }

  // src/symbolic/differentiate.ts
  var SymbolicError = class extends Error {
  };
  var FUNCTION_DERIVATIVES = {
    sin: (u) => call("cos", u),
    cos: (u) => negative2(call("sin", u)),
    // `sec^2` rather than `1/cos^2`, which is the same function and is what
    // every table prints. It also matters mechanically: the integrator finds a
    // substitution by dividing the integrand by `du`, and `tan^2 sec^2` divided
    // by `sec^2` cancels while the same thing divided by `1/cos^2` does not --
    // nothing here knows that `sec` and `cos` are reciprocals.
    tan: (u) => power2(call("sec", u), number2(2)),
    cot: (u) => negative2(power2(call("csc", u), number2(2))),
    sec: (u) => multiply(call("sec", u), call("tan", u)),
    csc: (u) => negative2(multiply(call("csc", u), call("cot", u))),
    exp: (u) => call("exp", u),
    ln: (u) => divide(number2(1), u),
    log: (u) => divide(number2(1), multiply(u, call("ln", number2(10)))),
    sqrt: (u) => divide(number2(1), multiply(number2(2), call("sqrt", u))),
    arcsin: (u) => divide(number2(1), call("sqrt", subtract(number2(1), square(u)))),
    arccos: (u) => negative2(divide(number2(1), call("sqrt", subtract(number2(1), square(u))))),
    arctan: (u) => divide(number2(1), add(number2(1), square(u))),
    sinh: (u) => call("cosh", u),
    cosh: (u) => call("sinh", u),
    tanh: (u) => divide(number2(1), power2(call("cosh", u), number2(2))),
    abs: (u) => call("sign", u)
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
        if (node.callee.symbol !== variable && !node.args.some((arg) => dependsOn(arg, variable)))
          return number2(0);
        return functionCallDerivative(node, variable);
      case "Factorial":
        if (!dependsOn(node.arg, variable))
          return number2(0);
        throw new SymbolicError(
          "The derivative of a factorial of the variable needs the digamma function, which Desmos does not have."
        );
      case "RepeatedOperator":
        if (dependsOn(node.start, variable) || dependsOn(node.end, variable))
          throw new SymbolicError(
            "A sum or product whose bounds depend on the variable cannot be differentiated symbolically."
          );
        if (node.index.symbol === variable)
          return number2(0);
        if (node.name === "Sum")
          return {
            ...node,
            expression: fold(derivative(node.expression, variable))
          };
        if (!dependsOn(node.expression, variable))
          return number2(0);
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
        multiply(exponent, power2(base2, subtract(exponent, number2(1)))),
        dBase
      );
    }
    if (!dependsOn(base2, variable)) {
      return multiply(
        multiply(power2(base2, exponent), call("ln", base2)),
        dExponent
      );
    }
    return multiply(
      power2(base2, exponent),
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
    return power2(node, number2(2));
  }

  // src/symbolic/latex.ts
  var LEFT = "\\left";
  var RIGHT = "\\right";
  function matchingRight(latex, from) {
    let depth = 1;
    let cursor2 = from;
    while (cursor2 < latex.length) {
      if (latex.startsWith(LEFT, cursor2)) {
        depth += 1;
        cursor2 += LEFT.length;
      } else if (latex.startsWith(RIGHT, cursor2)) {
        depth -= 1;
        if (depth === 0)
          return cursor2;
        cursor2 += RIGHT.length;
      } else {
        cursor2 += 1;
      }
    }
    return -1;
  }
  var ABS_OPEN = `\\operatorname{abs}${LEFT}(`;
  function absToBars(latex) {
    let result = latex;
    let index = result.indexOf(ABS_OPEN);
    while (index >= 0) {
      const start = index + ABS_OPEN.length;
      const close = matchingRight(result, start);
      if (close < 0)
        return result;
      const inner = result.slice(start, close);
      result = result.slice(0, index) + `${LEFT}|${inner}${RIGHT}|` + result.slice(close + RIGHT.length + 1);
      index = result.indexOf(ABS_OPEN, index);
    }
    return result;
  }
  function dropRedundantParens(latex) {
    let result = latex;
    let index = result.indexOf(`${LEFT}(${LEFT}|`);
    while (index >= 0) {
      const innerStart = index + LEFT.length + 1;
      const outerClose = matchingRight(result, innerStart);
      const innerClose = matchingRight(result, innerStart + LEFT.length + 1);
      if (outerClose < 0 || innerClose < 0 || innerClose + RIGHT.length + 1 !== outerClose) {
        index = result.indexOf(`${LEFT}(${LEFT}|`, index + 1);
        continue;
      }
      result = result.slice(0, index) + result.slice(innerStart, outerClose) + result.slice(outerClose + RIGHT.length + 1);
      index = result.indexOf(`${LEFT}(${LEFT}|`);
    }
    return result;
  }
  function toLatex(cfg2, node) {
    return dropRedundantParens(
      absToBars(
        latexTreeToString(cfg2, bracketFractionPowers(node)).replace(/(\\[A-Za-z]+)\\cdot (?=[A-Za-z])/g, "$1 ").replace(/\\cdot (?=[A-Za-z\\])/g, "")
      )
    );
  }
  function bracketFractionPowers(node) {
    switch (node.type) {
      case "BinaryOperator": {
        const left = bracketFractionPowers(node.left);
        const right = bracketFractionPowers(node.right);
        const calledPower = left.type === "FunctionCall" && left.callee.symbol !== "sqrt" && left.callee.symbol !== "abs";
        if (node.name === "Exponent" && (left.type === "BinaryOperator" && left.name === "Divide" || calledPower))
          return {
            ...node,
            left: { type: "Seq", parenWrapped: true, args: [left] },
            right
          };
        return { ...node, left, right };
      }
      case "Negative":
        return { ...node, arg: bracketFractionPowers(node.arg) };
      case "FunctionCall":
        return { ...node, args: node.args.map(bracketFractionPowers) };
      default:
        return node;
    }
  }

  // src/symbolic/products.ts
  function implicitProducts(node, values) {
    const rewrite2 = (child) => implicitProducts(child, values);
    const isProduct = (child) => child.type === "FunctionCall" && child.args.length === 1 && values.has(child.callee.symbol);
    if (node.type === "BinaryOperator" && node.name === "Exponent" && isProduct(node.left) && node.left.parenWrapped !== true)
      return multiply(
        node.left.callee,
        power2(rewrite2(node.left.args[0]), rewrite2(node.right))
      );
    if (node.type === "Factorial" && isProduct(node.arg) && node.arg.parenWrapped !== true)
      return multiply(node.arg.callee, {
        ...node,
        arg: rewrite2(node.arg.args[0])
      });
    const mapped = mapChildNodes(node, rewrite2);
    if (isProduct(mapped))
      return multiply(mapped.callee, mapped.args[0]);
    return mapped;
  }

  // src/symbolic/special.ts
  var EULER = 0.5772156649015329;
  var GL_X = [
    0.1488743389816312,
    0.4333953941292472,
    0.6794095682990244,
    0.8650633666889845,
    0.9739065285171717
  ];
  var GL_W = [
    0.2955242247147529,
    0.2692667193099963,
    0.219086362515982,
    0.1494513491505806,
    0.0666713443086881
  ];
  function integrate(g, a, b, width = 0.5) {
    if (a === b)
      return 0;
    const panels = Math.max(1, Math.ceil(Math.abs(b - a) / width));
    const h = (b - a) / panels;
    let total = 0;
    for (let p = 0; p < panels; p += 1) {
      const mid = a + (p + 0.5) * h;
      for (let i = 0; i < 5; i += 1) {
        const dx = h / 2 * GL_X[i];
        total += GL_W[i] * (g(mid - dx) + g(mid + dx));
      }
    }
    return total * h / 2;
  }
  var removable = (f, at0) => (t) => t === 0 ? at0 : (f(t) - f(0)) / t;
  function reciprocalGamma(z) {
    if (Number.isInteger(z) && z <= 0)
      return 0;
    return 1 / gamma(z);
  }
  function digamma(x) {
    if (Number.isInteger(x) && x <= 0)
      return NaN;
    if (x < 0.5)
      return digamma(1 - x) - Math.PI / Math.tan(Math.PI * x);
    let shift = 0;
    while (x < 16) {
      shift -= 1 / x;
      x += 1;
    }
    const inv = 1 / (x * x);
    return shift + Math.log(x) - 0.5 / x - inv * (1 / 12 - inv * (1 / 120 - inv * (1 / 252 - inv / 240)));
  }
  var beta = (a, b) => gamma(a) * gamma(b) / gamma(a + b);
  function zeta(s) {
    if (s === 1)
      return NaN;
    if (s < 0.5) {
      if (s < 0 && Number.isInteger(s) && s % 2 === 0)
        return 0;
      if (s === 0)
        return -0.5;
      return 2 ** s * Math.PI ** (s - 1) * Math.sin(Math.PI * s / 2) * gamma(1 - s) * zeta(1 - s);
    }
    const N = 10;
    let total = 0;
    for (let n = 1; n < N; n += 1)
      total += n ** -s;
    total += N ** (1 - s) / (s - 1) + N ** -s / 2;
    const B = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600];
    let rising = s;
    for (let j = 0; j < B.length; j += 1) {
      total += B[j] * rising * N ** (-s - 2 * j - 1);
      rising *= (s + 2 * j + 1) * (s + 2 * j + 2);
    }
    return total;
  }
  function erf(x) {
    if (Math.abs(x) > 6)
      return Math.sign(x);
    return 2 / Math.sqrt(Math.PI) * integrate((t) => Math.exp(-t * t), 0, x, 0.25);
  }
  function erfc(x) {
    if (x < -0.5)
      return 2 - erfc(-x);
    if (x < 0.5)
      return 1 - erf(x);
    if (x > 27)
      return 0;
    const depth = x > 3 ? 60 : 400;
    let f = 0;
    for (let n = depth; n >= 1; n -= 1)
      f = n / 2 / (x + f);
    return Math.exp(-x * x) / (Math.sqrt(Math.PI) * (x + f));
  }
  var erfi = (x) => 2 / Math.sqrt(Math.PI) * integrate((t) => Math.exp(t * t), 0, x, 0.25);
  var Si = (x) => integrate((t) => t === 0 ? 1 : Math.sin(t) / t, 0, x);
  var Ci = (x) => x <= 0 ? NaN : EULER + Math.log(x) + integrate(removable(Math.cos, 0), 0, x);
  var Shi = (x) => integrate((t) => t === 0 ? 1 : Math.sinh(t) / t, 0, x);
  var Chi = (x) => x <= 0 ? NaN : EULER + Math.log(x) + integrate(removable(Math.cosh, 0), 0, x);
  var Ei = (x) => x === 0 ? NaN : EULER + Math.log(Math.abs(x)) + integrate(removable(Math.exp, 1), 0, x);
  var li = (x) => x <= 0 || x === 1 ? NaN : Ei(Math.log(x));
  function dilog(z) {
    if (z > 1)
      return NaN;
    if (z === 1)
      return Math.PI * Math.PI / 6;
    if (z < -1)
      return -(Math.PI * Math.PI) / 6 - 0.5 * Math.log(-z) ** 2 - dilog(1 / z);
    if (z > 0.5)
      return Math.PI * Math.PI / 6 - Math.log(z) * Math.log(1 - z) - dilog(1 - z);
    if (z < -0.5)
      return -dilog(z / (z - 1)) - 0.5 * Math.log(1 - z) ** 2;
    let total = 0;
    let power3 = z;
    for (let k = 1; k < 200; k += 1) {
      total += power3 / (k * k);
      power3 *= z;
      if (Math.abs(power3) < 1e-18)
        break;
    }
    return total;
  }
  function fresnel(x) {
    const t = Math.abs(x);
    const sign2 = Math.sign(x);
    if (t < 1.5) {
      const p = Math.PI / 2 * t * t;
      let c3 = 0;
      let s = 0;
      let term = t;
      for (let k = 0; k < 80; k += 1) {
        if (k > 0)
          term *= p / k;
        const add4 = term / (2 * k + 1);
        const sgn = k % 4 < 2 ? 1 : -1;
        if (k % 2 === 0)
          c3 += sgn * add4;
        else
          s += sgn * add4;
        if (add4 < 1e-17)
          break;
      }
      return [sign2 * c3, sign2 * s];
    }
    const mul2 = (a, b2) => [
      a[0] * b2[0] - a[1] * b2[1],
      a[0] * b2[1] + a[1] * b2[0]
    ];
    const inv = (b2) => {
      const d2 = b2[0] * b2[0] + b2[1] * b2[1];
      return [b2[0] / d2, -b2[1] / d2];
    };
    const pt2 = Math.PI * t * t;
    let b = [1, -pt2];
    let c2 = [1e300, 0];
    let d = inv(b);
    let h = d;
    let n = -1;
    for (let k = 2; k < 200; k += 1) {
      n += 2;
      const a = -n * (n + 1);
      b = [b[0] + 4, b[1]];
      d = inv([a * d[0] + b[0], a * d[1] + b[1]]);
      const ic = inv(c2);
      c2 = [b[0] + a * ic[0], b[1] + a * ic[1]];
      const del = mul2(c2, d);
      h = mul2(h, del);
      if (Math.abs(del[0] - 1) + Math.abs(del[1]) < 1e-16)
        break;
    }
    h = mul2([t, -t], h);
    const r = t * t % 4;
    const e = [Math.cos(Math.PI / 2 * r), Math.sin(Math.PI / 2 * r)];
    const eh = mul2(e, h);
    const cs = mul2([0.5, 0.5], [1 - eh[0], -eh[1]]);
    return [sign2 * cs[0], sign2 * cs[1]];
  }
  var fresnelS = (x) => fresnel(x)[1];
  var fresnelC = (x) => fresnel(x)[0];
  function besselJ(nu, x) {
    if (x === 0)
      return nu === 0 ? 1 : Number.isInteger(nu) || nu > 0 ? 0 : NaN;
    if (Number.isInteger(nu)) {
      const N = Math.ceil((Math.abs(nu) + Math.abs(x)) / 2) + 40;
      const h = Math.PI / N;
      let total2 = 0.5 * (1 + Math.cos(nu * Math.PI));
      for (let i = 1; i < N; i += 1)
        total2 += Math.cos(nu * i * h - x * Math.sin(i * h));
      return total2 * h / Math.PI;
    }
    let total = 0;
    for (let k = 0; k < 120; k += 1) {
      const term = (-1) ** k * (x / 2) ** (2 * k + nu) / (gamma(k + 1) * gamma(k + nu + 1));
      total += term;
      if (Math.abs(term) < 1e-18 * Math.max(1, Math.abs(total)) && k > x)
        break;
    }
    return total;
  }
  function lambertW(x) {
    const branch = -1 / Math.E;
    if (x < branch - 1e-16)
      return NaN;
    if (x === 0)
      return 0;
    const p = Math.sqrt(Math.max(0, 2 * (Math.E * x + 1)));
    if (p < 1e-3)
      return -1 + p - p * p / 3 + 11 / 72 * p ** 3 - 43 / 540 * p ** 4;
    let w = x < 1 ? x * (1 - x) : Math.log(x) - Math.log(Math.log(x) + 1);
    if (x < 0)
      w = -0.5;
    for (let i = 0; i < 60; i += 1) {
      const e = Math.exp(w);
      const f = w * e - x;
      const next = w - f / (e * (w + 1) - (w + 2) * f / (2 * w + 2));
      if (Math.abs(next - w) < 1e-15 * (1 + Math.abs(next)))
        return next;
      w = next;
    }
    return w;
  }
  function ellipticK(k) {
    if (Math.abs(k) >= 1)
      return NaN;
    let a = 1;
    let b = Math.sqrt(1 - k * k);
    for (let i = 0; i < 40 && Math.abs(a - b) > 1e-16; i += 1)
      [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
    return Math.PI / (2 * a);
  }
  function mittagLeffler(a, b, z) {
    if (z < 0 && a > 0 && a <= 2) {
      const closed = mittagLefflerOne(a, b, z);
      if (closed !== void 0)
        return closed;
      if (Math.abs(z) ** (1 / a) > 14)
        return mittagLefflerAsymptotic(a, b, z);
    }
    return mittagLefflerSeries(a, b, z);
  }
  function mittagLefflerOne(a, b, z) {
    if (a !== 1 || !Number.isInteger(b) || b < 1 || b > 8)
      return void 0;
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
        if (Math.abs(term) > previous)
          break;
        previous = Math.abs(term);
      }
      sum3 += term;
    }
    if (a > 1) {
      const r = Math.abs(z) ** (1 / a);
      const theta = Math.PI / a;
      sum3 += 2 / a * r ** (1 - b) * Math.exp(r * Math.cos(theta)) * Math.cos((1 - b) * theta + r * Math.sin(theta));
    }
    return sum3;
  }
  function lnGammaPositive(x) {
    let shift = 0;
    while (x < 15) {
      shift -= Math.log(x);
      x += 1;
    }
    return shift + (x - 0.5) * Math.log(x) - x + 0.9189385332046728 + 1 / (12 * x) - 1 / (360 * x ** 3) + 1 / (1260 * x ** 5);
  }
  function mittagLefflerSeries(a, b, z) {
    const lz = Math.log(Math.abs(z));
    let sum3 = 0;
    let quiet = 0;
    for (let k = 0; k < 2e3; k += 1) {
      const arg = a * k + b;
      let term;
      if (k > 0 && z === 0)
        term = 0;
      else if (arg > 30) {
        const sgn = z < 0 && k % 2 === 1 ? -1 : 1;
        term = sgn * Math.exp(k * lz - lnGammaPositive(arg));
      } else
        term = z ** k * reciprocalGamma(arg);
      sum3 += term;
      if (Math.abs(term) <= 1e-17 * Math.max(1, Math.abs(sum3))) {
        quiet += 1;
        if (quiet > 6 && k > 2 * Math.abs(z))
          break;
      } else
        quiet = 0;
    }
    return sum3;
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
      needs: []
    },
    {
      symbol: "Gamma_r",
      name: "1/\u0393, which is 0 at \u0393's poles",
      notation: `\\frac{1}{\\Gamma${L("#1")}}`,
      arity: 1,
      evaluate: reciprocalGamma,
      definitions: [
        `\\Gamma_{r}${L("z")}=\\left\\{z>0:\\frac{1}{${L("z-1")}!},\\frac{${L("-z")}!\\sin${L("\\pi z")}}{\\pi}\\right\\}`
      ],
      needs: []
    },
    {
      symbol: "Beta",
      name: "the beta function B",
      notation: `\\operatorname{Beta}${L("#1,#2")}`,
      arity: 2,
      evaluate: beta,
      definitions: [
        `\\operatorname{Beta}${L("a,b")}=\\frac{\\Gamma${L("a")}\\Gamma${L("b")}}{\\Gamma${L("a+b")}}`
      ],
      needs: ["Gamma"]
    },
    {
      symbol: "psi",
      name: "the digamma function \u03C8 = \u0393\u2032/\u0393",
      notation: `\\psi${L("#1")}`,
      arity: 1,
      evaluate: digamma,
      definitions: [
        `\\psi${L("z")}=\\frac{d}{dz}\\ln${L("\\left|\\Gamma\\left(z\\right)\\right|")}`
      ],
      needs: ["Gamma"]
    },
    {
      symbol: "zeta",
      name: "the Riemann zeta function",
      notation: `\\zeta${L("#1")}`,
      arity: 1,
      evaluate: zeta,
      definitions: [
        `\\zeta${L("s")}=\\sum_{n=1}^{9}n^{-s}+\\frac{10^{1-s}}{s-1}+\\frac{10^{-s}}{2}+\\frac{s\\cdot10^{-s-1}}{12}-\\frac{s${L("s+1")}${L("s+2")}10^{-s-3}}{720}+\\frac{s${L("s+1")}${L("s+2")}${L("s+3")}${L("s+4")}10^{-s-5}}{30240}-\\frac{s${L("s+1")}${L("s+2")}${L("s+3")}${L("s+4")}${L("s+5")}${L("s+6")}10^{-s-7}}{1209600}`
      ],
      needs: [],
      domain: "s > \u22123, s \u2260 1"
    },
    {
      symbol: "erf",
      name: "the error function",
      notation: `\\operatorname{erf}${L("#1")}`,
      arity: 1,
      evaluate: erf,
      definitions: [],
      needs: []
    },
    {
      symbol: "erfc",
      name: "the complementary error function",
      notation: `\\operatorname{erfc}${L("#1")}`,
      arity: 1,
      evaluate: erfc,
      definitions: [
        `\\operatorname{erfc}${L("z")}=1-\\operatorname{erf}${L("z")}`
      ],
      needs: []
    },
    {
      symbol: "erfi",
      name: "the imaginary error function",
      notation: `\\operatorname{erfi}${L("#1")}`,
      arity: 1,
      evaluate: erfi,
      definitions: [
        `\\operatorname{erfi}${L("z")}=\\frac{2}{\\sqrt{\\pi}}\\int_{0}^{z}e^{${T}^{2}}d${T}`
      ],
      needs: []
    },
    {
      symbol: "Si",
      name: "the sine integral",
      notation: `\\operatorname{Si}${L("#1")}`,
      arity: 1,
      evaluate: Si,
      definitions: [
        `\\operatorname{Si}${L("z")}=\\int_{0}^{z}\\frac{\\sin${L(T)}}{${T}}d${T}`
      ],
      needs: []
    },
    {
      symbol: "Ci",
      name: "the cosine integral",
      notation: `\\operatorname{Ci}${L("#1")}`,
      arity: 1,
      evaluate: Ci,
      definitions: [
        `\\operatorname{Ci}${L("z")}=${EULER}+\\ln${L("z")}+\\int_{0}^{z}\\frac{\\cos${L(T)}-1}{${T}}d${T}`
      ],
      needs: [],
      domain: "z > 0"
    },
    {
      symbol: "Shi",
      name: "the hyperbolic sine integral",
      notation: `\\operatorname{Shi}${L("#1")}`,
      arity: 1,
      evaluate: Shi,
      definitions: [
        `\\operatorname{Shi}${L("z")}=\\int_{0}^{z}\\frac{\\sinh${L(T)}}{${T}}d${T}`
      ],
      needs: []
    },
    {
      symbol: "Chi",
      name: "the hyperbolic cosine integral",
      notation: `\\operatorname{Chi}${L("#1")}`,
      arity: 1,
      evaluate: Chi,
      definitions: [
        `\\operatorname{Chi}${L("z")}=${EULER}+\\ln${L("z")}+\\int_{0}^{z}\\frac{\\cosh${L(T)}-1}{${T}}d${T}`
      ],
      needs: [],
      domain: "z > 0"
    },
    {
      symbol: "Ei",
      name: "the exponential integral",
      notation: `\\operatorname{Ei}${L("#1")}`,
      arity: 1,
      evaluate: Ei,
      definitions: [
        `\\operatorname{Ei}${L("z")}=${EULER}+\\ln${L("\\left|z\\right|")}+\\int_{0}^{z}\\frac{e^{${T}}-1}{${T}}d${T}`
      ],
      needs: [],
      domain: "z \u2260 0"
    },
    {
      symbol: "li",
      name: "the logarithmic integral",
      notation: `\\operatorname{li}${L("#1")}`,
      arity: 1,
      evaluate: li,
      definitions: [
        `\\operatorname{li}${L("z")}=\\operatorname{Ei}${L("\\ln" + L("z"))}`
      ],
      needs: ["Ei"],
      domain: "z > 0, z \u2260 1"
    },
    {
      symbol: "Li_2",
      name: "the dilogarithm",
      notation: `\\operatorname{Li}_{2}${L("#1")}`,
      arity: 1,
      evaluate: dilog,
      definitions: [
        `\\operatorname{Li}_{2}${L("z")}=-\\int_{0}^{z}\\frac{\\ln${L(`1-${T}`)}}{${T}}d${T}`
      ],
      needs: [],
      domain: "z \u2264 1 (beyond 1 it is complex)"
    },
    {
      symbol: "FresnelS",
      name: "the Fresnel sine integral S",
      notation: `\\operatorname{FresnelS}${L("#1")}`,
      arity: 1,
      evaluate: fresnelS,
      definitions: [
        `\\operatorname{FresnelS}${L("z")}=\\int_{0}^{z}\\sin${L(`\\frac{\\pi ${T}^{2}}{2}`)}d${T}`
      ],
      needs: []
    },
    {
      symbol: "FresnelC",
      name: "the Fresnel cosine integral C",
      notation: `\\operatorname{FresnelC}${L("#1")}`,
      arity: 1,
      evaluate: fresnelC,
      definitions: [
        `\\operatorname{FresnelC}${L("z")}=\\int_{0}^{z}\\cos${L(`\\frac{\\pi ${T}^{2}}{2}`)}d${T}`
      ],
      needs: []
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
        `\\operatorname{BesselJ}${L("n,z")}=\\left\\{\\operatorname{mod}${L("n,1")}=0:\\frac{1}{\\pi}\\int_{0}^{\\pi}\\cos${L(`n${U}-z\\sin${L(U)}`)}d${U}\\right\\}`
      ],
      needs: [],
      domain: "whole orders n (Bessel's integral); BesselJ(n, z) is J_n(z)"
    },
    {
      symbol: "W_0",
      name: "the Lambert W function, principal branch W\u2080",
      notation: `W_{0}${L("#1")}`,
      arity: 1,
      evaluate: lambertW,
      definitions: [
        `W_{0}${L("z")}=\\frac{1}{\\pi}\\int_{0}^{\\pi}\\ln${L(`1+\\frac{z\\sin${L(U)}}{${U}}e^{${U}\\cot${L(U)}}`)}d${U}`
      ],
      needs: [],
      domain: "z \u2265 \u22121/e"
    },
    {
      symbol: "EllipticK",
      name: "the complete elliptic integral of the first kind K",
      notation: `\\operatorname{EllipticK}${L("#1")}`,
      arity: 1,
      evaluate: ellipticK,
      definitions: [
        `\\operatorname{EllipticK}${L("k")}=\\int_{0}^{\\frac{\\pi}{2}}\\frac{1}{\\sqrt{1-k^{2}\\sin^{2}${L(U)}}}d${U}`
      ],
      needs: [],
      domain: "\u22121 < k < 1"
    },
    {
      symbol: "E_ML",
      name: "the Mittag-Leffler function E_{a,b}",
      notation: `E_{ML}${L("#1,#2,#3")}`,
      arity: 3,
      evaluate: mittagLeffler,
      definitions: [
        `E_{ML}${L("a,b,z")}=\\sum_{k=0}^{100}z^{k}\\Gamma_{r}${L("ak+b")}`
      ],
      needs: ["Gamma_r"],
      domain: "E_ML(a, b, z) is E_{a,b}(z); |z| up to about 30"
    }
  ];
  var BY_SYMBOL = new Map(SPECIAL_FUNCTIONS.map((f) => [f.symbol, f]));
  function specialFunction(symbol) {
    return BY_SYMBOL.get(symbol);
  }
  function definitionEntries(symbols) {
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    const add4 = (symbol) => {
      if (seen.has(symbol))
        return;
      seen.add(symbol);
      const f = BY_SYMBOL.get(symbol);
      if (f === void 0)
        return;
      f.needs.forEach(add4);
      for (const latex of f.definitions)
        out.push({ symbol, latex });
    };
    for (const symbol of symbols)
      add4(symbol);
    return out;
  }
  var DESMOS_OPERATOR_NAMES = [
    // Not B, S, C, J, K: single letters a graph already uses for its own
    // things (C is every integration constant).
    "Beta",
    "FresnelS",
    "FresnelC",
    "BesselJ",
    "EllipticK",
    "Ei",
    "Si",
    "Ci",
    "Shi",
    "Chi",
    "li",
    "Li",
    "erfc",
    "erfi"
  ];
  var DESMOS_AUTO_COMMANDS = ["Gamma", "psi", "zeta", "gamma"];
  function withSpecialFunctionNames(config2) {
    const extend = (list2, names) => {
      const have = new Set((list2 ?? "").split(/\s+/).filter(Boolean));
      const missing = names.filter((n) => !have.has(n));
      return missing.length === 0 ? list2 : `${list2 ?? ""} ${missing.join(" ")}`.trim();
    };
    config2.autoOperatorNames = extend(
      config2.autoOperatorNames,
      DESMOS_OPERATOR_NAMES
    );
    config2.autoCommands = extend(config2.autoCommands, DESMOS_AUTO_COMMANDS);
    return config2;
  }
  var SPECIAL_FUNCTIONS_FOLDER_ID = "dsm-special-functions";
  function definitionFolderItems(symbols) {
    const entries = definitionEntries(symbols);
    const slug = (symbol, i) => `${SPECIAL_FUNCTIONS_FOLDER_ID}-${symbol.replace(/[^a-zA-Z0-9]/g, "")}-${i}`;
    const counts = /* @__PURE__ */ new Map();
    return {
      folder: {
        type: "folder",
        id: SPECIAL_FUNCTIONS_FOLDER_ID,
        title: "Special functions (Calculus Lab)",
        collapsed: true,
        secret: true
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
          secret: true
        };
      })
    };
  }
  function ensureSpecialFunctions(calc, symbols, options = {}) {
    const { folder: folder3, expressions } = definitionFolderItems(symbols);
    if (expressions.length === 0)
      return 0;
    const state = calc.getState();
    const list2 = state.expressions.list;
    const byId = new Map(list2.map((e) => [e.id, e]));
    const missing = expressions.filter((e) => !byId.has(e.id));
    if (options.editing) {
      if (missing.length === 0 || calc.setExpressions === void 0)
        return 0;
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
    const ours = /* @__PURE__ */ new Set([folder3.id, ...expressions.map((e) => e.id)]);
    state.expressions.list = [
      folder3,
      ...expressions,
      ...list2.filter((e) => !ours.has(e.id))
    ];
    calc.setState(state, { allowUndo: true });
    return missing.length + loose.length;
  }
  var CALL_PATTERNS = SPECIAL_FUNCTIONS.map((f) => {
    const source = f.definitions[0] ?? f.notation;
    const head = source.slice(0, source.indexOf("\\left("));
    const literal = head.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
    return [f.symbol, new RegExp(String.raw`(?<![a-zA-Z_\\])${literal}\\left\(`)];
  });
  function specialFunctionsIn(latex) {
    return CALL_PATTERNS.filter(([, re]) => re.test(latex)).map(([s]) => s);
  }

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
    // The unit step, typed by name for the transforms. One at 0, as Desmos's
    // own piecewise {x ≥ 0: 1, 0} would be.
    heaviside: (x) => Number.isNaN(x) ? NaN : x >= 0 ? 1 : 0,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round
  };
  var LANCZOS = [
    0.9999999999998099,
    676.5203681218851,
    -1259.1392167224028,
    771.3234287776531,
    -176.6150291621406,
    12.507343278686905,
    -0.13857109526572012,
    9984369578019572e-21,
    15056327351493116e-23
  ];
  function gamma(z) {
    if (z <= 0 && Number.isInteger(z))
      return NaN;
    if (z < 0.5)
      return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
    const w = z - 1;
    const t = w + 7.5;
    let [a] = LANCZOS;
    for (let i = 1; i < LANCZOS.length; i += 1)
      a += LANCZOS[i] / (w + i);
    return Math.sqrt(2 * Math.PI) * Math.pow(t, w + 0.5) * Math.exp(-t) * a;
  }
  function evaluate(node, bindings) {
    switch (node.type) {
      case "Constant":
        return node.value;
      case "Identifier": {
        if (node.symbol === "pi")
          return Math.PI;
        if (node.symbol === "e")
          return Math.E;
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
          if (value < 0)
            return NaN;
          let total = 1;
          for (let i = 2; i <= value; i += 1)
            total *= i;
          return total;
        }
        return gamma(value + 1);
      }
      case "RepeatedOperator": {
        const start = Math.round(evaluate(node.start, bindings));
        const end = Math.round(evaluate(node.end, bindings));
        if (!Number.isFinite(start) || !Number.isFinite(end))
          return NaN;
        const isSum = node.name === "Sum";
        let total = isSum ? 0 : 1;
        for (let i = start; i <= end; i += 1) {
          const value = evaluate(node.expression, {
            ...bindings,
            [node.index.symbol]: i
          });
          if (isSum)
            total += value;
          else
            total *= value;
        }
        return total;
      }
      case "Piecewise": {
        const holds = node.condition === true || conditionHolds(node.condition, bindings);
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
    ">": (a, b) => a > b
  };
  function conditionHolds(condition, bindings) {
    const links = condition.type === "Comparator" ? [[condition.left, condition.operator, condition.right]] : condition.type === "ComparatorChain" ? condition.symbols.map((symbol, i) => [
      condition.args[i],
      symbol,
      condition.args[i + 1]
    ]) : [];
    if (links.length === 0)
      return false;
    return links.every(
      ([left, operator, right]) => (COMPARE[operator] ?? (() => false))(
        evaluate(left, bindings),
        evaluate(right, bindings)
      )
    );
  }

  // node_modules/decimal.js/decimal.mjs
  var EXP_LIMIT = 9e15;
  var MAX_DIGITS = 1e9;
  var NUMERALS = "0123456789abcdef";
  var LN10 = "2.3025850929940456840179914546843642076011014886287729760333279009675726096773524802359972050895982983419677840422862486334095254650828067566662873690987816894829072083255546808437998948262331985283935053089653777326288461633662222876982198867465436674744042432743651550489343149393914796194044002221051017141748003688084012647080685567743216228355220114804663715659121373450747856947683463616792101806445070648000277502684916746550586856935673420670581136429224554405758925724208241314695689016758940256776311356919292033376587141660230105703089634572075440370847469940168269282808481184289314848524948644871927809676271275775397027668605952496716674183485704422507197965004714951050492214776567636938662976979522110718264549734772662425709429322582798502585509785265383207606726317164309505995087807523710333101197857547331541421808427543863591778117054309827482385045648019095610299291824318237525357709750539565187697510374970888692180205189339507238539205144634197265287286965110862571492198849978748873771345686209167058";
  var PI = "3.1415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679821480865132823066470938446095505822317253594081284811174502841027019385211055596446229489549303819644288109756659334461284756482337867831652712019091456485669234603486104543266482133936072602491412737245870066063155881748815209209628292540917153643678925903600113305305488204665213841469519415116094330572703657595919530921861173819326117931051185480744623799627495673518857527248912279381830119491298336733624406566430860213949463952247371907021798609437027705392171762931767523846748184676694051320005681271452635608277857713427577896091736371787214684409012249534301465495853710507922796892589235420199561121290219608640344181598136297747713099605187072113499999983729780499510597317328160963185950244594553469083026425223082533446850352619311881710100031378387528865875332083814206171776691473035982534904287554687311595628638823537875937519577818577805321712268066130019278766111959092164201989380952572010654858632789";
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
    crypto: false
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
  P.absoluteValue = P.abs = function() {
    var x = new this.constructor(this);
    if (x.s < 0)
      x.s = 1;
    return finalise(x);
  };
  P.ceil = function() {
    return finalise(new this.constructor(this), this.e + 1, 2);
  };
  P.clampedTo = P.clamp = function(min2, max2) {
    var k, x = this, Ctor = x.constructor;
    min2 = new Ctor(min2);
    max2 = new Ctor(max2);
    if (!min2.s || !max2.s)
      return new Ctor(NaN);
    if (min2.gt(max2))
      throw Error(invalidArgument + max2);
    k = x.cmp(min2);
    return k < 0 ? min2 : x.cmp(max2) > 0 ? max2 : new Ctor(x);
  };
  P.comparedTo = P.cmp = function(y) {
    var i, j, xdL, ydL, x = this, xd = x.d, yd = (y = new x.constructor(y)).d, xs = x.s, ys = y.s;
    if (!xd || !yd) {
      return !xs || !ys ? NaN : xs !== ys ? xs : xd === yd ? 0 : !xd ^ xs < 0 ? 1 : -1;
    }
    if (!xd[0] || !yd[0])
      return xd[0] ? xs : yd[0] ? -ys : 0;
    if (xs !== ys)
      return xs;
    if (x.e !== y.e)
      return x.e > y.e ^ xs < 0 ? 1 : -1;
    xdL = xd.length;
    ydL = yd.length;
    for (i = 0, j = xdL < ydL ? xdL : ydL; i < j; ++i) {
      if (xd[i] !== yd[i])
        return xd[i] > yd[i] ^ xs < 0 ? 1 : -1;
    }
    return xdL === ydL ? 0 : xdL > ydL ^ xs < 0 ? 1 : -1;
  };
  P.cosine = P.cos = function() {
    var pr, rm, x = this, Ctor = x.constructor;
    if (!x.d)
      return new Ctor(NaN);
    if (!x.d[0])
      return new Ctor(1);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + Math.max(x.e, x.sd()) + LOG_BASE;
    Ctor.rounding = 1;
    x = cosine(Ctor, toLessThanHalfPi(Ctor, x));
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return finalise(quadrant == 2 || quadrant == 3 ? x.neg() : x, pr, rm, true);
  };
  P.cubeRoot = P.cbrt = function() {
    var e, m, n, r, rep, s, sd, t, t3, t3plusx, x = this, Ctor = x.constructor;
    if (!x.isFinite() || x.isZero())
      return new Ctor(x);
    external = false;
    s = x.s * mathpow(x.s * x, 1 / 3);
    if (!s || Math.abs(s) == 1 / 0) {
      n = digitsToString(x.d);
      e = x.e;
      if (s = (e - n.length + 1) % 3)
        n += s == 1 || s == -2 ? "0" : "00";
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
    for (; ; ) {
      t = r;
      t3 = t.times(t).times(t);
      t3plusx = t3.plus(x);
      r = divide2(t3plusx.plus(x).times(t), t3plusx.plus(t3), sd + 2, 1);
      if (digitsToString(t.d).slice(0, sd) === (n = digitsToString(r.d)).slice(0, sd)) {
        n = n.slice(sd - 3, sd + 1);
        if (n == "9999" || !rep && n == "4999") {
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
          if (!+n || !+n.slice(1) && n.charAt(0) == "5") {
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
  P.decimalPlaces = P.dp = function() {
    var w, d = this.d, n = NaN;
    if (d) {
      w = d.length - 1;
      n = (w - mathfloor(this.e / LOG_BASE)) * LOG_BASE;
      w = d[w];
      if (w)
        for (; w % 10 == 0; w /= 10)
          n--;
      if (n < 0)
        n = 0;
    }
    return n;
  };
  P.dividedBy = P.div = function(y) {
    return divide2(this, new this.constructor(y));
  };
  P.dividedToIntegerBy = P.divToInt = function(y) {
    var x = this, Ctor = x.constructor;
    return finalise(divide2(x, new Ctor(y), 0, 1, 1), Ctor.precision, Ctor.rounding);
  };
  P.equals = P.eq = function(y) {
    return this.cmp(y) === 0;
  };
  P.floor = function() {
    return finalise(new this.constructor(this), this.e + 1, 3);
  };
  P.greaterThan = P.gt = function(y) {
    return this.cmp(y) > 0;
  };
  P.greaterThanOrEqualTo = P.gte = function(y) {
    var k = this.cmp(y);
    return k == 1 || k === 0;
  };
  P.hyperbolicCosine = P.cosh = function() {
    var k, n, pr, rm, len, x = this, Ctor = x.constructor, one = new Ctor(1);
    if (!x.isFinite())
      return new Ctor(x.s ? 1 / 0 : NaN);
    if (x.isZero())
      return one;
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
    var cosh2_x, i = k, d8 = new Ctor(8);
    for (; i--; ) {
      cosh2_x = x.times(x);
      x = one.minus(cosh2_x.times(d8.minus(cosh2_x.times(d8))));
    }
    return finalise(x, Ctor.precision = pr, Ctor.rounding = rm, true);
  };
  P.hyperbolicSine = P.sinh = function() {
    var k, pr, rm, len, x = this, Ctor = x.constructor;
    if (!x.isFinite() || x.isZero())
      return new Ctor(x);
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
      var sinh2_x, d5 = new Ctor(5), d16 = new Ctor(16), d20 = new Ctor(20);
      for (; k--; ) {
        sinh2_x = x.times(x);
        x = x.times(d5.plus(sinh2_x.times(d16.times(sinh2_x).plus(d20))));
      }
    }
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return finalise(x, pr, rm, true);
  };
  P.hyperbolicTangent = P.tanh = function() {
    var pr, rm, x = this, Ctor = x.constructor;
    if (!x.isFinite())
      return new Ctor(x.s);
    if (x.isZero())
      return new Ctor(x);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + 7;
    Ctor.rounding = 1;
    return divide2(x.sinh(), x.cosh(), Ctor.precision = pr, Ctor.rounding = rm);
  };
  P.inverseCosine = P.acos = function() {
    var halfPi, x = this, Ctor = x.constructor, k = x.abs().cmp(1), pr = Ctor.precision, rm = Ctor.rounding;
    if (k !== -1) {
      return k === 0 ? x.isNeg() ? getPi(Ctor, pr, rm) : new Ctor(0) : new Ctor(NaN);
    }
    if (x.isZero())
      return getPi(Ctor, pr + 4, rm).times(0.5);
    Ctor.precision = pr + 6;
    Ctor.rounding = 1;
    x = x.asin();
    halfPi = getPi(Ctor, pr + 4, rm).times(0.5);
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return halfPi.minus(x);
  };
  P.inverseHyperbolicCosine = P.acosh = function() {
    var pr, rm, x = this, Ctor = x.constructor;
    if (x.lte(1))
      return new Ctor(x.eq(1) ? 0 : NaN);
    if (!x.isFinite())
      return new Ctor(x);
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
  P.inverseHyperbolicSine = P.asinh = function() {
    var pr, rm, x = this, Ctor = x.constructor;
    if (!x.isFinite() || x.isZero())
      return new Ctor(x);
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
  P.inverseHyperbolicTangent = P.atanh = function() {
    var pr, rm, wpr, xsd, x = this, Ctor = x.constructor;
    if (!x.isFinite())
      return new Ctor(NaN);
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
  P.inverseSine = P.asin = function() {
    var halfPi, k, pr, rm, x = this, Ctor = x.constructor;
    if (x.isZero())
      return new Ctor(x);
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
  P.inverseTangent = P.atan = function() {
    var i, j, k, n, px, t, r, wpr, x2, x = this, Ctor = x.constructor, pr = Ctor.precision, rm = Ctor.rounding;
    if (!x.isFinite()) {
      if (!x.s)
        return new Ctor(NaN);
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
    k = Math.min(28, wpr / LOG_BASE + 2 | 0);
    for (i = k; i; --i)
      x = x.div(x.times(x).plus(1).sqrt().plus(1));
    external = false;
    j = Math.ceil(wpr / LOG_BASE);
    n = 1;
    x2 = x.times(x);
    r = new Ctor(x);
    px = x;
    for (; i !== -1; ) {
      px = px.times(x2);
      t = r.minus(px.div(n += 2));
      px = px.times(x2);
      r = t.plus(px.div(n += 2));
      if (r.d[j] !== void 0)
        for (i = j; r.d[i] === t.d[i] && i--; )
          ;
    }
    if (k)
      r = r.times(2 << k - 1);
    external = true;
    return finalise(r, Ctor.precision = pr, Ctor.rounding = rm, true);
  };
  P.isFinite = function() {
    return !!this.d;
  };
  P.isInteger = P.isInt = function() {
    return !!this.d && mathfloor(this.e / LOG_BASE) > this.d.length - 2;
  };
  P.isNaN = function() {
    return !this.s;
  };
  P.isNegative = P.isNeg = function() {
    return this.s < 0;
  };
  P.isPositive = P.isPos = function() {
    return this.s > 0;
  };
  P.isZero = function() {
    return !!this.d && this.d[0] === 0;
  };
  P.lessThan = P.lt = function(y) {
    return this.cmp(y) < 0;
  };
  P.lessThanOrEqualTo = P.lte = function(y) {
    return this.cmp(y) < 1;
  };
  P.logarithm = P.log = function(base2) {
    var isBase10, d, denominator, k, inf, num, sd, r, arg = this, Ctor = arg.constructor, pr = Ctor.precision, rm = Ctor.rounding, guard = 5;
    if (base2 == null) {
      base2 = new Ctor(10);
      isBase10 = true;
    } else {
      base2 = new Ctor(base2);
      d = base2.d;
      if (base2.s < 0 || !d || !d[0] || base2.eq(1))
        return new Ctor(NaN);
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
        for (k = d[0]; k % 10 === 0; )
          k /= 10;
        inf = k !== 1;
      }
    }
    external = false;
    sd = pr + guard;
    num = naturalLogarithm(arg, sd);
    denominator = isBase10 ? getLn10(Ctor, sd + 10) : naturalLogarithm(base2, sd);
    r = divide2(num, denominator, sd, 1);
    if (checkRoundingDigits(r.d, k = pr, rm)) {
      do {
        sd += 10;
        num = naturalLogarithm(arg, sd);
        denominator = isBase10 ? getLn10(Ctor, sd + 10) : naturalLogarithm(base2, sd);
        r = divide2(num, denominator, sd, 1);
        if (!inf) {
          if (+digitsToString(r.d).slice(k + 1, k + 15) + 1 == 1e14) {
            r = finalise(r, pr + 1, 0);
          }
          break;
        }
      } while (checkRoundingDigits(r.d, k += 10, rm));
    }
    external = true;
    return finalise(r, pr, rm);
  };
  P.minus = P.sub = function(y) {
    var d, e, i, j, k, len, pr, rm, xd, xe, xLTy, yd, x = this, Ctor = x.constructor;
    y = new Ctor(y);
    if (!x.d || !y.d) {
      if (!x.s || !y.s)
        y = new Ctor(NaN);
      else if (x.d)
        y.s = -y.s;
      else
        y = new Ctor(y.d || x.s !== y.s ? x : NaN);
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
      if (yd[0])
        y.s = -y.s;
      else if (xd[0])
        y = new Ctor(x);
      else
        return new Ctor(rm === 3 ? -0 : 0);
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
      for (i = k; i--; )
        d.push(0);
      d.reverse();
    } else {
      i = xd.length;
      len = yd.length;
      xLTy = i < len;
      if (xLTy)
        len = i;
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
    for (i = yd.length - len; i > 0; --i)
      xd[len++] = 0;
    for (i = yd.length; i > k; ) {
      if (xd[--i] < yd[i]) {
        for (j = i; j && xd[--j] === 0; )
          xd[j] = BASE - 1;
        --xd[j];
        xd[i] += BASE;
      }
      xd[i] -= yd[i];
    }
    for (; xd[--len] === 0; )
      xd.pop();
    for (; xd[0] === 0; xd.shift())
      --e;
    if (!xd[0])
      return new Ctor(rm === 3 ? -0 : 0);
    y.d = xd;
    y.e = getBase10Exponent(xd, e);
    return external ? finalise(y, pr, rm) : y;
  };
  P.modulo = P.mod = function(y) {
    var q, x = this, Ctor = x.constructor;
    y = new Ctor(y);
    if (!x.d || !y.s || y.d && !y.d[0])
      return new Ctor(NaN);
    if (!y.d || x.d && !x.d[0]) {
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
  P.naturalExponential = P.exp = function() {
    return naturalExponential(this);
  };
  P.naturalLogarithm = P.ln = function() {
    return naturalLogarithm(this);
  };
  P.negated = P.neg = function() {
    var x = new this.constructor(this);
    x.s = -x.s;
    return finalise(x);
  };
  P.plus = P.add = function(y) {
    var carry, d, e, i, k, len, pr, rm, xd, yd, x = this, Ctor = x.constructor;
    y = new Ctor(y);
    if (!x.d || !y.d) {
      if (!x.s || !y.s)
        y = new Ctor(NaN);
      else if (!x.d)
        y = new Ctor(y.d || x.s === y.s ? x : NaN);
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
      if (!yd[0])
        y = new Ctor(x);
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
      for (; i--; )
        d.push(0);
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
      carry = (xd[--i] = xd[i] + yd[i] + carry) / BASE | 0;
      xd[i] %= BASE;
    }
    if (carry) {
      xd.unshift(carry);
      ++e;
    }
    for (len = xd.length; xd[--len] == 0; )
      xd.pop();
    y.d = xd;
    y.e = getBase10Exponent(xd, e);
    return external ? finalise(y, pr, rm) : y;
  };
  P.precision = P.sd = function(z) {
    var k, x = this;
    if (z !== void 0 && z !== !!z && z !== 1 && z !== 0)
      throw Error(invalidArgument + z);
    if (x.d) {
      k = getPrecision(x.d);
      if (z && x.e + 1 > k)
        k = x.e + 1;
    } else {
      k = NaN;
    }
    return k;
  };
  P.round = function() {
    var x = this, Ctor = x.constructor;
    return finalise(new Ctor(x), x.e + 1, Ctor.rounding);
  };
  P.sine = P.sin = function() {
    var pr, rm, x = this, Ctor = x.constructor;
    if (!x.isFinite())
      return new Ctor(NaN);
    if (x.isZero())
      return new Ctor(x);
    pr = Ctor.precision;
    rm = Ctor.rounding;
    Ctor.precision = pr + Math.max(x.e, x.sd()) + LOG_BASE;
    Ctor.rounding = 1;
    x = sine(Ctor, toLessThanHalfPi(Ctor, x));
    Ctor.precision = pr;
    Ctor.rounding = rm;
    return finalise(quadrant > 2 ? x.neg() : x, pr, rm, true);
  };
  P.squareRoot = P.sqrt = function() {
    var m, n, sd, r, rep, t, x = this, d = x.d, e = x.e, s = x.s, Ctor = x.constructor;
    if (s !== 1 || !d || !d[0]) {
      return new Ctor(!s || s < 0 && (!d || d[0]) ? NaN : d ? x : 1 / 0);
    }
    external = false;
    s = Math.sqrt(+x);
    if (s == 0 || s == 1 / 0) {
      n = digitsToString(d);
      if ((n.length + e) % 2 == 0)
        n += "0";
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
    for (; ; ) {
      t = r;
      r = t.plus(divide2(x, t, sd + 2, 1)).times(0.5);
      if (digitsToString(t.d).slice(0, sd) === (n = digitsToString(r.d)).slice(0, sd)) {
        n = n.slice(sd - 3, sd + 1);
        if (n == "9999" || !rep && n == "4999") {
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
          if (!+n || !+n.slice(1) && n.charAt(0) == "5") {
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
  P.tangent = P.tan = function() {
    var pr, rm, x = this, Ctor = x.constructor;
    if (!x.isFinite())
      return new Ctor(NaN);
    if (x.isZero())
      return new Ctor(x);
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
  P.times = P.mul = function(y) {
    var carry, e, i, k, r, rL, t, xdL, ydL, x = this, Ctor = x.constructor, xd = x.d, yd = (y = new Ctor(y)).d;
    y.s *= x.s;
    if (!xd || !xd[0] || !yd || !yd[0]) {
      return new Ctor(!y.s || xd && !xd[0] && !yd || yd && !yd[0] && !xd ? NaN : !xd || !yd ? y.s / 0 : y.s * 0);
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
    for (i = rL; i--; )
      r.push(0);
    for (i = ydL; --i >= 0; ) {
      carry = 0;
      for (k = xdL + i; k > i; ) {
        t = r[k] + yd[i] * xd[k - i - 1] + carry;
        r[k--] = t % BASE | 0;
        carry = t / BASE | 0;
      }
      r[k] = (r[k] + carry) % BASE | 0;
    }
    for (; !r[--rL]; )
      r.pop();
    if (carry)
      ++e;
    else
      r.shift();
    y.d = r;
    y.e = getBase10Exponent(r, e);
    return external ? finalise(y, Ctor.precision, Ctor.rounding) : y;
  };
  P.toBinary = function(sd, rm) {
    return toStringBinary(this, 2, sd, rm);
  };
  P.toDecimalPlaces = P.toDP = function(dp, rm) {
    var x = this, Ctor = x.constructor;
    x = new Ctor(x);
    if (dp === void 0)
      return x;
    checkInt32(dp, 0, MAX_DIGITS);
    if (rm === void 0)
      rm = Ctor.rounding;
    else
      checkInt32(rm, 0, 8);
    return finalise(x, dp + x.e + 1, rm);
  };
  P.toExponential = function(dp, rm) {
    var str, x = this, Ctor = x.constructor;
    if (dp === void 0) {
      str = finiteToString(x, true);
    } else {
      checkInt32(dp, 0, MAX_DIGITS);
      if (rm === void 0)
        rm = Ctor.rounding;
      else
        checkInt32(rm, 0, 8);
      x = finalise(new Ctor(x), dp + 1, rm);
      str = finiteToString(x, true, dp + 1);
    }
    return x.isNeg() && !x.isZero() ? "-" + str : str;
  };
  P.toFixed = function(dp, rm) {
    var str, y, x = this, Ctor = x.constructor;
    if (dp === void 0) {
      str = finiteToString(x);
    } else {
      checkInt32(dp, 0, MAX_DIGITS);
      if (rm === void 0)
        rm = Ctor.rounding;
      else
        checkInt32(rm, 0, 8);
      y = finalise(new Ctor(x), dp + x.e + 1, rm);
      str = finiteToString(y, false, dp + y.e + 1);
    }
    return x.isNeg() && !x.isZero() ? "-" + str : str;
  };
  P.toFraction = function(maxD) {
    var d, d0, d1, d2, e, k, n, n0, n1, pr, q, r, x = this, xd = x.d, Ctor = x.constructor;
    if (!xd)
      return new Ctor(x);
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
      if (!n.isInt() || n.lt(n1))
        throw Error(invalidArgument + n);
      maxD = n.gt(d) ? e > 0 ? d : n1 : n;
    }
    external = false;
    n = new Ctor(digitsToString(xd));
    pr = Ctor.precision;
    Ctor.precision = e = xd.length * LOG_BASE * 2;
    for (; ; ) {
      q = divide2(n, d, 0, 1, 1);
      d2 = d0.plus(q.times(d1));
      if (d2.cmp(maxD) == 1)
        break;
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
    r = divide2(n1, d1, e, 1).minus(x).abs().cmp(divide2(n0, d0, e, 1).minus(x).abs()) < 1 ? [n1, d1] : [n0, d0];
    Ctor.precision = pr;
    external = true;
    return r;
  };
  P.toHexadecimal = P.toHex = function(sd, rm) {
    return toStringBinary(this, 16, sd, rm);
  };
  P.toNearest = function(y, rm) {
    var x = this, Ctor = x.constructor;
    x = new Ctor(x);
    if (y == null) {
      if (!x.d)
        return x;
      y = new Ctor(1);
      rm = Ctor.rounding;
    } else {
      y = new Ctor(y);
      if (rm === void 0) {
        rm = Ctor.rounding;
      } else {
        checkInt32(rm, 0, 8);
      }
      if (!x.d)
        return y.s ? x : y;
      if (!y.d) {
        if (y.s)
          y.s = x.s;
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
  P.toNumber = function() {
    return +this;
  };
  P.toOctal = function(sd, rm) {
    return toStringBinary(this, 8, sd, rm);
  };
  P.toPower = P.pow = function(y) {
    var e, k, pr, r, rm, s, x = this, Ctor = x.constructor, yn = +(y = new Ctor(y));
    if (!x.d || !y.d || !x.d[0] || !y.d[0])
      return new Ctor(mathpow(+x, yn));
    x = new Ctor(x);
    if (x.eq(1))
      return x;
    pr = Ctor.precision;
    rm = Ctor.rounding;
    if (y.eq(1))
      return finalise(x, pr, rm);
    e = mathfloor(y.e / LOG_BASE);
    if (e >= y.d.length - 1 && (k = yn < 0 ? -yn : yn) <= MAX_SAFE_INTEGER) {
      r = intPow(Ctor, x, k, pr);
      return y.s < 0 ? new Ctor(1).div(r) : finalise(r, pr, rm);
    }
    s = x.s;
    if (s < 0) {
      if (e < y.d.length - 1)
        return new Ctor(NaN);
      if ((y.d[e] & 1) == 0)
        s = 1;
      if (x.e == 0 && x.d[0] == 1 && x.d.length == 1) {
        x.s = s;
        return x;
      }
    }
    k = mathpow(+x, yn);
    e = k == 0 || !isFinite(k) ? mathfloor(yn * (Math.log("0." + digitsToString(x.d)) / Math.LN10 + x.e + 1)) : new Ctor(k + "").e;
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
        r = finalise(naturalExponential(y.times(naturalLogarithm(x, e + k)), e), e + 5, 1);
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
  P.toPrecision = function(sd, rm) {
    var str, x = this, Ctor = x.constructor;
    if (sd === void 0) {
      str = finiteToString(x, x.e <= Ctor.toExpNeg || x.e >= Ctor.toExpPos);
    } else {
      checkInt32(sd, 1, MAX_DIGITS);
      if (rm === void 0)
        rm = Ctor.rounding;
      else
        checkInt32(rm, 0, 8);
      x = finalise(new Ctor(x), sd, rm);
      str = finiteToString(x, sd <= x.e || x.e <= Ctor.toExpNeg, sd);
    }
    return x.isNeg() && !x.isZero() ? "-" + str : str;
  };
  P.toSignificantDigits = P.toSD = function(sd, rm) {
    var x = this, Ctor = x.constructor;
    if (sd === void 0) {
      sd = Ctor.precision;
      rm = Ctor.rounding;
    } else {
      checkInt32(sd, 1, MAX_DIGITS);
      if (rm === void 0)
        rm = Ctor.rounding;
      else
        checkInt32(rm, 0, 8);
    }
    return finalise(new Ctor(x), sd, rm);
  };
  P.toString = function() {
    var x = this, Ctor = x.constructor, str = finiteToString(x, x.e <= Ctor.toExpNeg || x.e >= Ctor.toExpPos);
    return x.isNeg() && !x.isZero() ? "-" + str : str;
  };
  P.truncated = P.trunc = function() {
    return finalise(new this.constructor(this), this.e + 1, 1);
  };
  P.valueOf = P.toJSON = function() {
    var x = this, Ctor = x.constructor, str = finiteToString(x, x.e <= Ctor.toExpNeg || x.e >= Ctor.toExpPos);
    return x.isNeg() ? "-" + str : str;
  };
  function digitsToString(d) {
    var i, k, ws, indexOfLastWord = d.length - 1, str = "", w = d[0];
    if (indexOfLastWord > 0) {
      str += w;
      for (i = 1; i < indexOfLastWord; i++) {
        ws = d[i] + "";
        k = LOG_BASE - ws.length;
        if (k)
          str += getZeroString(k);
        str += ws;
      }
      w = d[i];
      ws = w + "";
      k = LOG_BASE - ws.length;
      if (k)
        str += getZeroString(k);
    } else if (w === 0) {
      return "0";
    }
    for (; w % 10 === 0; )
      w /= 10;
    return str + w;
  }
  function checkInt32(i, min2, max2) {
    if (i !== ~~i || i < min2 || i > max2) {
      throw Error(invalidArgument + i);
    }
  }
  function checkRoundingDigits(d, i, rm, repeating) {
    var di, k, r, rd;
    for (k = d[0]; k >= 10; k /= 10)
      --i;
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
        if (i == 0)
          rd = rd / 100 | 0;
        else if (i == 1)
          rd = rd / 10 | 0;
        r = rm < 4 && rd == 99999 || rm > 3 && rd == 49999 || rd == 5e4 || rd == 0;
      } else {
        r = (rm < 4 && rd + 1 == k || rm > 3 && rd + 1 == k / 2) && (d[di + 1] / k / 100 | 0) == mathpow(10, i - 2) - 1 || (rd == k / 2 || rd == 0) && (d[di + 1] / k / 100 | 0) == 0;
      }
    } else {
      if (i < 4) {
        if (i == 0)
          rd = rd / 1e3 | 0;
        else if (i == 1)
          rd = rd / 100 | 0;
        else if (i == 2)
          rd = rd / 10 | 0;
        r = (repeating || rm < 4) && rd == 9999 || !repeating && rm > 3 && rd == 4999;
      } else {
        r = ((repeating || rm < 4) && rd + 1 == k || !repeating && rm > 3 && rd + 1 == k / 2) && (d[di + 1] / k / 1e3 | 0) == mathpow(10, i - 3) - 1;
      }
    }
    return r;
  }
  function convertBase(str, baseIn, baseOut) {
    var j, arr = [0], arrL, i = 0, strL = str.length;
    for (; i < strL; ) {
      for (arrL = arr.length; arrL--; )
        arr[arrL] *= baseIn;
      arr[0] += NUMERALS.indexOf(str.charAt(i++));
      for (j = 0; j < arr.length; j++) {
        if (arr[j] > baseOut - 1) {
          if (arr[j + 1] === void 0)
            arr[j + 1] = 0;
          arr[j + 1] += arr[j] / baseOut | 0;
          arr[j] %= baseOut;
        }
      }
    }
    return arr.reverse();
  }
  function cosine(Ctor, x) {
    var k, len, y;
    if (x.isZero())
      return x;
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
  var divide2 = /* @__PURE__ */ function() {
    function multiplyInteger(x, k, base2) {
      var temp, carry = 0, i = x.length;
      for (x = x.slice(); i--; ) {
        temp = x[i] * k + carry;
        x[i] = temp % base2 | 0;
        carry = temp / base2 | 0;
      }
      if (carry)
        x.unshift(carry);
      return x;
    }
    function compare3(a, b, aL, bL) {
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
    function subtract3(a, b, aL, base2) {
      var i = 0;
      for (; aL--; ) {
        a[aL] -= i;
        i = a[aL] < b[aL] ? 1 : 0;
        a[aL] = i * base2 + a[aL] - b[aL];
      }
      for (; !a[0] && a.length > 1; )
        a.shift();
    }
    return function(x, y, pr, rm, dp, base2) {
      var cmp, e, i, k, logBase, more, prod, prodL, q, qd, rem, remL, rem0, sd, t, xi, xL, yd0, yL, yz, Ctor = x.constructor, sign2 = x.s == y.s ? 1 : -1, xd = x.d, yd = y.d;
      if (!xd || !xd[0] || !yd || !yd[0]) {
        return new Ctor(
          // Return NaN if either NaN, or both Infinity or 0.
          !x.s || !y.s || (xd ? yd && xd[0] == yd[0] : !yd) ? NaN : (
            // Return ±0 if x is 0 or y is ±Infinity, or return ±Infinity as y is 0.
            xd && xd[0] == 0 || !yd ? sign2 * 0 : sign2 / 0
          )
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
      for (i = 0; yd[i] == (xd[i] || 0); i++)
        ;
      if (yd[i] > (xd[i] || 0))
        e--;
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
        sd = sd / logBase + 2 | 0;
        i = 0;
        if (yL == 1) {
          k = 0;
          yd = yd[0];
          sd++;
          for (; (i < xL || k) && sd--; i++) {
            t = k * base2 + (xd[i] || 0);
            qd[i] = t / yd | 0;
            k = t % yd | 0;
          }
          more = k || i < xL;
        } else {
          k = base2 / (yd[0] + 1) | 0;
          if (k > 1) {
            yd = multiplyInteger(yd, k, base2);
            xd = multiplyInteger(xd, k, base2);
            yL = yd.length;
            xL = xd.length;
          }
          xi = yL;
          rem = xd.slice(0, yL);
          remL = rem.length;
          for (; remL < yL; )
            rem[remL++] = 0;
          yz = yd.slice();
          yz.unshift(0);
          yd0 = yd[0];
          if (yd[1] >= base2 / 2)
            ++yd0;
          do {
            k = 0;
            cmp = compare3(yd, rem, yL, remL);
            if (cmp < 0) {
              rem0 = rem[0];
              if (yL != remL)
                rem0 = rem0 * base2 + (rem[1] || 0);
              k = rem0 / yd0 | 0;
              if (k > 1) {
                if (k >= base2)
                  k = base2 - 1;
                prod = multiplyInteger(yd, k, base2);
                prodL = prod.length;
                remL = rem.length;
                cmp = compare3(prod, rem, prodL, remL);
                if (cmp == 1) {
                  k--;
                  subtract3(prod, yL < prodL ? yz : yd, prodL, base2);
                }
              } else {
                if (k == 0)
                  cmp = k = 1;
                prod = yd.slice();
              }
              prodL = prod.length;
              if (prodL < remL)
                prod.unshift(0);
              subtract3(rem, prod, remL, base2);
              if (cmp == -1) {
                remL = rem.length;
                cmp = compare3(yd, rem, yL, remL);
                if (cmp < 1) {
                  k++;
                  subtract3(rem, yL < remL ? yz : yd, remL, base2);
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
        if (!qd[0])
          qd.shift();
      }
      if (logBase == 1) {
        q.e = e;
        inexact = more;
      } else {
        for (i = 1, k = qd[0]; k >= 10; k /= 10)
          i++;
        q.e = i + e * logBase - 1;
        finalise(q, dp ? pr + q.e + 1 : pr, rm, more);
      }
      return q;
    };
  }();
  function finalise(x, sd, rm, isTruncated) {
    var digits, i, j, k, rd, roundUp, w, xd, xdi, Ctor = x.constructor;
    out:
      if (sd != null) {
        xd = x.d;
        if (!xd)
          return x;
        for (digits = 1, k = xd[0]; k >= 10; k /= 10)
          digits++;
        i = sd - digits;
        if (i < 0) {
          i += LOG_BASE;
          j = sd;
          w = xd[xdi = 0];
          rd = w / mathpow(10, digits - j - 1) % 10 | 0;
        } else {
          xdi = Math.ceil((i + 1) / LOG_BASE);
          k = xd.length;
          if (xdi >= k) {
            if (isTruncated) {
              for (; k++ <= xdi; )
                xd.push(0);
              w = rd = 0;
              digits = 1;
              i %= LOG_BASE;
              j = i - LOG_BASE + 1;
            } else {
              break out;
            }
          } else {
            w = k = xd[xdi];
            for (digits = 1; k >= 10; k /= 10)
              digits++;
            i %= LOG_BASE;
            j = i - LOG_BASE + digits;
            rd = j < 0 ? 0 : w / mathpow(10, digits - j - 1) % 10 | 0;
          }
        }
        isTruncated = isTruncated || sd < 0 || xd[xdi + 1] !== void 0 || (j < 0 ? w : w % mathpow(10, digits - j - 1));
        roundUp = rm < 4 ? (rd || isTruncated) && (rm == 0 || rm == (x.s < 0 ? 3 : 2)) : rd > 5 || rd == 5 && (rm == 4 || isTruncated || rm == 6 && // Check whether the digit to the left of the rounding digit is odd.
        (i > 0 ? j > 0 ? w / mathpow(10, digits - j) : 0 : xd[xdi - 1]) % 10 & 1 || rm == (x.s < 0 ? 8 : 7));
        if (sd < 1 || !xd[0]) {
          xd.length = 0;
          if (roundUp) {
            sd -= x.e + 1;
            xd[0] = mathpow(10, (LOG_BASE - sd % LOG_BASE) % LOG_BASE);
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
          xd[xdi] = j > 0 ? (w / mathpow(10, digits - j) % mathpow(10, j) | 0) * k : 0;
        }
        if (roundUp) {
          for (; ; ) {
            if (xdi == 0) {
              for (i = 1, j = xd[0]; j >= 10; j /= 10)
                i++;
              j = xd[0] += k;
              for (k = 1; j >= 10; j /= 10)
                k++;
              if (i != k) {
                x.e++;
                if (xd[0] == BASE)
                  xd[0] = 1;
              }
              break;
            } else {
              xd[xdi] += k;
              if (xd[xdi] != BASE)
                break;
              xd[xdi--] = 0;
              k = 1;
            }
          }
        }
        for (i = xd.length; xd[--i] === 0; )
          xd.pop();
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
    if (!x.isFinite())
      return nonFiniteToString(x);
    var k, e = x.e, str = digitsToString(x.d), len = str.length;
    if (isExp) {
      if (sd && (k = sd - len) > 0) {
        str = str.charAt(0) + "." + str.slice(1) + getZeroString(k);
      } else if (len > 1) {
        str = str.charAt(0) + "." + str.slice(1);
      }
      str = str + (x.e < 0 ? "e" : "e+") + x.e;
    } else if (e < 0) {
      str = "0." + getZeroString(-e - 1) + str;
      if (sd && (k = sd - len) > 0)
        str += getZeroString(k);
    } else if (e >= len) {
      str += getZeroString(e + 1 - len);
      if (sd && (k = sd - e - 1) > 0)
        str = str + "." + getZeroString(k);
    } else {
      if ((k = e + 1) < len)
        str = str.slice(0, k) + "." + str.slice(k);
      if (sd && (k = sd - len) > 0) {
        if (e + 1 === len)
          str += ".";
        str += getZeroString(k);
      }
    }
    return str;
  }
  function getBase10Exponent(digits, e) {
    var w = digits[0];
    for (e *= LOG_BASE; w >= 10; w /= 10)
      e++;
    return e;
  }
  function getLn10(Ctor, sd, pr) {
    if (sd > LN10_PRECISION) {
      external = true;
      if (pr)
        Ctor.precision = pr;
      throw Error(precisionLimitExceeded);
    }
    return finalise(new Ctor(LN10), sd, 1, true);
  }
  function getPi(Ctor, sd, rm) {
    if (sd > PI_PRECISION)
      throw Error(precisionLimitExceeded);
    return finalise(new Ctor(PI), sd, rm, true);
  }
  function getPrecision(digits) {
    var w = digits.length - 1, len = w * LOG_BASE + 1;
    w = digits[w];
    if (w) {
      for (; w % 10 == 0; w /= 10)
        len--;
      for (w = digits[0]; w >= 10; w /= 10)
        len++;
    }
    return len;
  }
  function getZeroString(k) {
    var zs = "";
    for (; k--; )
      zs += "0";
    return zs;
  }
  function intPow(Ctor, x, n, pr) {
    var isTruncated, r = new Ctor(1), k = Math.ceil(pr / LOG_BASE + 4);
    external = false;
    for (; ; ) {
      if (n % 2) {
        r = r.times(x);
        if (truncate(r.d, k))
          isTruncated = true;
      }
      n = mathfloor(n / 2);
      if (n === 0) {
        n = r.d.length - 1;
        if (isTruncated && r.d[n] === 0)
          ++r.d[n];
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
    var y, x = new Ctor(args[0]), i = 0;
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
    var denominator, guard, j, pow2, sum3, t, wpr, rep = 0, i = 0, k = 0, Ctor = x.constructor, rm = Ctor.rounding, pr = Ctor.precision;
    if (!x.d || !x.d[0] || x.e > 17) {
      return new Ctor(x.d ? !x.d[0] ? 1 : x.s < 0 ? 0 : 1 / 0 : x.s ? x.s < 0 ? 0 : x : 0 / 0);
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
    guard = Math.log(mathpow(2, k)) / Math.LN10 * 2 + 5 | 0;
    wpr += guard;
    denominator = pow2 = sum3 = new Ctor(1);
    Ctor.precision = wpr;
    for (; ; ) {
      pow2 = finalise(pow2.times(x), wpr, 1);
      denominator = denominator.times(++i);
      t = sum3.plus(divide2(pow2, denominator, wpr, 1));
      if (digitsToString(t.d).slice(0, wpr) === digitsToString(sum3.d).slice(0, wpr)) {
        j = k;
        while (j--)
          sum3 = finalise(sum3.times(sum3), wpr, 1);
        if (sd == null) {
          if (rep < 3 && checkRoundingDigits(sum3.d, wpr - guard, rm, rep)) {
            Ctor.precision = wpr += 10;
            denominator = pow2 = t = new Ctor(1);
            i = 0;
            rep++;
          } else {
            return finalise(sum3, Ctor.precision = pr, rm, external = true);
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
    var c2, c0, denominator, e, numerator, rep, sum3, t, wpr, x1, x2, n = 1, guard = 10, x = y, xd = x.d, Ctor = x.constructor, rm = Ctor.rounding, pr = Ctor.precision;
    if (x.s < 0 || !xd || !xd[0] || !x.e && xd[0] == 1 && xd.length == 1) {
      return new Ctor(xd && !xd[0] ? -1 / 0 : x.s != 1 ? NaN : xd ? 0 : x);
    }
    if (sd == null) {
      external = false;
      wpr = pr;
    } else {
      wpr = sd;
    }
    Ctor.precision = wpr += guard;
    c2 = digitsToString(xd);
    c0 = c2.charAt(0);
    if (Math.abs(e = x.e) < 15e14) {
      while (c0 < 7 && c0 != 1 || c0 == 1 && c2.charAt(1) > 3) {
        x = x.times(y);
        c2 = digitsToString(x.d);
        c0 = c2.charAt(0);
        n++;
      }
      e = x.e;
      if (c0 > 1) {
        x = new Ctor("0." + c2);
        e++;
      } else {
        x = new Ctor(c0 + "." + c2.slice(1));
      }
    } else {
      t = getLn10(Ctor, wpr + 2, pr).times(e + "");
      x = naturalLogarithm(new Ctor(c0 + "." + c2.slice(1)), wpr - guard).plus(t);
      Ctor.precision = pr;
      return sd == null ? finalise(x, pr, rm, external = true) : x;
    }
    x1 = x;
    sum3 = numerator = x = divide2(x.minus(1), x.plus(1), wpr, 1);
    x2 = finalise(x.times(x), wpr, 1);
    denominator = 3;
    for (; ; ) {
      numerator = finalise(numerator.times(x2), wpr, 1);
      t = sum3.plus(divide2(numerator, new Ctor(denominator), wpr, 1));
      if (digitsToString(t.d).slice(0, wpr) === digitsToString(sum3.d).slice(0, wpr)) {
        sum3 = sum3.times(2);
        if (e !== 0)
          sum3 = sum3.plus(getLn10(Ctor, wpr + 2, pr).times(e + ""));
        sum3 = divide2(sum3, new Ctor(n), wpr, 1);
        if (sd == null) {
          if (checkRoundingDigits(sum3.d, wpr - guard, rm, rep)) {
            Ctor.precision = wpr += guard;
            t = numerator = x = divide2(x1.minus(1), x1.plus(1), wpr, 1);
            x2 = finalise(x.times(x), wpr, 1);
            denominator = rep = 1;
          } else {
            return finalise(sum3, Ctor.precision = pr, rm, external = true);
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
    return String(x.s * x.s / 0);
  }
  function parseDecimal(x, str) {
    var e, i, len;
    if ((e = str.indexOf(".")) > -1)
      str = str.replace(".", "");
    if ((i = str.search(/e/i)) > 0) {
      if (e < 0)
        e = i;
      e += +str.slice(i + 1);
      str = str.substring(0, i);
    } else if (e < 0) {
      e = str.length;
    }
    for (i = 0; str.charCodeAt(i) === 48; i++)
      ;
    for (len = str.length; str.charCodeAt(len - 1) === 48; --len)
      ;
    str = str.slice(i, len);
    if (str) {
      len -= i;
      x.e = e = e - i - 1;
      x.d = [];
      i = (e + 1) % LOG_BASE;
      if (e < 0)
        i += LOG_BASE;
      if (i < len) {
        if (i)
          x.d.push(+str.slice(0, i));
        for (len -= LOG_BASE; i < len; )
          x.d.push(+str.slice(i, i += LOG_BASE));
        str = str.slice(i);
        i = LOG_BASE - str.length;
      } else {
        i -= len;
      }
      for (; i--; )
        str += "0";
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
      if (isDecimal.test(str))
        return parseDecimal(x, str);
    } else if (str === "Infinity" || str === "NaN") {
      if (!+str)
        x.s = NaN;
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
    for (i = xe; xd[i] === 0; --i)
      xd.pop();
    if (i < 0)
      return new Ctor(x.s * 0);
    x.e = getBase10Exponent(xd, xe);
    x.d = xd;
    external = false;
    if (isFloat)
      x = divide2(x, divisor, len * 4);
    if (p)
      x = x.times(Math.abs(p) < 54 ? mathpow(2, p) : Decimal.pow(2, p));
    external = true;
    return x;
  }
  function sine(Ctor, x) {
    var k, len = x.d.length;
    if (len < 3) {
      return x.isZero() ? x : taylorSeries(Ctor, 2, x, x);
    }
    k = 1.4 * Math.sqrt(len);
    k = k > 16 ? 16 : k | 0;
    x = x.times(1 / tinyPow(5, k));
    x = taylorSeries(Ctor, 2, x, x);
    var sin2_x, d5 = new Ctor(5), d16 = new Ctor(16), d20 = new Ctor(20);
    for (; k--; ) {
      sin2_x = x.times(x);
      x = x.times(d5.plus(sin2_x.times(d16.times(sin2_x).minus(d20))));
    }
    return x;
  }
  function taylorSeries(Ctor, n, x, y, isHyperbolic) {
    var j, t, u, x2, i = 1, pr = Ctor.precision, k = Math.ceil(pr / LOG_BASE);
    external = false;
    x2 = x.times(x);
    u = new Ctor(y);
    for (; ; ) {
      t = divide2(u.times(x2), new Ctor(n++ * n++), pr, 1);
      u = isHyperbolic ? y.plus(t) : y.minus(t);
      y = divide2(t.times(x2), new Ctor(n++ * n++), pr, 1);
      t = u.plus(y);
      if (t.d[k] !== void 0) {
        for (j = k; t.d[j] === u.d[j] && j--; )
          ;
        if (j == -1)
          break;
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
    while (--e)
      n *= b;
    return n;
  }
  function toLessThanHalfPi(Ctor, x) {
    var t, isNeg = x.s < 0, pi = getPi(Ctor, Ctor.precision, 1), halfPi = pi.times(0.5);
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
        quadrant = isOdd(t) ? isNeg ? 2 : 3 : isNeg ? 4 : 1;
        return x;
      }
      quadrant = isOdd(t) ? isNeg ? 1 : 4 : isNeg ? 3 : 2;
    }
    return x.minus(pi).abs();
  }
  function toStringBinary(x, baseOut, sd, rm) {
    var base2, e, i, k, len, roundUp, str, xd, y, Ctor = x.constructor, isExp = sd !== void 0;
    if (isExp) {
      checkInt32(sd, 1, MAX_DIGITS);
      if (rm === void 0)
        rm = Ctor.rounding;
      else
        checkInt32(rm, 0, 8);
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
      for (; xd[--len] == 0; )
        xd.pop();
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
        roundUp = rm < 4 ? (i !== void 0 || roundUp) && (rm === 0 || rm === (x.s < 0 ? 3 : 2)) : i > k || i === k && (rm === 4 || roundUp || rm === 6 && xd[sd - 1] & 1 || rm === (x.s < 0 ? 8 : 7));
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
        for (len = xd.length; !xd[len - 1]; --len)
          ;
        for (i = 0, str = ""; i < len; i++)
          str += NUMERALS.charAt(xd[i]);
        if (isExp) {
          if (len > 1) {
            if (baseOut == 16 || baseOut == 8) {
              i = baseOut == 16 ? 4 : 3;
              for (--len; len % i; len++)
                str += "0";
              xd = convertBase(str, base2, baseOut);
              for (len = xd.length; !xd[len - 1]; --len)
                ;
              for (i = 1, str = "1."; i < len; i++)
                str += NUMERALS.charAt(xd[i]);
            } else {
              str = str.charAt(0) + "." + str.slice(1);
            }
          }
          str = str + (e < 0 ? "p" : "p+") + e;
        } else if (e < 0) {
          for (; ++e; )
            str = "0" + str;
          str = "0." + str;
        } else {
          if (++e > len)
            for (e -= len; e--; )
              str += "0";
          else if (e < len)
            str = str.slice(0, e) + "." + str.slice(e);
        }
      }
      str = (baseOut == 16 ? "0x" : baseOut == 2 ? "0b" : baseOut == 8 ? "0o" : "") + str;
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
    var r, pr = this.precision, rm = this.rounding, wpr = pr + 4;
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
    return finalise(x = new this(x), x.e + 1, 2);
  }
  function clamp(x, min2, max2) {
    return new this(x).clamp(min2, max2);
  }
  function config(obj) {
    if (!obj || typeof obj !== "object")
      throw Error(decimalError + "Object expected");
    var i, p, v, useDefaults = obj.defaults === true, ps = [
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
      9
    ];
    for (i = 0; i < ps.length; i += 3) {
      if (p = ps[i], useDefaults)
        this[p] = DEFAULTS[p];
      if ((v = obj[p]) !== void 0) {
        if (mathfloor(v) === v && v >= ps[i + 1] && v <= ps[i + 2])
          this[p] = v;
        else
          throw Error(invalidArgument + p + ": " + v);
      }
    }
    if (p = "crypto", useDefaults)
      this[p] = DEFAULTS[p];
    if ((v = obj[p]) !== void 0) {
      if (v === true || v === false || v === 0 || v === 1) {
        if (v) {
          if (typeof crypto != "undefined" && crypto && (crypto.getRandomValues || crypto.randomBytes)) {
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
      var e, i2, t, x = this;
      if (!(x instanceof Decimal2))
        return new Decimal2(v);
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
          for (e = 0, i2 = v; i2 >= 10; i2 /= 10)
            e++;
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
          if (!v)
            x.s = NaN;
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
        if (i2 === 43)
          v = v.slice(1);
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
    if (obj === void 0)
      obj = {};
    if (obj) {
      if (obj.defaults !== true) {
        ps = ["precision", "rounding", "toExpNeg", "toExpPos", "maxE", "minE", "modulo", "crypto"];
        for (i = 0; i < ps.length; )
          if (!obj.hasOwnProperty(p = ps[i++]))
            obj[p] = this[p];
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
    return finalise(x = new this(x), x.e + 1, 3);
  }
  function hypot() {
    var i, n, t = new this(0);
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
    return obj instanceof Decimal || obj && obj.toStringTag === tag || false;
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
    var d, e, k, n, i = 0, r = new this(1), rd = [];
    if (sd === void 0)
      sd = this.precision;
    else
      checkInt32(sd, 1, MAX_DIGITS);
    k = Math.ceil(sd / LOG_BASE);
    if (!this.crypto) {
      for (; i < k; )
        rd[i++] = Math.random() * 1e7 | 0;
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
      d = crypto.randomBytes(k *= 4);
      for (; i < k; ) {
        n = d[i] + (d[i + 1] << 8) + (d[i + 2] << 16) + ((d[i + 3] & 127) << 24);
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
      rd[i] = (k / n | 0) * n;
    }
    for (; rd[i] === 0; i--)
      rd.pop();
    if (i < 0) {
      e = 0;
      rd = [0];
    } else {
      e = -1;
      for (; rd[0] === 0; e -= LOG_BASE)
        rd.shift();
      for (k = 1, n = rd[0]; n >= 10; n /= 10)
        k++;
      if (k < LOG_BASE)
        e -= LOG_BASE - k;
    }
    r.e = e;
    r.d = rd;
    return r;
  }
  function round(x) {
    return finalise(x = new this(x), x.e + 1, this.rounding);
  }
  function sign(x) {
    x = new this(x);
    return x.d ? x.d[0] ? x.s : 0 * x.s : x.s || NaN;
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
    var i = 0, args = arguments, x = new this(args[i]);
    external = false;
    for (; x.s && ++i < args.length; )
      x = x.plus(args[i]);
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
    return finalise(x = new this(x), x.e + 1, 1);
  }
  P[Symbol.for("nodejs.util.inspect.custom")] = P.toString;
  P[Symbol.toStringTag] = "Decimal";
  var Decimal = P.constructor = clone(DEFAULTS);
  LN10 = new Decimal(LN10);
  PI = new Decimal(PI);

  // src/calculus/rational.ts
  function gcd(a, b) {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y !== 0n)
      [x, y] = [y, x % y];
    return x;
  }
  function rational(n, d = 1n) {
    if (d === 0n)
      throw new Error("A rational cannot have a zero denominator.");
    if (d < 0n)
      [n, d] = [-n, -d];
    const g = gcd(n, d);
    return g === 0n ? { n: 0n, d: 1n } : { n: n / g, d: d / g };
  }
  var ZERO = rational(0n);
  var ONE = rational(1n);
  var isZero = (q) => q.n === 0n;
  var isOne = (q) => q.n === 1n && q.d === 1n;
  var isInteger = (q) => q.d === 1n;
  var isNegative = (q) => q.n < 0n;
  var add3 = (a, b) => rational(a.n * b.d + b.n * a.d, a.d * b.d);
  var subtract2 = (a, b) => rational(a.n * b.d - b.n * a.d, a.d * b.d);
  var multiply2 = (a, b) => rational(a.n * b.n, a.d * b.d);
  var negate = (a) => ({ n: -a.n, d: a.d });
  function divide3(a, b) {
    if (isZero(b))
      throw new Error("Division by zero.");
    return rational(a.n * b.d, a.d * b.n);
  }
  var equals = (a, b) => a.n === b.n && a.d === b.d;
  var compare = (a, b) => {
    const left = a.n * b.d;
    const right = b.n * a.d;
    return left < right ? -1 : left > right ? 1 : 0;
  };
  var toNumber = (q) => Number(q.n) / Number(q.d);
  function fromNumber(value) {
    if (!Number.isFinite(value))
      return void 0;
    if (Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER)
      return rational(BigInt(value));
    const text3 = String(value);
    const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text3);
    if (!match)
      return void 0;
    const [, sign2, whole, decimals = ""] = match;
    const scale = 10n ** BigInt(decimals.length);
    const magnitude = BigInt(whole) * scale + BigInt(decimals || "0");
    return rational(sign2 === "-" ? -magnitude : magnitude, scale);
  }
  function toLatex2(q) {
    if (isInteger(q))
      return String(q.n);
    const sign2 = q.n < 0n ? "-" : "";
    const magnitude = q.n < 0n ? -q.n : q.n;
    return `${sign2}\\frac{${magnitude}}{${q.d}}`;
  }

  // src/calculus/field.ts
  var RATIONALS = {
    key: "Q",
    zero: ZERO,
    one: ONE,
    of: (value) => value,
    add: add3,
    subtract: subtract2,
    multiply: multiply2,
    divide: divide3,
    negate,
    isZero,
    equals,
    sign: (a) => a.n < 0n ? -1 : a.n > 0n ? 1 : 0,
    sqrt: exactSquareRoot,
    asRational: (a) => a,
    toNode: rationalNode2,
    toNumber
  };
  function rationalNode2(value) {
    const magnitude = value.n < 0n ? -value.n : value.n;
    const body = value.d === 1n ? number2(Number(magnitude)) : divide(number2(Number(magnitude)), number2(Number(value.d)));
    return value.n < 0n ? negative2(body) : body;
  }
  function exactSquareRoot(value) {
    if (isNegative(value))
      return void 0;
    const n = integerSquareRoot(value.n);
    const d = integerSquareRoot(value.d);
    if (n === void 0 || d === void 0)
      return void 0;
    return rational(n, d);
  }
  function integerSquareRoot(value) {
    if (value < 0n)
      return void 0;
    if (value < 2n)
      return value;
    let low = 1n;
    let high = value;
    while (low <= high) {
      const middle = (low + high) / 2n;
      const square2 = middle * middle;
      if (square2 === value)
        return middle;
      if (square2 < value)
        low = middle + 1n;
      else
        high = middle - 1n;
    }
    return void 0;
  }
  var SQUAREFREE_LIMIT = 10n ** 12n;
  function surd(value) {
    if (!(value.n > 0n))
      return void 0;
    const radicand = value.n * value.d;
    if (radicand > SQUAREFREE_LIMIT)
      return void 0;
    let inside = radicand;
    let outside = 1n;
    for (let p = 2n; p * p <= inside; p += 1n) {
      while (inside % (p * p) === 0n) {
        inside /= p * p;
        outside *= p;
      }
    }
    return { outside: rational(outside, value.d), inside };
  }
  function scaledRoot(coefficient, inside) {
    if (inside === 1n)
      return rationalNode2(coefficient);
    const root = call("sqrt", number2(Number(inside)));
    const magnitude = coefficient.n < 0n ? -coefficient.n : coefficient.n;
    const top = magnitude === 1n ? root : multiply(number2(Number(magnitude)), root);
    const body = coefficient.d === 1n ? top : divide(top, number2(Number(coefficient.d)));
    return coefficient.n < 0n ? negative2(body) : body;
  }
  function quadraticField(d) {
    if (d < 2n)
      throw new Error("A quadratic field needs a squarefree d > 1.");
    const D = rational(d);
    const make = (a, b) => ({ a, b });
    const zero = make(ZERO, ZERO);
    const one = make(ONE, ZERO);
    const isZero4 = (x) => isZero(x.a) && isZero(x.b);
    const qSign = (q) => q.n < 0n ? -1 : q.n > 0n ? 1 : 0;
    const sign2 = (x) => {
      const sa = qSign(x.a);
      const sb = qSign(x.b);
      if (sb === 0)
        return sa;
      if (sa === 0 || sa === sb)
        return sb;
      const compare3 = compare(
        multiply2(x.a, x.a),
        multiply2(D, multiply2(x.b, x.b))
      );
      return compare3 > 0 ? sa : sb;
    };
    const field = {
      key: `Q(sqrt ${d})`,
      zero,
      one,
      of: (value) => make(value, ZERO),
      add: (x, y) => make(add3(x.a, y.a), add3(x.b, y.b)),
      subtract: (x, y) => make(subtract2(x.a, y.a), subtract2(x.b, y.b)),
      multiply: (x, y) => make(
        add3(multiply2(x.a, y.a), multiply2(D, multiply2(x.b, y.b))),
        add3(multiply2(x.a, y.b), multiply2(x.b, y.a))
      ),
      divide: (x, y) => {
        const norm = subtract2(
          multiply2(y.a, y.a),
          multiply2(D, multiply2(y.b, y.b))
        );
        const top = field.multiply(x, make(y.a, negate(y.b)));
        return make(divide3(top.a, norm), divide3(top.b, norm));
      },
      negate: (x) => make(negate(x.a), negate(x.b)),
      isZero: isZero4,
      equals: (x, y) => equals(x.a, y.a) && equals(x.b, y.b),
      sign: sign2,
      sqrt: (x) => {
        if (isZero4(x))
          return zero;
        if (sign2(x) < 0)
          return void 0;
        if (isZero(x.b)) {
          const plain = exactSquareRoot(x.a);
          if (plain !== void 0)
            return make(plain, ZERO);
          const over = exactSquareRoot(divide3(x.a, D));
          return over === void 0 ? void 0 : make(ZERO, over);
        }
        const disc = exactSquareRoot(
          subtract2(multiply2(x.a, x.a), multiply2(D, multiply2(x.b, x.b)))
        );
        if (disc === void 0)
          return void 0;
        const half = rational(1n, 2n);
        for (const P2 of [
          multiply2(half, add3(x.a, disc)),
          multiply2(half, subtract2(x.a, disc))
        ]) {
          const p = exactSquareRoot(P2);
          if (p === void 0 || isZero(p))
            continue;
          const root = make(p, divide3(x.b, multiply2(rational(2n), p)));
          if (!field.equals(field.multiply(root, root), x))
            continue;
          return sign2(root) < 0 ? field.negate(root) : root;
        }
        return void 0;
      },
      asRational: (x) => isZero(x.b) ? x.a : void 0,
      toNode: (x) => {
        if (isZero(x.b))
          return rationalNode2(x.a);
        const irrational = scaledRoot(x.b, d);
        if (isZero(x.a))
          return irrational;
        return isNegative(x.b) ? subtract(rationalNode2(x.a), scaledRoot(negate(x.b), d)) : add(rationalNode2(x.a), irrational);
      },
      toNumber: (x) => toNumber(x.a) + toNumber(x.b) * Math.sqrt(Number(d))
    };
    return field;
  }

  // src/calculus/factor.ts
  var KRONECKER_BUDGET = 2e5;
  var MAX_FACTOR_DEGREE = 8;
  function trim2(p) {
    const out = [...p];
    while (out.length > 1 && isZero(out[out.length - 1]))
      out.pop();
    return out.length === 0 ? [ZERO] : out;
  }
  var degree = (p) => trim2(p).length - 1;
  var isZero2 = (p) => trim2(p).every(isZero);
  function multiply3(a, b) {
    const out = new Array(a.length + b.length - 1).fill(ZERO);
    for (let i = 0; i < a.length; i += 1)
      for (let j = 0; j < b.length; j += 1)
        out[i + j] = add3(out[i + j], multiply2(a[i], b[j]));
    return trim2(out);
  }
  function divide4(a, b) {
    const remainder = [...trim2(a)];
    const divisor = trim2(b);
    const d = degree(divisor);
    const quotient2 = new Array(
      Math.max(1, remainder.length - d)
    ).fill(ZERO);
    for (let i = remainder.length - 1; i >= d; i -= 1) {
      if (isZero(remainder[i]))
        continue;
      const factor = divide3(remainder[i], divisor[d]);
      quotient2[i - d] = factor;
      for (let j = 0; j <= d; j += 1)
        remainder[i - d + j] = subtract2(
          remainder[i - d + j],
          multiply2(factor, divisor[j])
        );
    }
    return { quotient: trim2(quotient2), remainder: trim2(remainder) };
  }
  function monic(p) {
    const t = trim2(p);
    const lead = t[t.length - 1];
    return t.map((c2) => divide3(c2, lead));
  }
  function gcd2(a, b) {
    let x = trim2(a);
    let y = trim2(b);
    while (!isZero2(y))
      [x, y] = [y, divide4(x, y).remainder];
    return monic(x);
  }
  function derivative2(p) {
    const out = p.slice(1).map((c2, i) => multiply2(c2, rational(BigInt(i + 1))));
    return out.length === 0 ? [ZERO] : trim2(out);
  }
  var isOne2 = (p) => degree(p) === 0;
  function squarefree(f) {
    const F = monic(f);
    if (degree(F) < 1)
      return [];
    let c2 = gcd2(F, derivative2(F));
    let w = divide4(F, c2).quotient;
    const out = [];
    for (let i = 1; !isOne2(w); i += 1) {
      const y = gcd2(w, c2);
      const z = divide4(w, y).quotient;
      if (!isOne2(z))
        out.push([monic(z), i]);
      w = y;
      c2 = divide4(c2, y).quotient;
    }
    return out;
  }
  function bigAbs(n) {
    return n < 0n ? -n : n;
  }
  function bigGcd(a, b) {
    let x = bigAbs(a);
    let y = bigAbs(b);
    while (y !== 0n)
      [x, y] = [y, x % y];
    return x;
  }
  function primitiveInteger(p) {
    let lcm3 = 1n;
    for (const c2 of p)
      lcm3 = lcm3 / bigGcd(lcm3, c2.d) * c2.d;
    const ints = p.map((c2) => c2.n * lcm3 / c2.d);
    let content = 0n;
    for (const c2 of ints)
      content = bigGcd(content, c2);
    if (content === 0n)
      content = 1n;
    const sign2 = ints[ints.length - 1] < 0n ? -1n : 1n;
    return ints.map((c2) => sign2 * c2 / content);
  }
  function evaluateInt(p, x) {
    let total = 0n;
    for (let i = p.length - 1; i >= 0; i -= 1)
      total = total * x + p[i];
    return total;
  }
  function positiveDivisors(n) {
    const value = bigAbs(n);
    if (value > 10n ** 9n)
      return void 0;
    const out = [];
    for (let i = 1n; i * i <= value; i += 1n) {
      if (value % i === 0n) {
        out.push(i);
        if (i * i !== value)
          out.push(value / i);
      }
    }
    return out;
  }
  function interpolate(xs, ys) {
    let result = [ZERO];
    for (let i = 0; i < xs.length; i += 1) {
      let basis = [ONE];
      let denominator = ONE;
      for (let j = 0; j < xs.length; j += 1) {
        if (i === j)
          continue;
        basis = multiply3(basis, [rational(-xs[j]), ONE]);
        denominator = multiply2(denominator, rational(xs[i] - xs[j]));
      }
      const scale = divide3(rational(ys[i]), denominator);
      const term = basis.map((c2) => multiply2(c2, scale));
      const length = Math.max(result.length, term.length);
      const sum3 = [];
      for (let k = 0; k < length; k += 1)
        sum3.push(add3(result[k] ?? ZERO, term[k] ?? ZERO));
      result = trim2(sum3);
    }
    return result;
  }
  var Budget = class {
    constructor() {
      this.remaining = KRONECKER_BUDGET;
    }
    tick() {
      this.remaining -= 1;
      return this.remaining >= 0;
    }
  };
  function kronecker(f, budget) {
    const F = primitiveInteger(f);
    const n = F.length - 1;
    if (n <= 1)
      return [monic(f)];
    const candidates = [];
    for (let x = -12n; x <= 12n; x += 1n) {
      const value = evaluateInt(F, x);
      if (value !== 0n)
        candidates.push({ x, value });
    }
    candidates.sort((a, b) => bigAbs(a.value) < bigAbs(b.value) ? -1 : 1);
    for (let k = 1; k <= Math.floor(n / 2); k += 1) {
      const points = candidates.slice(0, k + 1);
      if (points.length < k + 1)
        return void 0;
      const values = [];
      for (let i = 0; i < points.length; i += 1) {
        const divisors2 = positiveDivisors(points[i].value);
        if (divisors2 === void 0)
          return void 0;
        values.push(
          i === 0 ? divisors2 : [...divisors2, ...divisors2.map((d) => -d)]
        );
      }
      const xs = points.map((p) => p.x);
      const indices = new Array(k + 1).fill(0);
      for (; ; ) {
        if (!budget.tick())
          return void 0;
        const h = interpolate(
          xs,
          indices.map((index, i) => values[i][index])
        );
        if (degree(h) === k) {
          const { quotient: quotient2, remainder } = divide4(f, h);
          if (isZero2(remainder)) {
            const left = kronecker(monic(h), budget);
            const right = kronecker(monic(quotient2), budget);
            if (left === void 0 || right === void 0)
              return void 0;
            return [...left, ...right];
          }
        }
        let position = 0;
        while (position <= k) {
          indices[position] += 1;
          if (indices[position] < values[position].length)
            break;
          indices[position] = 0;
          position += 1;
        }
        if (position > k)
          break;
      }
    }
    return [monic(f)];
  }
  function factorOverQ(f) {
    if (degree(f) > MAX_FACTOR_DEGREE)
      return void 0;
    const budget = new Budget();
    const out = [];
    for (const [layer, multiplicity] of squarefree(f)) {
      const factors = kronecker(layer, budget);
      if (factors === void 0)
        return void 0;
      for (const factor of factors)
        for (let i = 0; i < multiplicity; i += 1)
          out.push(factor);
    }
    return out;
  }

  // src/calculus/partialFractions.ts
  var COEFFICIENT_LIMIT = 10n ** 12n;
  var MAX_DEGREE = 8;
  function trim3(F, poly) {
    const out = [...poly];
    while (out.length > 1 && F.isZero(out[out.length - 1]))
      out.pop();
    return out.length === 0 ? [F.zero] : out;
  }
  var degreeOf = (F, poly) => trim3(F, poly).length - 1;
  var isZeroPoly = (F, poly) => trim3(F, poly).every((value) => F.isZero(value));
  function polyMultiply(F, a, b) {
    const out = new Array(a.length + b.length - 1).fill(F.zero);
    for (let i = 0; i < a.length; i += 1) {
      for (let j = 0; j < b.length; j += 1) {
        out[i + j] = F.add(out[i + j], F.multiply(a[i], b[j]));
      }
    }
    return trim3(F, out);
  }
  function polyDivide(F, a, b) {
    const remainder = [...trim3(F, a)];
    const divisor = trim3(F, b);
    const d = degreeOf(F, divisor);
    const leading = divisor[d];
    const quotient2 = new Array(
      Math.max(1, remainder.length - d)
    ).fill(F.zero);
    for (let i = remainder.length - 1; i >= d; i -= 1) {
      if (F.isZero(remainder[i]))
        continue;
      const factor = F.divide(remainder[i], leading);
      quotient2[i - d] = factor;
      for (let j = 0; j <= d; j += 1) {
        remainder[i - d + j] = F.subtract(
          remainder[i - d + j],
          F.multiply(factor, divisor[j])
        );
      }
    }
    return { quotient: trim3(F, quotient2), remainder: trim3(F, remainder) };
  }
  function polyGcd(F, a, b) {
    let x = trim3(F, a);
    let y = trim3(F, b);
    while (!isZeroPoly(F, y))
      [x, y] = [y, polyDivide(F, x, y).remainder];
    const leading = x[degreeOf(F, x)];
    return x.map((value) => F.divide(value, leading));
  }
  function evaluatePoly(F, poly, at) {
    let total = F.zero;
    for (let i = poly.length - 1; i >= 0; i -= 1)
      total = F.add(F.multiply(total, at), poly[i]);
    return total;
  }
  function shiftPoly(F, poly, shift) {
    let total = [F.zero];
    for (let i = poly.length - 1; i >= 0; i -= 1) {
      total = polyMultiply(F, total, [shift, F.one]);
      total[0] = F.add(total[0], poly[i]);
    }
    return trim3(F, total);
  }
  var lift = (F, poly) => poly.map((value) => F.of(value));
  function factorise(poly) {
    const F = RATIONALS;
    let current = trim3(F, poly);
    const degree2 = degreeOf(F, current);
    if (degree2 < 1 || degree2 > MAX_DEGREE)
      return void 0;
    const leading = current[degree2];
    current = current.map((value) => divide3(value, leading));
    const roots = [];
    while (degreeOf(F, current) > 2) {
      const root = rationalRoot(current);
      if (root === void 0)
        break;
      roots.push(root);
      current = polyDivide(F, current, [negate(root), ONE]).quotient;
    }
    const rest = degreeOf(F, current);
    const irreducible = rest <= 2 ? [current] : factorOverQ(current);
    if (irreducible === void 0)
      return void 0;
    let field = RATIONALS;
    const rationalPairs = [];
    const fieldPairs = [];
    for (const factor of irreducible) {
      const d = degreeOf(F, factor);
      if (d === 0)
        continue;
      if (d === 1) {
        roots.push(negate(divide3(factor[0], factor[1])));
        continue;
      }
      if (d === 2) {
        rationalPairs.push([factor[1], factor[0]]);
        continue;
      }
      if (d !== 4)
        return void 0;
      const split2 = splitQuartic(factor);
      if (split2 === void 0)
        return void 0;
      if (split2.field.key !== "Q") {
        if (field.key !== "Q" && field.key !== split2.field.key)
          return void 0;
        ({ field } = split2);
      }
      fieldPairs.push(...split2.pairs);
    }
    const G = field;
    const pairs = [
      ...rationalPairs.map(
        ([b, c2]) => [G.of(b), G.of(c2)]
      ),
      ...fieldPairs.map(
        ([b, c2]) => [liftInto(G, b), liftInto(G, c2)]
      )
    ];
    return assemble(G, leading, roots, pairs, poly);
  }
  function liftInto(G, value) {
    const v = value;
    return typeof v.n === "bigint" && typeof v.d === "bigint" ? G.of(value) : value;
  }
  function assemble(F, leading, roots, pairs, original) {
    const factors = [];
    const addFactor = (factor) => {
      const existing = factors.find((other) => sameFactor(F, other, factor));
      if (existing === void 0)
        factors.push(factor);
      else
        existing.multiplicity += factor.multiplicity;
    };
    for (const root of roots)
      addFactor({ kind: "linear", root: F.of(root), multiplicity: 1 });
    for (const [b, c2] of pairs) {
      const discriminant = F.subtract(
        F.multiply(b, b),
        F.multiply(F.of(rational(4n)), c2)
      );
      const root = F.sqrt(discriminant);
      if (root === void 0) {
        addFactor({ kind: "quadratic", b, c: c2, multiplicity: 1 });
        continue;
      }
      const half = F.of(rational(1n, 2n));
      for (const signed of [F.negate(root), root]) {
        addFactor({
          kind: "linear",
          root: F.multiply(half, F.add(F.negate(b), signed)),
          multiplicity: 1
        });
      }
    }
    let product2 = [F.of(leading)];
    for (const factor of factors) {
      for (let i = 0; i < factor.multiplicity; i += 1)
        product2 = polyMultiply(F, product2, factorPoly(F, factor));
    }
    const expected = lift(F, trim3(RATIONALS, original));
    if (product2.length !== expected.length)
      return void 0;
    if (!product2.every((value, i) => F.equals(value, expected[i])))
      return void 0;
    return {
      field: F,
      leading: F.of(leading),
      factors
    };
  }
  function factorPoly(F, factor) {
    return factor.kind === "linear" ? [F.negate(factor.root), F.one] : [factor.c, factor.b, F.one];
  }
  function sameFactor(F, a, b) {
    if (a.kind === "linear" && b.kind === "linear")
      return F.equals(a.root, b.root);
    if (a.kind === "quadratic" && b.kind === "quadratic")
      return F.equals(a.b, b.b) && F.equals(a.c, b.c);
    return false;
  }
  function splitQuartic(monic2) {
    const F = RATIONALS;
    const shift = divide3(monic2[3], rational(4n));
    const depressed = shiftPoly(F, monic2, negate(shift));
    const [s, r, q] = depressed;
    const resolvent = [
      negate(multiply2(r, r)),
      subtract2(multiply2(q, q), multiply2(rational(4n), s)),
      multiply2(rational(2n), q),
      ONE
    ];
    const candidates = allRationalRoots(resolvent);
    const ranked = [...candidates].sort(
      (x, y) => rank(x, r, q, s) - rank(y, r, q, s)
    );
    for (const A of ranked) {
      const found = pairsFor(A, q, r, s);
      if (found === void 0)
        continue;
      const { field, pairs } = found;
      const G = field;
      const k = G.of(shift);
      const shifted = pairs.map(
        ([alpha, beta2]) => [
          G.add(alpha, G.multiply(G.of(rational(2n)), k)),
          G.add(G.add(beta2, G.multiply(alpha, k)), G.multiply(k, k))
        ]
      );
      return { field, pairs: shifted };
    }
    return void 0;
  }
  function rank(A, r, q, s) {
    if (isNegative(A))
      return 3;
    if (isZero(A)) {
      if (!isZero(r))
        return 3;
      const disc = subtract2(multiply2(q, q), multiply2(rational(4n), s));
      if (isNegative(disc))
        return 3;
      return RATIONALS.sqrt(disc) === void 0 ? 1 : 0;
    }
    return RATIONALS.sqrt(A) === void 0 ? 1 : 0;
  }
  function pairsFor(A, q, r, s) {
    if (isNegative(A))
      return void 0;
    const half = rational(1n, 2n);
    if (isZero(A)) {
      if (!isZero(r))
        return void 0;
      const disc = subtract2(multiply2(q, q), multiply2(rational(4n), s));
      if (isNegative(disc))
        return void 0;
      const root2 = rootIn(disc);
      if (root2 === void 0)
        return void 0;
      const G2 = root2.field;
      const qq = G2.of(q);
      const b2 = G2.multiply(G2.of(half), G2.subtract(qq, root2.value));
      const d2 = G2.multiply(G2.of(half), G2.add(qq, root2.value));
      return {
        field: G2,
        pairs: [
          [G2.zero, b2],
          [G2.zero, d2]
        ]
      };
    }
    const root = rootIn(A);
    if (root === void 0)
      return void 0;
    const G = root.field;
    const a = root.value;
    const base2 = G.of(add3(q, A));
    const skew = G.divide(G.of(r), a);
    const b = G.multiply(G.of(half), G.subtract(base2, skew));
    const d = G.multiply(G.of(half), G.add(base2, skew));
    return {
      field: G,
      pairs: [
        [a, b],
        [G.negate(a), d]
      ]
    };
  }
  function rootIn(value) {
    const plain = RATIONALS.sqrt(value);
    if (plain !== void 0)
      return { field: RATIONALS, value: plain };
    const found = surd(value);
    if (found === void 0)
      return void 0;
    const G = quadraticField(found.inside);
    return {
      field: G,
      value: { a: ZERO, b: found.outside }
    };
  }
  function allRationalRoots(poly) {
    const out = [];
    let current = trim3(RATIONALS, poly);
    while (degreeOf(RATIONALS, current) >= 1) {
      if (degreeOf(RATIONALS, current) === 1) {
        out.push(negate(divide3(current[0], current[1])));
        break;
      }
      if (degreeOf(RATIONALS, current) === 2) {
        const [c2, b, a] = current;
        const disc = subtract2(
          multiply2(b, b),
          multiply2(rational(4n), multiply2(a, c2))
        );
        const root2 = RATIONALS.sqrt(disc);
        if (root2 !== void 0) {
          const twice = multiply2(rational(2n), a);
          out.push(divide3(subtract2(negate(b), root2), twice));
          out.push(divide3(add3(negate(b), root2), twice));
        }
        break;
      }
      const root = rationalRoot(current);
      if (root === void 0)
        break;
      out.push(root);
      current = polyDivide(RATIONALS, current, [negate(root), ONE]).quotient;
    }
    return out.filter(
      (value, index) => out.findIndex((other) => equals(other, value)) === index
    );
  }
  function rationalRoot(poly) {
    const cleared = clearDenominators(poly);
    if (cleared === void 0)
      return void 0;
    const degree2 = degreeOf(RATIONALS, cleared);
    if (isZero(cleared[0]))
      return ZERO;
    const constant2 = cleared[0].n < 0n ? -cleared[0].n : cleared[0].n;
    const leading = cleared[degree2].n < 0n ? -cleared[degree2].n : cleared[degree2].n;
    for (const p of divisors(constant2)) {
      for (const q of divisors(leading)) {
        for (const sign2 of [1n, -1n]) {
          const candidate = rational(sign2 * p, q);
          if (isZero(evaluatePoly(RATIONALS, cleared, candidate)))
            return candidate;
        }
      }
    }
    return void 0;
  }
  function clearDenominators(poly) {
    let multiplier = 1n;
    for (const value of poly) {
      multiplier = lcm(multiplier, value.d);
      if (multiplier > COEFFICIENT_LIMIT)
        return void 0;
    }
    const out = poly.map((value) => multiply2(value, rational(multiplier)));
    for (const value of out) {
      if (value.n > COEFFICIENT_LIMIT || -value.n > COEFFICIENT_LIMIT)
        return void 0;
    }
    return out;
  }
  function lcm(a, b) {
    return a / gcd3(a, b) * b;
  }
  function gcd3(a, b) {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y !== 0n)
      [x, y] = [y, x % y];
    return x;
  }
  function divisors(value) {
    if (value === 0n)
      return [1n];
    const out = [];
    for (let i = 1n; i * i <= value && i <= 100000n; i += 1n) {
      if (value % i === 0n) {
        out.push(i);
        if (i * i !== value)
          out.push(value / i);
      }
    }
    return out.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  }
  function decompose(F, numerator, factors, denominator) {
    const columns = [];
    for (const factor of factors) {
      const base2 = factorPoly(F, factor);
      for (let at = 1; at <= factor.multiplicity; at += 1) {
        let divisorPower = [F.one];
        for (let i = 0; i < at; i += 1)
          divisorPower = polyMultiply(F, divisorPower, base2);
        const { quotient: quotient2, remainder } = polyDivide(F, denominator, divisorPower);
        if (!isZeroPoly(F, remainder))
          return void 0;
        columns.push({ piece: { factor, at }, multiplier: quotient2 });
        if (factor.kind === "quadratic") {
          columns.push({
            piece: { factor, at },
            multiplier: polyMultiply(F, [F.zero, F.one], quotient2)
          });
        }
      }
    }
    const size = degreeOf(F, denominator);
    if (columns.length !== size)
      return void 0;
    const matrix = [];
    for (let row = 0; row < size; row += 1) {
      const line2 = [];
      for (const column3 of columns)
        line2.push(column3.multiplier[row] ?? F.zero);
      line2.push(numerator[row] ?? F.zero);
      matrix.push(line2);
    }
    const solution = solve(F, matrix, size);
    if (solution === void 0)
      return void 0;
    const pieces = [];
    columns.forEach((column3, index) => {
      const value = solution[index];
      const existing = pieces.find(
        (piece) => piece.factor === column3.piece.factor && piece.at === column3.piece.at
      );
      if (existing === void 0) {
        pieces.push({ ...column3.piece, numerator: [value] });
      } else {
        existing.numerator = [existing.numerator[0], value];
      }
    });
    return pieces;
  }
  function solve(F, matrix, size) {
    const rows = matrix.map((row) => [...row]);
    for (let column3 = 0; column3 < size; column3 += 1) {
      let pivot = -1;
      for (let row = column3; row < size; row += 1) {
        if (!F.isZero(rows[row][column3])) {
          pivot = row;
          break;
        }
      }
      if (pivot < 0)
        return void 0;
      [rows[column3], rows[pivot]] = [rows[pivot], rows[column3]];
      const leading = rows[column3][column3];
      for (let i = column3; i <= size; i += 1) {
        rows[column3][i] = F.divide(rows[column3][i], leading);
      }
      for (let row = 0; row < size; row += 1) {
        if (row === column3 || F.isZero(rows[row][column3]))
          continue;
        const factor = rows[row][column3];
        for (let i = column3; i <= size; i += 1) {
          rows[row][i] = F.subtract(
            rows[row][i],
            F.multiply(factor, rows[column3][i])
          );
        }
      }
    }
    return rows.map((row) => row[size]);
  }
  function partialFractionPieces(numerator, denominator) {
    const F = RATIONALS;
    let top = trim3(F, numerator);
    let bottom = trim3(F, denominator);
    if (degreeOf(F, bottom) < 0)
      return void 0;
    const common = polyGcd(F, top, bottom);
    if (degreeOf(F, common) > 0) {
      top = polyDivide(F, top, common).quotient;
      bottom = polyDivide(F, bottom, common).quotient;
    }
    let whole = [];
    if (degreeOf(F, top) >= degreeOf(F, bottom)) {
      const { quotient: quotient2, remainder } = polyDivide(F, top, bottom);
      whole = trim3(F, quotient2);
      top = remainder;
    }
    if (isZeroPoly(F, top) || degreeOf(F, bottom) < 1)
      return { field: F, whole, pieces: [] };
    const factored = factorise(bottom);
    if (factored === void 0)
      return void 0;
    const { field: G, leading } = factored;
    const monic2 = lift(G, bottom).map((value) => G.divide(value, leading));
    const scaled = lift(G, top).map((value) => G.divide(value, leading));
    const pieces = decompose(G, scaled, factored.factors, monic2);
    return pieces === void 0 ? void 0 : { field: G, whole, pieces };
  }

  // src/calculus/integrate.ts
  function coefficientsIn(node, variable, maxDegree = 2) {
    if (!dependsOn(node, variable))
      return [node];
    switch (node.type) {
      case "Identifier":
        return node.symbol === variable ? [number2(0), number2(1)] : void 0;
      case "Negative": {
        const inner = coefficientsIn(node.arg, variable, maxDegree);
        return inner?.map((c2) => negative2(c2));
      }
      case "BinaryOperator": {
        const { left, right } = node;
        switch (node.name) {
          case "Add":
          case "Subtract": {
            const l = coefficientsIn(left, variable, maxDegree);
            const r = coefficientsIn(right, variable, maxDegree);
            if (l === void 0 || r === void 0)
              return void 0;
            const out = [];
            for (let i = 0; i < Math.max(l.length, r.length); i++) {
              const a = l[i] ?? number2(0);
              const b = r[i] ?? number2(0);
              out.push(node.name === "Add" ? add(a, b) : subtract(a, b));
            }
            return out;
          }
          case "Multiply":
          case "CrossMultiply": {
            const l = coefficientsIn(left, variable, maxDegree);
            const r = coefficientsIn(right, variable, maxDegree);
            if (l === void 0 || r === void 0)
              return void 0;
            if (l.length + r.length - 2 > maxDegree)
              return void 0;
            const out = Array.from(
              { length: l.length + r.length - 1 },
              () => number2(0)
            );
            for (let i = 0; i < l.length; i++)
              for (let j = 0; j < r.length; j++)
                out[i + j] = add(out[i + j], multiply(l[i], r[j]));
            return out;
          }
          case "Divide": {
            if (dependsOn(right, variable))
              return void 0;
            const l = coefficientsIn(left, variable, maxDegree);
            return l?.map((c2) => divide(c2, right));
          }
          case "Exponent": {
            if (right.type !== "Constant")
              return void 0;
            const power3 = right.value;
            if (!Number.isInteger(power3) || power3 < 0 || power3 > maxDegree)
              return void 0;
            let out = [number2(1)];
            for (let i = 0; i < power3; i++) {
              const next = coefficientsIn(
                binop2("Multiply", rebuild(out, variable), left),
                variable,
                maxDegree
              );
              if (next === void 0)
                return void 0;
              out = next.map((coefficient) => fold(coefficient));
            }
            return out;
          }
        }
        return void 0;
      }
      default:
        return void 0;
    }
  }
  function rebuild(coefficients, variable) {
    return coefficients.reduce(
      (sum3, coefficient, index) => index === 0 ? coefficient : add(sum3, multiply(coefficient, power2(id3(variable), number2(index)))),
      number2(0)
    );
  }

  // src/calculus/transforms/ratfunc.ts
  var ZERO_POLY = [];
  var constPoly = (q) => trim3(RATIONALS, [q]);
  function addPoly(a, b) {
    const out = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++)
      out.push(add3(a[i] ?? ZERO, b[i] ?? ZERO));
    return trim3(RATIONALS, out);
  }
  var scalePoly = (p, q) => trim3(
    RATIONALS,
    p.map((c2) => multiply2(c2, q))
  );
  var mulPoly = (a, b) => a.length === 0 || b.length === 0 ? ZERO_POLY : trim3(RATIONALS, polyMultiply(RATIONALS, a, b));
  function reduce(r) {
    const num = trim3(RATIONALS, r.num);
    const den = trim3(RATIONALS, r.den);
    if (den.length === 0)
      return void 0;
    if (num.length === 0)
      return { num: [], den: [ONE] };
    const g = polyGcd(RATIONALS, num, den);
    if (degreeOf(RATIONALS, g) <= 0)
      return { num, den };
    return {
      num: trim3(RATIONALS, polyDivide(RATIONALS, num, g).quotient),
      den: trim3(RATIONALS, polyDivide(RATIONALS, den, g).quotient)
    };
  }
  var ratAdd = (a, b) => reduce({
    num: addPoly(mulPoly(a.num, b.den), mulPoly(b.num, a.den)),
    den: mulPoly(a.den, b.den)
  });
  var ratMul = (a, b) => reduce({ num: mulPoly(a.num, b.num), den: mulPoly(a.den, b.den) });
  var ratNeg = (a) => ({
    num: scalePoly(a.num, rational(-1n)),
    den: a.den
  });
  var ratDiv = (a, b) => b.num.length === 0 ? void 0 : reduce({ num: mulPoly(a.num, b.den), den: mulPoly(a.den, b.num) });
  function ratFromNode(node, variable) {
    switch (node.type) {
      case "Constant": {
        const q = fromNumber(node.value);
        return q && { num: constPoly(q), den: [ONE] };
      }
      case "Identifier":
        return node.symbol === variable ? { num: [ZERO, ONE], den: [ONE] } : void 0;
      case "Negative": {
        const inner = ratFromNode(node.arg, variable);
        return inner && ratNeg(inner);
      }
      case "BinaryOperator": {
        const l = ratFromNode(node.left, variable);
        if (l === void 0)
          return void 0;
        if (node.name === "Exponent") {
          const n = node.right.type === "Constant" ? node.right.value : NaN;
          if (!Number.isInteger(n) || Math.abs(n) > 24)
            return void 0;
          let out = { num: [ONE], den: [ONE] };
          for (let i = 0; i < Math.abs(n) && out; i++)
            out = ratMul(out, l);
          return out && n < 0 ? ratDiv({ num: [ONE], den: [ONE] }, out) : out;
        }
        const r = ratFromNode(node.right, variable);
        if (r === void 0)
          return void 0;
        switch (node.name) {
          case "Add":
            return ratAdd(l, r);
          case "Subtract":
            return ratAdd(l, ratNeg(r));
          case "Multiply":
          case "CrossMultiply":
            return ratMul(l, r);
          case "Divide":
            return ratDiv(l, r);
        }
        return void 0;
      }
      default:
        return void 0;
    }
  }
  function polyNode2(p, variable) {
    const terms = [];
    for (let k = p.length - 1; k >= 0; k--) {
      const c2 = p[k];
      if (isZero(c2))
        continue;
      const magnitude = isNegative(c2) ? negate(c2) : c2;
      const x = k === 0 ? void 0 : k === 1 ? id3(variable) : power2(id3(variable), number2(k));
      const node = x === void 0 ? rationalNode2(magnitude) : isOne(magnitude) ? x : multiply(rationalNode2(magnitude), x);
      terms.push({ node, negative: isNegative(c2) });
    }
    if (terms.length === 0)
      return number2(0);
    let out = terms[0].negative ? negative2(terms[0].node) : terms[0].node;
    for (const t of terms.slice(1))
      out = t.negative ? subtract(out, t.node) : add(out, t.node);
    return out;
  }
  var lcm2 = (a, b) => a / gcd4(a, b) * b;
  function gcd4(a, b) {
    a = a < 0n ? -a : a;
    b = b < 0n ? -b : b;
    while (b)
      [a, b] = [b, a % b];
    return a;
  }
  function primitive(p) {
    let L2 = 1n;
    for (const c2 of p)
      L2 = lcm2(L2, c2.d);
    let G = 0n;
    for (const c2 of p)
      G = gcd4(G, c2.n * L2 / c2.d);
    if (G === 0n)
      return { poly: p, scale: ONE };
    const scale = rational(G, L2);
    return { poly: p.map((c2) => divide3(c2, scale)), scale };
  }
  function denominatorNode(den, variable) {
    const factored = factorise(den);
    if (factored === void 0 || factored.field.key !== "Q")
      return polyNode2(den, variable);
    const parts = [];
    const order = (f) => f.kind === "linear" ? -toNumber(f.root) : Infinity;
    const sorted = [...factored.factors].sort((x, y) => {
      const [a, b] = [order(x), order(y)];
      if (a === 0 || b === 0)
        return a === 0 ? b === 0 ? 0 : -1 : 1;
      return a - b;
    });
    for (const f of sorted) {
      let base2;
      if (f.kind === "linear") {
        const r = f.root;
        if (!isInteger(r))
          return polyNode2(den, variable);
        base2 = [negate(r), ONE];
      } else {
        const b = f.b;
        const c2 = f.c;
        if (!isInteger(b) || !isInteger(c2))
          return polyNode2(den, variable);
        base2 = [c2, b, ONE];
      }
      const node = polyNode2(base2, variable);
      parts.push(
        f.multiplicity === 1 ? node : power2(node, number2(f.multiplicity))
      );
    }
    if (parts.length === 1 && parts[0].type !== "BinaryOperator")
      return parts[0];
    return parts.reduce((a, b) => multiply(a, b));
  }
  function ratToNode(r, variable) {
    const reduced = reduce(r) ?? r;
    if (reduced.num.length === 0)
      return number2(0);
    const d = primitive(reduced.den);
    let lead = d.poly[d.poly.length - 1];
    let den = d.poly;
    let num = reduced.num.map((c2) => divide3(c2, d.scale));
    if (isNegative(lead)) {
      den = den.map(negate);
      num = num.map(negate);
      lead = negate(lead);
    }
    const n = primitive(num);
    let front = n.scale;
    let top = n.poly;
    if (isNegative(top[top.length - 1])) {
      top = top.map(negate);
      front = negate(front);
    }
    const topNode = polyNode2(top, variable);
    const body = degreeOf(RATIONALS, den) === 0 ? isOne(den[0]) ? topNode : divide(topNode, rationalNode2(den[0])) : divide(topNode, denominatorNode(den, variable));
    if (isOne(front))
      return body;
    if (equals(front, rational(-1n)))
      return negative2(body);
    if (isInteger(front) && body.type === "BinaryOperator" && body.name === "Divide")
      return divide(
        polyNode2(scalePoly(top, front), variable),
        body.right
      );
    return multiply(rationalNode2(front), body);
  }
  function numericValue(node) {
    const v = evaluate(node, {});
    return Number.isFinite(v) ? v : void 0;
  }

  // src/calculus/transforms/terms.ts
  var TransformError = class extends Error {
  };
  var ZERO2 = number2(0);
  var ONE2 = number2(1);
  var ONE_TERM = {
    coef: ONE2,
    power: ZERO2,
    growth: ZERO2,
    gauss: ZERO2
  };
  var isZeroNode = (n) => numericValue(n) === 0;
  var sum2 = (a, b) => fold(add(a, b));
  var product = (a, b) => fold(multiply(a, b));
  function normalize(term) {
    const t = {
      ...term,
      coef: fold(term.coef),
      power: fold(term.power),
      growth: fold(term.growth),
      gauss: fold(term.gauss)
    };
    if (isZeroNode(t.coef))
      return [];
    if (t.osc) {
      const freq = fold(t.osc.freq);
      const f = numericValue(freq);
      if (f === 0) {
        if (t.osc.kind === "sin" || t.osc.kind === "sinh")
          return [];
        return [{ ...t, osc: void 0 }];
      }
      if (f !== void 0 && f < 0) {
        const odd = t.osc.kind === "sin" || t.osc.kind === "sinh";
        return [
          {
            ...t,
            coef: odd ? fold(negative2(t.coef)) : t.coef,
            osc: { kind: t.osc.kind, freq: fold(negative2(freq)) }
          }
        ];
      }
      t.osc = { kind: t.osc.kind, freq };
    }
    return [t];
  }
  function termNode(term, v) {
    const t = id3(v);
    if (term.impulse)
      return multiply(term.coef, call("dirac", subtract(t, term.impulse)));
    let out = term.coef;
    if (!isZeroNode(term.power))
      out = multiply(out, power2(t, term.power));
    const exponent = add(
      multiply(term.growth, t),
      multiply(term.gauss, power2(t, number2(2)))
    );
    if (!isZeroNode(term.growth) || !isZeroNode(term.gauss))
      out = multiply(out, power2(id3("e"), exponent));
    if (term.osc)
      out = multiply(out, call(term.osc.kind, multiply(term.osc.freq, t)));
    if (term.rest)
      out = multiply(out, term.rest);
    if (term.delay)
      out = multiply(out, call("heaviside", subtract(t, term.delay)));
    return fold(out);
  }
  function hyperbolicAsExponentials2(term) {
    const osc = term.osc;
    const half = product(number2(0.5), term.coef);
    const sign2 = osc.kind === "sinh" ? -1 : 1;
    return [
      ...normalize({
        ...term,
        osc: void 0,
        coef: half,
        growth: sum2(term.growth, osc.freq)
      }),
      ...normalize({
        ...term,
        osc: void 0,
        coef: sign2 < 0 ? fold(negative2(half)) : half,
        growth: fold(subtract(term.growth, osc.freq))
      })
    ];
  }
  function multiplyTerms(a, b, v) {
    if (a.impulse && b.impulse)
      throw new TransformError("A product of two impulses has no meaning.");
    if (a.impulse !== void 0 || b.impulse !== void 0) {
      const [imp, other] = a.impulse ? [a, b] : [b, a];
      const at = replaceIdentifier(termNode(other, v), v, imp.impulse);
      return normalize({ ...imp, coef: product(imp.coef, at) });
    }
    if (a.osc && b.osc) {
      if (a.osc.kind.endsWith("h"))
        return hyperbolicAsExponentials2(a).flatMap((x) => multiplyTerms(x, b, v));
      if (b.osc.kind.endsWith("h"))
        return hyperbolicAsExponentials2(b).flatMap((x) => multiplyTerms(a, x, v));
      const base2 = multiplyTerms(
        { ...a, osc: void 0 },
        { ...b, osc: void 0 },
        v
      );
      const p = a.osc.freq;
      const q = b.osc.freq;
      const diff = fold(subtract(p, q));
      const total = sum2(p, q);
      const half = (t, c2, kind, freq) => normalize({
        ...t,
        coef: product(number2(c2), t.coef),
        osc: { kind, freq }
      });
      return base2.flatMap((t) => {
        const ka = a.osc.kind;
        const kb = b.osc.kind;
        if (ka === "sin" && kb === "sin")
          return [...half(t, 0.5, "cos", diff), ...half(t, -0.5, "cos", total)];
        if (ka === "cos" && kb === "cos")
          return [...half(t, 0.5, "cos", diff), ...half(t, 0.5, "cos", total)];
        const [s, c2] = ka === "sin" ? [p, q] : [q, p];
        return [
          ...half(t, 0.5, "sin", sum2(s, c2)),
          ...half(t, 0.5, "sin", fold(subtract(s, c2)))
        ];
      });
    }
    let delay = a.delay ?? b.delay;
    if (a.delay && b.delay) {
      const x = numericValue(a.delay);
      const y = numericValue(b.delay);
      if (x === void 0 || y === void 0)
        throw new TransformError(
          "Two steps with letters for their times: which comes first is not known."
        );
      delay = x >= y ? a.delay : b.delay;
    }
    return normalize({
      coef: product(a.coef, b.coef),
      power: sum2(a.power, b.power),
      growth: sum2(a.growth, b.growth),
      gauss: sum2(a.gauss, b.gauss),
      osc: a.osc ?? b.osc,
      delay,
      rest: a.rest && b.rest ? fold(multiply(a.rest, b.rest)) : a.rest ?? b.rest
    });
  }
  function multiplyLists(a, b, v) {
    const out = [];
    for (const x of a)
      for (const y of b)
        out.push(...multiplyTerms(x, y, v));
    return out;
  }
  var constantTerm = (c2) => normalize({ ...ONE_TERM, coef: c2 });
  var restTerm = (r) => [{ ...ONE_TERM, rest: r }];
  function piecewiseAsSteps(node, v) {
    const alternate = node.alternate.type === "Constant" && Number.isNaN(node.alternate.value) ? ZERO2 : node.alternate;
    if (node.condition === true)
      return node.consequent;
    const indicator = conditionAsSteps(node.condition, v);
    if (indicator === void 0)
      throw new TransformError(
        "Only conditions on t, such as t > 2 or 1 < t < 3, become steps."
      );
    return add(
      multiply(node.consequent, indicator),
      multiply(alternate, subtract(ONE2, indicator))
    );
  }
  function conditionAsSteps(cond, v) {
    const step = (left, op, right) => {
      const d = subtract(left, right);
      const c2 = coefficientsIn(d, v, 1);
      if (c2 === void 0 || c2.length !== 2)
        return void 0;
      return op.startsWith(">") ? call("heaviside", d) : call("heaviside", negative2(d));
    };
    if (cond.type === "Comparator")
      return step(cond.left, cond.operator, cond.right);
    if (cond.type === "ComparatorChain") {
      let out;
      for (let i = 0; i < cond.symbols.length; i++) {
        const s = step(cond.args[i], cond.symbols[i], cond.args[i + 1]);
        if (s === void 0)
          return void 0;
        out = out === void 0 ? s : multiply(out, s);
      }
      return out;
    }
    return void 0;
  }
  function stepTerms(arg, v) {
    const c2 = coefficientsIn(arg, v, 1);
    if (c2 === void 0 || c2.length !== 2)
      throw new TransformError("A step's argument must be linear in t.");
    const slope = fold(c2[1]);
    const at = fold(negative2(divide(c2[0], slope)));
    const sign2 = numericValue(slope) ?? 1;
    const when = numericValue(at);
    if (sign2 > 0) {
      if (when !== void 0 && when <= 0)
        return constantTerm(ONE2);
      return [{ ...ONE_TERM, delay: at }];
    }
    if (when !== void 0 && when <= 0)
      return [];
    return [...constantTerm(ONE2), { ...ONE_TERM, coef: number2(-1), delay: at }];
  }
  function oscTerms(kind, arg, v) {
    const c2 = coefficientsIn(arg, v, 1);
    if (c2 === void 0)
      return restTerm(call(kind, arg));
    const freq = fold(c2[1] ?? ZERO2);
    const phase = fold(c2[0]);
    const osc = (k, coef) => normalize({ ...ONE_TERM, coef, osc: { kind: k, freq } });
    if (isZeroNode(phase))
      return osc(kind, ONE2);
    const cp = call(kind.endsWith("h") ? "cosh" : "cos", phase);
    const sp = call(kind.endsWith("h") ? "sinh" : "sin", phase);
    switch (kind) {
      case "sin":
        return [...osc("sin", cp), ...osc("cos", sp)];
      case "cos":
        return [...osc("cos", cp), ...osc("sin", negative2(sp))];
      case "sinh":
        return [...osc("sinh", cp), ...osc("cosh", sp)];
      case "cosh":
        return [...osc("cosh", cp), ...osc("sinh", sp)];
    }
  }
  function exponentialTerms(exponent, v) {
    const c2 = coefficientsIn(exponent, v, 2);
    if (c2 === void 0)
      return restTerm(power2(id3("e"), exponent));
    return normalize({
      ...ONE_TERM,
      coef: isZeroNode(c2[0]) ? ONE2 : power2(id3("e"), c2[0]),
      growth: c2[1] ?? ZERO2,
      gauss: c2[2] ?? ZERO2
    });
  }
  function reciprocal(list2, node) {
    if (list2.length === 1) {
      const [t] = list2;
      if (!t.osc && !t.delay && !t.impulse && !t.rest)
        return normalize({
          coef: divide(ONE2, t.coef),
          power: negative2(t.power),
          growth: negative2(t.growth),
          gauss: negative2(t.gauss)
        });
    }
    return restTerm(divide(ONE2, node));
  }
  function decompose2(node, v) {
    if (!dependsOn(node, v))
      return constantTerm(node);
    switch (node.type) {
      case "Identifier":
        return normalize({ ...ONE_TERM, power: ONE2 });
      case "Negative":
        return decompose2(node.arg, v).flatMap(
          (t) => normalize({ ...t, coef: negative2(t.coef) })
        );
      case "Piecewise":
        return decompose2(piecewiseAsSteps(node, v), v);
      case "Norm":
        return absTerms(node.arg, node, v);
      case "FunctionCall": {
        const name = node.callee.symbol;
        const [arg] = node.args;
        switch (name) {
          case "sin":
          case "cos":
          case "sinh":
          case "cosh":
            return oscTerms(name, arg, v);
          case "exp":
            return exponentialTerms(arg, v);
          case "sqrt":
            return arg.type === "Identifier" && arg.symbol === v ? normalize({ ...ONE_TERM, power: number2(0.5) }) : restTerm(node);
          case "abs":
            return absTerms(arg, node, v);
          case "sign": {
            const c2 = coefficientsIn(arg, v, 1);
            const s = c2 && numericValue(c2[1] ?? ZERO2);
            if (c2 && c2.length === 2 && isZeroNode(c2[0]) && s !== void 0)
              return constantTerm(number2(Math.sign(s)));
            return restTerm(node);
          }
          case "heaviside":
            return stepTerms(arg, v);
          case "dirac": {
            const c2 = coefficientsIn(arg, v, 1);
            if (c2 === void 0 || c2.length !== 2)
              throw new TransformError(
                "An impulse's argument must be linear in t."
              );
            const slope = numericValue(c2[1]);
            const at = fold(negative2(divide(c2[0], c2[1])));
            const when = numericValue(at);
            if (when !== void 0 && when < 0)
              return [];
            return [
              {
                ...ONE_TERM,
                coef: slope === void 0 ? divide(ONE2, c2[1]) : number2(1 / Math.abs(slope)),
                impulse: at
              }
            ];
          }
        }
        return restTerm(node);
      }
      case "BinaryOperator": {
        const { left, right } = node;
        switch (node.name) {
          case "Add":
            return [...decompose2(left, v), ...decompose2(right, v)];
          case "Subtract":
            return [
              ...decompose2(left, v),
              ...decompose2(right, v).flatMap(
                (t) => normalize({ ...t, coef: negative2(t.coef) })
              )
            ];
          case "Multiply":
          case "CrossMultiply":
            return multiplyLists(decompose2(left, v), decompose2(right, v), v);
          case "Divide": {
            const top = decompose2(left, v);
            if (!dependsOn(right, v))
              return top.flatMap(
                (t) => normalize({ ...t, coef: divide(t.coef, right) })
              );
            const bottom = decompose2(right, v);
            return multiplyLists(top, reciprocal(bottom, right), v);
          }
          case "Exponent": {
            if (left.type === "Identifier" && left.symbol === "e")
              return exponentialTerms(right, v);
            if (!dependsOn(right, v)) {
              if (left.type === "Identifier" && left.symbol === v)
                return normalize({ ...ONE_TERM, power: right });
              const n = numericValue(right);
              if (n !== void 0 && Number.isInteger(n) && n > 0 && n <= 12) {
                const base2 = decompose2(left, v);
                let out = constantTerm(ONE2);
                for (let i = 0; i < n; i++)
                  out = multiplyLists(out, base2, v);
                return out;
              }
              if (n !== void 0 && Number.isInteger(n) && n < 0 && n >= -12) {
                const base2 = decompose2(left, v);
                let out = constantTerm(ONE2);
                for (let i = 0; i < -n; i++)
                  out = multiplyLists(out, base2, v);
                const whole = power2(left, number2(-n));
                return reciprocal(out, whole);
              }
              return restTerm(node);
            }
            if (!dependsOn(left, v)) {
              return exponentialTerms(multiply(right, call("ln", left)), v);
            }
            return restTerm(node);
          }
        }
        return restTerm(node);
      }
    }
    return restTerm(node);
  }
  function absTerms(arg, node, v) {
    const c2 = coefficientsIn(arg, v, 1);
    const k = c2 && c2.length === 2 && isZeroNode(c2[0]) ? numericValue(c2[1]) : void 0;
    if (k === void 0)
      return restTerm(node);
    return normalize({ ...ONE_TERM, coef: number2(Math.abs(k)), power: ONE2 });
  }
  function halves(node, v) {
    const map = (n, side) => {
      if (n.type === "FunctionCall") {
        const name = n.callee.symbol;
        if ((name === "abs" || name === "sign") && n.args.length === 1) {
          const c2 = coefficientsIn(n.args[0], v, 1);
          if (c2 && c2.length === 2 && isZeroNode(c2[0])) {
            const k = numericValue(c2[1]);
            if (k !== void 0) {
              if (name === "sign")
                return number2(side * Math.sign(k));
              return multiply(number2(Math.abs(k)), id3(v));
            }
          }
        }
      }
      if (n.type === "Norm")
        return map(functionCall2("abs", n.arg), side);
      const out = {};
      for (const key in n) {
        const value = n[key];
        if (Array.isArray(value))
          out[key] = value.map(
            (x) => x && typeof x === "object" && "type" in x ? map(x, side) : x
          );
        else if (value && typeof value === "object" && "type" in value)
          out[key] = map(value, side);
        else
          out[key] = value;
      }
      const mapped = out;
      if (mapped.type === "Identifier" && mapped.symbol === v && side < 0)
        return negative2(id3(v));
      return mapped;
    };
    return { right: map(node, 1), left: map(node, -1) };
  }
  function piecewise(left, operator, right, then, otherwise) {
    const node = {
      type: "Piecewise",
      condition: { type: "Comparator", operator, left, right },
      consequent: then,
      alternate: otherwise
    };
    return node;
  }

  // src/calculus/transforms/laplace.ts
  var ZERO3 = number2(0);
  var ONE3 = number2(1);
  var isZeroNode2 = (n) => numericValue(n) === 0;
  function binomial(n, k) {
    let out = 1;
    for (let i = 1; i <= k; i++)
      out = out * (n - k + i) / i;
    return out;
  }
  var factorial2 = (n) => n <= 1 ? 1 : n * factorial2(n - 1);
  function oscillationFormula(kind, X, b, n) {
    const m = n + 1;
    const trig = kind === "sin" || kind === "cos";
    const odd = kind === "sin" || kind === "sinh";
    let top;
    for (let k = odd ? 1 : 0; k <= m; k += 2) {
      const sign2 = trig ? (odd ? (k - 1) / 2 : k / 2) % 2 === 0 ? 1 : -1 : 1;
      const coefficient = binomial(m, k) * sign2;
      const piece = multiply(
        number2(coefficient),
        multiply(power2(X, number2(m - k)), power2(b, number2(k)))
      );
      top = top === void 0 ? piece : add(top, piece);
    }
    const base2 = (trig ? add : subtract)(
      power2(X, number2(2)),
      power2(b, number2(2))
    );
    return multiply(
      number2(factorial2(n)),
      divide(top ?? ZERO3, power2(base2, number2(m)))
    );
  }
  function termLaplace(term, t, s, rules2) {
    if (term.impulse) {
      rules2.add(
        String.raw`\mathcal{L}\left\{\delta\left(t-\tau\right)\right\}=e^{-\tau s}`
      );
      return [{ delay: term.impulse, body: term.coef, abscissa: -Infinity }];
    }
    if (term.delay) {
      rules2.add(
        String.raw`\mathcal{L}\left\{f\left(t\right)H\left(t-\tau\right)\right\}=e^{-\tau s}\mathcal{L}\left\{f\left(t+\tau\right)\right\}`
      );
      const shifted = replaceIdentifier(
        termNode({ ...term, delay: void 0 }, t),
        t,
        add(id3(t), term.delay)
      );
      return decompose2(shifted, t).flatMap(
        (inner) => termLaplace(inner, t, s, rules2).map((c2) => ({
          ...c2,
          delay: fold(add(c2.delay, term.delay))
        }))
      );
    }
    const a = term.growth;
    const X = isZeroNode2(a) ? id3(s) : subtract(id3(s), a);
    const aValue = numericValue(a);
    const p = numericValue(term.power);
    const plain = (body, abscissa = aValue) => [
      { delay: ZERO3, body: fold(multiply(term.coef, body)), abscissa }
    ];
    if (term.rest) {
      const r = term.rest;
      if (r.type === "FunctionCall" && r.callee.symbol === "BesselJ" && r.args.length === 2 && numericValue(r.args[0]) === 0 && p === 0 && !term.osc && isZeroNode2(term.gauss)) {
        const c2 = coefficientsIn(r.args[1], t, 1);
        if (c2 && c2.length === 2 && isZeroNode2(c2[0])) {
          rules2.add(
            String.raw`\mathcal{L}\left\{J_{0}\left(bt\right)\right\}=\frac{1}{\sqrt{s^{2}+b^{2}}}`
          );
          return plain(
            divide(
              ONE3,
              call("sqrt", add(power2(X, number2(2)), power2(c2[1], number2(2))))
            )
          );
        }
      }
      throw new TransformError(
        `No table entry covers a factor like this one; the numerical transform still works.`
      );
    }
    if (!isZeroNode2(term.gauss)) {
      const q = numericValue(term.gauss);
      if (q !== void 0 && q > 0)
        throw new TransformError(
          "e^{t\xB2} grows too fast to have a Laplace transform."
        );
      if (p !== 0 || term.osc)
        throw new TransformError(
          "Only a plain Gaussian e^{\u2212ct\xB2} has a table entry here."
        );
      const k = fold(negative2(term.gauss));
      rules2.add(
        String.raw`\mathcal{L}\left\{e^{-ct^{2}}\right\}=\frac{\sqrt{\pi}}{2\sqrt{c}}e^{\frac{s^{2}}{4c}}\operatorname{erfc}\left(\frac{s}{2\sqrt{c}}\right)`
      );
      return plain(
        multiply(
          divide(call("sqrt", id3("pi")), multiply(number2(2), call("sqrt", k))),
          multiply(
            power2(id3("e"), divide(power2(X, number2(2)), multiply(number2(4), k))),
            call("erfc", divide(X, multiply(number2(2), call("sqrt", k))))
          )
        ),
        -Infinity
      );
    }
    if (p === void 0)
      throw new TransformError("The power of t must be a number.");
    if (Number.isInteger(p) && p >= 0) {
      if (!term.osc) {
        rules2.add(
          String.raw`\mathcal{L}\left\{t^{n}e^{at}\right\}=\frac{n!}{\left(s-a\right)^{n+1}}`
        );
        return plain(divide(number2(factorial2(p)), power2(X, number2(p + 1))));
      }
      const { kind, freq } = term.osc;
      rules2.add(
        {
          sin: String.raw`\mathcal{L}\left\{e^{at}\sin bt\right\}=\frac{b}{\left(s-a\right)^{2}+b^{2}}`,
          cos: String.raw`\mathcal{L}\left\{e^{at}\cos bt\right\}=\frac{s-a}{\left(s-a\right)^{2}+b^{2}}`,
          sinh: String.raw`\mathcal{L}\left\{e^{at}\sinh bt\right\}=\frac{b}{\left(s-a\right)^{2}-b^{2}}`,
          cosh: String.raw`\mathcal{L}\left\{e^{at}\cosh bt\right\}=\frac{s-a}{\left(s-a\right)^{2}-b^{2}}`
        }[kind]
      );
      if (p > 0)
        rules2.add(
          String.raw`\mathcal{L}\left\{t^{n}f\left(t\right)\right\}=\left(-1\right)^{n}F^{\left(n\right)}\left(s\right)`
        );
      const b = numericValue(freq);
      const shift = kind.endsWith("h") && b !== void 0 ? Math.abs(b) : 0;
      return plain(
        oscillationFormula(kind, X, freq, p),
        aValue === void 0 ? void 0 : aValue + shift
      );
    }
    if (p === -1 && term.osc?.kind === "sin") {
      rules2.add(
        String.raw`\mathcal{L}\left\{\frac{\sin bt}{t}\right\}=\arctan\frac{b}{s}`
      );
      return plain(call("arctan", divide(term.osc.freq, X)));
    }
    if (p > -1 && !term.osc) {
      rules2.add(
        String.raw`\mathcal{L}\left\{t^{p}\right\}=\frac{\Gamma\left(p+1\right)}{s^{p+1}}`
      );
      return plain(
        divide(call("Gamma", number2(p + 1)), power2(X, fold(add(term.power, ONE3))))
      );
    }
    throw new TransformError(
      p <= -1 ? `t^{${p}} is not integrable at 0, so this has no Laplace transform.` : "A fractional power times an oscillation has no table entry here."
    );
  }
  function delayKey(delay) {
    const v = numericValue(delay);
    return v !== void 0 ? `n:${v}` : JSON.stringify(delay);
  }
  function grouped(parts, s) {
    const map = /* @__PURE__ */ new Map();
    for (const part of parts) {
      const key = delayKey(part.delay);
      const entry = map.get(key) ?? { delay: part.delay, bodies: [] };
      entry.bodies.push(part.body);
      map.set(key, entry);
    }
    return [...map.values()].sort((x, y) => (numericValue(x.delay) ?? 0) - (numericValue(y.delay) ?? 0)).map(({ delay, bodies }) => {
      const total = fold(bodies.reduce((x, y) => add(x, y)));
      const rational2 = ratFromNode(total, s);
      return {
        delay,
        body: rational2 ? ratToNode(rational2, s) : total,
        rational: rational2
      };
    });
  }
  function joinGroups(groups, s) {
    const parts = groups.filter((g) => !(g.rational && g.rational.num.length === 0)).map(
      (g) => isZeroNode2(g.delay) ? g.body : multiply(power2(id3("e"), negative2(multiply(g.delay, id3(s)))), g.body)
    );
    if (parts.length === 0)
      return ZERO3;
    return fold(parts.reduce((x, y) => add(x, y)));
  }
  function laplace(f, t, s) {
    const rules2 = /* @__PURE__ */ new Set();
    const terms = decompose2(f, t);
    if (terms.length > 1)
      rules2.add(
        String.raw`\mathcal{L}\left\{af+bg\right\}=a\mathcal{L}\left\{f\right\}+b\mathcal{L}\left\{g\right\}`
      );
    const parts = terms.flatMap((term) => termLaplace(term, t, s, rules2));
    let abscissa = -Infinity;
    for (const part of parts)
      abscissa = abscissa === void 0 || part.abscissa === void 0 ? void 0 : Math.max(abscissa, part.abscissa);
    const groups = grouped(parts, s);
    return {
      node: joinGroups(groups, s),
      groups,
      abscissa: parts.length === 0 ? -Infinity : abscissa,
      rules: [...rules2]
    };
  }
  function delayed(body, t, delay) {
    if (isZeroNode2(delay))
      return body;
    const shifted = fold(replaceIdentifier(body, t, subtract(id3(t), delay)));
    return piecewise(id3(t), ">=", delay, shifted, ZERO3);
  }
  function sqrtIn(F, value) {
    const exact = F.sqrt(value);
    return exact !== void 0 ? F.toNode(exact) : call("sqrt", F.toNode(value));
  }
  function pieceInverse(F, piece, t, rules2) {
    const T_ = id3(t);
    const { factor, at } = piece;
    if (factor.kind === "linear") {
      rules2.add(
        String.raw`\mathcal{L}^{-1}\left\{\frac{1}{\left(s-r\right)^{k}}\right\}=\frac{t^{k-1}e^{rt}}{\left(k-1\right)!}`
      );
      const c2 = piece.numerator[0] ?? F.zero;
      let out = divide(F.toNode(c2), number2(factorial2(at - 1)));
      if (at > 1)
        out = multiply(out, power2(T_, number2(at - 1)));
      if (!F.isZero(factor.root))
        out = multiply(out, power2(id3("e"), multiply(F.toNode(factor.root), T_)));
      return out;
    }
    const B = piece.numerator[0] ?? F.zero;
    const A = piece.numerator[1] ?? F.zero;
    const alpha = F.divide(F.negate(factor.b), F.of(rational(2n)));
    const D = F.subtract(factor.c, F.multiply(alpha, alpha));
    const trig = F.sign(D) > 0;
    const w = sqrtIn(F, trig ? D : F.negate(D));
    const shifted = F.add(B, F.multiply(A, alpha));
    const [S, Cc] = trig ? ["sin", "cos"] : ["sinh", "cosh"];
    const wt = multiply(w, T_);
    let body;
    if (at === 1) {
      rules2.add(
        trig ? String.raw`\mathcal{L}^{-1}\left\{\frac{A\left(s-\alpha\right)+B}{\left(s-\alpha\right)^{2}+\beta^{2}}\right\}=e^{\alpha t}\left(A\cos\beta t+\frac{B}{\beta}\sin\beta t\right)` : String.raw`\mathcal{L}^{-1}\left\{\frac{A\left(s-\alpha\right)+B}{\left(s-\alpha\right)^{2}-\gamma^{2}}\right\}=e^{\alpha t}\left(A\cosh\gamma t+\frac{B}{\gamma}\sinh\gamma t\right)`
      );
      body = add(
        multiply(F.toNode(A), call(Cc, wt)),
        multiply(divide(F.toNode(shifted), w), call(S, wt))
      );
    } else {
      rules2.add(
        String.raw`\mathcal{L}^{-1}\left\{\frac{s}{\left(s^{2}+\beta^{2}\right)^{k+1}}\right\}=\frac{t}{2k}\mathcal{L}^{-1}\left\{\frac{1}{\left(s^{2}+\beta^{2}\right)^{k}}\right\}`
      );
      const I2 = [ZERO3, divide(call(S, wt), w)];
      for (let k = 1; k < at; k++) {
        const derivative3 = differentiate(
          divide(multiply(T_, I2[k]), number2(2 * k)),
          t
        );
        I2.push(
          fold(
            divide(
              trig ? subtract(I2[k], derivative3) : subtract(derivative3, I2[k]),
              power2(w, number2(2))
            )
          )
        );
      }
      const J = divide(multiply(T_, I2[at - 1]), number2(2 * (at - 1)));
      body = add(multiply(F.toNode(A), J), multiply(F.toNode(shifted), I2[at]));
    }
    if (!F.isZero(alpha))
      body = multiply(power2(id3("e"), multiply(F.toNode(alpha), T_)), body);
    return body;
  }
  function deltaLatex(order, coef, t, delay) {
    const arg = delay === "0" ? t : `${t}-${delay}`;
    const mark = order === 0 ? "" : order === 1 ? "'" : order === 2 ? "''" : `^{(${order})}`;
    return `${coef}\\delta${mark}\\left(${arg}\\right)`;
  }
  function tableInverse(term, s, t, rules2) {
    const pieces = decompose2(term, s);
    if (pieces.length !== 1)
      return void 0;
    const [p] = pieces;
    const T_ = id3(t);
    const power_ = numericValue(p.power);
    if (!p.rest && !p.osc && power_ !== void 0 && power_ < 0 && !Number.isInteger(power_)) {
      const q = -power_;
      rules2.add(
        String.raw`\mathcal{L}^{-1}\left\{\frac{1}{s^{q}}\right\}=\frac{t^{q-1}}{\Gamma\left(q\right)}`
      );
      return multiply(
        p.coef,
        divide(power2(T_, number2(q - 1)), call("Gamma", number2(q)))
      );
    }
    if (p.rest && power_ === 0 && !p.osc) {
      const r = p.rest;
      const reciprocalOf = r.type === "BinaryOperator" && r.name === "Divide" && numericValue(r.left) === 1 ? r.right : void 0;
      const base2 = reciprocalOf ?? r;
      let inner;
      let q;
      if (base2.type === "FunctionCall" && base2.callee.symbol === "sqrt") {
        [inner] = base2.args;
        q = 0.5;
      } else if (base2.type === "BinaryOperator" && base2.name === "Exponent") {
        inner = base2.left;
        q = numericValue(base2.right);
      }
      if (reciprocalOf && inner && q !== void 0) {
        const c2 = coefficientsIn(inner, s, 2);
        if (c2 && c2.length === 2 && numericValue(c2[1]) === 1) {
          rules2.add(
            String.raw`\mathcal{L}^{-1}\left\{\frac{1}{\left(s-a\right)^{q}}\right\}=\frac{t^{q-1}e^{at}}{\Gamma\left(q\right)}`
          );
          const a = fold(negative2(c2[0]));
          return multiply(
            p.coef,
            multiply(
              divide(power2(T_, number2(q - 1)), call("Gamma", number2(q))),
              power2(id3("e"), multiply(a, T_))
            )
          );
        }
        if (c2 && c2.length === 3 && q === 0.5 && isZeroNode2(c2[1]) && numericValue(c2[2]) === 1) {
          rules2.add(
            String.raw`\mathcal{L}^{-1}\left\{\frac{1}{\sqrt{s^{2}+b^{2}}}\right\}=J_{0}\left(bt\right)`
          );
          return multiply(
            p.coef,
            functionCall2("BesselJ", ZERO3, multiply(call("sqrt", c2[0]), T_))
          );
        }
      }
      if (r.type === "FunctionCall" && r.callee.symbol === "arctan") {
        const [arg] = r.args;
        if (arg.type === "BinaryOperator" && arg.name === "Divide" && !dependsOn(arg.left, s)) {
          const c2 = coefficientsIn(arg.right, s, 1);
          if (c2 && c2.length === 2 && isZeroNode2(c2[0]) && numericValue(c2[1]) === 1) {
            rules2.add(
              String.raw`\mathcal{L}^{-1}\left\{\arctan\frac{b}{s}\right\}=\frac{\sin bt}{t}`
            );
            return multiply(
              p.coef,
              divide(call("sin", multiply(arg.left, T_)), T_)
            );
          }
        }
      }
    }
    return void 0;
  }
  function inverseLaplace(F, s, t) {
    const rules2 = /* @__PURE__ */ new Set();
    const impulses = [];
    const groups = /* @__PURE__ */ new Map();
    for (const term of decompose2(F, s)) {
      if (term.impulse !== void 0 || term.delay !== void 0)
        throw new TransformError(
          "A step or an impulse in s is not a transform this inverts."
        );
      const delay = fold(negative2(term.growth));
      const when = numericValue(delay);
      if (when !== void 0 && when < 0)
        throw new TransformError(
          "A factor e^{as} with a > 0 would be a signal that starts before t = 0."
        );
      const key = delayKey(delay);
      const entry = groups.get(key) ?? { delay, terms: [] };
      entry.terms.push(termNode({ ...term, growth: ZERO3 }, s));
      groups.set(key, entry);
    }
    if ([...groups.values()].some((g) => !isZeroNode2(g.delay)))
      rules2.add(
        String.raw`\mathcal{L}^{-1}\left\{e^{-\tau s}F\left(s\right)\right\}=f\left(t-\tau\right)H\left(t-\tau\right)`
      );
    const outputs = [];
    for (const { delay, terms } of groups.values()) {
      const total = fold(terms.reduce((x, y) => add(x, y)));
      const rational2 = ratFromNode(total, s);
      let body;
      if (rational2) {
        const split2 = partialFractionPieces(rational2.num, rational2.den);
        if (split2 === void 0)
          throw new TransformError(
            "The denominator's roots are not exact here (a cubic with no rational root, say); the numerical inverse still works."
          );
        rules2.add(
          String.raw`\text{partial fractions, then each piece from the table}`
        );
        const Fd = split2.field;
        split2.whole.forEach((q, k) => {
          if (isZero(q))
            return;
          rules2.add(
            String.raw`\mathcal{L}^{-1}\left\{s^{k}\right\}=\delta^{\left(k\right)}\left(t\right)`
          );
          const coef = isOne(q) ? "" : toLatex2(q);
          const d = numericValue(delay);
          impulses.push(
            deltaLatex(k, coef, t, d === void 0 ? "\\tau" : String(d))
          );
        });
        const parts = split2.pieces.map(
          (piece) => pieceInverse(Fd, piece, t, rules2)
        );
        body = parts.length ? fold(parts.reduce((x, y) => add(x, y))) : void 0;
      } else {
        const parts = [];
        for (const term of terms) {
          const inverse = tableInverse(fold(term), s, t, rules2);
          if (inverse === void 0)
            throw new TransformError(
              "No exact inverse: this F(s) is neither a rational function with exact roots nor in the table. The numerical inverse still works."
            );
          parts.push(inverse);
        }
        body = fold(parts.reduce((x, y) => add(x, y)));
      }
      if (body)
        outputs.push(delayed(body, t, delay));
    }
    return {
      node: outputs.length ? fold(outputs.reduce((x, y) => add(x, y))) : ZERO3,
      impulses,
      rules: [...rules2]
    };
  }
  function bilateralLaplace(right, left, t, s) {
    const R = laplace(right, t, s);
    const Lft = laplace(left, t, s);
    const leftGroups = Lft.groups.map((g) => {
      const body = fold(replaceIdentifier(g.body, s, negative2(id3(s))));
      const rational3 = ratFromNode(body, s);
      return {
        delay: fold(negative2(g.delay)),
        body: rational3 ? ratToNode(rational3, s) : body,
        rational: rational3
      };
    });
    const node = fold(add(R.node, joinGroupsSigned(leftGroups, s)));
    const rational2 = ratFromNode(node, s);
    return {
      node: rational2 ? ratToNode(rational2, s) : node,
      groups: [...R.groups, ...leftGroups],
      abscissa: R.abscissa,
      strip: [R.abscissa, Lft.abscissa === void 0 ? void 0 : -Lft.abscissa],
      rules: [
        String.raw`\mathcal{B}\left\{f\right\}\left(s\right)=\mathcal{L}\left\{f\left(t\right)\right\}\left(s\right)+\mathcal{L}\left\{f\left(-t\right)\right\}\left(-s\right)`,
        .../* @__PURE__ */ new Set([...R.rules, ...Lft.rules])
      ]
    };
  }
  function joinGroupsSigned(groups, s) {
    return joinGroups(groups, s);
  }

  // src/calculus/transforms/fourier.ts
  var ZERO4 = number2(0);
  var ONE4 = number2(1);
  var isZeroNode3 = (n) => numericValue(n) === 0;
  var pairAdd = (a, b) => ({
    re: add(a.re, b.re),
    im: add(a.im, b.im)
  });
  var pairScale = (a, k) => ({
    re: multiply(k, a.re),
    im: multiply(k, a.im)
  });
  var pairFold = (a) => ({ re: fold(a.re), im: fold(a.im) });
  var ZERO_PAIR = { re: ZERO4, im: ZERO4 };
  function shiftPhase(p, alpha, w) {
    if (isZeroNode3(alpha))
      return p;
    const arg = multiply(alpha, id3(w));
    const C = call("cos", arg);
    const S = call("sin", arg);
    return {
      re: add(multiply(p.re, C), multiply(p.im, S)),
      im: subtract(multiply(p.im, C), multiply(p.re, S))
    };
  }
  function modulate(G, osc, w) {
    if (!osc)
      return G(w);
    if (osc.kind !== "sin" && osc.kind !== "cos")
      throw new TransformError(
        "sinh and cosh grow in one direction: no Fourier transform."
      );
    const at = (shift) => {
      const p = G(w);
      const moved = add(id3(w), shift);
      return {
        re: replaceIdentifier(p.re, w, moved),
        im: replaceIdentifier(p.im, w, moved)
      };
    };
    const minus = at(negative2(osc.freq));
    const plus = at(osc.freq);
    const half = number2(0.5);
    if (osc.kind === "cos")
      return pairScale(pairAdd(minus, plus), half);
    return {
      re: multiply(half, subtract(minus.im, plus.im)),
      im: multiply(half, subtract(plus.re, minus.re))
    };
  }
  function atImaginary(p, sign2) {
    const re = [];
    const im = [];
    p.forEach((c2, k) => {
      const flip = sign2 < 0 && k % 2 === 1 ? -1n : 1n;
      const quarter = k % 4;
      const value = multiply2(c2, rational(flip * (quarter >= 2 ? -1n : 1n)));
      while (re.length <= k)
        re.push(ZERO);
      while (im.length <= k)
        im.push(ZERO);
      if (quarter % 2 === 0)
        re[k] = value;
      else
        im[k] = value;
    });
    return { re, im };
  }
  function rationalAtImaginary(r, sign2) {
    const P2 = atImaginary(r.num, sign2);
    const D = atImaginary(r.den, sign2);
    const den = addPoly(mulPoly(D.re, D.re), mulPoly(D.im, D.im));
    const re = addPoly(mulPoly(P2.re, D.re), mulPoly(P2.im, D.im));
    const im = addPoly(
      mulPoly(P2.im, D.re),
      mulPoly(P2.re, D.im).map((c2) => negate(c2))
    );
    return { re: reduce({ num: re, den }), im: reduce({ num: im, den }) };
  }
  function addToSpectrum(spec, tau, re, im) {
    const entry = spec.parts.get(tau);
    if (entry === void 0)
      spec.parts.set(tau, { re, im });
    else
      spec.parts.set(tau, {
        re: ratAdd(entry.re, re),
        im: ratAdd(entry.im, im)
      });
  }
  function halfSpectrum(g, t, sign2, spec, rules2) {
    const L2 = laplace(g, t, "s");
    L2.rules.forEach((r) => rules2.add(r));
    if (L2.abscissa === void 0)
      throw new TransformError("NEEDS_NUMBERS");
    const last = Math.max(
      0,
      ...L2.groups.map((gr) => numericValue(gr.delay) ?? 0)
    );
    const vanishes = [0.5, 1.7, 3.1, 10, 37].every(
      (d) => Math.abs(evaluate(g, { [t]: last + d })) < 1e-12
    );
    if (L2.abscissa >= 0 && !vanishes && L2.groups.some((gr) => !(gr.rational && gr.rational.num.length === 0)))
      throw new TransformError(
        sign2 > 0 ? "The signal does not decay as t \u2192 \u221E, so its Fourier integral does not converge." : "The signal does not decay as t \u2192 \u2212\u221E, so its Fourier integral does not converge. (A one-sided signal is written with a step, or with |t|.)"
      );
    for (const group3 of L2.groups) {
      const tau = numericValue(group3.delay);
      if (tau === void 0)
        throw new TransformError("NEEDS_NUMBERS");
      if (group3.rational === void 0) {
        const free = !Number.isFinite(evaluate(group3.body, { s: 1.2345 }));
        throw new TransformError(free ? "NEEDS_NUMBERS" : "NOT_RATIONAL");
      }
      const { re, im } = rationalAtImaginary(group3.rational, sign2);
      addToSpectrum(spec, sign2 * tau, re, im);
    }
  }
  function spectrumPair(spec, w) {
    const byMagnitude = /* @__PURE__ */ new Map();
    const zero = { num: [], den: [ONE] };
    for (const [tau, { re, im }] of spec.parts) {
      const m = Math.abs(tau);
      const sgn = Math.sign(tau);
      const e = byMagnitude.get(m) ?? { cr: zero, sr: zero, ci: zero, si: zero };
      e.cr = ratAdd(e.cr, re);
      e.ci = ratAdd(e.ci, im);
      if (sgn !== 0) {
        e.sr = ratAdd(e.sr, sgn > 0 ? im : ratNeg(im));
        e.si = ratAdd(e.si, sgn > 0 ? ratNeg(re) : re);
      }
      byMagnitude.set(m, e);
    }
    const terms = (pick) => {
      const out = [];
      for (const [m, e] of [...byMagnitude.entries()].sort(
        (a, b) => a[0] - b[0]
      )) {
        const cosPart = pick === "r" ? e.cr : e.ci;
        const sinPart = pick === "r" ? e.sr : e.si;
        const arg = multiply(number2(m), id3(w));
        if (cosPart.num.length)
          out.push(
            m === 0 ? ratToNode(cosPart, w) : multiply(ratToNode(cosPart, w), call("cos", arg))
          );
        if (sinPart.num.length && m !== 0)
          out.push(multiply(ratToNode(sinPart, w), call("sin", arg)));
      }
      return out.length ? fold(out.reduce((a, b) => add(a, b))) : ZERO4;
    };
    return { re: terms("r"), im: terms("i") };
  }
  function gaussianPair(term, w, rules2) {
    const c2 = fold(negative2(term.gauss));
    const cv = numericValue(c2);
    if (cv !== void 0 && cv <= 0)
      throw new TransformError(
        "e^{ct\xB2} with c \u2265 0 does not decay: no Fourier transform."
      );
    if (!isZeroNode3(term.growth))
      throw new TransformError(
        "Only a centred Gaussian, e^{\u2212ct\xB2} with no e^{at} beside it, has a table entry here."
      );
    const n = numericValue(term.power);
    if (n === void 0 || !Number.isInteger(n) || n < 0)
      throw new TransformError(
        "A Gaussian times a power of t must have a whole power."
      );
    rules2.add(
      String.raw`\mathcal{F}\left\{e^{-ct^{2}}\right\}=\sqrt{\frac{\pi}{c}}e^{-\frac{\omega^{2}}{4c}},\ \mathcal{F}\left\{t^{n}f\right\}=i^{n}F^{\left(n\right)}\left(\omega\right)`
    );
    const G = (v) => {
      let D = multiply(
        call("sqrt", divide(id3("pi"), c2)),
        power2(
          id3("e"),
          negative2(divide(power2(id3(v), number2(2)), multiply(number2(4), c2)))
        )
      );
      for (let k = 0; k < n; k++)
        D = differentiate(D, v);
      const quarter = n % 4;
      return {
        re: quarter === 0 ? D : quarter === 2 ? negative2(D) : ZERO4,
        im: quarter === 1 ? D : quarter === 3 ? negative2(D) : ZERO4
      };
    };
    if (term.osc)
      rules2.add(
        String.raw`\mathcal{F}\left\{f\left(t\right)\cos bt\right\}=\frac{F\left(\omega-b\right)+F\left(\omega+b\right)}{2}`
      );
    return pairScale(modulate(G, term.osc, w), term.coef);
  }
  function sqrtIn2(F, value) {
    const exact = F.sqrt(value);
    return exact !== void 0 ? F.toNode(exact) : call("sqrt", F.toNode(value));
  }
  function rationalPair(r, w, rules2, distributions, coef, osc) {
    const split2 = partialFractionPieces(r.num, r.den);
    if (split2 === void 0)
      throw new TransformError(
        "The denominator's roots are not exact here; the numerical transform still works."
      );
    split2.whole.forEach((q, k) => {
      if (isZero(q))
        return;
      distributions.push(
        ...distributionsOf(fold(multiply(coef, rationalConstant(q))), k, osc)
      );
    });
    const F = split2.field;
    rules2.add(
      String.raw`\mathcal{F}\left\{\frac{1}{t^{2}+\beta^{2}}\right\}=\frac{\pi}{\beta}e^{-\beta\left|\omega\right|},\ \mathcal{F}\left\{\frac{t}{t^{2}+\beta^{2}}\right\}=-i\pi\operatorname{sign}\left(\omega\right)e^{-\beta\left|\omega\right|}`
    );
    const G = (v) => {
      let total = ZERO_PAIR;
      const W = id3(v);
      const absW = call("abs", W);
      for (const piece of split2.pieces) {
        if (piece.factor.kind === "linear")
          throw new TransformError(
            "A pole on the real line: the Fourier integral exists only as a principal value, which this does not take."
          );
        const { b, c: c2 } = piece.factor;
        const alpha = F.divide(F.negate(b), F.of(rational(2n)));
        const D = F.subtract(c2, F.multiply(alpha, alpha));
        if (F.sign(D) <= 0)
          throw new TransformError(
            "A pole on the real line: the Fourier integral exists only as a principal value."
          );
        const beta2 = sqrtIn2(F, D);
        const A = piece.numerator[1] ?? F.zero;
        const B = F.add(piece.numerator[0] ?? F.zero, F.multiply(A, alpha));
        const decay = power2(id3("e"), negative2(multiply(beta2, absW)));
        let p;
        if (piece.at === 1) {
          p = {
            re: multiply(divide(multiply(F.toNode(B), id3("pi")), beta2), decay),
            im: negative2(
              multiply(
                multiply(F.toNode(A), id3("pi")),
                multiply(call("sign", W), decay)
              )
            )
          };
        } else if (piece.at === 2) {
          p = {
            re: multiply(
              F.toNode(B),
              divide(
                multiply(
                  id3("pi"),
                  multiply(add(ONE4, multiply(beta2, absW)), decay)
                ),
                multiply(number2(2), power2(beta2, number2(3)))
              )
            ),
            im: negative2(
              multiply(
                F.toNode(A),
                divide(
                  multiply(id3("pi"), multiply(W, decay)),
                  multiply(number2(2), beta2)
                )
              )
            )
          };
        } else {
          throw new TransformError(
            "A denominator factor cubed or higher has no table entry here; the numerical transform still works."
          );
        }
        total = pairAdd(total, shiftPhase(p, F.toNode(alpha), v));
      }
      return total;
    };
    return pairScale(modulate(G, osc, w), coef);
  }
  var rationalConstant = (q) => isInteger(q) ? number2(Number(q.n)) : divide(number2(Number(q.n)), number2(Number(q.d)));
  function distributionsOf(coef, n, osc) {
    if (!osc)
      return [
        {
          coef,
          factor: multiply(number2(2), id3("pi")),
          phase: n % 4,
          order: n,
          shifts: [{ at: ZERO4, sign: 1 }]
        }
      ];
    if (osc.kind !== "sin" && osc.kind !== "cos")
      throw new TransformError(
        "sinh and cosh grow in one direction: no Fourier transform."
      );
    return [
      {
        coef,
        factor: id3("pi"),
        phase: (n + (osc.kind === "sin" ? 3 : 0)) % 4,
        order: n,
        shifts: [
          { at: osc.freq, sign: 1 },
          { at: negative2(osc.freq), sign: osc.kind === "sin" ? -1 : 1 }
        ]
      }
    ];
  }
  function hasHalfLineParts(node) {
    let found = false;
    visit(node, (n) => {
      if (n.type === "Norm" || n.type === "Piecewise")
        found = true;
      if (n.type === "FunctionCall" && ["abs", "sign", "heaviside", "dirac"].includes(n.callee.symbol))
        found = true;
    });
    return found;
  }
  function fourier(f, t, w) {
    const rules2 = /* @__PURE__ */ new Set();
    const distributions = [];
    let total = ZERO_PAIR;
    const spec = { parts: /* @__PURE__ */ new Map() };
    let split2 = false;
    if (hasHalfLineParts(f)) {
      rules2.add(
        String.raw`\mathcal{F}\left\{f\right\}\left(\omega\right)=\mathcal{L}\left\{f\left(t\right)\right\}\left(i\omega\right)+\mathcal{L}\left\{f\left(-t\right)\right\}\left(-i\omega\right)`
      );
      const { right, left } = halves(f, t);
      halfSpectrum(right, t, 1, spec, rules2);
      halfSpectrum(left, t, -1, spec, rules2);
      split2 = true;
    } else {
      const whole = ratFromNode(f, t);
      if (whole && whole.den.length > 1) {
        total = rationalPair(whole, w, rules2, distributions, ONE4, void 0);
      } else {
        const rest = [];
        for (const term of decompose2(f, t)) {
          if (!isZeroNode3(term.gauss)) {
            total = pairAdd(total, gaussianPair(term, w, rules2));
            continue;
          }
          const n = numericValue(term.power);
          if (term.rest && isZeroNode3(term.growth) && n !== void 0 && Number.isInteger(n) && n >= 0) {
            const r = ratFromNode(
              fold(multiply(power2(id3(t), term.power), term.rest)),
              t
            );
            if (r) {
              total = pairAdd(
                total,
                rationalPair(r, w, rules2, distributions, term.coef, term.osc)
              );
              continue;
            }
          }
          if (!term.rest && isZeroNode3(term.growth) && n !== void 0 && Number.isInteger(n) && n >= 0) {
            rules2.add(
              String.raw`\mathcal{F}\left\{1\right\}=2\pi\delta\left(\omega\right),\ \mathcal{F}\left\{\cos bt\right\}=\pi\left(\delta\left(\omega-b\right)+\delta\left(\omega+b\right)\right)`
            );
            distributions.push(...distributionsOf(term.coef, n, term.osc));
            continue;
          }
          rest.push(fold(multiply(term.coef, termBody(term, t))));
        }
        if (rest.length) {
          const { right, left } = halves(
            fold(rest.reduce((a, b) => add(a, b))),
            t
          );
          halfSpectrum(right, t, 1, spec, rules2);
          halfSpectrum(left, t, -1, spec, rules2);
          split2 = true;
        }
      }
    }
    if (split2)
      total = pairAdd(total, spectrumPair(spec, w));
    const folded = pairFold(total);
    return { ...folded, distributions, rules: [...rules2] };
  }
  function termBody(term, t) {
    let out = ONE4;
    const T2 = id3(t);
    if (!isZeroNode3(term.power))
      out = multiply(out, power2(T2, term.power));
    if (!isZeroNode3(term.growth))
      out = multiply(out, power2(id3("e"), multiply(term.growth, T2)));
    if (term.osc)
      out = multiply(out, call(term.osc.kind, multiply(term.osc.freq, T2)));
    if (term.rest)
      out = multiply(out, term.rest);
    return out;
  }
  function inverseFourier(F, w, t) {
    const forward = fourier(F, w, t);
    const flip = (n) => fold(
      divide(
        replaceIdentifier(n, t, negative2(id3(t))),
        multiply(number2(2), id3("pi"))
      )
    );
    return {
      re: flip(forward.re),
      im: flip(forward.im),
      distributions: forward.distributions.map((d) => ({
        ...d,
        factor: fold(divide(d.factor, multiply(number2(2), id3("pi")))),
        // δ⁽ⁿ⁾(−t − a) = (−1)ⁿ δ⁽ⁿ⁾(t + a).
        coef: d.order % 2 ? fold(negative2(d.coef)) : d.coef,
        shifts: d.shifts.map((s) => ({ at: fold(negative2(s.at)), sign: s.sign }))
      })),
      rules: [
        String.raw`\mathcal{F}^{-1}\left\{F\right\}\left(t\right)=\frac{1}{2\pi}\mathcal{F}\left\{F\right\}\left(-t\right)`,
        ...forward.rules
      ]
    };
  }
  function fourierCosSin(f, t, w, kind) {
    const rules2 = /* @__PURE__ */ new Set([
      kind === "cos" ? String.raw`\mathcal{F}_{c}\left\{f\right\}=\operatorname{Re}\int_{0}^{\infty}f\left(t\right)e^{-i\omega t}dt` : String.raw`\mathcal{F}_{s}\left\{f\right\}=-\operatorname{Im}\int_{0}^{\infty}f\left(t\right)e^{-i\omega t}dt`
    ]);
    try {
      const spec = { parts: /* @__PURE__ */ new Map() };
      halfSpectrum(f, t, 1, spec, rules2);
      const p = spectrumPair(spec, w);
      return {
        re: kind === "cos" ? p.re : fold(negative2(p.im)),
        im: ZERO4,
        distributions: [],
        rules: [...rules2]
      };
    } catch (error2) {
      if (error2 instanceof TransformError && error2.message === "NEEDS_NUMBERS")
        throw error2;
      const extended = kind === "cos" ? replaceIdentifier(f, t, call("abs", id3(t))) : multiply(
        call("sign", id3(t)),
        replaceIdentifier(f, t, call("abs", id3(t)))
      );
      const symmetric = evenPowersOfAbs(extended, t);
      const whole = fourier(symmetric, t, w);
      rules2.add(
        kind === "cos" ? String.raw`\mathcal{F}_{c}\left\{f\right\}=\frac{1}{2}\mathcal{F}\left\{f\left(\left|t\right|\right)\right\}` : String.raw`\mathcal{F}_{s}\left\{f\right\}=-\frac{1}{2}\operatorname{Im}\mathcal{F}\left\{\operatorname{sign}\left(t\right)f\left(\left|t\right|\right)\right\}`
      );
      whole.rules.forEach((r) => rules2.add(r));
      return {
        re: fold(
          multiply(number2(0.5), kind === "cos" ? whole.re : negative2(whole.im))
        ),
        im: ZERO4,
        distributions: [],
        rules: [...rules2]
      };
    }
  }
  function evenPowersOfAbs(node, t) {
    const map = (n) => {
      if (n.type === "BinaryOperator" && n.name === "Exponent" && n.left.type === "FunctionCall" && n.left.callee.symbol === "abs" && n.left.args[0].type === "Identifier" && n.left.args[0].symbol === t) {
        const k = numericValue(n.right);
        if (k !== void 0 && Number.isInteger(k) && k % 2 === 0)
          return power2(id3(t), n.right);
      }
      const out = {};
      for (const key in n) {
        const value = n[key];
        if (Array.isArray(value))
          out[key] = value.map(
            (x) => x && typeof x === "object" && "type" in x ? map(x) : x
          );
        else if (value && typeof value === "object" && "type" in value)
          out[key] = map(value);
        else
          out[key] = value;
      }
      return out;
    };
    return map(node);
  }

  // src/calculus/transforms/others.ts
  var ZERO5 = number2(0);
  var ONE5 = number2(1);
  var isZeroNode4 = (n) => numericValue(n) === 0;
  function sqrtIn3(F, value) {
    const exact = F.sqrt(value);
    return exact !== void 0 ? F.toNode(exact) : call("sqrt", F.toNode(value));
  }
  function tidy(node, v) {
    const folded = fold(node);
    const r = ratFromNode(folded, v);
    return r ? ratToNode(r, v) : folded;
  }
  function ratioOf(growth) {
    const g = fold(growth);
    const lnArg = (n) => n.type === "FunctionCall" && n.callee.symbol === "ln" ? n.args[0] : void 0;
    const base2 = lnArg(g);
    if (base2)
      return base2;
    if (g.type === "BinaryOperator" && g.name === "Multiply") {
      const b = lnArg(g.right) ?? lnArg(g.left);
      const k = lnArg(g.right) ? g.left : g.right;
      if (b)
        return fold(power2(b, k));
    }
    return isZeroNode4(g) ? ONE5 : power2(id3("e"), g);
  }
  function zTerm(term, n, z, rules2) {
    const Z = id3(z);
    if (term.impulse) {
      const k2 = numericValue(term.impulse);
      if (k2 === void 0 || !Number.isInteger(k2))
        throw new TransformError(
          "An impulse in a sequence must sit at a whole n."
        );
      rules2.add(
        String.raw`\mathcal{Z}\left\{\delta\left[n-k\right]\right\}=z^{-k}`
      );
      return { node: multiply(term.coef, power2(Z, number2(-k2))), radius: 0 };
    }
    if (term.delay) {
      const k2 = numericValue(term.delay);
      if (k2 === void 0)
        throw new TransformError("NEEDS_NUMBERS");
      const kk = Math.ceil(k2 - 1e-12);
      rules2.add(
        String.raw`\mathcal{Z}\left\{x\left[n\right]H\left[n-k\right]\right\}=z^{-k}\mathcal{Z}\left\{x\left[n+k\right]\right\}`
      );
      const shifted = replaceIdentifier(
        termNode({ ...term, delay: void 0 }, n),
        n,
        add(id3(n), number2(kk))
      );
      let radius2 = 0;
      const parts = decompose2(shifted, n).map((t) => {
        const r2 = zTerm(t, n, z, rules2);
        radius2 = radius2 === void 0 || r2.radius === void 0 ? void 0 : Math.max(radius2, r2.radius);
        return r2.node;
      });
      return {
        node: multiply(
          power2(Z, number2(-kk)),
          parts.length ? parts.reduce((a, b) => add(a, b)) : ZERO5
        ),
        radius: radius2
      };
    }
    if (term.rest !== void 0 || !isZeroNode4(term.gauss))
      throw new TransformError(
        "No table entry covers a factor like this one; the numerical transform still works."
      );
    const k = numericValue(term.power);
    if (k === void 0 || !Number.isInteger(k) || k < 0)
      throw new TransformError(
        "Only whole powers of n have a Z-transform table entry."
      );
    const r = ratioOf(term.growth);
    const rv = numericValue(r);
    let node;
    let radius = rv === void 0 ? void 0 : Math.abs(rv);
    if (!term.osc) {
      rules2.add(String.raw`\mathcal{Z}\left\{r^{n}\right\}=\frac{z}{z-r}`);
      node = divide(Z, subtract(Z, r));
    } else {
      const theta = term.osc.freq;
      if (term.osc.kind === "sin" || term.osc.kind === "cos") {
        rules2.add(
          String.raw`\mathcal{Z}\left\{r^{n}\cos\theta n\right\}=\frac{z\left(z-r\cos\theta\right)}{z^{2}-2rz\cos\theta+r^{2}},\ \mathcal{Z}\left\{r^{n}\sin\theta n\right\}=\frac{rz\sin\theta}{z^{2}-2rz\cos\theta+r^{2}}`
        );
        const den = add(
          subtract(
            power2(Z, number2(2)),
            multiply(number2(2), multiply(r, multiply(Z, call("cos", theta))))
          ),
          power2(r, number2(2))
        );
        node = term.osc.kind === "cos" ? divide(
          multiply(Z, subtract(Z, multiply(r, call("cos", theta)))),
          den
        ) : divide(multiply(r, multiply(Z, call("sin", theta))), den);
      } else {
        rules2.add(String.raw`\cosh\theta n=\frac{e^{\theta n}+e^{-\theta n}}{2}`);
        const up = multiply(r, power2(id3("e"), theta));
        const down = multiply(r, power2(id3("e"), negative2(theta)));
        const sign2 = term.osc.kind === "cosh" ? add : subtract;
        node = multiply(
          number2(0.5),
          sign2(divide(Z, subtract(Z, up)), divide(Z, subtract(Z, down)))
        );
        const th = numericValue(theta);
        radius = radius === void 0 || th === void 0 ? void 0 : radius * Math.exp(Math.abs(th));
      }
    }
    if (k > 0)
      rules2.add(
        String.raw`\mathcal{Z}\left\{n^{k}x\left[n\right]\right\}=\left(-z\frac{d}{dz}\right)^{k}X\left(z\right)`
      );
    for (let i = 0; i < k; i++)
      node = fold(negative2(multiply(Z, differentiate(node, z))));
    return { node: multiply(term.coef, node), radius };
  }
  function zTransform(x, n, z) {
    const rules2 = /* @__PURE__ */ new Set();
    let radius = 0;
    const parts = decompose2(x, n).map((t) => {
      const r = zTerm(t, n, z, rules2);
      radius = radius === void 0 || r.radius === void 0 ? void 0 : Math.max(radius, r.radius);
      return r.node;
    });
    const node = parts.length ? tidy(
      parts.reduce((a, b) => add(a, b)),
      z
    ) : ZERO5;
    return { node, rules: [...rules2], radius };
  }
  function binomialNode(n, k) {
    let out = ONE5;
    let f = 1;
    for (let j = 0; j < k - 1; j++) {
      out = multiply(out, j === 0 ? id3(n) : subtract(id3(n), number2(j)));
      f *= j + 1;
    }
    return f === 1 ? out : divide(out, number2(f));
  }
  function inverseZ(X, z, n) {
    const r = ratFromNode(X, z);
    if (r === void 0)
      throw new TransformError("NEEDS_NUMBERS");
    if (r.num.length > r.den.length)
      throw new TransformError(
        "X(z) grows faster than z: that is a sequence that starts before n = 0."
      );
    const split2 = partialFractionPieces(r.num, [ZERO, ...r.den]);
    if (split2 === void 0)
      throw new TransformError(
        "The poles are not exact here; the numerical inverse still works."
      );
    const rules2 = /* @__PURE__ */ new Set([
      String.raw`\text{partial fractions of }\frac{X\left(z\right)}{z}`,
      String.raw`\mathcal{Z}^{-1}\left\{\frac{z}{\left(z-p\right)^{k}}\right\}=\binom{n}{k-1}p^{n-k+1}`
    ]);
    const F = split2.field;
    const N = id3(n);
    const parts = [];
    for (const piece of split2.pieces) {
      if (piece.factor.kind === "linear") {
        const c3 = F.toNode(piece.numerator[0] ?? F.zero);
        const p = piece.factor.root;
        if (F.isZero(p)) {
          parts.push(piecewise(N, "=", number2(piece.at - 1), c3, ZERO5));
          continue;
        }
        parts.push(
          multiply(
            c3,
            multiply(
              binomialNode(n, piece.at),
              power2(F.toNode(p), add(N, number2(1 - piece.at)))
            )
          )
        );
        continue;
      }
      if (piece.at > 1)
        throw new TransformError(
          "A repeated complex pole pair has no table entry here; the numerical inverse still works."
        );
      const { b, c: c2 } = piece.factor;
      const A = piece.numerator[1] ?? F.zero;
      const B = piece.numerator[0] ?? F.zero;
      const half = F.of(rational(1n, 2n));
      const re = F.negate(F.multiply(b, half));
      const D = F.subtract(c2, F.multiply(re, re));
      if (F.sign(D) > 0) {
        rules2.add(
          String.raw`\frac{z\left(Az+B\right)}{z^{2}-2\rho z\cos\theta+\rho^{2}}\to\rho^{n}\left(A\cos\theta n+\frac{B+A\rho\cos\theta}{\rho\sin\theta}\sin\theta n\right)`
        );
        const rho = sqrtIn3(F, c2);
        const theta = call("arccos", divide(F.toNode(re), rho));
        const im = sqrtIn3(F, D);
        const nTheta = multiply(theta, N);
        parts.push(
          multiply(
            power2(rho, N),
            add(
              multiply(F.toNode(A), call("cos", nTheta)),
              multiply(
                divide(F.toNode(F.add(B, F.multiply(A, re))), im),
                call("sin", nTheta)
              )
            )
          )
        );
      } else {
        const g = sqrtIn3(F, F.negate(D));
        const p1 = add(F.toNode(re), g);
        const p2 = subtract(F.toNode(re), g);
        const coef = (p, q) => divide(add(multiply(F.toNode(A), p), F.toNode(B)), subtract(p, q));
        parts.push(
          add(
            multiply(coef(p1, p2), power2(p1, N)),
            multiply(coef(p2, p1), power2(p2, N))
          )
        );
      }
    }
    return {
      node: parts.length ? fold(parts.reduce((a, b) => add(a, b))) : ZERO5,
      rules: [...rules2]
    };
  }
  function mellin(f, t, s) {
    const rules2 = /* @__PURE__ */ new Set();
    const S = id3(s);
    let lo = -Infinity;
    let hi = Infinity;
    const strip = (a, b) => {
      lo = Math.max(lo, a);
      hi = Math.min(hi, b);
    };
    const parts = decompose2(f, t).map((term) => {
      if (term.delay !== void 0 || term.impulse !== void 0)
        throw new TransformError(
          "Steps and impulses have no Mellin table entry here; the numerical transform still works."
        );
      const sp = isZeroNode4(term.power) ? S : add(S, term.power);
      const p = numericValue(term.power) ?? 0;
      if (term.rest) {
        const r = ratFromNode(term.rest, t);
        if (r && !term.osc && isZeroNode4(term.growth) && isZeroNode4(term.gauss)) {
          const isOver = (den) => r.num.length === 1 && r.den.length === den.length && r.den.every(
            (c2, i) => equals(
              multiply2(c2, rational(1n)),
              multiply2(r.num[0], rational(BigInt(den[i])))
            )
          );
          if (isOver([1, 1])) {
            strip(-p, 1 - p);
            rules2.add(
              String.raw`\mathcal{M}\left\{\frac{1}{1+t}\right\}=\frac{\pi}{\sin\pi s}`
            );
            return multiply(
              term.coef,
              divide(id3("pi"), call("sin", multiply(id3("pi"), sp)))
            );
          }
          if (isOver([1, 0, 1])) {
            strip(-p, 2 - p);
            rules2.add(
              String.raw`\mathcal{M}\left\{\frac{1}{1+t^{2}}\right\}=\frac{\pi}{2\sin\frac{\pi s}{2}}`
            );
            return multiply(
              term.coef,
              divide(
                id3("pi"),
                multiply(
                  number2(2),
                  call("sin", divide(multiply(id3("pi"), sp), number2(2)))
                )
              )
            );
          }
        }
        throw new TransformError(
          "No Mellin table entry covers a factor like this one; the numerical transform still works."
        );
      }
      if (!isZeroNode4(term.gauss)) {
        if (term.osc !== void 0 || !isZeroNode4(term.growth))
          throw new TransformError(
            "Only a plain Gaussian has a Mellin table entry here."
          );
        const c2 = fold(negative2(term.gauss));
        strip(-p, Infinity);
        rules2.add(
          String.raw`\mathcal{M}\left\{e^{-ct^{2}}\right\}=\frac{\Gamma\left(\frac{s}{2}\right)}{2c^{\frac{s}{2}}}`
        );
        const half = divide(sp, number2(2));
        return multiply(
          term.coef,
          divide(call("Gamma", half), multiply(number2(2), power2(c2, half)))
        );
      }
      if (term.osc) {
        if (!isZeroNode4(term.growth) || term.osc.kind.endsWith("h"))
          throw new TransformError(
            "Only sin bt and cos bt alone have a Mellin table entry here."
          );
        strip(term.osc.kind === "sin" ? -1 - p : -p, 1 - p);
        rules2.add(
          String.raw`\mathcal{M}\left\{\cos bt\right\}=\frac{\Gamma\left(s\right)\cos\frac{\pi s}{2}}{b^{s}}`
        );
        return multiply(
          term.coef,
          divide(
            multiply(
              call("Gamma", sp),
              call(term.osc.kind, divide(multiply(id3("pi"), sp), number2(2)))
            ),
            power2(term.osc.freq, sp)
          )
        );
      }
      const a = fold(negative2(term.growth));
      const av = numericValue(a);
      if (isZeroNode4(a) || av !== void 0 && av < 0)
        throw new TransformError(
          "A power of t alone, or a growing exponential, has no Mellin transform."
        );
      strip(-p, Infinity);
      rules2.add(
        String.raw`\mathcal{M}\left\{t^{p}e^{-at}\right\}=\frac{\Gamma\left(s+p\right)}{a^{s+p}}`
      );
      return multiply(term.coef, divide(call("Gamma", sp), power2(a, sp)));
    });
    if (lo >= hi)
      throw new TransformError(
        "The terms converge on strips that do not meet: no Mellin transform."
      );
    return {
      node: parts.length ? fold(parts.reduce((x, y) => add(x, y))) : ZERO5,
      rules: [...rules2],
      strip: [lo, hi]
    };
  }
  function hankel(f, r, k) {
    const rules2 = /* @__PURE__ */ new Set();
    const K = id3(k);
    const parts = decompose2(f, r).map((term) => {
      if (term.delay !== void 0 || term.impulse !== void 0 || term.osc !== void 0)
        throw new TransformError(
          "No Hankel table entry covers this; the numerical transform still works."
        );
      const p = numericValue(term.power);
      if (term.rest) {
        const { rest } = term;
        if (p === 0 && rest.type === "BinaryOperator" && rest.name === "Divide" && numericValue(rest.left) === 1 && rest.right.type === "FunctionCall" && rest.right.callee.symbol === "sqrt") {
          const q2 = ratFromNode(rest.right.args[0], r);
          if (q2 && q2.den.length === 1 && q2.num.length === 3 && isZero(q2.num[1])) {
            const [, , lead] = q2.num;
            const a2 = divide3(q2.num[0], lead);
            rules2.add(
              String.raw`\mathcal{H}_{0}\left\{\frac{1}{\sqrt{r^{2}+a^{2}}}\right\}=\frac{e^{-ak}}{k}`
            );
            const a3 = call("sqrt", ratToNode({ num: [a2], den: [ONE] }, r));
            return multiply(
              divide(
                term.coef,
                call("sqrt", ratToNode({ num: [lead], den: [ONE] }, r))
              ),
              divide(power2(id3("e"), negative2(multiply(a3, K))), K)
            );
          }
        }
        throw new TransformError(
          "No Hankel table entry covers a factor like this one; the numerical transform still works."
        );
      }
      if (!isZeroNode4(term.gauss)) {
        if (!isZeroNode4(term.growth) || p === void 0 || p % 2 !== 0 || p < 0)
          throw new TransformError(
            "Only r^{2m}e^{\u2212cr\xB2} has a Hankel table entry here."
          );
        rules2.add(
          String.raw`\mathcal{H}_{0}\left\{e^{-cr^{2}}\right\}=\frac{e^{-\frac{k^{2}}{4c}}}{2c},\ r^{2}\to-\frac{\partial}{\partial c}`
        );
        const C = "c_{gauss}";
        let base2 = divide(
          power2(
            id3("e"),
            negative2(divide(power2(K, number2(2)), multiply(number2(4), id3(C))))
          ),
          multiply(number2(2), id3(C))
        );
        for (let m = 0; m < p / 2; m++)
          base2 = negative2(differentiate(base2, C));
        return multiply(
          term.coef,
          fold(replaceIdentifier(base2, C, fold(negative2(term.gauss))))
        );
      }
      const a = fold(negative2(term.growth));
      if (isZeroNode4(a)) {
        if (p === -1) {
          rules2.add(
            String.raw`\mathcal{H}_{0}\left\{\frac{1}{r}\right\}=\frac{1}{k}`
          );
          return divide(term.coef, K);
        }
        throw new TransformError(
          "A power of r alone has no Hankel transform as a function."
        );
      }
      const q = add(power2(a, number2(2)), power2(K, number2(2)));
      rules2.add(
        String.raw`\mathcal{H}_{0}\left\{e^{-ar}\right\}=\frac{a}{\left(a^{2}+k^{2}\right)^{\frac{3}{2}}},\ \mathcal{H}_{0}\left\{\frac{e^{-ar}}{r}\right\}=\frac{1}{\sqrt{a^{2}+k^{2}}}`
      );
      if (p === 0)
        return multiply(term.coef, divide(a, power2(q, number2(1.5))));
      if (p === -1)
        return multiply(term.coef, divide(ONE5, call("sqrt", q)));
      if (p === 1)
        return multiply(
          term.coef,
          divide(
            subtract(
              multiply(number2(2), power2(a, number2(2))),
              power2(K, number2(2))
            ),
            power2(q, number2(2.5))
          )
        );
      throw new TransformError(
        "Only e^{\u2212ar}, e^{\u2212ar}/r and r\xB7e^{\u2212ar} have Hankel table entries here."
      );
    });
    return {
      node: parts.length ? fold(parts.reduce((x, y) => add(x, y))) : ZERO5,
      rules: [...rules2]
    };
  }
  function rationalHilbert(rf, t, rules2) {
    const split2 = partialFractionPieces(rf.num, rf.den);
    if (split2 === void 0)
      throw new TransformError(
        "The poles are not exact here; the numerical transform still works."
      );
    if (split2.whole.some((q, k) => k > 0 && !isZero(q)))
      throw new TransformError(
        "A polynomial part grows: no Hilbert transform as a function."
      );
    rules2.add(
      String.raw`\mathcal{H}\left\{\frac{1}{t^{2}+\beta^{2}}\right\}=\frac{t}{\beta\left(t^{2}+\beta^{2}\right)},\ \mathcal{H}\left\{\frac{t}{t^{2}+\beta^{2}}\right\}=-\frac{\beta}{t^{2}+\beta^{2}}`
    );
    const F = split2.field;
    const parts = [];
    for (const piece of split2.pieces) {
      if (piece.factor.kind === "linear")
        throw new TransformError(
          "A pole on the real line: the Hilbert transform's integral does not exist there."
        );
      if (piece.at > 2)
        throw new TransformError(
          "A factor cubed or higher has no table entry here."
        );
      const { b, c: c2 } = piece.factor;
      const alpha = F.divide(F.negate(b), F.of(rational(2n)));
      const D = F.subtract(c2, F.multiply(alpha, alpha));
      if (F.sign(D) <= 0)
        throw new TransformError(
          "A pole on the real line: no Hilbert transform as a function."
        );
      const A = piece.numerator[1] ?? F.zero;
      const B = F.add(piece.numerator[0] ?? F.zero, F.multiply(A, alpha));
      const X = F.isZero(alpha) ? id3(t) : subtract(id3(t), F.toNode(alpha));
      const beta2 = "b_{hilbert}";
      const Bt = id3(beta2);
      const den = add(power2(X, number2(2)), power2(Bt, number2(2)));
      let even = divide(X, multiply(Bt, den));
      let odd = negative2(divide(Bt, den));
      if (piece.at === 2) {
        const scale = negative2(divide(ONE5, multiply(number2(2), Bt)));
        even = multiply(scale, differentiate(even, beta2));
        odd = multiply(scale, differentiate(odd, beta2));
      }
      const value = sqrtIn3(F, D);
      parts.push(
        replaceIdentifier(
          add(multiply(F.toNode(B), even), multiply(F.toNode(A), odd)),
          beta2,
          value
        )
      );
    }
    return parts.length ? fold(parts.reduce((x, y) => add(x, y))) : ZERO5;
  }
  function hilbert(f, t) {
    const rules2 = /* @__PURE__ */ new Set();
    const whole = ratFromNode(f, t);
    if (whole && whole.den.length > 1)
      return { node: rationalHilbert(whole, t, rules2), rules: [...rules2] };
    const rational2 = [];
    const parts = [];
    for (const term of decompose2(f, t)) {
      if (!isZeroNode4(term.growth) || !isZeroNode4(term.gauss) || term.delay !== void 0 || term.impulse)
        throw new TransformError(
          "No Hilbert table entry covers this; the numerical transform still works."
        );
      if (term.rest !== void 0 || !isZeroNode4(term.power)) {
        if (term.osc)
          throw new TransformError(
            "A rational signal times an oscillation has no exact rule here."
          );
        rational2.push(termNode(term, t));
        continue;
      }
      if (!term.osc) {
        rules2.add(String.raw`\mathcal{H}\left\{c\right\}=0`);
        continue;
      }
      if (term.osc.kind.endsWith("h"))
        throw new TransformError("sinh and cosh grow: no Hilbert transform.");
      rules2.add(
        String.raw`\mathcal{H}\left\{\cos bt\right\}=\sin bt,\ \mathcal{H}\left\{\sin bt\right\}=-\cos bt`
      );
      const arg = multiply(term.osc.freq, id3(t));
      parts.push(
        multiply(
          term.coef,
          term.osc.kind === "cos" ? call("sin", arg) : negative2(call("cos", arg))
        )
      );
    }
    if (rational2.length) {
      const r = ratFromNode(fold(rational2.reduce((a, b) => add(a, b))), t);
      if (r === void 0)
        throw new TransformError("NEEDS_NUMBERS");
      parts.push(rationalHilbert(r, t, rules2));
    }
    return {
      node: parts.length ? fold(parts.reduce((x, y) => add(x, y))) : ZERO5,
      rules: [...rules2]
    };
  }

  // src/calculus/transforms/numeric.ts
  var c = (re, im = 0) => ({ re, im });
  var cadd = (a, b) => c(a.re + b.re, a.im + b.im);
  var csub = (a, b) => c(a.re - b.re, a.im - b.im);
  var cmul = (a, b) => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  function cdiv(a, b) {
    const d = b.re * b.re + b.im * b.im;
    return c((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  }
  var cexp = (a) => {
    const m = Math.exp(a.re);
    return c(m * Math.cos(a.im), m * Math.sin(a.im));
  };
  var clog = (a) => c(Math.log(Math.hypot(a.re, a.im)), Math.atan2(a.im, a.re));
  function cpow(a, b) {
    if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 64) {
      let out = c(1);
      for (let i = 0; i < Math.abs(b.re); i++)
        out = cmul(out, a);
      return b.re < 0 ? cdiv(c(1), out) : out;
    }
    if (a.re === 0 && a.im === 0)
      return c(0);
    return cexp(cmul(b, clog(a)));
  }
  var csin = (a) => c(Math.sin(a.re) * Math.cosh(a.im), Math.cos(a.re) * Math.sinh(a.im));
  var ccos = (a) => c(Math.cos(a.re) * Math.cosh(a.im), -Math.sin(a.re) * Math.sinh(a.im));
  var I = c(0, 1);
  function cevaluate(node, bindings) {
    const nan = c(NaN, NaN);
    switch (node.type) {
      case "Constant":
        return c(node.value);
      case "Identifier":
        if (bindings[node.symbol])
          return bindings[node.symbol];
        if (node.symbol === "pi")
          return c(Math.PI);
        if (node.symbol === "e")
          return c(Math.E);
        return nan;
      case "Negative": {
        const a = cevaluate(node.arg, bindings);
        return c(-a.re, -a.im);
      }
      case "BinaryOperator": {
        const a = cevaluate(node.left, bindings);
        const b = cevaluate(node.right, bindings);
        switch (node.name) {
          case "Add":
            return cadd(a, b);
          case "Subtract":
            return csub(a, b);
          case "Multiply":
          case "CrossMultiply":
            return cmul(a, b);
          case "Divide":
            return cdiv(a, b);
          case "Exponent":
            return cpow(a, b);
        }
        return nan;
      }
      case "FunctionCall": {
        const args = node.args.map((x) => cevaluate(x, bindings));
        const [a] = args;
        switch (node.callee.symbol) {
          case "exp":
            return cexp(a);
          case "sin":
            return csin(a);
          case "cos":
            return ccos(a);
          case "sinh":
            return cmul(c(0, -1), csin(cmul(I, a)));
          case "cosh":
            return ccos(cmul(I, a));
          case "sqrt":
            return cpow(a, c(0.5));
          case "ln":
            return clog(a);
          case "arctan": {
            return cmul(c(0, 0.5), clog(cdiv(cadd(I, a), csub(I, a))));
          }
        }
        if (args.every((x) => x.im === 0)) {
          const real = evaluate(node, {
            ...Object.fromEntries(
              Object.entries(bindings).map(([k, v]) => [k, v.re])
            )
          });
          return c(real);
        }
        return nan;
      }
      default: {
        const real = Object.values(bindings).every((v) => v.im === 0) ? evaluate(
          node,
          Object.fromEntries(
            Object.entries(bindings).map(([k, v]) => [k, v.re])
          )
        ) : NaN;
        return c(real);
      }
    }
  }
  function tanhSinh(f, a, b) {
    const half = (b - a) / 2;
    const mid = (a + b) / 2;
    let previous = NaN;
    for (let level = 3; level <= 8; level++) {
      const h = 1 / 2 ** level;
      let total = 0;
      for (let k = -6 / h; k <= 6 / h; k++) {
        const x = k * h;
        const u = Math.PI / 2 * Math.sinh(x);
        const w = Math.cosh(u);
        const y = Math.tanh(u);
        const weight = Math.PI / 2 * Math.cosh(x) / (w * w);
        if (weight < 1e-300)
          continue;
        const value = f(mid + half * y);
        if (Number.isFinite(value))
          total += weight * value;
      }
      total *= h * half;
      if (Math.abs(total - previous) <= 1e-11 * Math.max(1, Math.abs(total)))
        return total;
      previous = total;
    }
    return previous;
  }
  function expSinh(f, a) {
    let previous = NaN;
    for (let level = 3; level <= 8; level++) {
      const h = 1 / 2 ** level;
      let total = 0;
      for (let k = -5 / h; k <= 4 / h; k++) {
        const x = k * h;
        const t = Math.exp(Math.PI / 2 * Math.sinh(x));
        const weight = t * (Math.PI / 2) * Math.cosh(x);
        if (!Number.isFinite(weight))
          break;
        const value = f(a + t);
        if (Number.isFinite(value))
          total += weight * value;
      }
      total *= h;
      if (Math.abs(total - previous) <= 1e-11 * Math.max(1, Math.abs(total)))
        return total;
      previous = total;
    }
    return previous;
  }
  function halfLine(f, breaks = []) {
    const cuts = [...new Set(breaks.filter((b) => b > 0))].sort((x, y) => x - y);
    let total = 0;
    let from = 0;
    for (const cut of cuts) {
      total += tanhSinh(f, from, cut);
      from = cut;
    }
    return total + expSinh(f, from);
  }
  var GL_X2 = [
    -0.9739065285171717,
    -0.8650633666889845,
    -0.6794095682990244,
    -0.4333953941292472,
    -0.1488743389816312,
    0.1488743389816312,
    0.4333953941292472,
    0.6794095682990244,
    0.8650633666889845,
    0.9739065285171717
  ];
  var GL_W2 = [
    0.0666713443086881,
    0.1494513491505806,
    0.219086362515982,
    0.2692667143915596,
    0.2955242247147529,
    0.2955242247147529,
    0.2692667143915596,
    0.219086362515982,
    0.1494513491505806,
    0.0666713443086881
  ];
  function gaussPanels(f, a, b, panels) {
    const w = (b - a) / panels;
    let total = 0;
    for (let p = 0; p < panels; p++) {
      const m = a + (p + 0.5) * w;
      for (let i = 0; i < 10; i++) {
        const value = f(m + w / 2 * GL_X2[i]);
        if (Number.isFinite(value))
          total += GL_W2[i] * value;
      }
    }
    return total * w / 2;
  }
  function decayEdge(f, side, tolerance = 1e-13) {
    let peak = 0;
    for (let t = 0; t <= 10; t += 0.05)
      peak = Math.max(peak, Math.abs(f(side * t)) || 0);
    if (peak === 0)
      return 1;
    for (let L2 = 8; L2 <= 400; L2 *= 1.5) {
      let largest = 0;
      for (let k = 0; k <= 40; k++)
        largest = Math.max(largest, Math.abs(f(side * L2 * (1 + k / 40))) || 0);
      if (largest <= tolerance * peak)
        return L2;
    }
    return Infinity;
  }
  function wynn(sums) {
    let prev = new Array(sums.length + 1).fill(0);
    let cur = [...sums];
    let best = sums[sums.length - 1];
    for (let k = 1; cur.length > 1; k++) {
      const next = [];
      for (let i = 0; i + 1 < cur.length; i++) {
        const d = cur[i + 1] - cur[i];
        next.push((prev[i + 1] ?? 0) + (d === 0 ? 1e300 : 1 / d));
      }
      prev = cur;
      cur = next;
      if (k % 2 === 0 && cur.length)
        best = cur[cur.length - 1];
    }
    const n = sums.length;
    const last = sums[n - 1];
    const step = Math.abs(last - sums[n - 2]);
    if (Number.isFinite(best) && Math.abs(best - last) <= 100 * step + 1e-300)
      return best;
    return (last + sums[n - 2]) / 2;
  }
  function oscillatoryTail(g, A, half) {
    if (!Number.isFinite(half) || half <= 0)
      return expSinh(g, A);
    const sums = [];
    let total = 0;
    const panels = Math.max(2, Math.ceil(half / 4));
    for (let k = 0; k < 40; k++) {
      total += gaussPanels(g, A + k * half, A + (k + 1) * half, panels);
      sums.push(total);
    }
    return wynn(sums);
  }
  function zeroCrossingTail(g, A) {
    const zeros = [A];
    const step = 0.05;
    let previous = g(A);
    for (let t = A + step; t < A + 600 && zeros.length < 41; t += step) {
      const value = g(t);
      if (Number.isFinite(value) && Number.isFinite(previous) && value * previous < 0) {
        let lo = t - step;
        let hi = t;
        for (let i = 0; i < 40; i++) {
          const mid = (lo + hi) / 2;
          if (g(mid) * g(lo) <= 0)
            hi = mid;
          else
            lo = mid;
        }
        zeros.push((lo + hi) / 2);
      }
      previous = value;
    }
    if (zeros.length < 8)
      return expSinh(g, A);
    const sums = [];
    let total = 0;
    for (let k = 0; k + 1 < zeros.length; k++) {
      total += gaussPanels(g, zeros[k], zeros[k + 1], 2);
      sums.push(total);
    }
    return wynn(sums);
  }
  function slowHalfLine(g, breaks = []) {
    if (decayEdge(g, 1, 1e-10) <= 400)
      return halfLine(g, breaks);
    const A = 60;
    const cuts = [
      0,
      ...breaks.filter((b) => b > 0 && b < A).sort((p, q) => p - q),
      A
    ];
    let core = 0;
    for (let i = 0; i + 1 < cuts.length; i++)
      core += gaussPanels(
        g,
        cuts[i],
        cuts[i + 1],
        Math.max(4, Math.ceil(4 * (cuts[i + 1] - cuts[i])))
      );
    return core + zeroCrossingTail(g, A);
  }
  var CORE = 60;
  function decays(f, side) {
    let peak = 0;
    for (let t = 0; t <= 10; t += 0.05)
      peak = Math.max(peak, Math.abs(f(side * t)) || 0);
    let far = 0;
    for (let k = 0; k <= 50; k++)
      far = Math.max(far, Math.abs(f(side * (300 + 2 * k))) || 0);
    return far <= 1e-3 * peak;
  }
  function oscillatoryWholeLine(f, omega, breaks = [], from = -Infinity) {
    const edgeLeft = from === -Infinity ? decayEdge(f, -1) : -from;
    const edgeRight = decayEdge(f, 1);
    if (!decays(f, 1) || from === -Infinity && !decays(f, -1))
      return void 0;
    const core = Math.min(
      4e3,
      Math.max(CORE, 10 * (Math.PI / Math.abs(omega || 1e-9)))
    );
    const left = Math.min(edgeLeft, core);
    const right = Math.min(edgeRight, core);
    const half = Math.PI / Math.abs(omega);
    let tailRe = 0;
    let tailIm = 0;
    if (edgeRight > core) {
      tailRe += oscillatoryTail((t) => f(t) * Math.cos(omega * t), core, half);
      tailIm -= oscillatoryTail((t) => f(t) * Math.sin(omega * t), core, half);
    }
    if (from === -Infinity && edgeLeft > core) {
      tailRe += oscillatoryTail((u) => f(-u) * Math.cos(omega * u), core, half);
      tailIm += oscillatoryTail((u) => f(-u) * Math.sin(omega * u), core, half);
    }
    const body = wholeLineCore(f, omega, breaks, left, right);
    return { re: body.re + tailRe, im: body.im + tailIm };
  }
  function wholeLineCore(f, omega, breaks, left, right) {
    const cuts = [
      // Always split at 0, where |t| has its kink and a step its jump.
      .../* @__PURE__ */ new Set([
        -left,
        ...[0, ...breaks].filter((b) => b > -left && b < right),
        right
      ])
    ].sort((x, y) => x - y);
    let re = 0;
    let im = 0;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const [a, b] = [cuts[k], cuts[k + 1]];
      const panels = Math.min(
        2e4,
        Math.max(16, Math.ceil((b - a) * (Math.abs(omega) + 1) / 1.5))
      );
      re += gaussPanels((t) => f(t) * Math.cos(omega * t), a, b, panels);
      im -= gaussPanels((t) => f(t) * Math.sin(omega * t), a, b, panels);
    }
    return { re, im };
  }
  function talbot(F, t, M = 24) {
    if (t <= 0)
      return NaN;
    const r = 2 * M / (5 * t);
    let total = 0.5 * Math.exp(r * t) * F(c(r)).re;
    for (let k = 1; k < M; k++) {
      const theta = k * Math.PI / M;
      const cot = 1 / Math.tan(theta);
      const s = c(r * theta * cot, r * theta);
      const sigma = theta + (theta * cot - 1) * cot;
      const term = cmul(cmul(cexp(c(t * s.re, t * s.im)), F(s)), c(1, sigma));
      total += term.re;
    }
    return r / M * total;
  }
  function inverseZNumeric(X, n, R) {
    const N = 1024;
    let total = 0;
    for (let k = 0; k < N; k++) {
      const theta = 2 * Math.PI * k / N;
      const z = c(R * Math.cos(theta), R * Math.sin(theta));
      const value = cmul(X(z), cexp(c(0, n * theta)));
      total += value.re;
    }
    return R ** n * total / N;
  }

  // src/calculus/transforms/signs.ts
  var isConstant2 = (n) => n.type === "Constant";
  var isOp = (n, name) => n.type === "BinaryOperator" && n.name === name;
  function leadsNegative(n) {
    if (n.type === "Negative")
      return true;
    if (isConstant2(n))
      return n.value < 0;
    if (isOp(n, "Multiply") || isOp(n, "Divide"))
      return leadsNegative(n.left);
    return false;
  }
  function allNegative(n) {
    if (isOp(n, "Add"))
      return allNegative(n.left) && allNegative(n.right);
    if (isOp(n, "Subtract"))
      return allNegative(n.left) && !leadsNegative(n.right);
    return leadsNegative(n);
  }
  function negate2(n) {
    if (n.type === "Negative")
      return n.arg;
    if (isConstant2(n))
      return number2(-n.value);
    if ((isOp(n, "Multiply") || isOp(n, "Divide")) && leadsNegative(n.left))
      return binop2(
        n.name,
        negate2(n.left),
        n.right
      );
    if (allNegative(n)) {
      if (isOp(n, "Add"))
        return binop2("Add", negate2(n.left), negate2(n.right));
      if (isOp(n, "Subtract"))
        return binop2("Subtract", negate2(n.left), n.right);
    }
    if (isOp(n, "Subtract"))
      return binop2("Subtract", n.right, n.left);
    return negative2(n);
  }
  function reciprocalInteger(value) {
    const k = 1 / value;
    return Number.isInteger(Math.round(k)) && Math.abs(k - Math.round(k)) < 1e-12 && Math.round(k) >= 2 && Math.round(k) <= 100 ? Math.round(k) : void 0;
  }
  var gcd5 = (a, b) => b === 0 ? a : gcd5(b, a % b);
  function leadingConstant(n) {
    if (!isOp(n, "Multiply"))
      return void 0;
    if (isConstant2(n.left))
      return { c: n.left.value, rest: n.right };
    const inner = leadingConstant(n.left);
    return inner && { c: inner.c, rest: binop2("Multiply", inner.rest, n.right) };
  }
  function quotient(left, right) {
    const lead = leadingConstant(left);
    if (lead !== void 0 && isConstant2(right) && Number.isInteger(lead.c) && Number.isInteger(right.value) && right.value > 0) {
      const g = gcd5(Math.abs(lead.c), right.value);
      if (g > 1) {
        const c2 = lead.c / g;
        const d = right.value / g;
        const top = c2 === 1 ? lead.rest : binop2("Multiply", number2(c2), lead.rest);
        return d === 1 ? top : binop2("Divide", top, number2(d));
      }
    }
    return binop2("Divide", left, right);
  }
  function rewrite(n) {
    if (n.type === "Negative")
      return negate2(rewrite(n.arg));
    if (n.type === "BinaryOperator") {
      const op = n;
      const left = rewrite(op.left);
      const right = rewrite(op.right);
      if (op.name === "Divide")
        return leadsNegative(left) ? negate2(quotient(negate2(left), right)) : quotient(left, right);
      if (op.name === "Multiply" && isConstant2(left)) {
        const k = reciprocalInteger(left.value);
        if (k !== void 0)
          return binop2("Divide", right, number2(k));
      }
      if (op.name === "Add" && leadsNegative(right))
        return binop2("Subtract", left, negate2(right));
      if (op.name === "Subtract" && leadsNegative(right))
        return binop2("Add", left, negate2(right));
      return binop2(op.name, left, right);
    }
    if (n.type === "FunctionCall") {
      const f = n;
      const args = f.args.map(rewrite);
      if (f.callee.type === "Identifier" && f.callee.symbol === "abs" && args.length === 1 && leadsNegative(args[0]))
        return call("abs", negate2(args[0]));
      const rebuilt = { ...n, args };
      return rebuilt;
    }
    return n;
  }
  function tidySigns(node) {
    return rewrite(node);
  }

  // src/calculus/transforms/index.ts
  var TRANSFORMS = [
    {
      kind: "laplace",
      name: "laplace",
      title: "Laplace",
      symbol: String.raw`\mathcal{L}`,
      definition: String.raw`F\left(s\right)=\int_{0}^{\infty}f\left(t\right)e^{-st}dt`,
      from: "t",
      to: "s"
    },
    {
      kind: "invlaplace",
      name: "invlaplace",
      title: "Inverse Laplace",
      symbol: String.raw`\mathcal{L}^{-1}`,
      definition: String.raw`f\left(t\right)=\frac{1}{2\pi i}\int_{\gamma-i\infty}^{\gamma+i\infty}F\left(s\right)e^{st}ds`,
      from: "s",
      to: "t"
    },
    {
      kind: "bilaplace",
      name: "bilaplace",
      title: "Two-sided Laplace",
      symbol: String.raw`\mathcal{B}`,
      definition: String.raw`F\left(s\right)=\int_{-\infty}^{\infty}f\left(t\right)e^{-st}dt`,
      from: "t",
      to: "s"
    },
    {
      kind: "fourier",
      name: "fourier",
      title: "Fourier",
      symbol: String.raw`\mathcal{F}`,
      definition: String.raw`F\left(\omega\right)=\int_{-\infty}^{\infty}f\left(t\right)e^{-i\omega t}dt`,
      from: "t",
      to: "omega"
    },
    {
      kind: "invfourier",
      name: "invfourier",
      title: "Inverse Fourier",
      symbol: String.raw`\mathcal{F}^{-1}`,
      definition: String.raw`f\left(t\right)=\frac{1}{2\pi}\int_{-\infty}^{\infty}F\left(\omega\right)e^{i\omega t}d\omega`,
      from: "omega",
      to: "t"
    },
    {
      kind: "fouriercos",
      name: "fouriercos",
      title: "Fourier cosine",
      symbol: String.raw`\mathcal{F}_{c}`,
      definition: String.raw`F_{c}\left(\omega\right)=\int_{0}^{\infty}f\left(t\right)\cos\left(\omega t\right)dt`,
      from: "t",
      to: "omega"
    },
    {
      kind: "fouriersin",
      name: "fouriersin",
      title: "Fourier sine",
      symbol: String.raw`\mathcal{F}_{s}`,
      definition: String.raw`F_{s}\left(\omega\right)=\int_{0}^{\infty}f\left(t\right)\sin\left(\omega t\right)dt`,
      from: "t",
      to: "omega"
    },
    {
      kind: "ztrans",
      name: "ztrans",
      title: "Z",
      symbol: String.raw`\mathcal{Z}`,
      definition: String.raw`X\left(z\right)=\sum_{n=0}^{\infty}x\left[n\right]z^{-n}`,
      from: "n",
      to: "z",
      discreteIn: true
    },
    {
      kind: "invztrans",
      name: "invztrans",
      title: "Inverse Z",
      symbol: String.raw`\mathcal{Z}^{-1}`,
      definition: String.raw`x\left[n\right]=\frac{1}{2\pi i}\oint X\left(z\right)z^{n-1}dz`,
      from: "z",
      to: "n",
      discreteOut: true
    },
    {
      kind: "mellin",
      name: "mellin",
      title: "Mellin",
      symbol: String.raw`\mathcal{M}`,
      definition: String.raw`F\left(s\right)=\int_{0}^{\infty}t^{s-1}f\left(t\right)dt`,
      from: "t",
      to: "s"
    },
    {
      kind: "hankel",
      name: "hankel",
      title: "Hankel (order 0)",
      symbol: String.raw`\mathcal{H}_{0}`,
      definition: String.raw`F\left(k\right)=\int_{0}^{\infty}f\left(r\right)J_{0}\left(kr\right)r\,dr`,
      from: "r",
      to: "k"
    },
    {
      kind: "hilbert",
      name: "hilbert",
      title: "Hilbert",
      symbol: String.raw`\mathcal{H}`,
      definition: String.raw`\left(\mathcal{H}f\right)\left(x\right)=\frac{1}{\pi}\operatorname{p.v.}\int_{-\infty}^{\infty}\frac{f\left(t\right)}{x-t}dt`,
      from: "t",
      to: "x"
    }
  ];
  var transformInfo = (kind) => TRANSFORMS.find((t) => t.kind === kind);
  var ZERO6 = number2(0);
  function substitute(node, values, keep) {
    let out = node;
    const used = [];
    for (const name of identifiersIn(node)) {
      if (name === keep || name === "pi" || name === "e")
        continue;
      const v = values[name];
      if (v === void 0)
        continue;
      out = replaceIdentifier(out, name, number2(v));
      used.push(name);
    }
    return { node: out, used };
  }
  function breaksOf(f, v) {
    try {
      const { right, left } = halves(f, v);
      const out = [];
      for (const [side, sign2] of [
        [right, 1],
        [left, -1]
      ])
        for (const term of decompose2(side, v)) {
          const d = term.delay && numericValue(term.delay);
          if (d !== void 0 && d !== null && d > 0)
            out.push(sign2 * d);
        }
      return out;
    } catch {
      return [];
    }
  }
  function exactFor(kind, f, from, to) {
    const base2 = { im: ZERO6, distributions: [], impulses: [] };
    switch (kind) {
      case "laplace": {
        const r = laplace(f, from, to);
        return {
          ...base2,
          re: r.node,
          rules: r.rules,
          condition: r.abscissa === void 0 ? void 0 : r.abscissa === -Infinity ? String.raw`\text{all }s` : String.raw`\operatorname{Re}s>${round2(r.abscissa)}`,
          range: r.abscissa === void 0 ? void 0 : [r.abscissa, Infinity]
        };
      }
      case "invlaplace": {
        const r = inverseLaplace(f, from, to);
        return {
          ...base2,
          re: r.node,
          impulses: r.impulses,
          rules: r.rules,
          condition: String.raw`t>0`
        };
      }
      case "bilaplace": {
        const { right, left } = halves(f, from);
        const r = bilateralLaplace(right, left, from, to);
        const [lo, hi] = r.strip;
        if (lo !== void 0 && hi !== void 0 && lo >= hi)
          throw new TransformError(
            "The two halves converge on strips that do not meet: no two-sided transform."
          );
        return {
          ...base2,
          re: r.node,
          rules: r.rules,
          condition: lo === void 0 || hi === void 0 ? void 0 : `${lo === -Infinity ? "" : `${round2(lo)}<`}\\operatorname{Re}s${hi === Infinity ? "" : `<${round2(hi)}`}`,
          range: lo === void 0 || hi === void 0 ? void 0 : [lo, hi]
        };
      }
      case "fourier": {
        const r = fourier(f, from, to);
        return { ...base2, ...r };
      }
      case "invfourier": {
        const r = inverseFourier(f, from, to);
        return { ...base2, ...r };
      }
      case "fouriercos":
      case "fouriersin": {
        const r = fourierCosSin(
          f,
          from,
          to,
          kind === "fouriercos" ? "cos" : "sin"
        );
        return { ...base2, ...r };
      }
      case "ztrans": {
        const r = zTransform(f, from, to);
        return {
          ...base2,
          re: r.node,
          rules: r.rules,
          condition: r.radius === void 0 ? void 0 : String.raw`\left|z\right|>${round2(r.radius)}`,
          range: r.radius === void 0 ? void 0 : [r.radius, Infinity]
        };
      }
      case "invztrans": {
        const r = inverseZ(f, from, to);
        return {
          ...base2,
          re: r.node,
          rules: r.rules,
          condition: String.raw`n=0,1,2,\ldots`
        };
      }
      case "mellin": {
        const r = mellin(f, from, to);
        const [lo, hi] = r.strip ?? [-Infinity, Infinity];
        return {
          ...base2,
          re: r.node,
          rules: r.rules,
          range: [lo, hi],
          condition: `${lo === -Infinity ? "" : `${round2(lo)}<`}\\operatorname{Re}s${hi === Infinity ? "" : `<${round2(hi)}`}`
        };
      }
      case "hankel": {
        const r = hankel(f, from, to);
        return { ...base2, re: r.node, rules: r.rules, condition: "k>0" };
      }
      case "hilbert": {
        const r = hilbert(f, from);
        return {
          ...base2,
          re: replaceIdentifier(r.node, from, { type: "Identifier", symbol: to }),
          rules: r.rules
        };
      }
    }
  }
  var round2 = (x) => String(Number(x.toPrecision(6)));
  function numericFor(kind, f, from) {
    const at = (v) => evaluate(f, { [from]: v });
    const breaks = breaksOf(f, from);
    const real = (x) => ({ re: x, im: 0 });
    switch (kind) {
      case "laplace":
        return (s) => real(halfLine((t) => at(t) * Math.exp(-s * t), breaks));
      case "bilaplace":
        return (s) => real(
          halfLine((t) => at(t) * Math.exp(-s * t), breaks) + halfLine(
            (t) => at(-t) * Math.exp(s * t),
            breaks.map((b) => -b)
          )
        );
      case "invlaplace": {
        let groups = [{ delay: 0, body: f }];
        try {
          const map = /* @__PURE__ */ new Map();
          for (const term of decompose2(f, from)) {
            const d = numericValue(term.growth);
            if (d === void 0 || term.impulse !== void 0 || term.delay !== void 0)
              throw new Error();
            map.set(-d, [
              ...map.get(-d) ?? [],
              termNode({ ...term, growth: ZERO6 }, from)
            ]);
          }
          groups = [...map.entries()].map(([delay, nodes]) => ({
            delay,
            body: nodes.reduce((a, b) => add(a, b))
          }));
        } catch {
        }
        return (t) => real(
          groups.reduce(
            (sum3, g) => t > g.delay ? sum3 + talbot((s) => cevaluate(g.body, { [from]: s }), t - g.delay) : sum3,
            0
          )
        );
      }
      case "fourier":
        return (w) => oscillatoryWholeLine(at, w, breaks) ?? { re: NaN, im: NaN };
      case "invfourier":
        return (t) => {
          const r = oscillatoryWholeLine(at, -t, breaks);
          return r ? { re: r.re / (2 * Math.PI), im: r.im / (2 * Math.PI) } : { re: NaN, im: NaN };
        };
      case "fouriercos":
      case "fouriersin":
        return (w) => {
          const r = oscillatoryWholeLine(at, w, breaks, 0);
          if (!r)
            return { re: NaN, im: NaN };
          return real(kind === "fouriercos" ? r.re : -r.im);
        };
      case "ztrans":
        return (z) => {
          let sum3 = 0;
          for (let n = 0; n < 2e5; n++) {
            const term = at(n) * z ** -n;
            if (!Number.isFinite(term))
              return real(NaN);
            sum3 += term;
            if (n > 20 && Math.abs(term) < 1e-16 * Math.max(1, Math.abs(sum3)))
              return real(sum3);
          }
          return real(NaN);
        };
      case "invztrans": {
        const R = poleRadius(f, from) * 1.25 + 0.25;
        return (n) => real(
          n < 0 ? 0 : inverseZNumeric(
            (z) => cevaluate(f, { [from]: z }),
            Math.round(n),
            R
          )
        );
      }
      case "mellin":
        return (s) => {
          const g = (u) => Math.exp(s * u) * at(Math.exp(u));
          return real(expSinh(g, 0) + expSinh((u) => g(-u), 0));
        };
      case "hankel":
        return (k) => {
          const g = (r) => at(r) * besselJ(0, k * r) * r;
          const edge = decayEdge((r) => at(Math.abs(r)) * Math.abs(r), 1, 1e-12);
          const L2 = Math.min(edge, 60);
          const panels = Math.min(2e4, Math.max(32, Math.ceil(L2 * (k + 1))));
          const core = gaussPanels(g, 0, L2, panels);
          return real(
            edge > 60 ? core + oscillatoryTail(g, L2, Math.PI / k) : core
          );
        };
      case "hilbert":
        return (x) => real(
          slowHalfLine((tau) => (at(x - tau) - at(x + tau)) / tau) / Math.PI
        );
    }
  }
  function poleRadius(X, z) {
    const r = ratFromNode(X, z);
    if (r === void 0 || r.den.length < 2)
      return 1;
    const lead = Math.abs(toNumber(r.den[r.den.length - 1]));
    let m = 0;
    for (const c2 of r.den.slice(0, -1))
      m = Math.max(m, Math.abs(toNumber(c2)) / lead);
    return 1 + m;
  }
  function domainFor(kind, range2) {
    const fallback = {
      laplace: [0.05, 10],
      bilaplace: [-5, 5],
      invlaplace: [0, 10],
      fourier: [-10, 10],
      invfourier: [-10, 10],
      hilbert: [-10, 10],
      fouriercos: [0, 10],
      fouriersin: [0, 10],
      hankel: [0, 10],
      ztrans: [1.05, 7],
      invztrans: [0, 30],
      mellin: [0.05, 0.95]
    };
    if (!range2)
      return fallback[kind];
    const [lo, hi] = range2;
    const width = kind === "ztrans" ? 6 : 10;
    if (Number.isFinite(lo) && Number.isFinite(hi)) {
      const pad = (hi - lo) * 0.02;
      return [lo + pad, hi - pad];
    }
    if (Number.isFinite(lo)) {
      const start = kind === "ztrans" ? Math.max(0, lo) : lo;
      return [start + 0.05, start + width];
    }
    if (Number.isFinite(hi))
      return [hi - width, hi - 0.05];
    return fallback[kind];
  }
  function transform(kind, input, options = {}) {
    const info = transformInfo(kind);
    const values = options.values ?? {};
    const letters = new Set(
      identifiersIn(input).filter((name) => name.length === 1 || name in values)
    );
    const f = normsToAbs(implicitProducts(input, letters));
    const from = options.from ?? guessVariable(f, info.from);
    const to = options.to ?? info.to;
    let exact;
    let refusal;
    let substituted = [];
    const reason = (error2) => error2.message === "NEEDS_NUMBERS" ? "The exact answer needs every letter to have a value." : error2.message === "NOT_RATIONAL" ? "No exact rule reaches this signal; the numerical transform still works." : error2.message;
    try {
      exact = tidy2(exactFor(kind, f, from, to));
    } catch (error2) {
      if (!(error2 instanceof TransformError))
        throw error2;
      refusal = reason(error2);
      const s = substitute(f, values, from);
      if (s.used.length) {
        try {
          exact = tidy2(exactFor(kind, s.node, from, to));
          substituted = s.used;
          refusal = void 0;
        } catch (again) {
          if (!(again instanceof TransformError))
            throw again;
          refusal = reason(again);
        }
      }
    }
    const numericInput = substitute(f, values, from).node;
    const numeric = numericFor(kind, numericInput, from);
    const domain = domainFor(kind, exact?.range);
    const answer = {
      info,
      from,
      to,
      exact,
      refusal,
      substituted,
      numeric,
      domain
    };
    if (exact)
      answer.check = compare2(
        exact,
        numeric,
        domain,
        values,
        to,
        !!info.discreteOut
      );
    return answer;
  }
  function tidy2(exact) {
    return {
      ...exact,
      re: tidySigns(fold(exact.re)),
      im: tidySigns(fold(exact.im))
    };
  }
  function guessVariable(f, preferred) {
    if (dependsOn(f, preferred))
      return preferred;
    const free = identifiersIn(f).filter((n) => n !== "pi" && n !== "e");
    return free.length === 1 ? free[0] : preferred;
  }
  function exactAt(exact, to, x, values = {}) {
    const b = { ...values, [to]: x };
    return { re: evaluate(exact.re, b), im: evaluate(exact.im, b) };
  }
  function compare2(exact, numeric, [a, b], values, to, discrete) {
    const xs = discrete ? [0, 1, 2, 3, 5, 8, 13] : [0.13, 0.29, 0.47, 0.61, 0.83].map((u) => a + (b - a) * u * 0.6);
    let maxError = 0;
    let samples = 0;
    for (const x of xs) {
      const e = exactAt(exact, to, x, values);
      const n = numeric(x);
      if (![e.re, e.im, n.re, n.im].every(Number.isFinite))
        continue;
      const scale = Math.max(1, Math.hypot(e.re, e.im));
      maxError = Math.max(maxError, Math.hypot(e.re - n.re, e.im - n.im) / scale);
      samples++;
    }
    return samples ? { maxError, samples } : void 0;
  }

  // docs/mockups/transforms/engine.ts
  var cfg;
  var desmosGlobal;
  var NAMES = [...TRANSFORMS.map((t) => t.name), "heaviside", "dirac"];
  function init(Desmos, calc) {
    desmosGlobal = Desmos;
    cfg = configFor(Desmos, calc);
  }
  var COMMANDS = "sin cos tan csc sec cot sinh cosh tanh arcsin arccos arctan ln log exp alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi rho sigma tau upsilon phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega";
  function configFor(Desmos, calc) {
    const config2 = buildConfigFromGlobals(Desmos, calc);
    for (const name of COMMANDS.split(" "))
      config2.commandNames.add(name);
    return config2;
  }
  function withNames(config2) {
    const out = withSpecialFunctionNames({ ...config2 });
    const have = new Set((out.autoOperatorNames ?? "").split(/\s+/));
    const missing = NAMES.filter((n) => !have.has(n));
    if (missing.length)
      out.autoOperatorNames = `${out.autoOperatorNames ?? ""} ${missing.join(" ")}`.trim();
    return out;
  }
  function installNames(calc) {
    const original = calc.controller.getMathquillConfig;
    calc.controller.getMathquillConfig = function(e) {
      return withNames(original.call(this, e));
    };
    calc.setState(calc.getState());
    if (desmosGlobal !== void 0)
      cfg = configFor(desmosGlobal, calc);
  }
  function defineSpecialFunctionsFor(calc, latex) {
    if (specialFunctionsIn(latex).length === 0)
      return 0;
    return ensureSpecialFunctions(
      calc,
      SPECIAL_FUNCTIONS.map((f) => f.symbol)
    );
  }
  var emit = (node) => toLatex(cfg, node);
  function readValues(latexList) {
    const values = {};
    for (const latex of latexList) {
      const m = /^([a-zA-Z](?:_\{?[a-zA-Z0-9]+\}?)?|\\[a-zA-Z]+)=(.+)$/.exec(
        latex
      );
      if (!m)
        continue;
      try {
        const name = parseLatex(cfg, m[1]);
        const value = evaluate(parseLatex(cfg, m[2]), {});
        if (name.type === "Identifier" && Number.isFinite(value))
          values[name.symbol] = value;
      } catch {
      }
    }
    return values;
  }
  function drawable(node) {
    const walk = (value) => {
      if (Array.isArray(value))
        return value.map(walk);
      if (value === null || typeof value !== "object")
        return value;
      const n = value;
      if (n.type === "FunctionCall" && n.callee.type === "Identifier" && n.callee.symbol === "heaviside") {
        const [arg] = n.args;
        return piecewise(
          walk(arg),
          ">=",
          number2(0),
          number2(1),
          number2(0)
        );
      }
      if (n.type === "FunctionCall" && n.callee.type === "Identifier" && n.callee.symbol === "dirac")
        return number2(0);
      const out = {};
      for (const [k, v] of Object.entries(n))
        out[k] = walk(v);
      return out;
    };
    return walk(node);
  }
  var asX = (node, v) => emit(drawable(v === "x" ? node : replaceIdentifier(node, v, id3("x"))));
  var isZero3 = (node) => identifiersIn(node).every((n) => n === "pi" || n === "e") && numericValue(node) === 0;
  var fmt = (x) => {
    if (!Number.isFinite(x))
      return "0";
    const r = Number(x.toPrecision(6));
    return Math.abs(r) < 1e-12 ? "0" : String(r);
  };
  var I_POWER = ["", "i", "-", "-i"];
  function distributionLatex(d, w) {
    const scale = emit(fold(multiply(d.coef, d.factor)));
    const delta = d.order === 0 ? "\\delta" : `\\delta^{\\left(${d.order}\\right)}`;
    const at = (point) => {
      const value = numericValue(point);
      const shifted = value === 0 ? emit(id3(w)) : value !== void 0 ? `${emit(id3(w))}${value < 0 ? "+" : "-"}${fmt(Math.abs(value))}` : emit(fold(add(id3(w), negative2(point))));
      return `${delta}\\left(${shifted}\\right)`;
    };
    const sum3 = d.shifts.map(
      (s, i) => `${i === 0 ? s.sign < 0 ? "-" : "" : s.sign < 0 ? "-" : "+"}${at(s.at)}`
    ).join("");
    const front = I_POWER[d.phase];
    const body = d.shifts.length > 1 ? `\\left(${sum3}\\right)` : sum3;
    return `${front}${scale === "1" ? "" : scale}${body}`;
  }
  function spikesOf(list2, values) {
    const out = [];
    for (const d of list2) {
      if (d.order !== 0)
        continue;
      let scale;
      try {
        scale = evaluate(multiply(d.coef, d.factor), values);
      } catch {
        continue;
      }
      const sign2 = d.phase >= 2 ? -1 : 1;
      const part = d.phase % 2 === 0 ? "re" : "im";
      for (const s of d.shifts) {
        let at;
        try {
          at = evaluate(s.at, values);
        } catch {
          continue;
        }
        if (Number.isFinite(at) && Number.isFinite(scale))
          out.push({ at, weight: scale * sign2 * s.sign, part });
      }
    }
    return out;
  }
  var LETTERS = { laplace: "\u2112", fourier: "\u2131" };
  function notation(kind) {
    for (const [name, letter] of Object.entries(LETTERS)) {
      if (kind === name)
        return letter;
      if (kind === `inv${name}`)
        return `${letter}^{-1}`;
    }
    return `\\operatorname{${kind}}`;
  }
  function namesFor(latex) {
    let out = latex;
    for (const [name, letter] of Object.entries(LETTERS))
      out = out.split(`\\operatorname{${name}}^{-1}`).join(`\\operatorname{inv${name}}`).split(`${letter}^{-1}`).join(`\\operatorname{inv${name}}`).split(letter).join(`\\operatorname{${name}}`);
    return out;
  }
  function kindOf(latex) {
    const m = /^\\operatorname\{([a-z]+)\}\\left\(/.exec(namesFor(latex));
    return m && TRANSFORMS.some((t) => t.kind === m[1]) ? m[1] : void 0;
  }
  function read(latex, chip) {
    const node = parseLatex(cfg, namesFor(latex));
    if (node.type === "FunctionCall" && node.callee.type === "Identifier" && NAMES.slice(0, TRANSFORMS.length).includes(node.callee.symbol)) {
      const args = node.args;
      const name = (n) => n?.type === "Identifier" ? n.symbol : void 0;
      return {
        kind: node.callee.symbol,
        input: args[0],
        from: name(args[1]),
        to: name(args[2])
      };
    }
    return { kind: chip, input: node };
  }
  function sampleCurve(node, v, values, lo, hi) {
    const out = [];
    for (let i = 0; i <= 400; i++) {
      const x = lo + (hi - lo) * i / 400;
      let y = NaN;
      try {
        y = evaluate(node, { ...values, [v]: x });
      } catch {
      }
      out.push({ x, y });
    }
    return out;
  }
  var COLORS = {
    input: "#2d70b3",
    re: "#c74440",
    im: "#6042a6",
    numeric: "#388c46"
  };
  function run(latex, chip, values, toOverride, view) {
    const started = performance.now();
    const request = read(latex, chip);
    const answer = transform(request.kind, request.input, {
      from: request.from,
      to: request.to ?? toOverride,
      values
    });
    const { info, from, to, exact } = answer;
    const [a, b] = answer.domain;
    const rows = [];
    const N = Math.max(20, Math.round(b));
    const listVar = id3("n_tf");
    const overList = (node, v) => emit(drawable(replaceIdentifier(node, v, listVar)));
    if (info.discreteIn || info.discreteOut)
      rows.push({
        id: "tf-list",
        latex: `n_{tf}=\\left[0...${N}\\right]`,
        color: COLORS.input
      });
    rows.push({
      id: "tf-input",
      latex: info.discreteIn ? `\\left(n_{tf},${overList(normsToAbs(request.input), from)}\\right)` : `y=${asX(normsToAbs(request.input), from)}`,
      color: COLORS.input,
      style: "DASHED",
      points: info.discreteIn,
      hidden: true
    });
    let exactLatex;
    let distributions = [];
    let spikes = [];
    const reIsZero = exact ? isZero3(exact.re) : true;
    const imIsZero = exact ? isZero3(exact.im) : true;
    if (exact) {
      const re = emit(exact.re);
      const im = emit(exact.im);
      exactLatex = imIsZero ? re : reIsZero ? `i\\left(${im}\\right)` : `${re}+i\\left(${im}\\right)`;
      distributions = exact.distributions.map((d) => distributionLatex(d, to));
      const [lo2, hi2] = exact.range ?? [-Infinity, Infinity];
      const left = Math.max(lo2, a);
      const right = Math.min(hi2, b);
      const restrict = `\\left\\{${fmt(left)}<x<${fmt(right)}\\right\\}`;
      if (info.discreteOut) {
        if (!reIsZero || imIsZero)
          rows.push({
            id: "tf-re",
            latex: `\\left(n_{tf},${overList(exact.re, to)}\\right)`,
            color: COLORS.re,
            points: true
          });
        if (!imIsZero)
          rows.push({
            id: "tf-im",
            latex: `\\left(n_{tf},${overList(exact.im, to)}\\right)`,
            color: COLORS.im,
            points: true
          });
      } else {
        const spikesOnly = reIsZero && imIsZero && exact.distributions.length > 0;
        if ((!reIsZero || imIsZero) && !spikesOnly)
          rows.push({
            id: "tf-re",
            latex: `y=${asX(exact.re, to)}${restrict}`,
            color: COLORS.re
          });
        if (!imIsZero)
          rows.push({
            id: "tf-im",
            latex: `y=${asX(exact.im, to)}${restrict}`,
            color: COLORS.im,
            style: "DASHED"
          });
      }
      spikes = spikesOf(exact.distributions, values);
      for (const part of ["re", "im"]) {
        const list3 = spikes.filter((s) => s.part === part);
        if (!list3.length)
          continue;
        const xs2 = `\\left[${list3.map((s) => fmt(s.at)).join(",")}\\right]`;
        const ws = `\\left[${list3.map((s) => fmt(s.weight)).join(",")}\\right]`;
        const color = part === "re" ? COLORS.re : COLORS.im;
        rows.push({
          id: `tf-spike-${part}`,
          // A parametric stick for each, t from 0 to 1: the API's Desmos has no segment().
          // t·[…], not t[…], which Desmos reads as indexing t.
          latex: `\\left(${xs2},t\\cdot${ws}\\right)`,
          color,
          style: part === "im" ? "DASHED" : void 0
        });
        rows.push({
          id: `tf-spike-tip-${part}`,
          latex: `\\left(${xs2},${ws}\\right)`,
          color,
          points: true
        });
      }
    }
    let [from0, to0] = [a, b];
    if (view) {
      const [lo2, hi2] = exact?.range ?? (chip === "invlaplace" ? [0, Infinity] : [-Infinity, Infinity]);
      const floor2 = Number.isFinite(lo2) ? lo2 + 1e-6 * Math.max(1, Math.abs(lo2)) : exact ? -Infinity : a;
      from0 = Math.max(view[0], floor2);
      to0 = Math.min(
        view[1],
        Number.isFinite(hi2) ? hi2 - 1e-6 * Math.max(1, Math.abs(hi2)) : Infinity
      );
      if (info.discreteOut) {
        from0 = Math.max(0, Math.ceil(from0));
        to0 = Math.min(from0 + 200, Math.floor(to0));
      }
      if (!(to0 > from0))
        [from0, to0] = [a, b];
    }
    const count = info.discreteOut ? Math.round(to0 - from0) + 1 : 64;
    const xs = Array.from(
      { length: count },
      (_, i) => info.discreteOut ? from0 + i : from0 + (to0 - from0) * (i + 0.5) / count
    );
    const values2 = xs.map((x) => {
      try {
        return { x, ...answer.numeric(x) };
      } catch {
        return { x, re: NaN, im: NaN };
      }
    });
    const finite = values2.filter(
      (p) => Number.isFinite(p.re) && Number.isFinite(p.im)
    );
    const anyIm = finite.some((p) => Math.abs(p.im) > 1e-9);
    const anyRe = finite.some((p) => Math.abs(p.re) > 1e-9) || !anyIm;
    const list2 = (key) => `\\left[${finite.map((p) => `\\left(${fmt(p.x)},${fmt(p[key])}\\right)`).join(",")}\\right]`;
    if (finite.length) {
      if (anyRe)
        rows.push({
          id: "tf-num-re",
          latex: list2("re"),
          color: COLORS.numeric,
          points: true
        });
      if (anyIm)
        rows.push({
          id: "tf-num-im",
          latex: list2("im"),
          color: COLORS.numeric,
          points: true,
          style: "OPEN"
        });
    }
    const ys = finite.flatMap((p) => [...anyRe ? [p.re] : [], ...anyIm ? [p.im] : []]).concat(spikes.map((sp) => sp.weight)).filter((y) => Math.abs(y) < 1e6).sort((p, q) => p - q);
    const quantile = (u) => ys[Math.min(ys.length - 1, Math.floor(u * ys.length))] ?? 0;
    const spread = Math.max(
      Math.abs(quantile(0.1)),
      Math.abs(quantile(0.9)),
      1e-9
    );
    const lo = ys[0] ?? 0;
    const hi = ys[ys.length - 1] ?? 0;
    let bottom = Math.min(0, Math.abs(lo) > 10 * spread ? quantile(0.05) : lo);
    let top = Math.max(0, Math.abs(hi) > 10 * spread ? quantile(0.95) : hi);
    if (top - bottom < 1e-9) {
      top += 1;
      bottom -= 1;
    }
    const pad = (top - bottom) * 0.15;
    const width = b - a;
    return {
      kind: info.kind,
      title: info.title,
      definition: info.definition,
      symbol: info.symbol,
      from,
      to,
      inputLatex: emit(request.input),
      notation: notation(info.kind),
      exact: exactLatex,
      exactRe: exact && !reIsZero ? emit(exact.re) : void 0,
      exactIm: exact && !imIsZero ? emit(exact.im) : void 0,
      range: exact?.range,
      discreteOut: !!info.discreteOut,
      data: {
        numeric: finite,
        spikes,
        imCurve: exact && !imIsZero && !info.discreteOut ? sampleCurve(
          exact.im,
          to,
          values,
          Math.max(a, exact.range?.[0] ?? -Infinity),
          Math.min(b, exact.range?.[1] ?? Infinity)
        ) : []
      },
      condition: exact?.condition,
      distributions,
      impulses: exact?.impulses ?? [],
      rules: exact?.rules ?? [],
      substituted: answer.substituted,
      refusal: answer.refusal,
      check: answer.check,
      rows,
      bounds: {
        left: a - width * 0.08,
        // Room on the right for the panel over the graph.
        right: b + width * 0.6,
        bottom: bottom - pad,
        top: top + pad
      },
      ms: performance.now() - started
    };
  }
  function chips() {
    return TRANSFORMS.map((t) => ({
      kind: t.kind,
      name: t.name,
      title: t.title,
      symbol: t.symbol,
      from: t.from,
      to: t.to
    }));
  }
  var LHS = /^((?:[A-Za-z]|\\[a-zA-Z]+)(?:_\{?[A-Za-z0-9]+\}?)?)\\left\(((?:[a-z]|\\[a-z]+)(?:_\{?[A-Za-z0-9]+\}?)?)\\right\)=(.+)$/;
  function rowRequest(latex) {
    const named = LHS.exec(latex);
    const call2 = named ? named[3] : latex;
    const kind = kindOf(call2);
    if (kind === void 0)
      return void 0;
    if (!namesFor(call2).startsWith(`\\operatorname{${kind}}\\left(`))
      return void 0;
    if (!/\\right\)$/.test(call2))
      return void 0;
    let variable;
    if (named)
      try {
        const v = parseLatex(cfg, named[2]);
        if (v.type === "Identifier")
          variable = v.symbol;
      } catch {
      }
    return { name: named?.[1], variable, call: call2, kind };
  }
  function onAxis(latex, to, variable) {
    try {
      const node = implicitProducts(
        parseLatex(cfg, latex),
        /* @__PURE__ */ new Set([to, ...variable === void 0 ? [] : [variable]])
      );
      if (variable !== void 0)
        return emit(drawable(node));
      return asX(node, to);
    } catch {
      return latex;
    }
  }
  var SEQUENCE = "\\left[0...40\\right]";
  function answerRow(latex, values, window2) {
    const request = rowRequest(latex);
    if (!request)
      return void 0;
    const view = run(
      request.call,
      request.kind,
      values,
      request.variable,
      window2
    );
    const v = request.variable;
    const vLatex = v === void 0 ? "x" : emit(id3(v));
    const [lo, hi] = view.range ?? (request.kind === "invlaplace" ? [0, Infinity] : [-Infinity, Infinity]);
    const restrictIn = (name) => Number.isFinite(lo) || Number.isFinite(hi) ? `\\left\\{${Number.isFinite(lo) ? `${fmt(lo)}<` : ""}${name}${Number.isFinite(hi) ? `<${fmt(hi)}` : ""}\\right\\}` : "";
    const head = request.name !== void 0 ? `${request.name}\\left(${vLatex}\\right)=` : "y=";
    const { numeric, spikes, imCurve } = view.data;
    const re = numeric.map((p) => ({ x: p.x, y: p.re }));
    const im = numeric.map((p) => ({ x: p.x, y: p.im }));
    const anyIm = numeric.some((p) => Math.abs(p.im) > 1e-9);
    const overlay = {
      dots: [],
      imDots: [],
      imCurve: [],
      spikes
    };
    let statement = "";
    let points = false;
    const hasSmooth = view.exactRe !== void 0 || view.exactIm !== void 0;
    const pointList = (ps) => `\\left[${ps.map((p) => `\\left(${fmt(p.x)},${fmt(p.y)}\\right)`).join(",")}\\right]`;
    if (view.discreteOut && view.exact !== void 0) {
      statement = (view.rows.find((r) => r.id === "tf-re")?.latex ?? "").split("n_{tf}").join(SEQUENCE);
      points = true;
      if (view.exactIm !== void 0)
        overlay.imDots = im;
    } else if (view.exactRe !== void 0) {
      statement = `${head}${onAxis(view.exactRe, view.to, v)}${restrictIn(vLatex)}`;
      overlay.dots = re;
      if (view.exactIm !== void 0) {
        overlay.imCurve = imCurve;
        overlay.imDots = im;
      }
    } else if (view.exactIm !== void 0) {
      statement = `y=${onAxis(view.exactIm, view.to, void 0)}${restrictIn("x")}`;
      overlay.imDots = im;
    } else if (view.exact === void 0) {
      statement = pointList(
        anyIm && !numeric.some((p) => Math.abs(p.re) > 1e-9) ? im : re
      );
      points = true;
      if (anyIm && numeric.some((p) => Math.abs(p.re) > 1e-9))
        overlay.imDots = im;
    }
    if (!hasSmooth && view.discreteOut)
      overlay.dots = [];
    const lhs = `${request.name ?? view.symbol}\\left(${v === void 0 ? emit(id3(view.to)) : vLatex}\\right)`;
    const parts = [view.exact, ...view.distributions, ...view.impulses].filter(
      (p, i) => p !== void 0 && !(i === 0 && p === "0" && view.distributions.length + view.impulses.length > 0)
    );
    const answer = parts.length ? `${lhs}=${parts.join("+").replace(/\+-/g, "-")}` : void 0;
    let status;
    if (answer !== void 0) {
      const checked = view.check ? `checked against the numerical transform (open dots), worst error ${view.check.maxError.toExponential(0)}` : view.distributions.length ? "\u03B4 spikes are drawn as sticks as tall as their weight" : "not checked: no numerical value to compare";
      const where = view.condition ? `, for \\(${view.condition}\\)` : "";
      const lead = /[a-z]/.test(checked.charAt(0)) ? checked.charAt(0).toUpperCase() : checked.charAt(0);
      status = `${lead}${checked.slice(1)}${where}.`;
    } else {
      status = view.refusal ?? "No exact rule reaches this signal.";
    }
    if (view.substituted.length)
      status += ` Uses the graph's value of \\(${view.substituted.join(",")}\\).`;
    return {
      statement,
      points,
      overlay,
      verdict: answer !== void 0 ? "exact" : "numeric",
      status,
      answer,
      ms: view.ms
    };
  }
  return __toCommonJS(engine_exports);
})();
