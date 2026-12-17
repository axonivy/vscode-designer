import { IVY_TYPES, StartProcessQuickActionProvider } from '@axonivy/process-editor';
import { StartProcessAction } from '@axonivy/process-editor-protocol';
import { FeatureModule, configureActionHandler } from '@eclipse-glsp/client';
import { StartProcessActionHandler } from './action';

const ivyStartActionModule = new FeatureModule((bind, _unbind, isBound) => {
  bind(IVY_TYPES.QuickActionProvider).to(StartProcessQuickActionProvider);
  configureActionHandler({ bind, isBound }, StartProcessAction.KIND, StartProcessActionHandler);
});

export default ivyStartActionModule;
