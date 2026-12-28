import { expect } from '@playwright/test';
import { test } from '~/fixtures/baseTest';
import { CaseMapEditor } from '~/page-objects/case-map-editor';

test('Read, write', async ({ wsPage }) => {
  const editor = new CaseMapEditor(wsPage);
  await editor.open();

  await expect(editor.stages).toHaveCount(1);
  await editor.stages.first().dblclick({ position: { x: 10, y: 10 } });
  await editor.detail.getByRole('textbox', { name: 'Name' }).fill('my new name');
  await editor.save();
  await editor.expectTextContent('"name" : "my new name"');
});
