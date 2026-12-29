#!/usr/bin/env python3
"""
Token-accurate TypeScript -> ES2022 JavaScript compiler for Quickdrive.
Supports interfaces, type aliases, type imports, class modifiers, generics,
parameter/return/variable/field type annotations, 'as' & 'satisfies' casts,
and non-null assertions while preserving strings, template literals, comments,
object literals, ternaries, and switch cases intact.
"""

from __future__ import annotations
import os
import sys
from pathlib import Path
from typing import NamedTuple


class Token(NamedTuple):
    kind: str   # 'ident', 'kw', 'num', 'str', 'tpl', 'punct', 'ws', 'comment'
    val: str
    pos: int


TS_MODIFIERS = {'public', 'private', 'protected', 'readonly', 'override', 'abstract'}
JS_KEYWORDS = {
    'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
    'delete', 'do', 'else', 'export', 'extends', 'false', 'finally', 'for',
    'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'null', 'of',
    'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var',
    'void', 'while', 'with', 'yield', 'async', 'await', 'static', 'get', 'set',
    'from', 'as', 'interface', 'type', 'implements', 'satisfies', 'declare',
    *TS_MODIFIERS,
}

MULTI_PUNCT = (
    '===', '!==', '>>>', '...', '>>=', '<<=', '**=', '&&=', '||=', '??=',
    '==', '!=', '<=', '>=', '=>', '&&', '||', '??', '?.', '?:', '++', '--',
    '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '**',
)


def tokenize(src: str) -> list[Token]:
    tokens: list[Token] = []
    n = len(src)
    i = 0

    def prev_meaningful() -> Token | None:
        for t in reversed(tokens):
            if t.kind not in ('ws', 'comment'):
                return t
        return None

    while i < n:
        ch = src[i]

        # Whitespace
        if ch in ' \t\r\n':
            start = i
            while i < n and src[i] in ' \t\r\n':
                i += 1
            tokens.append(Token('ws', src[start:i], start))
            continue

        # Line comment
        if ch == '/' and i + 1 < n and src[i + 1] == '/':
            start = i
            while i < n and src[i] != '\n':
                i += 1
            tokens.append(Token('comment', src[start:i], start))
            continue

        # Block comment
        if ch == '/' and i + 1 < n and src[i + 1] == '*':
            start = i
            i += 2
            while i + 1 < n and not (src[i] == '*' and src[i + 1] == '/'):
                i += 1
            i = min(n, i + 2)
            tokens.append(Token('comment', src[start:i], start))
            continue

        # String literal
        if ch in ('"', "'"):
            quote = ch
            start = i
            i += 1
            while i < n and src[i] != quote:
                if src[i] == '\\':
                    i += 2
                else:
                    i += 1
            i = min(n, i + 1)
            tokens.append(Token('str', src[start:i], start))
            continue

        # Template literal (including nested ${...} tracked flatly if simple, or balanced)
        if ch == '`':
            start = i
            i += 1
            depth = 0
            while i < n:
                if src[i] == '\\':
                    i += 2
                    continue
                if src[i] == '`' and depth == 0:
                    i += 1
                    break
                if src[i] == '$' and i + 1 < n and src[i + 1] == '{':
                    depth += 1
                    i += 2
                    continue
                if src[i] == '}' and depth > 0:
                    depth -= 1
                    i += 1
                    continue
                if src[i] in ('"', "'") and depth > 0:
                    q = src[i]
                    i += 1
                    while i < n and src[i] != q:
                        i += 2 if src[i] == '\\' else 1
                    i = min(n, i + 1)
                    continue
                i += 1
            tokens.append(Token('tpl', src[start:i], start))
            continue

        # Regex literal heuristic vs division
        if ch == '/' and (i + 1 >= n or src[i + 1] not in ('/', '*', '=')):
            pm = prev_meaningful()
            is_regex = pm is None or (
                pm.kind == 'punct' and pm.val in (
                    '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';',
                    '+', '-', '*', '%', '~', '^', '<', '>', '==', '===', '!=', '!==', '=>'
                )
            ) or (pm.kind == 'kw' and pm.val in ('return', 'throw', 'case', 'in', 'of', 'typeof', 'void', 'delete'))
            if is_regex:
                start = i
                i += 1
                in_class = False
                while i < n:
                    if src[i] == '\\':
                        i += 2
                        continue
                    if src[i] == '[':
                        in_class = True
                    elif src[i] == ']':
                        in_class = False
                    elif src[i] == '/' and not in_class:
                        i += 1
                        while i < n and src[i].isalpha():
                            i += 1
                        break
                    i += 1
                tokens.append(Token('str', src[start:i], start))
                continue

        # Numbers
        if ch.isdigit() or (ch == '.' and i + 1 < n and src[i + 1].isdigit()):
            start = i
            i += 1
            while i < n and (src[i].isalnum() or src[i] in ('_', '.')):
                if src[i] in ('e', 'E') and i + 1 < n and src[i + 1] in ('+', '-'):
                    i += 2
                else:
                    i += 1
            tokens.append(Token('num', src[start:i], start))
            continue

        # Identifiers & Keywords
        if ch.isalpha() or ch in ('_', '$'):
            start = i
            i += 1
            while i < n and (src[i].isalnum() or src[i] in ('_', '$')):
                i += 1
            word = src[start:i]
            kind = 'kw' if word in JS_KEYWORDS else 'ident'
            tokens.append(Token(kind, word, start))
            continue

        # Multi-char punctuation
        matched = False
        for mp in MULTI_PUNCT:
            if src.startswith(mp, i):
                tokens.append(Token('punct', mp, i))
                i += len(mp)
                matched = True
                break
        if matched:
            continue

        tokens.append(Token('punct', ch, i))
        i += 1

    return tokens


def strip_typescript(src: str) -> str:
    tokens = tokenize(src)
    m = len(tokens)

    def next_sig(idx: int) -> int:
        j = idx
        while j < m and tokens[j].kind in ('ws', 'comment'):
            j += 1
        return j

    def skip_balanced(idx: int, open_ch: str, close_ch: str) -> int:
        depth = 0
        j = idx
        while j < m:
            v = tokens[j].val
            if tokens[j].kind == 'punct':
                if v == open_ch:
                    depth += 1
                elif v == close_ch:
                    depth -= 1
                    if depth == 0:
                        return j + 1
                elif close_ch == '>' and v == '>>':
                    depth -= 2
                    if depth <= 0:
                        return j + 1
            j += 1
        return j

    def skip_type_expr(idx: int, stop_vals: set[str], allow_arrow: bool = True) -> int:
        """Advance past a TypeScript type expression until a top-level stop token."""
        j = idx
        p_depth = 0
        b_depth = 0
        c_depth = 0
        a_depth = 0
        prev_type_tok: str | None = None
        while j < m:
            tk = tokens[j]
            if tk.kind in ('ws', 'comment'):
                j += 1
                continue
            v = tk.val
            if p_depth == 0 and b_depth == 0 and c_depth == 0 and a_depth == 0:
                # Allow unary minus in negative literal types like `-1 | 1`
                if v == '-' and prev_type_tok in (None, '|', '&'):
                    prev_type_tok = v
                    j += 1
                    continue
                if v == '{' and '{' in stop_vals:
                    # Inline object return/field type `{ a: number } { ... }` vs function body `{ ... }`!
                    after_brace = skip_balanced(j, '{', '}')
                    ns = next_sig(after_brace)
                    if ns < m and tokens[ns].val in ('{', '=>', ';', '=', ',', '|', '&', ')'):
                        j = after_brace
                        prev_type_tok = '}'
                        continue
                    return j
                if v in stop_vals:
                    return j
            if tk.kind == 'punct':
                if v == '(':
                    p_depth += 1
                elif v == ')':
                    if p_depth == 0:
                        return j
                    p_depth -= 1
                elif v == '[':
                    b_depth += 1
                elif v == ']':
                    if b_depth == 0:
                        return j
                    b_depth -= 1
                elif v == '{':
                    # Stop if '{' starts a function or class body!
                    if p_depth == 0 and b_depth == 0 and c_depth == 0 and a_depth == 0 and '{' in stop_vals:
                        after_brace = skip_balanced(j, '{', '}')
                        ns = next_sig(after_brace)
                        if ns < m and tokens[ns].val in ('{', '=>', ';', '=', ',', '|', '&', ')'):
                            j = after_brace
                            prev_type_tok = '}'
                            continue
                        return j
                    c_depth += 1
                elif v == '}':
                    if c_depth == 0:
                        return j
                    c_depth -= 1
                elif v == '<':
                    a_depth += 1
                elif v == '>' and a_depth > 0:
                    a_depth -= 1
                elif v == '>>' and a_depth >= 2:
                    a_depth -= 2
                elif v == '=>' and a_depth == 0 and p_depth == 0 and b_depth == 0 and c_depth == 0:
                    if not allow_arrow or '=>' in stop_vals:
                        return j
            prev_type_tok = v
            j += 1
        return j

    def try_skip_angle_generics(idx: int) -> int | None:
        """If tokens[idx] == '<' starts a TS generic `<T, U>` rather than comparison, return index after `>`."""
        if idx >= m or tokens[idx].val != '<':
            return None
        depth = 0
        j = idx
        while j < m:
            tk = tokens[j]
            v = tk.val
            if tk.kind == 'punct':
                if v == '<':
                    depth += 1
                elif v == '>':
                    depth -= 1
                    if depth == 0:
                        after = next_sig(j + 1)
                        # Valid tokens right after `<T>`: `(`, `{`, `=`, `;`, `,`, `)`, `[`, `extends`, `implements`
                        if after < m and (
                            tokens[after].val in ('(', '{', ';', 'extends', 'implements')
                            or (tokens[after].val == '(')
                        ):
                            return j + 1
                        return None
                elif v in (';', '{', '}'):
                    # Allow object literal types inside `<{ a: number }>` only if balanced
                    if v == '{':
                        j = skip_balanced(j, '{', '}')
                        continue
                    return None
                elif v in ('&&', '||', '==', '===', '!=', '!==', '<=', '>='):
                    return None
            j += 1
        return None

    out: list[str] = []
    # Scope stack entries: 'module', 'class', 'block', 'object', 'switch'
    scope_stack: list[str] = ['module']
    # Paren stack entries: 'param', 'expr', 'for'
    paren_stack: list[str] = []
    last_sig: Token | None = None
    in_var_decl = False  # True between const/let/var and '=' or ';' or 'of'/'in'

    i = 0
    while i < m:
        tk = tokens[i]

        if tk.kind in ('ws', 'comment'):
            out.append(tk.val)
            i += 1
            continue

        # 1. `import type ...` or `import { type X, Y }`
        if tk.kind == 'kw' and tk.val == 'import':
            ns = next_sig(i + 1)
            if ns < m and tokens[ns].val == 'type':
                after_type = next_sig(ns + 1)
                if after_type < m and tokens[after_type].val != 'from':
                    # Erase entire `import type ... ;`
                    j = after_type
                    while j < m and tokens[j].val != ';':
                        j += 1
                    i = j + 1 if j < m else j
                    continue
            # Check `import { type A, B } from '...'`
            if ns < m and tokens[ns].val == '{':
                close_b = skip_balanced(ns, '{', '}')
                inner = tokens[ns + 1 : close_b - 1]
                # Split by comma at top level
                parts: list[list[Token]] = []
                cur: list[Token] = []
                for itk in inner:
                    if itk.val == ',':
                        parts.append(cur)
                        cur = []
                    else:
                        cur.append(itk)
                if cur:
                    parts.append(cur)
                kept_parts: list[str] = []
                for p in parts:
                    sig_p = [x for x in p if x.kind not in ('ws', 'comment')]
                    if not sig_p:
                        continue
                    if sig_p[0].val == 'type' and len(sig_p) >= 2:
                        continue
                    kept_parts.append(''.join(x.val for x in p).strip())
                after_from = next_sig(close_b)
                if not kept_parts and after_from < m and tokens[after_from].val == 'from':
                    # All specifiers were `type`, erase whole import!
                    j = after_from
                    while j < m and tokens[j].val != ';':
                        j += 1
                    i = j + 1 if j < m else j
                    continue
                elif len(kept_parts) != len([p for p in parts if any(x.kind not in ('ws', 'comment') for x in p)]):
                    out.append('import { ' + ', '.join(kept_parts) + ' }')
                    i = close_b
                    last_sig = Token('punct', '}', tk.pos)
                    continue

        # 2. `export type { ... }` / `export interface ...` / `export type Name = ...`
        if tk.kind == 'kw' and tk.val == 'export':
            ns = next_sig(i + 1)
            if ns < m and tokens[ns].val in ('interface', 'type'):
                i = ns
                continue

        # 3. `declare ...` statement
        if tk.kind == 'kw' and tk.val == 'declare':
            j = i + 1
            while j < m and tokens[j].val != ';':
                if tokens[j].val == '{':
                    j = skip_balanced(j, '{', '}')
                else:
                    j += 1
            i = j + 1 if j < m else j
            continue

        # 4. `interface Name ... { ... }`
        if tk.kind == 'kw' and tk.val == 'interface':
            j = i + 1
            while j < m and tokens[j].val != '{':
                j += 1
            if j < m:
                i = skip_balanced(j, '{', '}')
            else:
                i = j
            continue

        # 5. `type Name<...> = ...;`
        if tk.kind == 'kw' and tk.val == 'type':
            ns = next_sig(i + 1)
            if ns < m and tokens[ns].kind in ('ident', 'kw'):
                j = ns + 1
                ns2 = next_sig(j)
                if ns2 < m and tokens[ns2].val == '<':
                    j = skip_balanced(ns2, '<', '>')
                ns3 = next_sig(j)
                if ns3 < m and tokens[ns3].val == '=':
                    end_t = skip_type_expr(ns3 + 1, {';'})
                    i = end_t + 1 if (end_t < m and tokens[end_t].val == ';') else end_t
                    continue

        # 6. Class modifiers (`public`, `private`, `protected`, `readonly`, `override`, `abstract`)
        if tk.kind == 'kw' and tk.val in TS_MODIFIERS:
            ns = next_sig(i + 1)
            # Only erase when followed by identifier, `static`, `async`, `readonly`, `[`, `*`, `get`, `set`, `class`
            if ns < m and (
                tokens[ns].kind in ('ident', 'kw') or tokens[ns].val in ('[', '*')
            ) and tokens[ns].val not in ('=', ':', ';', '(', ')'):
                i = ns
                continue

        # 7. `implements Foo, Bar<T>` on class declaration
        if tk.kind == 'kw' and tk.val == 'implements':
            i = skip_type_expr(i + 1, {'{'})
            continue

        # 8. `extends Base<T>` generic on class
        if tk.kind == 'kw' and tk.val == 'extends' and last_sig is not None:
            out.append(tk.val)
            last_sig = tk
            i += 1
            # Copy class base identifier/member expression, then strip `<T>` before `{` or `implements`
            while i < m:
                if tokens[i].kind in ('ws', 'comment'):
                    out.append(tokens[i].val)
                    i += 1
                    continue
                if tokens[i].kind in ('ident', 'kw') and tokens[i].val != 'implements':
                    out.append(tokens[i].val)
                    last_sig = tokens[i]
                    i += 1
                elif tokens[i].val == '.':
                    out.append('.')
                    last_sig = tokens[i]
                    i += 1
                elif tokens[i].val == '<':
                    i = skip_balanced(i, '<', '>')
                    break
                else:
                    break
            continue

        # 9. `as Type` or `satisfies Type`
        if tk.kind == 'kw' and tk.val in ('as', 'satisfies'):
            # Ensure not `import { x as y }` or `export { x as y }` or `* as ns`
            # Inside `{ ... }` import/export specifiers or after `*`, keep `as`!
            if last_sig is not None and last_sig.val == '*':
                out.append(tk.val)
                last_sig = tk
                i += 1
                continue
            # Check if followed by `from` two tokens later (`* as foo from` or `{ a as b }`)
            ns = next_sig(i + 1)
            ns2 = next_sig(ns + 1) if ns < m else m
            if ns2 < m and tokens[ns2].val in ('from', '}') and scope_stack[-1] == 'module':
                # Wait: `const x = y as Foo }` vs `import { a as b } from`!
                # Check if `from` follows the closing `}`!
                if tokens[ns2].val == '}':
                    ns3 = next_sig(ns2 + 1)
                    if ns3 < m and tokens[ns3].val == 'from':
                        out.append(tk.val)
                        last_sig = tk
                        i += 1
                        continue
            # Erase `as Type`! Stop at `,`, `;`, `)`, `]`, `}`, `?`, `:`, binary ops, `{` (if not object type)
            stops = {',', ';', ')', ']', '}', '?', ':', '=', '==', '===', '!=', '!==',
                     '&&', '||', '??', '+', '-', '*', '/', '%', '<=', '>='}
            # Remove trailing space before `as` for neatness
            end_cast = skip_type_expr(i + 1, stops, allow_arrow=False)
            # Also handle chained `as unknown as Foo`
            while end_cast < m:
                ns_c = next_sig(end_cast)
                if ns_c < m and tokens[ns_c].val in ('as', 'satisfies'):
                    end_cast = skip_type_expr(ns_c + 1, stops, allow_arrow=False)
                else:
                    break
            i = end_cast
            continue

        # Track variable declarations
        if tk.kind == 'kw' and tk.val in ('const', 'let', 'var'):
            in_var_decl = True
            out.append(tk.val)
            last_sig = tk
            i += 1
            continue

        if tk.val in (';', '=') or (tk.kind == 'kw' and tk.val in ('of', 'in')):
            if tk.val in (';', '=') or tk.val in ('of', 'in'):
                in_var_decl = False

        # 10. Generic `<T>` on class/function/method declarations or call expressions `foo<T>(...)` / `new Map<K, V>()`
        if tk.val == '<' and last_sig is not None and (last_sig.kind in ('ident', 'kw') and last_sig.val not in (
            'return', 'throw', 'case', 'in', 'of', 'typeof', 'void', 'delete', 'else', 'do', 'yield', 'await'
        )):
            # Try skipping balanced `<...>` when followed by `(` or `{` (for class/func/call/new)!
            end_gen = try_skip_angle_generics(i)
            if end_gen is not None:
                i = end_gen
                continue

        # Track '(' kinds: parameter list vs expression vs for(...)
        if tk.val == '(':
            # Is this a parameter list?
            is_param = False
            # Check token before last_sig to ensure `obj.method()` is NEVER treated as declaration!
            prev2_val = ''
            k_back = i - 1
            seen_one = False
            while k_back >= 0:
                if tokens[k_back].kind not in ('ws', 'comment'):
                    if not seen_one:
                        seen_one = True
                    else:
                        prev2_val = tokens[k_back].val
                        break
                k_back -= 1

            if last_sig is not None:
                if last_sig.val == 'function' or last_sig.val == 'constructor':
                    is_param = True
                elif prev2_val == 'function':
                    # Named function declaration `function foo(...)`
                    is_param = True
                elif last_sig.kind in ('ident', 'kw') and scope_stack[-1] == 'class' and prev2_val != '.' and last_sig.val not in (
                    'if', 'for', 'while', 'switch', 'catch', 'return', 'typeof', 'delete', 'void', 'await', 'super'
                ):
                    is_param = True
                elif last_sig.val in ('=', ':', ',', '(', '[', 'return', '=>', '&&', '||', '??', '?', '!'):
                    # Arrow function `(a: number, b: number): Ret =>`!
                    after_p = skip_balanced(i, '(', ')')
                    ns = next_sig(after_p)
                    if ns < m and tokens[ns].val == '=>':
                        is_param = True
                    elif ns < m and tokens[ns].val == ':':
                        # Only parameter list if `=>` follows the return type (distinguishes from ternary `(x) : y`!)
                        after_ret = skip_type_expr(ns + 1, {'=>', ';', ',', ')'}, allow_arrow=False)
                        ns2 = next_sig(after_ret)
                        if ns2 < m and tokens[ns2].val == '=>':
                            is_param = True
            if last_sig is not None and last_sig.val == 'for':
                paren_stack.append('for')
            elif is_param:
                paren_stack.append('param')
            else:
                paren_stack.append('expr')
            out.append('(')
            last_sig = tk
            i += 1
            continue

        if tk.val == ')':
            p_kind = paren_stack.pop() if paren_stack else 'expr'
            out.append(')')
            last_sig = tk
            i += 1
            # Check for return type annotation right after parameter list `): ReturnType {` or `): ReturnType =>`!
            if p_kind == 'param':
                ns = next_sig(i)
                if ns < m and tokens[ns].val == ':':
                    end_ret = skip_type_expr(ns + 1, {'{', '=>', ';'}, allow_arrow=False)
                    i = end_ret
            continue

        # Track '{' and '}' scopes
        if tk.val == '{':
            if last_sig is not None and last_sig.val == 'switch':
                # Wait: `switch (x) {` -> last_sig is `)`! Let's check simpler:
                pass
            # Determine if class, object literal, or code block
            new_scope = 'block'
            if last_sig is not None:
                if last_sig.val == ':' and scope_stack[-1] == 'switch':
                    new_scope = 'block'
                elif last_sig.val in ('=', ':', ',', '(', '[', 'return', '?', '&&', '||', '??'):
                    new_scope = 'object'
                else:
                    # Check if we are opening a `class` body or `switch` body
                    # Scan backward slightly in out/tokens
                    k = i - 1
                    while k >= 0 and tokens[k].kind in ('ws', 'comment'):
                        k -= 1
                    if k >= 0 and tokens[k].val == ')':
                        # Find matching '('
                        d = 0
                        kk = k
                        while kk >= 0:
                            if tokens[kk].kind == 'punct':
                                if tokens[kk].val == ')':
                                    d += 1
                                elif tokens[kk].val == '(':
                                    d -= 1
                                    if d == 0:
                                        break
                            kk -= 1
                        prev_kw = kk - 1
                        while prev_kw >= 0 and tokens[prev_kw].kind in ('ws', 'comment'):
                            prev_kw -= 1
                        if prev_kw >= 0 and tokens[prev_kw].val == 'switch':
                            new_scope = 'switch'
                    else:
                        # Scan back on current header for `class` keyword before any `{` or `;`
                        kk = k
                        while kk >= 0 and tokens[kk].val not in ('{', '}', ';'):
                            if tokens[kk].kind == 'kw' and tokens[kk].val == 'class':
                                new_scope = 'class'
                                break
                            kk -= 1
            scope_stack.append(new_scope)
            out.append('{')
            last_sig = tk
            i += 1
            continue

        if tk.val == '}':
            if len(scope_stack) > 1:
                scope_stack.pop()
            out.append('}')
            last_sig = tk
            i += 1
            continue

        # 11. Optional parameter / class field `?: Type` or `foo?:`
        if tk.val == '?:':
            # In parameter list or class body: erase `?: Type`!
            if (paren_stack and paren_stack[-1] == 'param') or scope_stack[-1] == 'class':
                stops = {',', '=', ')'} if (paren_stack and paren_stack[-1] == 'param') else {'=', ';', '}'}
                i = skip_type_expr(i + 1, stops)
                continue

        # 12. Definite assignment `field!: Type` or non-null postfix assertion `expr!`
        if tk.val == '!':
            ns = next_sig(i + 1)
            # Definite assignment `field!: Type` in class or variable
            if ns < m and tokens[ns].val == ':' and (scope_stack[-1] == 'class' or in_var_decl):
                i = ns  # Let ':' handler below strip `: Type`
                continue
            # Non-null postfix assertion: `last_sig` is ident, `)`, `]`, string, `this` AND next token is `.`, `?.`, `[`, `(`, `;`, `,`, `)`, `]`, `}`, binary op, `=`
            if last_sig is not None and (
                last_sig.kind in ('ident', 'str', 'tpl') or last_sig.val in (')', ']', 'this')
            ):
                if ns >= m or tokens[ns].val in (
                    '.', '?.', '[', '(', ';', ',', ')', ']', '}', '=', '+=', '-=', '*=', '/=',
                    '+', '-', '*', '/', '%', '&&', '||', '??', '==', '===', '!=', '!==',
                    '<', '>', '<=', '>=', '?', ':'
                ):
                    i += 1
                    continue

        # 13. Optional parameter without `: Type` -> `foo?` before `,` or `)` or `=`
        if tk.val == '?' and paren_stack and paren_stack[-1] == 'param':
            ns = next_sig(i + 1)
            if ns < m and tokens[ns].val in (',', ')', '='):
                i += 1
                continue

        # 14. Colon `: Type` annotations!
        if tk.val == ':':
            # Case A: Inside parameter list `(a: number, b: Vec3 = ...)`
            if paren_stack and paren_stack[-1] == 'param':
                i = skip_type_expr(i + 1, {',', '=', ')'})
                continue
            # Case B: Variable declaration `const x: Type = ...` or `for (const x: Type of ...)`
            if in_var_decl and scope_stack[-1] != 'object':
                stops = {'=', ';', ','}
                if paren_stack and paren_stack[-1] == 'for':
                    stops = {'=', ';', 'of', 'in'}
                i = skip_type_expr(i + 1, stops)
                in_var_decl = False
                continue
            # Case C: Class field `foo: Type = val;` or `foo: Type;`
            if scope_stack[-1] == 'class' and not paren_stack:
                i = skip_type_expr(i + 1, {'=', ';', '}'})
                continue

        out.append(tk.val)
        last_sig = tk
        i += 1

    return ''.join(out)


def build_all(root_dir: Path) -> int:
    src_dir = root_dir / 'src'
    dist_dir = root_dir / 'dist'
    if not src_dir.exists():
        print(f"No src directory at {src_dir}")
        return 0

    count = 0
    for ts_path in sorted(src_dir.rglob('*.ts')):
        if ts_path.name.endswith('.d.ts'):
            continue
        rel = ts_path.relative_to(src_dir)
        js_path = dist_dir / rel.with_suffix('.js')
        js_path.parent.mkdir(parents=True, exist_ok=True)
        src_code = ts_path.read_text(encoding='utf-8')
        js_code = strip_typescript(src_code)
        js_path.write_text(js_code, encoding='utf-8')
        count += 1

    # Also copy index.html (pointing to ./main.js) and styles.css into dist/ for static hosting
    idx_src = root_dir / 'index.html'
    css_src = root_dir / 'styles.css'
    if idx_src.exists():
        dist_html = idx_src.read_text(encoding='utf-8').replace('./src/main.ts', './main.js')
        (dist_dir / 'index.html').write_text(dist_html, encoding='utf-8')
    if css_src.exists():
        (dist_dir / 'styles.css').write_text(css_src.read_text(encoding='utf-8'), encoding='utf-8')

    return count


if __name__ == '__main__':
    project_root = Path(__file__).resolve().parent.parent
    compiled = build_all(project_root)
    print(f"[build_ts] Compiled {compiled} TypeScript module(s) -> dist/")
