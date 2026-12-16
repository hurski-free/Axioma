import type { CompiledWorld, ProfileId } from '../types';
import { JsAxiomaVM } from './js-vm';
import type { IAxiomaVM, VMBackend } from './types';
import { WasmAxiomaVM, isWasmReady, preloadWasmCore } from './wasm-vm';

export * from './types';
export { JsAxiomaVM, WasmAxiomaVM, preloadWasmCore, isWasmReady };

export function createAxiomaVM(
  world: CompiledWorld,
  profileId: ProfileId = 'Axioma_32_64',
  preferredBackend: VMBackend = 'js'
): IAxiomaVM {
  if (preferredBackend === 'wasm' && isWasmReady()) {
    try {
      return new WasmAxiomaVM(world, profileId);
    } catch (err) {
      console.warn('[Axioma] Falling back to JS VM:', err);
    }
  }
  return new JsAxiomaVM(world, profileId);
}
