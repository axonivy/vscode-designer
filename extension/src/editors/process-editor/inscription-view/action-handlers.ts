import type { InscriptionActionArgs, InscriptionNotificationTypes } from '@axonivy/process-editor-inscription-protocol';
import { l10n } from 'vscode';
import { logWarningMessage } from '../../../base/logging-util';
import { isAction, noUnknownAction } from '../../notification-helper';
import { handleNewProcess } from './new-process';
import { handleNewHtmlDialog } from './new-user-dialog';
import { handleNewAction, handleOpenAction } from './open-action';
import { handleOpenEndPage, handleOpenPage } from './open-page';
import { handleOpenProgram } from './open-program';
import { handleRunAction } from './run-action';

export type SendInscriptionNotification = (type: keyof InscriptionNotificationTypes) => void;

export const handleActionLocal = (msg: unknown, sendInscriptionNotification: SendInscriptionNotification) => {
  if (isAction<InscriptionActionArgs>(msg)) {
    switch (msg.params.actionId) {
      case 'openPage':
        handleOpenPage(msg.params);
        break;
      case 'newProcess':
        handleNewProcess(msg.params, sendInscriptionNotification);
        break;
      case 'newHtmlDialog':
        handleNewHtmlDialog(msg.params, sendInscriptionNotification);
        break;
      case 'openRestConfig':
        handleOpenAction('ivyEditor.openRestClientEditor', msg.params);
        break;
      case 'newRestClient':
        handleNewAction('ivyEditor.openRestClientEditor', msg.params);
        break;
      case 'openWsConfig':
        handleOpenAction('ivyEditor.openWebServiceClientEditor', msg.params);
        break;
      case 'newWebServiceClient':
        handleNewAction('ivyEditor.openWebServiceClientEditor', msg.params);
        break;
      case 'openDatabaseConfig':
        handleOpenAction('ivyEditor.openDatabaseEditor', msg.params);
        break;
      case 'newDatabaseConfig':
        handleNewAction('ivyEditor.openDatabaseEditor', msg.params);
        break;
      case 'openCustomField':
        handleOpenAction('ivyEditor.openCustomFieldEditor', msg.params);
        break;
      case 'openCms':
        handleOpenAction('ivyEditor.openCmsEditor', msg.params);
        break;
      case 'openProgram':
        handleOpenProgram(msg.params);
        break;
      case 'openEndPage':
        handleOpenEndPage(msg.params);
        break;
      case 'newProgram':
        logWarningMessage(l10n.t("Action '{0}' is not yet implemented.", msg.params.actionId));
        break;
      case 'runAction':
        handleRunAction(msg.params);
        break;
      default:
        noUnknownAction(msg.params.actionId);
    }
    return true;
  }
  return false;
};
