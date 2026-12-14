import {
  registerGlossaryButton,
  GLOSSARY_BUTTON_ID,
  type ButtonListener,
  type RegisterGlossaryDeps,
} from '../src/buttons/registerGlossaryButton';

const buildDeps = (over: Partial<RegisterGlossaryDeps> = {}) => {
  let captured: ButtonListener | undefined;
  const deps: RegisterGlossaryDeps = {
    pluginManager: {
      registerButton: jest.fn(async () => true),
      registerButtonListener: jest.fn((l: ButtonListener) => {
        captured = l;
        return {id: 1};
      }),
      getPluginDirPath: jest.fn(async () => '/data/plugins/sn-dict'),
      setButtonState: jest.fn(async () => true),
    },
    onPress: jest.fn(),
    logger: {warn: jest.fn()},
    ...over,
  };
  return {deps, listener: () => captured as ButtonListener};
};

describe('registerGlossaryButton', () => {
  it('adds a sidebar entry for notes and documents, named per locale', async () => {
    const {deps} = buildDeps();
    await registerGlossaryButton(deps);
    const [type, appTypes, button] = (deps.pluginManager.registerButton as jest.Mock).mock.calls[0];
    expect(type).toBe(1);
    expect(appTypes).toEqual(['NOTE', 'DOC']);
    expect(button).toMatchObject({
      id: GLOSSARY_BUTTON_ID,
      icon: 'file:///data/plugins/sn-dict/icon.png',
      enable: true,
      expandMenuItem: 0,
      expandButton: 0,
      regionType: 1,
    });
    const name = JSON.parse(button.name);
    expect(name.en).toBe('Glossary');
    expect(Object.keys(name)).toEqual(['en', 'zh_CN', 'zh_TW', 'ja', 'th', 'nl', 'de']);
    expect(Object.values(name).every(v => typeof v === 'string' && v !== '')).toBe(true);
  });

  it('can start disabled', async () => {
    const {deps} = buildDeps({initiallyEnabled: false});
    await registerGlossaryButton(deps);
    expect((deps.pluginManager.registerButton as jest.Mock).mock.calls[0][2].enable).toBe(false);
  });

  it('answers only its own button', async () => {
    const {deps, listener} = buildDeps();
    await registerGlossaryButton(deps);
    listener().onButtonPress({id: 200});
    expect(deps.onPress).not.toHaveBeenCalled();
    listener().onButtonPress({id: GLOSSARY_BUTTON_ID});
    expect(deps.onPress).toHaveBeenCalledWith({id: GLOSSARY_BUTTON_ID});
  });
});
