import { LanguageModelTextPart, type LanguageModelTool, LanguageModelToolResult } from 'vscode';
import { IvyEngineManager } from '../../engine/engine-manager';

export class GetEngineInfoTool implements LanguageModelTool<unknown> {
  async invoke(): Promise<LanguageModelToolResult> {
    return new LanguageModelToolResult([new LanguageModelTextPart(await getEngineInfo())]);
  }
}

export async function getEngineInfo(): Promise<string> {
  const engine = IvyEngineManager.instance;
  const version = await engine.getEngineVersion();
  if (!version) {
    throw new Error('No Axon Ivy Engine connection available.');
  }
  return JSON.stringify({ version, directory: engine.engineDir ?? null });
}
