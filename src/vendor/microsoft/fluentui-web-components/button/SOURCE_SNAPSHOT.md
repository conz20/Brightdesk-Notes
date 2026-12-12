# Microsoft Fluent UI Web Components — source snapshot

This file preserves selected original Microsoft source files for future Brightdesk integration. These files are **not yet imported into the live runtime**. They are kept as a source snapshot because the implementation depends on the Fluent UI Web Components package and FAST foundation modules that have not yet been added to this repository.

- Upstream project: https://github.com/microsoft/fluentui
- Upstream package: `@fluentui/web-components`
- Upstream package version observed at import: `3.2.6`
- Source folder: `packages/web-components/src/button/`
- Upstream branch: `master`
- Imported: 2026-12-12
- Licence: MIT; complete licence text is reproduced below.
- Source is preserved without Brightdesk branding changes. Do not remove the Microsoft copyright and MIT licence notice.

## Integration requirements

The copied TypeScript expects `@microsoft/fast-element` and supporting Fluent UI modules including `../utils/autofocus.js`. The CSS relies on Fluent design tokens. Do not load these files directly into Brightdesk until the full compatible dependency set has been vendored or installed, the lockfile and notice inventory are updated, and product tests pass. Do not load any Microsoft-hosted CDN, use Microsoft accounts, or add cloud dependencies.

## MIT licence

```text
MIT License

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Copied upstream source

## button.base.ts

```ts
import { attr, FASTElement, observable } from '@microsoft/fast-element';
import { maybeSetAutoFocus } from '../utils/autofocus.js';
import { type ButtonFormTarget, ButtonType } from './button.options.js';

/**
 * A Button Custom HTML Element.
 * Based largely on the {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button | `<button>`} element.
 *
 * @slot start - Content which can be provided before the button content
 * @slot end - Content which can be provided after the button content
 * @slot - The default slot for button content
 * @csspart content - The button content container
 *
 * @public
 */
export class BaseButton extends FASTElement {
  /**
   * Default slotted content.
   *
   * @public
   */
  @observable
  public defaultSlottedContent!: HTMLElement[];

  /**
   * Sets the element's disabled state.
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#disabled | `disabled`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `disabled`
   */
  @attr({ mode: 'boolean' })
  disabled!: boolean;

  /**
   * Handles changes to the disabled attribute. If the button is disabled, it
   * should not be focusable.
   *
   * @param previous - the previous disabled value
   * @param next - the new disabled value
   * @internal
   */
  disabledChanged() {
    this.setTabIndex();
  }

  /**
   * Indicates that the button is focusable while disabled.
   *
   * @public
   * @remarks
   * HTML Attribute: `disabled-focusable`
   */
  @attr({ attribute: 'disabled-focusable', mode: 'boolean' })
  public disabledFocusable: boolean = false;

  /**
   * Sets the element's internal disabled state when the element is focusable while disabled.
   *
   * @param previous - the previous disabledFocusable value
   * @param next - the current disabledFocusable value
   * @internal
   */
  public disabledFocusableChanged(previous: boolean, next: boolean): void {
    if (this.elementInternals) {
      this.elementInternals.ariaDisabled = `${!!next}`;
    }
  }

  /**
   * The internal {@link https://developer.mozilla.org/en-US/docs/Web/API/ElementInternals | `ElementInternals`} instance for the component.
   *
   * @internal
   */
  public elementInternals: ElementInternals = this.attachInternals();

  /**
   * The associated form element.
   *
   * @public
   */
  public get form(): HTMLFormElement | null {
    return this.elementInternals.form;
  }

  /**
   * The URL that processes the form submission.
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#formaction | `formaction`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `formaction`
   */
  @attr({ attribute: 'formaction' })
  public formAction?: string;

  /**
   * The form-associated flag.
   * @see {@link https://html.spec.whatwg.org/multipage/custom-elements.html#custom-elements-face-example | Form-associated custom elements}
   *
   * @public
   */
  static readonly formAssociated = true;

  /**
   * The id of a form to associate the element to.
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#form | `form`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `form`
   */
  @attr({ attribute: 'form' })
  public formAttribute?: string;

  /**
   * The encoding type for the form submission.
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#formenctype | `formenctype`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `formenctype`
   */
  @attr({ attribute: 'formenctype' })
  public formEnctype?: string;

  /**
   * The HTTP method that the browser uses to submit the form.
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#formmethod | `formmethod`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `formmethod`
   */
  @attr({ attribute: 'formmethod' })
  public formMethod?: string;

  /**
   * Indicates that the form will not be validated when submitted.
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#formnovalidate | `formnovalidate`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `formnovalidate`
   */
  @attr({ attribute: 'formnovalidate', mode: 'boolean' })
  public formNoValidate?: boolean;

  /**
   * The internal form submission fallback control.
   *
   * @internal
   */
  private formSubmissionFallbackControl?: HTMLButtonElement;

  /**
   * The internal slot for the form submission fallback control.
   *
   * @internal
   */
  private formSubmissionFallbackControlSlot?: HTMLSlotElement;

  /**
   * The target frame or window to open the form submission in.
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#formtarget | `formtarget`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `formtarget`
   */
  @attr({ attribute: 'formtarget' })
  public formTarget?: ButtonFormTarget;

  /**
   * A reference to all associated label elements.
   *
   * @public
   */
  public get labels(): ReadonlyArray<Node> {
    return Object.freeze(Array.from(this.elementInternals.labels));
  }

  /**
   * The name of the element. This element's value will be surfaced during form submission under the provided name.
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#name | `name`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `name`
   */
  @attr
  public name?: string;

  /**
   * The button type.
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#type | `type`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `type`
   */
  @attr
  public type!: ButtonType;

  /**
   * Removes the form submission fallback control when the type changes.
   *
   * @param previous - the previous type value
   * @param next - the new type value
   * @internal
   */
  public typeChanged(previous: ButtonType, next: ButtonType): void {
    if (next !== ButtonType.submit) {
      this.formSubmissionFallbackControl?.remove();
      this.shadowRoot?.querySelector('slot[name="internal"]')?.remove();
    }
  }

  /**
   * The value attribute.
   *
   * @see The {@link https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#value | `value`} attribute
   *
   * @public
   * @remarks
   * HTML Attribute: `value`
   */
  @attr
  public value?: string;

  /**
   * Handles the button click event.
   *
   * @param e - The event object
   * @internal
   */
  public clickHandler(e: Event): boolean | void {
    if (e && this.disabledFocusable) {
      e.stopImmediatePropagation();
      return;
    }

    this.press();
    return true;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.elementInternals.ariaDisabled = `${!!this.disabledFocusable}`;
    this.setTabIndex();
    maybeSetAutoFocus(this);
  }

  constructor() {
    super();
    this.elementInternals.role = 'button';
  }

  /**
   * This fallback creates a new slot, then creates a submit button to mirror the custom element's
   * properties. The submit button is then appended to the slot and the form is submitted.
   *
   * @internal
   * @privateRemarks
   * This is a workaround until {@link https://github.com/WICG/webcomponents/issues/814 | WICG/webcomponents/issues/814} is resolved.
   */
  private createAndInsertFormSubmissionFallbackControl(): void {
    const internalSlot = this.formSubmissionFallbackControlSlot ?? document.createElement('slot');
    internalSlot.setAttribute('name', 'internal');
    this.shadowRoot?.appendChild(internalSlot);
    this.formSubmissionFallbackControlSlot = internalSlot;

    const fallbackControl = this.formSubmissionFallbackControl ?? document.createElement('button');
    fallbackControl.style.display = 'none';
    fallbackControl.setAttribute('type', 'submit');
    fallbackControl.setAttribute('slot', 'internal');

    if (this.formNoValidate) {
      fallbackControl.toggleAttribute('formnovalidate', true);
    }

    if (this.elementInternals.form?.id) {
      fallbackControl.setAttribute('form', this.elementInternals.form.id);
    }

    if (this.name) {
      fallbackControl.setAttribute('name', this.name);
    }

    if (this.value) {
      fallbackControl.setAttribute('value', this.value);
    }

    if (this.formAction) {
      fallbackControl.setAttribute('formaction', this.formAction ?? '');
    }

    if (this.formEnctype) {
      fallbackControl.setAttribute('formenctype', this.formEnctype ?? '');
    }

    if (this.formMethod) {
      fallbackControl.setAttribute('formmethod', this.formMethod ?? '');
    }

    if (this.formTarget) {
      fallbackControl.setAttribute('formtarget', this.formTarget ?? '');
    }

    this.append(fallbackControl);

    this.formSubmissionFallbackControl = fallbackControl;
  }

  /**
   * Invoked when a connected component's form or fieldset has its disabled state changed.
   *
   * @param disabled - the disabled value of the form / fieldset
   *
   * @internal
   */
  public formDisabledCallback(disabled: boolean): void {
    this.disabled = disabled;
  }

  /**
   * Handles keypress events for the button.
   *
   * @param e - the keyboard event
   * @returns - the return value of the click handler
   * @public
   */
  public keypressHandler(e: KeyboardEvent): boolean | void {
    if (e && this.disabledFocusable) {
      e.stopImmediatePropagation();
      return;
    }

    if (e.key === 'Enter' || e.key === ' ') {
      this.click();
      return;
    }

    return true;
  }

  /**
   * Presses the button.
   *
   * @public
   */
  protected press(): void {
    switch (this.type) {
      case ButtonType.reset: {
        this.resetForm();
        break;
      }

      case ButtonType.submit: {
        this.submitForm();
        break;
      }
    }
  }

  /**
   * Resets the associated form.
   *
   * @public
   */
  public resetForm(): void {
    this.elementInternals.form?.reset();
  }

  /**
   * Sets the `tabindex` attribute based on the disabled state of the button.
   *
   * @internal
   */
  protected setTabIndex(): void {
    if (this.disabled) {
      this.removeAttribute('tabindex');
      return;
    }

    // If author sets tabindex to a non-positive value, the component should
    // respect it, otherwise set it to 0 to avoid the anti-pattern of setting
    // tabindex to a positive number. See details:
    // https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/tabindex
    this.tabIndex = Number(this.getAttribute('tabindex') ?? 0) < 0 ? -1 : 0;
  }

  /**
   * Submits the associated form.
   *
   * @internal
   */
  private submitForm(): void {
    if (!this.elementInternals.form || this.disabled || this.type !== ButtonType.submit) {
      return;
    }

    // workaround: if the button doesn't have any form overrides, the form can be submitted directly.
    if (
      !this.name &&
      !this.formAction &&
      !this.formEnctype &&
      !this.formAttribute &&
      !this.formMethod &&
      !this.formNoValidate &&
      !this.formTarget
    ) {
      this.elementInternals.form.requestSubmit();
      return;
    }

    try {
      this.elementInternals.setFormValue(this.value ?? '');
      this.elementInternals.form.requestSubmit(this);
    } catch (e) {
      // `requestSubmit` throws an error since custom elements may not be able to submit the form.
      // This fallback creates a new slot, then creates a submit button to mirror the custom element's
      // properties. The submit button is then appended to the slot and the form is submitted.
      this.createAndInsertFormSubmissionFallbackControl();

      // workaround: the form value is reset since the fallback control will handle the form submission.
      this.elementInternals.setFormValue(null);
      this.elementInternals.form.requestSubmit(this.formSubmissionFallbackControl);
    }
  }
}

```

## button.options.ts

```ts
import type { StartEndOptions } from '../patterns/start-end.js';
import type { ValuesOf } from '../utils/typings.js';
import { FluentDesignSystem } from '../fluent-design-system.js';
import type { Button } from './button.js';

/**
 * ButtonAppearance constants
 * @public
 */
export const ButtonAppearance = {
  primary: 'primary',
  outline: 'outline',
  subtle: 'subtle',
  transparent: 'transparent',
} as const;

/**
 * A Button can be secondary, primary, outline, subtle, transparent
 * @public
 */
export type ButtonAppearance = ValuesOf<typeof ButtonAppearance>;

/**
 * A Button can be square, circular or rounded.
 * @public
 */
export const ButtonShape = {
  circular: 'circular',
  rounded: 'rounded',
  square: 'square',
} as const;

/**
 * A Button can be square, circular or rounded
 * @public
 */
export type ButtonShape = ValuesOf<typeof ButtonShape>;

/**
 * A Button can be a size of small, medium or large.
 * @public
 */
export const ButtonSize = {
  small: 'small',
  medium: 'medium',
  large: 'large',
} as const;

/**
 * A Button can be on of several preset sizes.
 * @public
 */
export type ButtonSize = ValuesOf<typeof ButtonSize>;

/**
 * Button type values.
 *
 * @public
 */
export const ButtonType = {
  submit: 'submit',
  reset: 'reset',
  button: 'button',
} as const;

/**
 * Type for button type values.
 *
 * @public
 */
export type ButtonType = ValuesOf<typeof ButtonType>;

/**
 * Button configuration options.
 * @public
 */
export type ButtonOptions = StartEndOptions<Button>;

/**
 * Button `formtarget` attribute values.
 * @public
 */
export const ButtonFormTarget = {
  blank: '_blank',
  self: '_self',
  parent: '_parent',
  top: '_top',
} as const;

/**
 * Types for the `formtarget` attribute values.
 * @public
 */
export type ButtonFormTarget = ValuesOf<typeof ButtonFormTarget>;

/**
 * The tag name for the button element.
 *
 * @public
 */
export const tagName = `${FluentDesignSystem.prefix}-button` as const;

```

## button.styles.css

```css
:host([hidden]) {
  display: none;
}
:host {
  display: inline-flex;
}

:host {
  --icon-spacing: var(--spacingHorizontalSNudge);
  position: relative;
  contain: layout style;
  vertical-align: middle;
  align-items: center;
  box-sizing: border-box;
  justify-content: center;
  text-align: center;
  text-decoration-line: none;
  margin: 0;
  min-height: 32px;
  outline-style: none;
  background-color: var(--colorNeutralBackground1);
  color: var(--colorNeutralForeground1);
  border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
  padding: 0 var(--spacingHorizontalM);
  min-width: 96px;
  border-radius: var(--borderRadiusMedium);
  font-size: var(--fontSizeBase300);
  font-family: var(--fontFamilyBase);
  font-weight: var(--fontWeightSemibold);
  line-height: var(--lineHeightBase300);
  transition-duration: var(--durationFaster);
  transition-property: background, border, color;
  transition-timing-function: var(--curveEasyEase);
  cursor: pointer;
  user-select: none;
}

.content {
  display: inherit;
}

:host(:hover) {
  background-color: var(--colorNeutralBackground1Hover);
  color: var(--colorNeutralForeground1Hover);
  border-color: var(--colorNeutralStroke1Hover);
}

:host(:hover:active) {
  background-color: var(--colorNeutralBackground1Pressed);
  border-color: var(--colorNeutralStroke1Pressed);
  color: var(--colorNeutralForeground1Pressed);
  outline-style: none;
}

:host(:focus-visible) {
  border-color: var(--colorTransparentStroke);
  outline: var(--strokeWidthThick) solid var(--colorTransparentStroke);
  box-shadow: var(--shadow4), 0 0 0 2px var(--colorStrokeFocus2);
}

@media screen and (prefers-reduced-motion: reduce) {
  :host {
    transition-duration: 0.01ms;
  }
}

::slotted(svg) {
  font-size: 20px;
  height: 20px;
  width: 20px;
  fill: currentColor;
}

::slotted([slot='start']) {
  margin-inline-end: var(--icon-spacing);
}

::slotted([slot='end']),
[slot='end'] {
  flex-shrink: 0;
  margin-inline-start: var(--icon-spacing);
}

:host([icon-only]) {
  min-width: 32px;
  max-width: 32px;
}

:host([size='small']) {
  --icon-spacing: var(--spacingHorizontalXS);
  min-height: 24px;
  min-width: 64px;
  padding: 0 var(--spacingHorizontalS);
  border-radius: var(--borderRadiusSmall);
  font-size: var(--fontSizeBase200);
  line-height: var(--lineHeightBase200);
  font-weight: var(--fontWeightRegular);
}

:host([size='small'][icon-only]) {
  min-width: 24px;
  max-width: 24px;
}

:host([size='large']) {
  min-height: 40px;
  border-radius: var(--borderRadiusLarge);
  padding: 0 var(--spacingHorizontalL);
  font-size: var(--fontSizeBase400);
  line-height: var(--lineHeightBase400);
}

:host([size='large'][icon-only]) {
  min-width: 40px;
  max-width: 40px;
}

:host([size='large']) ::slotted(svg) {
  font-size: 24px;
  height: 24px;
  width: 24px;
}

:host(:is([shape='circular'], [shape='circular']:focus-visible)) {
  border-radius: var(--borderRadiusCircular);
}

:host(:is([shape='square'], [shape='square']:focus-visible)) {
  border-radius: var(--borderRadiusNone);
}

:host([appearance='primary']) {
  background-color: var(--colorBrandBackground);
  color: var(--colorNeutralForegroundOnBrand);
  border-color: transparent;
}

:host([appearance='primary']:hover) {
  background-color: var(--colorBrandBackgroundHover);
}

:host([appearance='primary']:is(:hover, :hover:active):not(:focus-visible)) {
  border-color: transparent;
}

:host([appearance='primary']:is(:hover, :hover:active)) {
  color: var(--colorNeutralForegroundOnBrand);
}

:host([appearance='primary']:hover:active) {
  background-color: var(--colorBrandBackgroundPressed);
}

:host([appearance='primary']:focus-visible) {
  border-color: var(--colorNeutralForegroundOnBrand);
  box-shadow: var(--shadow2), 0 0 0 2px var(--colorStrokeFocus2);
}

:host([appearance='outline']) {
  background-color: var(--colorTransparentBackground);
}

:host([appearance='outline']:hover) {
  background-color: var(--colorTransparentBackgroundHover);
}

:host([appearance='outline']:hover:active) {
  background-color: var(--colorTransparentBackgroundPressed);
}

:host([appearance='subtle']) {
  background-color: var(--colorSubtleBackground);
  color: var(--colorNeutralForeground2);
  border-color: transparent;
}

:host([appearance='subtle']:hover) {
  background-color: var(--colorSubtleBackgroundHover);
  color: var(--colorNeutralForeground2Hover);
  border-color: transparent;
}

:host([appearance='subtle']:hover:active) {
  background-color: var(--colorSubtleBackgroundPressed);
  color: var(--colorNeutralForeground2Pressed);
  border-color: transparent;
}

:host([appearance='subtle']:hover) ::slotted(svg) {
  fill: var(--colorNeutralForeground2BrandHover);
}

:host([appearance='subtle']:hover:active) ::slotted(svg) {
  fill: var(--colorNeutralForeground2BrandPressed);
}

:host([appearance='transparent']) {
  background-color: var(--colorTransparentBackground);
  color: var(--colorNeutralForeground2);
}

:host([appearance='transparent']:hover) {
  background-color: var(--colorTransparentBackgroundHover);
  color: var(--colorNeutralForeground2BrandHover);
}

:host([appearance='transparent']:hover:active) {
  background-color: var(--colorTransparentBackgroundPressed);
  color: var(--colorNeutralForeground2BrandPressed);
}

:host(:is([appearance='transparent'], [appearance='transparent']:is(:hover, :active))) {
  border-color: transparent;
}

:host(
    :is(
        :disabled,
        [disabled],
        [disabled-focusable],
        [appearance]:disabled,
        [appearance][disabled],
        [appearance][disabled-focusable]
      )
  ),
:host(
    :is(
        :disabled,
        [disabled],
        [disabled-focusable],
        [appearance]:disabled,
        [appearance][disabled],
        [appearance][disabled-focusable]
      ):hover
  ),
:host(
    :is(
        :disabled,
        [disabled],
        [disabled-focusable],
        [appearance]:disabled,
        [appearance][disabled],
        [appearance][disabled-focusable]
      ):hover:active
  ) {
  background-color: var(--colorNeutralBackgroundDisabled);
  border-color: var(--colorNeutralStrokeDisabled);
  color: var(--colorNeutralForegroundDisabled);
  cursor: not-allowed;
}

:host([appearance='primary']:is(:disabled, [disabled], [disabled-focusable])),
:host([appearance='primary']:is(:disabled, [disabled], [disabled-focusable]):is(:hover, :hover:active)) {
  border-color: transparent;
}

:host([appearance='outline']:is(:disabled, [disabled], [disabled-focusable])),
:host([appearance='outline']:is(:disabled, [disabled], [disabled-focusable]):is(:hover, :hover:active)) {
  background-color: var(--colorTransparentBackground);
}

:host([appearance='subtle']:is(:disabled, [disabled], [disabled-focusable])),
:host([appearance='subtle']:is(:disabled, [disabled], [disabled-focusable]):is(:hover, :hover:active)) {
  background-color: var(--colorTransparentBackground);
  border-color: transparent;
}

:host([appearance='transparent']:is(:disabled, [disabled], [disabled-focusable])),
:host([appearance='transparent']:is(:disabled, [disabled], [disabled-focusable]):is(:hover, :hover:active)) {
  border-color: transparent;
  background-color: var(--colorTransparentBackground);
}

@media (forced-colors: active) {
  :host {
    background-color: ButtonFace;
    color: ButtonText;
  }

  :host(:is(:hover, :focus-visible)) {
    border-color: Highlight !important;
  }

  :host([appearance='primary']:not(:is(:hover, :focus-visible))) {
    background-color: Highlight;
    color: HighlightText;
    forced-color-adjust: none;
  }

  :host(
      :is(
          :disabled,
          [disabled],
          [disabled-focusable],
          [appearance]:disabled,
          [appearance][disabled],
          [appearance][disabled-focusable]
        )
    ) {
    background-color: ButtonFace;
    color: GrayText;
    border-color: ButtonText;
  }
}

```

## button.template.html

```html
<f-template name="fluent-button" shadowrootmode="open">
  <template @click="{clickHandler($e)}" @keypress="{keypressHandler($e)}">
    {{styles}}
    <slot name="start" f-ref="{start}"></slot>
    <span class="content" part="content">
      <slot f-slotted="{defaultSlottedContent}"></slot>
    </span>
    <slot name="end" f-ref="{end}"></slot>
  </template>
</f-template>

```

## button.ts

```ts
import { StartEnd } from '../patterns/start-end.js';
import { applyMixins } from '../utils/apply-mixins.js';
import { BaseButton } from './button.base.js';
import type { ButtonAppearance, ButtonShape, ButtonSize } from './button.options.js';

/**
 * A Button Custom HTML Element.
 * Based on BaseButton and includes style and layout specific attributes
 *
 * @tag fluent-button
 *
 * @presentational {ButtonAppearance | undefined} appearance - Indicates the styled appearance of the button.
 * @presentational {ButtonShape | undefined} shape - The shape of the button.
 * @presentational {ButtonSize | undefined} size - The size of the button.
 * @presentational {boolean} icon-only - Indicates that the button should only display as an icon with no text content.
 *
 * @public
 */
export class Button extends BaseButton {}

/**
 * @internal
 * @privateRemarks
 * Mark internal because exporting class and interface of the same name confuses API documenter.
 * TODO: https://github.com/microsoft/fast/issues/3317
 */
/* eslint-disable-next-line @typescript-eslint/no-empty-interface */
export interface Button extends StartEnd {}
applyMixins(Button, StartEnd);

```

## Upstream references

- https://github.com/microsoft/fluentui/blob/master/packages/web-components/src/button/button.base.ts
- https://github.com/microsoft/fluentui/blob/master/packages/web-components/src/button/button.options.ts
- https://github.com/microsoft/fluentui/blob/master/packages/web-components/src/button/button.styles.css
- https://github.com/microsoft/fluentui/blob/master/packages/web-components/src/button/button.template.html
- https://github.com/microsoft/fluentui/blob/master/packages/web-components/src/button/button.ts
