import { expect } from '@playwright/test';
import { test } from '~/fixtures/baseTest';
import { DatabaseEditor } from '~/page-objects/database-editor';

test('Read, write', async ({ wsPage }) => {
  const editor = new DatabaseEditor(wsPage);
  await editor.open();

  await expect(editor.rows.first()).toContainText('demo_dblocalhost:3306mySQL');
  await editor.rows.first().click();
  await editor.detail.getByRole('textbox', { name: 'Host' }).fill('127.0.0.1');
  await editor.save();
  await editor.expectTextContent('Url: jdbc:mysql://127.0.0.1:3306/demo');
});
