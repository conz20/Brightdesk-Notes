# Brightdesk Notes equations

Brightdesk Notes includes a small local equation formatter. It is a bounded Brightdesk implementation and does not bundle NoteCraft code, KaTeX, MathJax or another remote formula service.

## Insert an equation

Open a Notes page, choose **Insert → Equation**, and enter one expression. The formatter produces a selectable, accessible equation element within the page.

### Powers and subscripts

Use `^` for a power and `_` for a subscript. Braces group multi-character expressions.

```text
E = mc^2
a^{n+1} + b_{k-2}
```

### Fractions and roots

Use `\frac{numerator}{denominator}` for a stacked fraction and `\sqrt{expression}` for a square root. These can be nested inside other groups.

```text
\frac{a^2 + 1}{b_1 + 3}
\sqrt{x^2 + y^2}
x^{\frac{a}{b}} + \sqrt{y_{i+1}}
```

### Common symbols

The formatter supports a fixed list of Greek letters and mathematical operators, including:

- Greek letters: `\alpha`, `\beta`, `\gamma`, `\theta`, `\lambda`, `\pi`, `\sigma`, `\omega`, plus common uppercase forms.
- Operators: `\times`, `\cdot`, `\div`, `\pm`, `\leq`, `\geq`, `\neq`, `\approx`, `\infty`, `\in`, `\sum`, `\prod`, and `\int`.
- Text groups: `\text{label}` and `\mathrm{ABC}` render the contents as escaped text.

Only the documented command names are accepted. Unsupported TeX commands are rejected rather than executed or interpreted as arbitrary markup.

## Limits and compatibility

- The entire expression is limited to 500 characters.
- Braced script groups are limited to 160 characters.
- Nested fractions, roots, powers and subscripts are limited to eight parser levels.
- Each fraction and root argument must be non-empty and enclosed in braces.
- This is not a complete TeX, MathML, KaTeX or LaTeX implementation. It does not support matrices, aligned environments, arbitrary macros, custom commands, display-math blocks, equation numbering or a visual equation editor.

## Safety and accessibility

The equation formatter escapes all literal text and returns only a fixed set of HTML structures: the outer equation span, nested fraction/root/text spans, and superscript/subscript elements. The Notes HTML sanitiser validates this exact element/class allow-list before preserving the structure; invalid nested markup is flattened to text. The sanitiser also limits valid equation content to 100 nested elements and 500 text characters, with a maximum nesting depth of eight.

Each equation has `role="math"` and an accessible label containing its original source expression. Rendering is local and offline. No external scripts, network requests, user-defined macros or remote rendering services are used.

## Verification

Unit tests cover superscripts, subscripts, nested fractions, roots, Greek/operator symbols, escaped HTML-looking text, unsupported commands, empty arguments, unclosed groups and nesting limits. Notes UI integration coverage checks the sanitiser allow-list and local styles. Run the committed tests and the full repository test suite on the exact PR head before treating the feature as verified. Native Windows, macOS and Linux acceptance remains required.


## Visual equation composer

Choose **Insert → Insert equation** to open the visual composer. Its notation field accepts the same bounded local syntax documented above. The toolbar can insert fraction and square-root templates, grouped powers and subscripts, and common symbols such as alpha, pi, summation, integral, multiplication, less-than-or-equal-to and infinity. Template buttons place the text cursor inside the first empty group so the expression can be completed immediately.

The preview is formatted on the device as the notation is edited. Unsupported commands and incomplete groups are reported before insertion; the Insert equation button remains disabled until the current expression is valid. Inserting an equation restores the saved Notes editor selection and stores the accessible equation markup in the local page content. The visual controls and messages are translated in the bundled English (Australia), French, German and Spanish packs.

This is a visual entry aid for the supported Notes equation syntax, not a general TeX editor, a MathML engine, a matrix/calculus layout system or a symbolic algebra calculator. No network request, remote renderer or extra package is used.
