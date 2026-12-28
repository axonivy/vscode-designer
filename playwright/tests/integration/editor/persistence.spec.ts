import { expect } from '@playwright/test';
import { test } from '~/fixtures/baseTest';
import { PersistenceEditor } from '~/page-objects/persistence-editor';

test('Read, write', async ({ wsPage }) => {
  const editor = new PersistenceEditor(wsPage);
  await editor.open();

  await expect(editor.rows.first()).toHaveText('TestPUIvySystemDatabase');
  await editor.rows.first().click();
  await editor.detail.getByRole('textbox', { name: 'Name' }).fill('myCoolPU');
  await editor.save();
  await editor.expectTextContent('myCoolPU:');
});
