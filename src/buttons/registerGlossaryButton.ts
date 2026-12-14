import {
  resolveIconUri,
  type ButtonEvent,
  type ButtonListener,
  type PluginManagerLike,
} from './buttonCommon';
import {localizedGlossaryButtonName} from '../i18n/i18n';

// ADR-0013 — the Glossary entry in the sidebar of notes and documents.
// type 1 = sidebar button (sn-plugin-lib registerButton JSDoc).
const BUTTON_TYPE_SIDEBAR = 1;

// Distinct from the Lookup buttons (100 lasso, 200 doc selection).
export const GLOSSARY_BUTTON_ID = 300;

export type {ButtonEvent, ButtonListener, PluginManagerLike};

export type RegisterGlossaryDeps = {
  pluginManager: PluginManagerLike;
  onPress: (event: ButtonEvent) => void;
  logger: {warn: (msg: string) => void};
  // Pass false at startup: index.js enables the button once user.db
  // carries the notes tables.
  initiallyEnabled?: boolean;
};

export const registerGlossaryButton = async (
  deps: RegisterGlossaryDeps,
): Promise<void> => {
  const iconUri = await resolveIconUri(deps.pluginManager, deps.logger, 'glossary');

  await deps.pluginManager.registerButton(BUTTON_TYPE_SIDEBAR, ['NOTE', 'DOC'], {
    id: GLOSSARY_BUTTON_ID,
    name: localizedGlossaryButtonName(),
    icon: iconUri,
    enable: deps.initiallyEnabled ?? true,
    // A new sidebar entry, not an extension of the pen, eraser etc.
    // menus. The JSDoc names the field two ways; both are set.
    expandMenuItem: 0,
    expandButton: 0,
    // The same centre dialog as the Lookup buttons, so the popup frame
    // keeps one size.
    showType: 1,
    regionType: 1,
    regionWidth: 720,
    regionHeight: 540,
  });

  deps.pluginManager.registerButtonListener({
    onButtonPress: event => {
      if (event.id !== GLOSSARY_BUTTON_ID) {
        return;
      }
      deps.onPress(event);
    },
  });
};
