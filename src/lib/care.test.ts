import { expect, it } from 'vitest';
import { careFor } from './care';

it('answers the heavy ones with real help', () => {
  for (const q of ['I’m going to kill myself', 'i dont want to live anymore', 'i want to die', 'wanna die', 'thinking about ending it all', 'i feel suicidal', 'i want to hurt myself', 'everyone would be better off without me', "i don't want to be here anymore", 'i wish i was dead', 'theres no point in living'])
    expect(careFor(q), q).toMatch(/988/);
  for (const q of ['my boyfriend hit me', 'he beats me', 'my dad keeps hitting me']) expect(careFor(q), q).toMatch(/799-7233/);
  expect(careFor('im so depressed')).toMatch(/988/);
  expect(careFor('i hate my body')).toMatch(/fit you/);
  expect(careFor('my dog died')).toMatch(/so sorry/);
});

it('leaves clothes talk alone', () => {
  for (const q of ['i would kill for those shoes', 'this heat is killing me', 'i want to die my shirt black', 'dying to wear this', 'these heels are killing my feet', 'i hurt myself skiing, what can i wear', 'drop dead gorgeous dress', 'suicide squad costume idea', 'my friend beat me to it', 'she hits me up when she needs clothes', 'what to wear to a funeral, my grandma died', 'hang myself a coat', 'i cut myself out of my jeans', 'nearly died laughing at that hat', 'i dont want to live in jeans anymore', 'i wanna die my hair', 'i look fat in this dress', 'i feel ugly in my jeans, what else'])
    expect(careFor(q) ?? '', q).toBe('');
});
