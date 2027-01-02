import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile} from '../web/lib/profiles.mjs';
import {sealProfiles,unlockProfiles,vaultLimit} from '../web/lib/profile-vault.mjs';

test('portable profile backups are randomized, authenticated and validated locally',async()=>{
  const phrase=crypto.randomUUID(), profile=newProfile('Synthetic encrypted profile');
  const directory={version:1,activeId:profile.id,items:[profile]};
  const sealed=await sealProfiles(directory,phrase);
  assert.equal(Buffer.from(sealed).includes(profile.label),false);
  assert.notDeepEqual(await sealProfiles(directory,phrase),sealed);
  assert.deepEqual(await unlockProfiles(sealed,phrase),directory);
  await assert.rejects(unlockProfiles(sealed,crypto.randomUUID()),/Cannot unlock/);
  const damaged=sealed.slice();damaged[damaged.length-1]^=1;
  await assert.rejects(unlockProfiles(damaged,phrase),/Cannot unlock/);
  await assert.rejects(sealProfiles(directory,'short'),/passphrase/);
  await assert.rejects(unlockProfiles(new Uint8Array(vaultLimit+1),phrase),/encrypted/);
  await assert.rejects(sealProfiles({...directory,activeId:'unknown'},phrase));
});
