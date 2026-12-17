import { Range, TextEditorRevealType, window, workspace, type ExtensionContext, type Uri } from 'vscode';
import { registerOpenConfigEditorCmd } from '../command-helper';
import type { OpenActionMessage } from '../process-editor/inscription-view/open-action';

// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class CustomFieldEditorProvider {
  static readonly viewType = 'ivy.customFieldEditor';

  private constructor() {}

  static register(context: ExtensionContext) {
    registerOpenConfigEditorCmd('ivyEditor.openCustomFieldEditor', context, 'custom-fields.yaml', (uri, message) =>
      CustomFieldEditorProvider.selectField(uri, message)
    );
  }

  private static async selectField(uri: Uri, message?: OpenActionMessage) {
    if (message?.method !== 'selectElement') {
      return;
    }
    const document = await workspace.openTextDocument(uri);
    const range = findFileKey(document.getText(), message.payload, message.section);
    if (!range) {
      return;
    }
    const editor = await window.showTextDocument(document, { selection: range });
    editor.revealRange(range, TextEditorRevealType.InCenterIfOutsideViewport);
  }
}

const findFileKey = (text: string, field: string, section?: string): Range | undefined => {
  let sectionIndent: number | undefined;
  for (const [line, content] of text.split(/\r?\n/).entries()) {
    const match = /^(\s*)([^\s#:][^:]*?)\s*:/.exec(content);
    if (!match) {
      continue;
    }
    const [, spaces = '', key = ''] = match;
    const indent = spaces.length;
    const insideSection = sectionIndent !== undefined && indent > sectionIndent;
    if (section && !insideSection) {
      sectionIndent = key === section ? indent : undefined;
      continue;
    }
    if (key === field) {
      return new Range(line, indent, line, indent + field.length);
    }
  }
  return undefined;
};
