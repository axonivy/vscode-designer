import { expect } from '@playwright/test';
import { test } from '~/fixtures/baseTest';
import { RoleEditor } from '~/page-objects/role-editor';

test('Read, write', async ({ wsPage }) => {
  const editor = new RoleEditor(wsPage);
  await editor.open();

  await expect(editor.rows.first()).toHaveText('EmployeeManagerTeamleader');
  await editor.rows.first().click();
  await editor.detail.getByRole('textbox', { name: 'Display Name' }).fill('my new display name');
  await editor.save();
  await editor.expectTextContent('Name: my new display name');
});
