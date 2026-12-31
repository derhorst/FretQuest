import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitFiles} from '../player/src/library/file-drop.ts';

test('pair order, mixed case and empty MIME types',()=>{
  const score=new File([],'Gitarre.GP4'),audio=new File([],'Song.FlAc');
  assert.deepEqual(splitFiles([audio,score]),{score,audio});
  assert.deepEqual(splitFiles([score,audio]),{score,audio});
  assert.equal(splitFiles([score]).score,score);
  assert.equal(splitFiles([audio]).audio,audio);
});
test('ambiguous and unsupported drops fail as a whole',()=>{
  const file=new File([],'song.mp3'),gp=new File([],'song.gp');
  for(const group of [[file,file],[gp,gp],[gp,new File([],'photo.jpg')],[]])
    assert.throws(()=>splitFiles(group));
});
