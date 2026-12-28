import { expect } from '@playwright/test';
import { test } from '~/fixtures/baseTest';
import { UserEditor } from '~/page-objects/user-editor';

test('Read, write', async ({ wsPage }) => {
  const editor = new UserEditor(wsPage);
  await editor.open();

  await expect(editor.rows.first()).toHaveText('wtWilliam TellTeamleader');
  await editor.rows.first().click();
  await editor.detail.getByRole('textbox', { name: 'Full Name' }).fill('my new full name');
  await editor.save();
  await editor.expectTextContent('FullName: my new full name');
});
