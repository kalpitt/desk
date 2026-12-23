import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'fill-pdf-form',
  name: 'Fill PDF form',
  category: 'pdf',
  stamp: 'FILLED',
  title: 'Fill in a PDF form and lock the answers, free and private | Desk',
  description:
    'Fill in the boxes, ticks and lists of a PDF form made for filling in on a computer, right on this page, then download it. Lock the answers if they must not be changed. Free, no account, and the form stays on your device.',
  lead: 'Fill in a PDF form in plain boxes, and lock the answers if you need to.',
  action: 'Fill PDF',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: false,
    maxFiles: 1,
    maxFileBytes: 100_000_000,
    maxTotalBytes: 100_000_000,
  },
  options: [
    { type: 'form', id: 'fields', label: 'Form fields' },
    { type: 'checkbox', id: 'flatten', label: 'Lock the answers (flatten), so they cannot be changed', default: false },
  ],
  timeoutMs: 120_000,
  preview: true,
  howTo: [
    'Choose a PDF form. Its fields appear under Form fields, each with the page it is on.',
    'Type your answers, tick the boxes and pick from the lists.',
    'To stop anyone changing the answers, turn on Lock the answers. Then press Fill PDF and download the form.',
  ],
  whatHappens: [
    'Desk finds the real form fields saved in the PDF. A scanned form, or a plain PDF with lines to write on, has none.',
    'Your answers are saved into those fields, and the form can still be changed later. An answer with ₹ is drawn in one of Desk\'s own fonts, because PDF\'s built-in font has no ₹.',
    'Lock the answers draws each answer onto its page and removes the fields, so nobody can edit them in a viewer.',
    'Answers in Hindi are saved too, but Desk cannot draw them yet, so your PDF viewer has to. Desktop viewers such as Acrobat and Chrome do. Some phone viewers, such as the iPhone\'s Files preview, show those fields empty. Locking them is not possible yet.',
  ],
  privacyNote: 'Your answers and the form stay in this tab, on your device. Desk does not upload them anywhere.',
  questions: [
    {
      q: 'Why does my PDF have no fields?',
      a: 'Only forms made to be filled in on a computer have fields. A scan or a printed-then-saved form has lines but no fields.',
    },
    {
      q: 'Can the form still be changed after I fill it?',
      a: 'Yes, unless you turn on Lock the answers. Locking turns the answers into part of the page, like printing them.',
    },
    {
      q: 'Does this sign the form?',
      a: 'No. Fill it here, then use Sign PDF to add your signature to the downloaded file.',
    },
  ],
  related: ['sign-pdf', 'merge-pdf', 'protect-pdf'],
};

export default tool;
