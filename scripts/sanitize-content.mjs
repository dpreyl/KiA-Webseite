import sanitizeHtml from 'sanitize-html';

const originalSiteOrigin = 'https://www.kirche-im-aufbruch.de';
const formTags = [
  'form',
  'input',
  'select',
  'option',
  'textarea',
  'button',
  'label',
  'fieldset',
  'legend',
];

function preserveOriginalFormAction(_tagName, attributes) {
  const attribs = { ...attributes };

  if (!attribs.action) {
    return { tagName: 'form', attribs };
  }

  try {
    const action = new URL(attribs.action, originalSiteOrigin);
    if (action.origin !== originalSiteOrigin) {
      delete attribs.action;
    }
  } catch {
    delete attribs.action;
  }

  return { tagName: 'form', attribs };
}

export function sanitizeContent(html) {
  return sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, ...formTags],
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      '*': ['class', 'id', 'title', 'aria-*'],
      a: ['href', 'name', 'target', 'rel', 'class'],
      form: ['action', 'method', 'name', 'target', 'id', 'class', 'enctype', 'accept-charset'],
      input: [
        'type',
        'name',
        'value',
        'placeholder',
        'id',
        'class',
        'required',
        'aria-required',
        'autocomplete',
        'checked',
        'disabled',
        'hidden',
        'maxlength',
        'minlength',
        'pattern',
        'readonly',
        'data-parsley-*',
      ],
      label: ['for', 'class', 'title'],
      select: ['name', 'id', 'class', 'required', 'multiple', 'disabled'],
      option: ['value', 'selected', 'disabled'],
      textarea: [
        'name',
        'id',
        'class',
        'rows',
        'cols',
        'required',
        'placeholder',
        'maxlength',
        'minlength',
        'disabled',
      ],
      button: ['type', 'name', 'value', 'class', 'id', 'disabled'],
      div: ['class', 'id', 'style'],
      fieldset: ['class', 'id', 'disabled'],
      legend: ['class', 'id'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { form: ['https'] },
    allowedSchemesAppliedToAttributes: ['href', 'src', 'cite', 'action'],
    allowedStyles: {
      '*': {
        'margin-left': [/^-?99999px$/],
        position: [/^absolute$/],
      },
    },
    transformTags: {
      form: preserveOriginalFormAction,
    },
  });
}
